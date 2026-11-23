import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import zlib from "zlib";
import { getLocalVaultStorageDir } from "@/lib/vaultDb";
import { buildSupabaseHeaders, getStorageMode } from "@/lib/storageCore";
import type { VaultFileKind } from "@/types/vault";

export const MAX_VAULT_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB per file

const VAULT_ENCRYPTION_MAGIC = Buffer.from("LVLT1", "ascii"); // 5 bytes
const VAULT_IV_BYTES = 12;
const VAULT_TAG_BYTES = 16;

const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
  "exe",
  "dll",
  "bat",
  "cmd",
  "com",
  "scr",
  "msi",
  "vbs",
  "vbe",
  "ps1",
  "pif",
  "hta",
  "cpl",
  "sys",
]);

const TEXT_EXTENSIONS_MIME: Record<string, string> = {
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  json: "application/json",
  xml: "application/xml",
  yml: "text/yaml",
  yaml: "text/yaml",
  log: "text/plain",
  ini: "text/plain",
  cfg: "text/plain",
  conf: "text/plain",
  env: "text/plain",
  sql: "text/plain",
  html: "text/html",
  htm: "text/html",
  css: "text/css",
  js: "text/javascript",
  mjs: "text/javascript",
  cjs: "text/javascript",
  ts: "text/typescript",
  tsx: "text/typescript",
  jsx: "text/javascript",
  py: "text/x-python",
  java: "text/x-java-source",
  c: "text/x-c",
  cpp: "text/x-c++",
  h: "text/x-c",
  go: "text/x-go",
  rs: "text/x-rust",
  php: "text/x-php",
  rb: "text/x-ruby",
  rtf: "application/rtf",
};

const OFFICE_ZIP_MIME: Record<string, { mime: string; kind: VaultFileKind }> = {
  docx: {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    kind: "document",
  },
  xlsx: {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    kind: "document",
  },
  pptx: {
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    kind: "document",
  },
  odt: {
    mime: "application/vnd.oasis.opendocument.text",
    kind: "document",
  },
  ods: {
    mime: "application/vnd.oasis.opendocument.spreadsheet",
    kind: "document",
  },
  odp: {
    mime: "application/vnd.oasis.opendocument.presentation",
    kind: "document",
  },
  epub: {
    mime: "application/epub+zip",
    kind: "document",
  },
};

export interface VaultHeaderCheckResult {
  valid: boolean;
  detectedMime: string;
  extension: string;
  fileType: VaultFileKind;
  error?: string;
}

function getExtensionFromName(originalName: string): string {
  const base = path.basename(originalName || "").trim();
  const ext = path.extname(base).replace(/^\./, "").toLowerCase();
  return ext.replace(/[^a-z0-9]/g, "");
}

function isDangerousBinaryHeader(buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  // Windows PE executable (MZ)
  if (buffer[0] === 0x4d && buffer[1] === 0x5a) return true;
  // Linux ELF executable
  if (
    buffer[0] === 0x7f &&
    buffer[1] === 0x45 &&
    buffer[2] === 0x4c &&
    buffer[3] === 0x46
  ) {
    return true;
  }
  // macOS Mach-O binaries
  const u32 = buffer.readUInt32BE(0);
  if (
    u32 === 0xfeedface ||
    u32 === 0xfeedfacf ||
    u32 === 0xcefaedfe ||
    u32 === 0xcffaedfe
  ) {
    return true;
  }
  return false;
}

export function classifyVaultFileKind(
  mimeType: string,
  filename: string
): VaultFileKind {
  const mime = (mimeType || "").toLowerCase();
  const ext = getExtensionFromName(filename);

  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (
    mime.startsWith("image/") ||
    ["png", "jpg", "jpeg", "webp", "gif", "avif", "heic", "heif", "bmp", "svg", "ico", "tif", "tiff"].includes(ext)
  ) {
    return "image";
  }
  if (
    mime.startsWith("video/") ||
    ["mp4", "mov", "m4v", "webm", "mkv", "avi", "3gp", "ogv"].includes(ext)
  ) {
    return "video";
  }
  if (
    mime.startsWith("audio/") ||
    ["mp3", "wav", "ogg", "m4a", "flac", "aac", "opus"].includes(ext)
  ) {
    return "audio";
  }
  if (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/xml" ||
    ext in TEXT_EXTENSIONS_MIME
  ) {
    return "text";
  }
  if (
    ext in OFFICE_ZIP_MIME ||
    ["doc", "xls", "ppt"].includes(ext) ||
    mime.includes("wordprocessingml") ||
    mime.includes("spreadsheetml") ||
    mime.includes("presentationml")
  ) {
    return "document";
  }
  if (
    mime.includes("zip") ||
    mime.includes("rar") ||
    mime.includes("7z") ||
    mime.includes("gzip") ||
    ["zip", "rar", "7z", "gz", "tgz", "tar"].includes(ext)
  ) {
    return "archive";
  }
  return "other";
}

/**
 * Validates security boundaries (blocks executable binaries and empty payloads)
 * while accurately detecting images (including phone HEIC/HEIF/AVIF/GIF), videos,
 * audio, PDFs, Office docs, archives, text/code, and general personal files.
 */
export function validateVaultFileHeader(
  buffer: Buffer,
  reportedMime: string,
  originalName: string
): VaultHeaderCheckResult {
  if (buffer.length < 4) {
    return {
      valid: false,
      detectedMime: "",
      extension: "",
      fileType: "other",
      error: "File is too small or empty.",
    };
  }

  const ext = getExtensionFromName(originalName);
  const cleanMime = (reportedMime || "").toLowerCase().split(";")[0].trim();

  if (ext && BLOCKED_EXECUTABLE_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      detectedMime: "",
      extension: "",
      fileType: "other",
      error: `Executable file type (.${ext}) is blocked for security.`,
    };
  }

  if (isDangerousBinaryHeader(buffer)) {
    return {
      valid: false,
      detectedMime: "",
      extension: "",
      fileType: "other",
      error: "Executable binaries are blocked for security.",
    };
  }

  // 1. PDF — %PDF
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return {
      valid: true,
      detectedMime: "application/pdf",
      extension: "pdf",
      fileType: "pdf",
    };
  }

  // 2. PNG
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return {
      valid: true,
      detectedMime: "image/png",
      extension: "png",
      fileType: "image",
    };
  }

  // 3. JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return {
      valid: true,
      detectedMime: "image/jpeg",
      extension: "jpg",
      fileType: "image",
    };
  }

  // 4. GIF (GIF87a / GIF89a)
  if (
    buffer.length >= 6 &&
    (buffer.toString("ascii", 0, 6) === "GIF87a" ||
      buffer.toString("ascii", 0, 6) === "GIF89a")
  ) {
    return {
      valid: true,
      detectedMime: "image/gif",
      extension: "gif",
      fileType: "image",
    };
  }

  // 5. RIFF containers: WEBP, WAV, AVI
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF") {
    const fourcc = buffer.toString("ascii", 8, 12);
    if (fourcc === "WEBP") {
      return {
        valid: true,
        detectedMime: "image/webp",
        extension: "webp",
        fileType: "image",
      };
    }
    if (fourcc === "WAVE") {
      return {
        valid: true,
        detectedMime: "audio/wav",
        extension: "wav",
        fileType: "audio",
      };
    }
    if (fourcc === "AVI ") {
      return {
        valid: true,
        detectedMime: "video/x-msvideo",
        extension: "avi",
        fileType: "video",
      };
    }
  }

  // 6. BMP / ICO / TIFF
  if (buffer[0] === 0x42 && buffer[1] === 0x4d && (ext === "bmp" || cleanMime === "image/bmp")) {
    return {
      valid: true,
      detectedMime: "image/bmp",
      extension: "bmp",
      fileType: "image",
    };
  }
  if (
    buffer[0] === 0x00 &&
    buffer[1] === 0x00 &&
    buffer[2] === 0x01 &&
    buffer[3] === 0x00 &&
    (ext === "ico" || cleanMime.includes("icon"))
  ) {
    return {
      valid: true,
      detectedMime: "image/x-icon",
      extension: "ico",
      fileType: "image",
    };
  }
  if (
    (buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2a && buffer[3] === 0x00) ||
    (buffer[0] === 0x4d && buffer[1] === 0x4d && buffer[2] === 0x00 && buffer[3] === 0x2a)
  ) {
    return {
      valid: true,
      detectedMime: "image/tiff",
      extension: "tiff",
      fileType: "image",
    };
  }

  // 7. ISO Base Media (ftyp): AVIF, HEIC/HEIF (iPhone/Samsung), MP4, MOV, M4V, M4A, 3GP
  if (buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp") {
    const brand = buffer.toString("ascii", 8, 12).toLowerCase();
    const compatHeader = buffer
      .toString("ascii", 8, Math.min(32, buffer.length))
      .toLowerCase();

    if (brand === "avif" || brand === "avis" || compatHeader.includes("avif")) {
      return {
        valid: true,
        detectedMime: "image/avif",
        extension: "avif",
        fileType: "image",
      };
    }
    if (
      brand === "heic" ||
      brand === "heix" ||
      brand === "hevc" ||
      brand === "hevx" ||
      brand === "mif1" ||
      brand === "msf1" ||
      ext === "heic" ||
      ext === "heif"
    ) {
      return {
        valid: true,
        detectedMime: ext === "heif" ? "image/heif" : "image/heic",
        extension: ext === "heif" ? "heif" : "heic",
        fileType: "image",
      };
    }
    if (brand.startsWith("m4a") || ext === "m4a" || cleanMime === "audio/mp4") {
      return {
        valid: true,
        detectedMime: "audio/mp4",
        extension: "m4a",
        fileType: "audio",
      };
    }
    if (brand.startsWith("qt") || ext === "mov") {
      return {
        valid: true,
        detectedMime: "video/quicktime",
        extension: "mov",
        fileType: "video",
      };
    }
    if (brand.startsWith("3gp") || ext === "3gp") {
      return {
        valid: true,
        detectedMime: "video/3gpp",
        extension: "3gp",
        fileType: "video",
      };
    }
    return {
      valid: true,
      detectedMime: "video/mp4",
      extension: ext === "m4v" ? "m4v" : "mp4",
      fileType: "video",
    };
  }

  // 8. WebM / Matroska (EBML 1A 45 DF A3)
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    const isMkv = ext === "mkv" || cleanMime.includes("matroska");
    return {
      valid: true,
      detectedMime: isMkv ? "video/x-matroska" : "video/webm",
      extension: isMkv ? "mkv" : "webm",
      fileType: "video",
    };
  }

  // 9. Audio: MP3 (ID3 or MPEG frame sync), FLAC, OGG
  if (
    buffer.toString("ascii", 0, 3) === "ID3" ||
    (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0 && (ext === "mp3" || cleanMime === "audio/mpeg"))
  ) {
    return {
      valid: true,
      detectedMime: "audio/mpeg",
      extension: "mp3",
      fileType: "audio",
    };
  }
  if (buffer.toString("ascii", 0, 4) === "fLaC") {
    return {
      valid: true,
      detectedMime: "audio/flac",
      extension: "flac",
      fileType: "audio",
    };
  }
  if (buffer.toString("ascii", 0, 4) === "OggS") {
    const isVideo = ext === "ogv" || cleanMime.startsWith("video/");
    return {
      valid: true,
      detectedMime: isVideo ? "video/ogg" : "audio/ogg",
      extension: isVideo ? "ogv" : "ogg",
      fileType: isVideo ? "video" : "audio",
    };
  }

  // 10. ZIP & OpenXML Office containers (DOCX, XLSX, PPTX, ODT, ODS, ODP, EPUB)
  if (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
  ) {
    if (ext && ext in OFFICE_ZIP_MIME) {
      return {
        valid: true,
        detectedMime: OFFICE_ZIP_MIME[ext].mime,
        extension: ext,
        fileType: OFFICE_ZIP_MIME[ext].kind,
      };
    }
    if (cleanMime.includes("wordprocessingml")) {
      return {
        valid: true,
        detectedMime: OFFICE_ZIP_MIME.docx.mime,
        extension: "docx",
        fileType: "document",
      };
    }
    if (cleanMime.includes("spreadsheetml")) {
      return {
        valid: true,
        detectedMime: OFFICE_ZIP_MIME.xlsx.mime,
        extension: "xlsx",
        fileType: "document",
      };
    }
    if (cleanMime.includes("presentationml")) {
      return {
        valid: true,
        detectedMime: OFFICE_ZIP_MIME.pptx.mime,
        extension: "pptx",
        fileType: "document",
      };
    }
    return {
      valid: true,
      detectedMime: "application/zip",
      extension: "zip",
      fileType: "archive",
    };
  }

  // 11. Legacy Microsoft Office OLE (DOC / XLS / PPT)
  if (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  ) {
    const mime =
      ext === "xls"
        ? "application/vnd.ms-excel"
        : ext === "ppt"
          ? "application/vnd.ms-powerpoint"
          : "application/msword";
    return {
      valid: true,
      detectedMime: mime,
      extension: ext || "doc",
      fileType: "document",
    };
  }

  // 12. Archives: RAR, 7z, GZIP
  if (buffer.toString("ascii", 0, 4) === "Rar!") {
    return {
      valid: true,
      detectedMime: "application/vnd.rar",
      extension: "rar",
      fileType: "archive",
    };
  }
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x37 &&
    buffer[1] === 0x7a &&
    buffer[2] === 0xbc &&
    buffer[3] === 0xaf &&
    buffer[4] === 0x27 &&
    buffer[5] === 0x1c
  ) {
    return {
      valid: true,
      detectedMime: "application/x-7z-compressed",
      extension: "7z",
      fileType: "archive",
    };
  }
  if (buffer[0] === 0x1f && buffer[1] === 0x8b) {
    return {
      valid: true,
      detectedMime: "application/gzip",
      extension: ext === "tgz" ? "tgz" : "gz",
      fileType: "archive",
    };
  }

  // 13. SVG Image
  const sampleText = buffer
    .subarray(0, Math.min(1024, buffer.length))
    .toString("utf8");
  if (
    (ext === "svg" || cleanMime === "image/svg+xml") &&
    sampleText.includes("<svg")
  ) {
    return {
      valid: true,
      detectedMime: "image/svg+xml",
      extension: "svg",
      fileType: "image",
    };
  }

  // 14. Plain text / Markdown / Code / CSV / JSON / XML / RTF
  const sampleBytes = buffer.subarray(0, Math.min(1024, buffer.length));
  const hasNullByte = sampleBytes.includes(0x00);
  if (
    !hasNullByte &&
    (cleanMime.startsWith("text/") ||
      cleanMime === "application/json" ||
      cleanMime === "application/xml" ||
      (ext && ext in TEXT_EXTENSIONS_MIME))
  ) {
    const resolvedExt = ext || "txt";
    const resolvedMime =
      TEXT_EXTENSIONS_MIME[resolvedExt] ||
      (cleanMime.startsWith("text/") ? cleanMime : "text/plain");
    return {
      valid: true,
      detectedMime: resolvedMime,
      extension: resolvedExt,
      fileType: "text",
    };
  }

  // 15. General Safe Personal File Fallback (Google Drive behavior — accepts any non-executable file!)
  const safeExt = ext || (cleanMime.startsWith("image/") ? "img" : "bin");
  const safeMime =
    cleanMime && cleanMime !== "application/octet-stream"
      ? cleanMime
      : !hasNullByte
        ? "text/plain"
        : "application/octet-stream";

  return {
    valid: true,
    detectedMime: safeMime,
    extension: safeExt,
    fileType: classifyVaultFileKind(safeMime, `${originalName || "file"}.${safeExt}`),
  };
}

function deriveVaultEncryptionKey(): Buffer {
  const seed =
    process.env.VAULT_ENCRYPTION_KEY?.trim() ||
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "lou-personal-vault-local-aes256gcm-v1";
  return crypto.createHash("sha256").update(seed).digest();
}

function encryptVaultPayload(plaintext: Buffer): Buffer {
  const key = deriveVaultEncryptionKey();
  const iv = crypto.randomBytes(VAULT_IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([VAULT_ENCRYPTION_MAGIC, iv, authTag, encrypted]);
}

function decryptVaultPayloadIfNeeded(raw: Buffer): Buffer {
  const headerLen = VAULT_ENCRYPTION_MAGIC.length + VAULT_IV_BYTES + VAULT_TAG_BYTES;
  if (
    raw.length < headerLen ||
    !raw.subarray(0, VAULT_ENCRYPTION_MAGIC.length).equals(VAULT_ENCRYPTION_MAGIC)
  ) {
    // Backward-compatible with legacy unencrypted or direct-uploaded objects
    return raw;
  }

  const key = deriveVaultEncryptionKey();
  const ivStart = VAULT_ENCRYPTION_MAGIC.length;
  const tagStart = ivStart + VAULT_IV_BYTES;
  const cipherStart = tagStart + VAULT_TAG_BYTES;

  const iv = raw.subarray(ivStart, tagStart);
  const authTag = raw.subarray(tagStart, cipherStart);
  const ciphertext = raw.subarray(cipherStart);

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function getSupabaseVaultBucket(): string {
  return (
    process.env.SUPABASE_VAULT_BUCKET ||
    process.env.SUPABASE_STORAGE_BUCKET ||
    "myPortfolio"
  ).trim();
}

/**
 * Generates a one-time Supabase signed upload URL for large files (> 4 MB) on Vercel
 * so phone videos and high-res photos bypass Vercel's 4.5 MB serverless payload limit.
 */
export async function createDirectSupabaseVaultUpload(
  docId: string,
  extension: string
): Promise<{
  signedUrl: string;
  storageKey: string;
} | null> {
  if (getStorageMode() !== "supabase") return null;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseKey) return null;

  const safeExt = extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
  const storageKey = `${docId}.${safeExt}`;
  const bucket = getSupabaseVaultBucket();
  const encodedBucket = encodeURIComponent(bucket);
  const encodedPath = `vault/${encodeURIComponent(storageKey)}`;

  const res = await fetch(
    `${supabaseUrl}/storage/v1/object/upload/sign/${encodedBucket}/${encodedPath}`,
    {
      method: "POST",
      headers: buildSupabaseHeaders(supabaseKey, {
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!res.ok) {
    return null;
  }

  const data = (await res.json().catch(() => null)) as { url?: string } | null;
  if (!data?.url) return null;

  const signedUrl = data.url.startsWith("http")
    ? data.url
    : `${supabaseUrl}/storage/v1${data.url.startsWith("/") ? "" : "/"}${data.url}`;

  return { signedUrl, storageKey };
}

/**
 * Generates a short-lived (60s) Supabase signed download URL for large (> 4 MB)
 * direct-uploaded files so streaming videos, photos, and downloads bypass Vercel's
 * 4.5 MB serverless response body cap while remaining behind admin auth.
 */
export async function createSignedSupabaseVaultReadUrl(
  storageKey: string,
  downloadFilename?: string
): Promise<string | null> {
  if (getStorageMode() !== "supabase") return null;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseKey) return null;

  const sanitized = path.basename(storageKey);
  const bucket = getSupabaseVaultBucket();
  const encodedBucket = encodeURIComponent(bucket);
  const encodedPath = `vault/${encodeURIComponent(sanitized)}`;

  const res = await fetch(
    `${supabaseUrl}/storage/v1/object/sign/${encodedBucket}/${encodedPath}`,
    {
      method: "POST",
      headers: buildSupabaseHeaders(supabaseKey, {
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({ expiresIn: 60 }),
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!res.ok) {
    return null;
  }

  const data = (await res.json().catch(() => null)) as { signedURL?: string } | null;
  if (!data?.signedURL) return null;

  const baseUrl = data.signedURL.startsWith("http")
    ? data.signedURL
    : `${supabaseUrl}/storage/v1${data.signedURL.startsWith("/") ? "" : "/"}${data.signedURL}`;

  if (downloadFilename) {
    const sep = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl}${sep}download=${encodeURIComponent(downloadFilename)}`;
  }

  return baseUrl;
}

/**
 * Encrypts and stores a vault file in Supabase Storage (cloud) or local private disk.
 */
export async function writeVaultFile(
  docId: string,
  buffer: Buffer,
  extension: string
): Promise<string> {
  const safeExt = extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
  const storageKey = `${docId}.${safeExt}`;
  const encryptedPayload = encryptVaultPayload(buffer);

  if (getStorageMode() === "supabase") {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (supabaseUrl && supabaseKey) {
      const bucket = getSupabaseVaultBucket();
      const encodedBucket = encodeURIComponent(bucket);
      const encodedPath = `vault/${encodeURIComponent(storageKey)}`;
      const uploadRes = await fetch(
        `${supabaseUrl}/storage/v1/object/${encodedBucket}/${encodedPath}`,
        {
          method: "POST",
          headers: buildSupabaseHeaders(supabaseKey, {
            "Content-Type": "application/octet-stream",
            "x-upsert": "true",
          }),
          body: new Uint8Array(encryptedPayload),
          signal: AbortSignal.timeout(30000),
        }
      );

      if (!uploadRes.ok) {
        const detail = (await uploadRes.text().catch(() => "")).slice(0, 180);
        throw new Error(
          `Supabase Vault upload failed (HTTP ${uploadRes.status}${detail ? `: ${detail}` : ""}).`
        );
      }
      return storageKey;
    }
  }

  const dir = getLocalVaultStorageDir();
  await fs.mkdir(dir, { recursive: true });

  const targetPath = path.join(dir, storageKey);
  const tempPath = `${targetPath}.${Date.now()}.${crypto.randomBytes(4).toString("hex")}.tmp`;

  await fs.writeFile(tempPath, encryptedPayload);
  await fs.rename(tempPath, targetPath);

  return storageKey;
}

/**
 * Reads and decrypts a vault file from Supabase Storage or local private disk.
 */
export async function readVaultFile(storageKey: string): Promise<Buffer | null> {
  const sanitized = path.basename(storageKey);

  if (getStorageMode() === "supabase") {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (supabaseUrl && supabaseKey) {
      const bucket = getSupabaseVaultBucket();
      const encodedBucket = encodeURIComponent(bucket);
      const encodedPath = `vault/${encodeURIComponent(sanitized)}`;

      const res = await fetch(
        `${supabaseUrl}/storage/v1/object/authenticated/${encodedBucket}/${encodedPath}`,
        {
          headers: buildSupabaseHeaders(supabaseKey),
          cache: "no-store",
          signal: AbortSignal.timeout(25000),
        }
      );

      if (res.status === 404 || res.status === 400) {
        return null;
      }
      if (!res.ok) {
        throw new Error(`Supabase Vault download failed (HTTP ${res.status}).`);
      }

      const raw = Buffer.from(await res.arrayBuffer());
      return decryptVaultPayloadIfNeeded(raw);
    }
  }

  const targetPath = path.join(getLocalVaultStorageDir(), sanitized);
  try {
    const raw = await fs.readFile(targetPath);
    return decryptVaultPayloadIfNeeded(raw);
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code: string }).code === "ENOENT"
    ) {
      return null;
    }
    throw err;
  }
}

/**
 * Deletes a vault file from Supabase Storage or local private disk.
 */
export async function deleteVaultFile(storageKey: string): Promise<boolean> {
  const sanitized = path.basename(storageKey);

  if (getStorageMode() === "supabase") {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (supabaseUrl && supabaseKey) {
      const bucket = getSupabaseVaultBucket();
      const encodedBucket = encodeURIComponent(bucket);
      const res = await fetch(
        `${supabaseUrl}/storage/v1/object/${encodedBucket}`,
        {
          method: "DELETE",
          headers: buildSupabaseHeaders(supabaseKey, {
            "Content-Type": "application/json",
          }),
          body: JSON.stringify({ prefixes: [`vault/${sanitized}`] }),
          signal: AbortSignal.timeout(10000),
        }
      );
      return res.ok;
    }
  }

  const targetPath = path.join(getLocalVaultStorageDir(), sanitized);
  try {
    await fs.unlink(targetPath);
    return true;
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code: string }).code === "ENOENT"
    ) {
      return false;
    }
    throw err;
  }
}

export interface ExtractedZipPreview {
  kind: "docx-text" | "zip-entries";
  text?: string;
  entries?: { name: string; size: number; isDir: boolean }[];
}

/**
 * Zero-dependency ZIP / DOCX preview inspector with strict output caps (zip-bomb safe).
 * - For `.docx`: extracts readable text paragraphs from `word/document.xml`.
 * - For `.zip`: reads Central Directory entries to display what's inside the archive.
 */
export function extractZipOrDocxPreview(
  buffer: Buffer,
  filename: string
): ExtractedZipPreview | null {
  if (buffer.length < 22) return null;

  // Locate End of Central Directory record (EOCD signature 0x06054b50)
  const searchStart = Math.max(0, buffer.length - 65557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= searchStart; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  const isDocx = filename.toLowerCase().endsWith(".docx");

  const entries: {
    name: string;
    size: number;
    compressedSize: number;
    method: number;
    localHeaderOffset: number;
    isDir: boolean;
  }[] = [];

  let cursor = cdOffset;
  const maxEntries = Math.min(totalEntries, 300);
  for (let i = 0; i < maxEntries && cursor + 46 <= buffer.length; i++) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    if (cursor + 46 + nameLen > buffer.length) break;
    const name = buffer.toString("utf8", cursor + 46, cursor + 46 + nameLen);
    entries.push({
      name,
      size: uncompressedSize,
      compressedSize,
      method,
      localHeaderOffset,
      isDir: name.endsWith("/"),
    });
    cursor += 46 + nameLen + extraLen + commentLen;
  }

  if (isDocx) {
    const docXml = entries.find((e) => e.name === "word/document.xml");
    if (docXml && docXml.size <= 3 * 1024 * 1024) {
      const lh = docXml.localHeaderOffset;
      if (lh + 30 <= buffer.length && buffer.readUInt32LE(lh) === 0x04034b50) {
        const lhNameLen = buffer.readUInt16LE(lh + 26);
        const lhExtraLen = buffer.readUInt16LE(lh + 28);
        const dataStart = lh + 30 + lhNameLen + lhExtraLen;
        const dataEnd = Math.min(buffer.length, dataStart + docXml.compressedSize);
        if (dataStart <= dataEnd) {
          try {
            const rawSlice = buffer.subarray(dataStart, dataEnd);
            const xmlBuf =
              docXml.method === 0
                ? rawSlice
                : docXml.method === 8
                  ? zlib.inflateRawSync(rawSlice, { maxOutputLength: 3 * 1024 * 1024 })
                  : null;
            if (xmlBuf) {
              const xml = xmlBuf.toString("utf8");
              const text = xml
                .replace(/<w:tab[^>]*\/>/g, "\t")
                .replace(/<w:br[^>]*\/>/g, "\n")
                .replace(/<\/w:p>/g, "\n\n")
                .replace(/<\/w:tr>/g, "\n")
                .replace(/<\/w:tc>/g, "  |  ")
                .replace(/<[^>]+>/g, "")
                .replace(/&amp;/g, "&")
                .replace(/&lt;/g, "<")
                .replace(/&gt;/g, ">")
                .replace(/&quot;/g, '"')
                .replace(/&apos;/g, "'")
                .replace(/\n{3,}/g, "\n\n")
                .trim();
              return { kind: "docx-text", text };
            }
          } catch {
            // Fall through to archive listing if XML extraction fails
          }
        }
      }
    }
  }

  return {
    kind: "zip-entries",
    entries: entries.map(({ name, size, isDir }) => ({ name, size, isDir })),
  };
}
