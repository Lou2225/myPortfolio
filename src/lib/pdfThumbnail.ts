"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";

const PDF_WORKER_URL = "/api/pdf-worker";
const MAX_CACHED_THUMBNAILS = 24;

const urlThumbnailCache = new Map<string, Promise<string | null>>();

function trimThumbnailCache() {
  while (urlThumbnailCache.size > MAX_CACHED_THUMBNAILS) {
    const oldestKey = urlThumbnailCache.keys().next().value;
    if (oldestKey !== undefined) {
      urlThumbnailCache.delete(oldestKey);
    } else {
      break;
    }
  }
}

function isSameOriginUrl(rawUrl: string): boolean {
  if (rawUrl.startsWith("/") || rawUrl.startsWith("blob:") || rawUrl.startsWith("data:")) {
    return true;
  }
  if (typeof window === "undefined") return false;
  try {
    return new URL(rawUrl, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}

async function fetchPdfBytesForThumbnail(pdfUrl: string): Promise<Uint8Array> {
  const sameOrigin = isSameOriginUrl(pdfUrl);
  const res = await fetch(
    pdfUrl,
    sameOrigin
      ? { credentials: "same-origin" }
      : { mode: "cors", credentials: "omit" }
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch PDF preview (HTTP ${res.status})`);
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength < 5) {
    throw new Error("PDF preview response is empty or truncated");
  }
  return new Uint8Array(buf);
}

async function rasterizePdfPageOne(
  bytes: Uint8Array,
  maxWidth: number
): Promise<HTMLCanvasElement> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (pdfjs.GlobalWorkerOptions.workerSrc !== PDF_WORKER_URL) {
    pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
  }

  const loadingTask = pdfjs.getDocument({
    data: bytes,
    useSystemFonts: true,
  });

  let doc: PDFDocumentProxy | null = null;
  try {
    doc = await loadingTask.promise;
    const page = await doc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    if (baseViewport.width <= 0 || baseViewport.height <= 0) {
      throw new Error("PDF page dimensions are invalid");
    }

    const scale = Math.max(0.5, Math.min(maxWidth / baseViewport.width, 2.2));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const renderTask = page.render({
      canvas,
      viewport,
      background: "#ffffff",
    });
    await renderTask.promise;
    return canvas;
  } finally {
    if (doc) {
      await doc.cleanup().catch(() => {});
    }
    await loadingTask.destroy().catch(() => {});
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Renders Page 1 of a locally-selected PDF `File` into an upload-ready WebP (or PNG fallback)
 * thumbnail `File` plus an instant object URL for CMS preview staging.
 */
export async function renderPdfFileToThumbnail(
  file: File,
  options?: { maxWidth?: number; quality?: number }
): Promise<{ file: File; previewUrl: string }> {
  const maxWidth = options?.maxWidth ?? 960;
  const quality = options?.quality ?? 0.86;
  const buffer = await file.arrayBuffer();
  const canvas = await rasterizePdfPageOne(new Uint8Array(buffer), maxWidth);

  let blob = await canvasToBlob(canvas, "image/webp", quality);
  let ext = ".webp";
  let mime = "image/webp";

  if (!blob || blob.type !== "image/webp") {
    blob = await canvasToBlob(canvas, "image/png", 0.92);
    ext = ".png";
    mime = "image/png";
  }

  // Release canvas backing memory immediately
  canvas.width = 0;
  canvas.height = 0;

  if (!blob) {
    throw new Error("Could not encode PDF cover image.");
  }

  const baseName = file.name
    .replace(/\.pdf$/i, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "certificate";

  const thumbFile = new File([blob], `${baseName}-preview${ext}`, {
    type: mime,
  });
  const previewUrl = URL.createObjectURL(blob);

  return { file: thumbFile, previewUrl };
}

/**
 * Fetches and rasterizes Page 1 of a remote or same-origin PDF URL into a cached
 * data URL so existing uploaded PDFs render crisp visual covers automatically.
 */
export function renderPdfUrlToDataUrl(
  pdfUrl: string,
  options?: { maxWidth?: number }
): Promise<string | null> {
  const trimmed = (pdfUrl || "").trim();
  if (!trimmed || typeof document === "undefined") {
    return Promise.resolve(null);
  }

  const maxWidth = options?.maxWidth ?? 720;
  const cacheKey = `${trimmed}::${maxWidth}`;
  const existing = urlThumbnailCache.get(cacheKey);
  if (existing) return existing;

  const pending = (async (): Promise<string | null> => {
    try {
      const bytes = await fetchPdfBytesForThumbnail(trimmed);
      const canvas = await rasterizePdfPageOne(bytes, maxWidth);
      let dataUrl = "";
      try {
        dataUrl = canvas.toDataURL("image/webp", 0.85);
        if (!dataUrl.startsWith("data:image/webp")) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        }
      } catch {
        dataUrl = "";
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
      return dataUrl || null;
    } catch {
      urlThumbnailCache.delete(cacheKey);
      return null;
    }
  })();

  urlThumbnailCache.set(cacheKey, pending);
  trimThumbnailCache();
  return pending;
}
