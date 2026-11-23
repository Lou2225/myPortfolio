import { NextResponse } from "next/server";
import crypto from "crypto";
import path from "path";
import { isAdminAuthenticated, getSessionAndDeviceContext } from "@/lib/auth";
import {
  deleteVaultDocument,
  getVaultDocumentById,
  getVaultStats,
  listVaultDocuments,
  saveVaultDocument,
  updateVaultDocument,
} from "@/lib/vaultDb";
import {
  classifyVaultFileKind,
  createDirectSupabaseVaultUpload,
  deleteVaultFile,
  MAX_VAULT_FILE_SIZE_BYTES,
  validateVaultFileHeader,
  writeVaultFile,
} from "@/lib/vaultStorage";
import { VaultCategory, VaultDocument } from "@/types/vault";
import { vaultDocumentMetadataSchema } from "@/lib/validation";
import {
  appendSecurityAudit,
  extractRequestNetworkInfo,
  mutateAdminSecurityStore,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const VALID_CATEGORIES = new Set<VaultCategory>([
  "academic",
  "government",
  "career",
  "legal",
  "personal",
]);

function normalizeCategory(raw: string | null | undefined): VaultCategory {
  const c = (raw || "").trim().toLowerCase() as VaultCategory;
  return VALID_CATEGORIES.has(c) ? c : "personal";
}

function buildCleanFilename(rawName: string | undefined, detectedExt: string): string {
  const base = path.basename((rawName || "").trim()).replace(/[\r\n"]/g, "_");
  if (!base || base === "." || base === "..") {
    return `upload-${Date.now()}.${detectedExt || "bin"}`;
  }
  const hasExt = path.extname(base).length > 1;
  if (!hasExt && detectedExt) {
    return `${base}.${detectedExt}`;
  }
  return base;
}

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") as VaultCategory | "all" | null;
    const search = searchParams.get("search") || undefined;

    const [documents, stats] = await Promise.all([
      listVaultDocuments({ category: category || "all", search }),
      getVaultStats(),
    ]);

    return NextResponse.json({
      documents,
      stats,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load vault documents." },
      { status: 500 }
    );
  }
}

function inferExtensionFromMime(mimeType: string | undefined): string {
  const clean = (mimeType || "").toLowerCase().split(";")[0].trim();
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/avif": "avif",
    "image/heic": "heic",
    "image/heif": "heif",
    "image/svg+xml": "svg",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/x-matroska": "mkv",
    "video/3gpp": "3gp",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "audio/mp4": "m4a",
    "audio/ogg": "ogg",
    "application/pdf": "pdf",
    "application/zip": "zip",
    "text/plain": "txt",
    "text/csv": "csv",
    "application/json": "json",
  };
  return map[clean] || "";
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const reqInfo = extractRequestNetworkInfo(request.headers);
  const ctx = await getSessionAndDeviceContext();
  const contentType = (request.headers.get("content-type") || "").toLowerCase();

  // Direct-to-Supabase signed upload flow for large files (> 4 MB) bypassing Vercel 4.5 MB limit
  if (contentType.includes("application/json")) {
    try {
      const body = await request.json();
      const action = typeof body?.action === "string" ? body.action : "";

      if (action === "presign") {
        const filename = typeof body?.filename === "string" ? body.filename : "file.bin";
        const mimeType = typeof body?.mimeType === "string" ? body.mimeType : "";
        const fileSize = Number(body?.fileSize || 0);
        if (!Number.isFinite(fileSize) || fileSize < 4 || fileSize > MAX_VAULT_FILE_SIZE_BYTES) {
          return NextResponse.json(
            { error: "File must be between 4 bytes and 50 MB." },
            { status: 400 }
          );
        }
        const ext =
          path.extname(filename).replace(/^\./, "").toLowerCase() ||
          inferExtensionFromMime(mimeType) ||
          "bin";
        if (["exe", "dll", "bat", "cmd", "com", "scr", "msi", "vbs", "vbe", "ps1", "pif", "hta", "cpl", "sys"].includes(ext)) {
          return NextResponse.json(
            { error: `Executable file type (.${ext}) is blocked for security.` },
            { status: 400 }
          );
        }
        const docId = crypto.randomUUID();
        const direct = await createDirectSupabaseVaultUpload(docId, ext);
        if (!direct) {
          return NextResponse.json({ supported: false });
        }
        return NextResponse.json({
          supported: true,
          docId,
          signedUrl: direct.signedUrl,
          storageKey: direct.storageKey,
        });
      }

      if (action === "finalize") {
        const docId = typeof body?.docId === "string" ? body.docId.trim() : "";
        const storageKey =
          typeof body?.storageKey === "string" ? path.basename(body.storageKey.trim()) : "";
        const rawFilename =
          typeof body?.originalFilename === "string" ? body.originalFilename : "file.bin";
        const fileSize = Number(body?.fileSize || 0);
        const mimeType =
          typeof body?.mimeType === "string" && body.mimeType.trim()
            ? body.mimeType.trim()
            : "application/octet-stream";
        const category = normalizeCategory(body?.category);
        const ext = path.extname(storageKey).replace(/^\./, "");
        const originalFilename = buildCleanFilename(rawFilename, ext);
        const rawTitle = typeof body?.title === "string" ? body.title.trim() : "";
        const title =
          rawTitle || originalFilename.replace(/\.[^/.]+$/, "") || "Uploaded File";

        if (
          !docId ||
          !storageKey ||
          !storageKey.startsWith(`${docId}.`) ||
          !Number.isFinite(fileSize) ||
          fileSize <= 0 ||
          fileSize > MAX_VAULT_FILE_SIZE_BYTES
        ) {
          return NextResponse.json(
            { error: "Invalid direct upload finalization payload." },
            { status: 400 }
          );
        }

        const newDoc: VaultDocument = {
          id: docId,
          title,
          originalFilename,
          storageKey,
          fileSize,
          mimeType,
          fileType: classifyVaultFileKind(mimeType, originalFilename),
          category,
          tags: [],
          uploadedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          pinned: false,
        };

        await saveVaultDocument(newDoc);

        await mutateAdminSecurityStore((store) =>
          appendSecurityAudit(store, {
            action: "login_success",
            actorDeviceId: ctx.currentDeviceId || null,
            targetDeviceId: null,
            deviceLabel: reqInfo.userAgent.slice(0, 48),
            ipMasked: reqInfo.ipMasked,
            outcome: "success",
            detail: `Uploaded vault file "${title}" (${(fileSize / 1024 / 1024).toFixed(2)} MB, category: ${category}).`,
          })
        );

        return NextResponse.json({ success: true, document: newDoc });
      }

      return NextResponse.json({ error: "Unknown vault action." }, { status: 400 });
    } catch (err: unknown) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to process direct upload." },
        { status: 500 }
      );
    }
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file === "string" || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: "No file provided for upload." },
        { status: 400 }
      );
    }

    if (file.size > MAX_VAULT_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 50 MB size limit." },
        { status: 400 }
      );
    }

    const rawTitle = (formData.get("title") as string | null)?.trim();
    const category = normalizeCategory(formData.get("category") as string | null);
    const rawTags = (formData.get("tags") as string | null) || "";
    const rawNotes = (formData.get("notes") as string | null)?.trim();
    const isPinned = formData.get("pinned") === "true";

    const rawFileName = "name" in file && typeof file.name === "string" ? file.name : "";

    let parsedTags: string[] = [];
    try {
      if (rawTags.startsWith("[") && rawTags.endsWith("]")) {
        parsedTags = JSON.parse(rawTags);
      } else {
        parsedTags = rawTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
      }
    } catch {
      parsedTags = [];
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Validate security boundaries & auto-detect exact MIME/extension (handles extensionless phone gallery photos too!)
    const headerCheck = validateVaultFileHeader(
      buffer,
      file.type || "application/octet-stream",
      rawFileName || "upload"
    );

    if (!headerCheck.valid) {
      return NextResponse.json(
        { error: headerCheck.error || "Unsupported file format." },
        { status: 400 }
      );
    }

    const originalFilename = buildCleanFilename(rawFileName, headerCheck.extension);
    const title =
      rawTitle || originalFilename.replace(/\.[^/.]+$/, "") || "Uploaded File";

    const docId = crypto.randomUUID();
    const storageKey = await writeVaultFile(docId, buffer, headerCheck.extension);

    const newDoc: VaultDocument = {
      id: docId,
      title,
      originalFilename,
      storageKey,
      fileSize: buffer.length,
      mimeType: headerCheck.detectedMime,
      fileType: headerCheck.fileType,
      category,
      tags: parsedTags.slice(0, 10),
      notes: rawNotes ? rawNotes.slice(0, 1000) : undefined,
      uploadedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      pinned: isPinned,
    };

    await saveVaultDocument(newDoc);

    // Audit log
    await mutateAdminSecurityStore((store) =>
      appendSecurityAudit(store, {
        action: "login_success",
        actorDeviceId: ctx.currentDeviceId || null,
        targetDeviceId: null,
        deviceLabel: reqInfo.userAgent.slice(0, 48),
        ipMasked: reqInfo.ipMasked,
        outcome: "success",
        detail: `Uploaded vault file "${title}" (${(buffer.length / 1024 / 1024).toFixed(2)} MB, category: ${category}).`,
      })
    );

    return NextResponse.json({
      success: true,
      document: newDoc,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload document to vault." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json({ error: "Document ID is required." }, { status: 400 });
    }

    const validation = vaultDocumentMetadataSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid document metadata." },
        { status: 400 }
      );
    }

    const updated = await updateVaultDocument(id, validation.data);
    if (!updated) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      document: updated,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update document metadata." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const reqInfo = extractRequestNetworkInfo(request.headers);
  const ctx = await getSessionAndDeviceContext();

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();

    if (!id) {
      return NextResponse.json({ error: "Document ID is required." }, { status: 400 });
    }

    const doc = await getVaultDocumentById(id);
    if (!doc) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    await deleteVaultFile(doc.storageKey);
    await deleteVaultDocument(id);

    // Audit log
    await mutateAdminSecurityStore((store) =>
      appendSecurityAudit(store, {
        action: "login_success",
        actorDeviceId: ctx.currentDeviceId || null,
        targetDeviceId: null,
        deviceLabel: reqInfo.userAgent.slice(0, 48),
        ipMasked: reqInfo.ipMasked,
        outcome: "success",
        detail: `Deleted vault document "${doc.title}" (ID: ${id}).`,
      })
    );

    return NextResponse.json({
      success: true,
      deletedId: id,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete vault document." },
      { status: 500 }
    );
  }
}
