import type { VaultDocument, VaultFileKind } from "@/types/vault";

export const VAULT_MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB
export const VAULT_DIRECT_UPLOAD_THRESHOLD = 4 * 1024 * 1024; // 4 MB

const IMAGE_EXTS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "avif",
  "heic",
  "heif",
  "bmp",
  "svg",
  "ico",
  "tif",
  "tiff",
]);

const VIDEO_EXTS = new Set([
  "mp4",
  "mov",
  "m4v",
  "webm",
  "mkv",
  "avi",
  "3gp",
  "ogv",
]);

const AUDIO_EXTS = new Set([
  "mp3",
  "wav",
  "ogg",
  "m4a",
  "flac",
  "aac",
  "opus",
]);

const TEXT_EXTS = new Set([
  "txt",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "xml",
  "yml",
  "yaml",
  "log",
  "ini",
  "cfg",
  "conf",
  "env",
  "sql",
  "html",
  "htm",
  "css",
  "js",
  "mjs",
  "cjs",
  "ts",
  "tsx",
  "jsx",
  "py",
  "java",
  "c",
  "cpp",
  "h",
  "go",
  "rs",
  "php",
  "rb",
  "rtf",
]);

const DOC_EXTS = new Set([
  "docx",
  "xlsx",
  "pptx",
  "doc",
  "xls",
  "ppt",
  "odt",
  "ods",
  "odp",
  "epub",
]);

const ARCHIVE_EXTS = new Set(["zip", "rar", "7z", "gz", "tgz", "tar"]);

export function formatVaultBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getVaultFilename(
  doc: Pick<VaultDocument, "originalFilename" | "originalFileName">
): string {
  return doc.originalFilename || doc.originalFileName || "document";
}

export function getVaultFileSize(
  doc: Pick<VaultDocument, "fileSize" | "fileSizeBytes">
): number {
  return doc.fileSize ?? doc.fileSizeBytes ?? 0;
}

export function getVaultExtension(filename: string): string {
  const clean = filename.trim().split(/[\\/]/).pop() || "";
  const idx = clean.lastIndexOf(".");
  if (idx <= 0 || idx === clean.length - 1) return "";
  return clean.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function resolveVaultFileKind(
  input: {
    fileType?: VaultFileKind;
    mimeType?: string;
    originalFilename?: string;
    originalFileName?: string;
  }
): VaultFileKind {
  const mime = (input.mimeType || "").toLowerCase();
  const ext = getVaultExtension(
    input.originalFilename || input.originalFileName || ""
  );

  if (input.fileType && input.fileType !== "other") {
    return input.fileType;
  }

  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime.startsWith("image/") || IMAGE_EXTS.has(ext)) return "image";
  if (mime.startsWith("video/") || VIDEO_EXTS.has(ext)) return "video";
  if (mime.startsWith("audio/") || AUDIO_EXTS.has(ext)) return "audio";
  if (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/xml" ||
    TEXT_EXTS.has(ext)
  ) {
    return "text";
  }
  if (
    DOC_EXTS.has(ext) ||
    mime.includes("wordprocessingml") ||
    mime.includes("spreadsheetml") ||
    mime.includes("presentationml") ||
    mime.includes("msword") ||
    mime.includes("ms-excel") ||
    mime.includes("ms-powerpoint")
  ) {
    return "document";
  }
  if (
    ARCHIVE_EXTS.has(ext) ||
    mime.includes("zip") ||
    mime.includes("rar") ||
    mime.includes("7z") ||
    mime.includes("gzip")
  ) {
    return "archive";
  }
  return "other";
}

export function isDocxDocument(
  doc: Pick<VaultDocument, "mimeType" | "originalFilename" | "originalFileName">
): boolean {
  const ext = getVaultExtension(getVaultFilename(doc));
  return (
    ext === "docx" ||
    (doc.mimeType || "").toLowerCase().includes("wordprocessingml")
  );
}

export function isZipArchive(
  doc: Pick<VaultDocument, "mimeType" | "originalFilename" | "originalFileName">
): boolean {
  const ext = getVaultExtension(getVaultFilename(doc));
  const mime = (doc.mimeType || "").toLowerCase();
  return ext === "zip" || mime === "application/zip" || mime === "application/x-zip-compressed";
}

export function isCsvOrTsv(filename: string, mimeType: string): boolean {
  const ext = getVaultExtension(filename);
  const mime = (mimeType || "").toLowerCase();
  return (
    ext === "csv" ||
    ext === "tsv" ||
    mime === "text/csv" ||
    mime === "text/tab-separated-values"
  );
}

export function isJsonFile(filename: string, mimeType: string): boolean {
  const ext = getVaultExtension(filename);
  const mime = (mimeType || "").toLowerCase();
  return ext === "json" || mime === "application/json";
}

export function isHeicOrRawImage(filename: string, mimeType: string): boolean {
  const ext = getVaultExtension(filename);
  const mime = (mimeType || "").toLowerCase();
  return (
    ext === "heic" ||
    ext === "heif" ||
    ext === "tif" ||
    ext === "tiff" ||
    mime === "image/heic" ||
    mime === "image/heif" ||
    mime === "image/tiff"
  );
}

export function getVaultFileBadge(
  doc: Pick<VaultDocument, "fileType" | "mimeType" | "originalFilename" | "originalFileName">
): string {
  const ext = getVaultExtension(getVaultFilename(doc));
  if (ext) return ext.toUpperCase().slice(0, 6);
  const kind = resolveVaultFileKind(doc);
  switch (kind) {
    case "pdf":
      return "PDF";
    case "image":
      return "IMG";
    case "video":
      return "VIDEO";
    case "audio":
      return "AUDIO";
    case "text":
      return "TXT";
    case "document":
      return "DOC";
    case "archive":
      return "ZIP";
    default:
      return "FILE";
  }
}

/**
 * Lightweight RFC-4180 CSV/TSV parser for in-app Vault spreadsheet table preview.
 */
export function parseDelimitedRows(
  text: string,
  delimiter: "," | "\t" = ",",
  maxRows = 250
): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c.trim().length > 0)) {
        rows.push(row);
        if (rows.length >= maxRows) return rows;
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.trim().length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}
