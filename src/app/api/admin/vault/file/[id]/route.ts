import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getVaultDocumentById } from "@/lib/vaultDb";
import {
  createSignedSupabaseVaultReadUrl,
  extractZipOrDocxPreview,
  readVaultFile,
} from "@/lib/vaultStorage";
import { getStorageMode } from "@/lib/storageCore";

export const dynamic = "force-dynamic";

const DIRECT_SUPABASE_REDIRECT_THRESHOLD = 4 * 1024 * 1024; // 4 MB (Vercel 4.5 MB response cap)
const MAX_OPEN_RANGE_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB per open-ended Range chunk

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "Missing document ID." }, { status: 400 });
  }

  const doc = await getVaultDocumentById(id);
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const previewMode = searchParams.get("preview");
  const downloadParam = searchParams.get("download");
  const isDownload = downloadParam === "1" || downloadParam === "true";

  // Large direct-uploaded objects (> 4 MB) in Supabase mode redirect to a short-lived 60s
  // signed URL so videos/high-res media stream with native Range support past Vercel's 4.5 MB cap.
  const declaredSize = doc.fileSize ?? doc.fileSizeBytes ?? 0;
  if (
    previewMode !== "extract" &&
    getStorageMode() === "supabase" &&
    declaredSize > DIRECT_SUPABASE_REDIRECT_THRESHOLD
  ) {
    const signedReadUrl = await createSignedSupabaseVaultReadUrl(
      doc.storageKey,
      isDownload ? doc.originalFilename : undefined
    );
    if (signedReadUrl) {
      return NextResponse.redirect(signedReadUrl, {
        status: 302,
        headers: {
          "Cache-Control": "private, no-store, max-age=0, must-revalidate",
        },
      });
    }
  }

  const buffer = await readVaultFile(doc.storageKey);
  if (!buffer) {
    return NextResponse.json(
      { error: "Document storage object not found on server." },
      { status: 404 }
    );
  }

  // Server-side safe preview extraction for DOCX paragraphs and ZIP contents
  if (previewMode === "extract") {
    const extracted = extractZipOrDocxPreview(buffer, doc.originalFilename);
    if (!extracted) {
      return NextResponse.json(
        { error: "Inline content preview is not available for this binary format." },
        { status: 422 }
      );
    }
    return NextResponse.json(extracted, {
      headers: {
        "Cache-Control": "private, no-store, max-age=0, must-revalidate",
      },
    });
  }

  const rangeHeader = request.headers.get("range");

  const safeFilename = doc.originalFilename.replace(/["\r\n]/g, "_");
  const dispositionType = isDownload ? "attachment" : "inline";
  const disposition = `${dispositionType}; filename="${safeFilename}"; filename*=UTF-8''${encodeURIComponent(safeFilename)}`;

  const mime = (doc.mimeType || "application/octet-stream").toLowerCase();
  const isScriptableInline =
    mime === "image/svg+xml" || mime === "text/html" || mime === "application/xhtml+xml";

  const commonHeaders: Record<string, string> = {
    "Content-Type": isScriptableInline && !isDownload
      ? mime === "image/svg+xml"
        ? "image/svg+xml"
        : "text/plain; charset=utf-8"
      : doc.mimeType || "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Content-Disposition": disposition,
    "Cache-Control": "private, no-store, max-age=0, must-revalidate",
    "X-Content-Type-Options": "nosniff",
    ...(isScriptableInline && !isDownload
      ? { "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'" }
      : {}),
  };

  const totalLength = buffer.length;

  if (rangeHeader && rangeHeader.startsWith("bytes=")) {
    const rangeSpec = rangeHeader.slice(6).trim();
    const [startStr, endStr] = rangeSpec.split("-");
    let start = parseInt(startStr || "0", 10);
    let end = endStr
      ? parseInt(endStr, 10)
      : Math.min(totalLength - 1, start + MAX_OPEN_RANGE_CHUNK_BYTES - 1);

    if (isNaN(start) || start < 0) start = 0;
    if (isNaN(end) || end >= totalLength) end = totalLength - 1;

    if (start > end) {
      return new NextResponse(null, {
        status: 416,
        headers: {
          "Content-Range": `bytes */${totalLength}`,
        },
      });
    }

    const chunk = buffer.subarray(start, end + 1);
    return new NextResponse(new Uint8Array(chunk), {
      status: 206,
      headers: {
        ...commonHeaders,
        "Content-Range": `bytes ${start}-${end}/${totalLength}`,
        "Content-Length": String(chunk.length),
      },
    });
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      ...commonHeaders,
      "Content-Length": String(totalLength),
    },
  });
}
