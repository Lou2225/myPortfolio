"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import type { VaultDocument } from "@/types/vault";
import { ModalShell } from "@/components/ui/ModalShell";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { StatusPill } from "@/components/ui/StatusPill";
import { PdfDocumentCanvas } from "@/components/common/PdfDocumentCanvas";
import {
  formatVaultBytes,
  getVaultExtension,
  getVaultFileBadge,
  getVaultFilename,
  getVaultFileSize,
  isCsvOrTsv,
  isDocxDocument,
  isHeicOrRawImage,
  isJsonFile,
  isZipArchive,
  parseDelimitedRows,
  resolveVaultFileKind,
} from "@/lib/vaultFileUtils";
import {
  getCategoryVariant,
  getVaultFileKindIcon,
} from "@/components/admin/vault/VaultDocumentCard";
import {
  Check,
  Code2,
  Copy,
  Download,
  File,
  FileArchive,
  FileText,
  Film,
  Folder,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Music,
  Table as TableIcon,
  WrapText,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface VaultViewerModalProps {
  document: VaultDocument | null;
  open: boolean;
  onClose: () => void;
}

const MIN_ZOOM = 60;
const MAX_ZOOM = 200;
const ZOOM_STEP = 20;
const MAX_TEXT_PREVIEW_CHARS = 512 * 1024;

interface ExtractedPreviewPayload {
  kind: "docx-text" | "zip-entries";
  text?: string;
  entries?: { name: string; size: number; isDir: boolean }[];
}

function VaultImagePreview({
  src,
  downloadUrl,
  title,
  filename,
  mimeType,
  zoomPercent,
}: {
  src: string;
  downloadUrl: string;
  title: string;
  filename: string;
  mimeType: string;
  zoomPercent: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const heic = isHeicOrRawImage(filename, mimeType);

  if (imgFailed) {
    return (
      <div className="max-w-md w-full p-6 sm:p-8 text-center bg-(--bg-surface) rounded-(--radius-card) border border-(--border-subtle) shadow-xl space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-brand/10 border border-brand/25 mx-auto flex items-center justify-center text-(--text-accent)">
          <ImageIcon className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h4 className="text-base font-semibold text-(--text-primary)">
            {heic ? "HEIC / High-Efficiency Photo" : "Image Preview Unavailable"}
          </h4>
          <p className="text-xs text-(--text-muted) leading-relaxed">
            {heic
              ? "This photo is safely stored in your Vault, but your current browser cannot decode HEIC/HEIF natively. Download it to view in your device Photos app."
              : "This browser could not decode the image inline. Download the original file below."}
          </p>
        </div>
        <a
          href={downloadUrl}
          download={filename}
          className="inline-flex items-center justify-center w-full gap-2 text-xs h-10 px-4 font-semibold rounded-(--radius-control) bg-brand text-brand-contrast hover:brightness-110 transition-all"
        >
          <Download className="w-4 h-4" />
          <span>Download Original Photo</span>
        </a>
      </div>
    );
  }

  return (
    <ScrollArea
      orientation="both"
      fadeEdges={false}
      scrollbarVariant="accent"
      className="w-full h-full"
      viewportClassName="flex items-center justify-center pr-0"
    >
      <div
        className="relative rounded-lg overflow-hidden border border-(--border-subtle) shadow-2xl bg-black/20 transition-transform duration-150 origin-center"
        style={
          zoomPercent !== 100
            ? { transform: `scale(${zoomPercent / 100})` }
            : undefined
        }
      >
        <Image
          src={src}
          alt={title}
          width={1800}
          height={1400}
          onError={() => setImgFailed(true)}
          className="object-contain max-h-[72dvh] max-w-[90vw] sm:max-w-4xl w-auto h-auto block"
          unoptimized
        />
      </div>
    </ScrollArea>
  );
}

function VaultVideoPreview({
  src,
  downloadUrl,
  filename,
  fileSize,
}: {
  src: string;
  downloadUrl: string;
  filename: string;
  fileSize: number;
}) {
  const [videoFailed, setVideoFailed] = useState(false);

  if (videoFailed) {
    return (
      <div className="max-w-md w-full p-6 sm:p-8 text-center bg-(--bg-surface) rounded-(--radius-card) border border-(--border-subtle) shadow-xl space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-brand/10 border border-brand/25 mx-auto flex items-center justify-center text-(--text-accent)">
          <Film className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h4 className="text-base font-semibold text-(--text-primary)">
            Codec Not Supported Inline
          </h4>
          <p className="text-xs text-(--text-muted) font-mono">
            {filename} ({formatVaultBytes(fileSize)})
          </p>
          <p className="text-xs text-(--text-muted)">
            Your browser cannot play this video codec inline. Download it to play in your native video player.
          </p>
        </div>
        <a
          href={downloadUrl}
          download={filename}
          className="inline-flex items-center justify-center w-full gap-2 text-xs h-10 px-4 font-semibold rounded-(--radius-control) bg-brand text-brand-contrast hover:brightness-110 transition-all"
        >
          <Download className="w-4 h-4" />
          <span>Download Video</span>
        </a>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex items-center justify-center">
      <video
        src={src}
        controls
        playsInline
        preload="metadata"
        onError={() => setVideoFailed(true)}
        className="max-w-full max-h-[74dvh] rounded-lg border border-(--border-subtle) shadow-2xl bg-black"
      />
    </div>
  );
}

function VaultTextPreview({
  src,
  filename,
  mimeType,
  downloadUrl,
}: {
  src: string;
  filename: string;
  mimeType: string;
  downloadUrl: string;
}) {
  const [rawText, setRawText] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wordWrap, setWordWrap] = useState(true);
  const [copied, setCopied] = useState(false);

  const isCsv = isCsvOrTsv(filename, mimeType);
  const isJson = isJsonFile(filename, mimeType);
  const [csvMode, setCsvMode] = useState<"table" | "raw">(isCsv ? "table" : "raw");
  const [prettyJson, setPrettyJson] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch(src, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const content = await res.text();
        if (content.length > MAX_TEXT_PREVIEW_CHARS) {
          setRawText(content.slice(0, MAX_TEXT_PREVIEW_CHARS));
          setTruncated(true);
        } else {
          setRawText(content);
          setTruncated(false);
        }
      })
      .catch((err) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setError("Could not load file contents for inline preview.");
      });

    return () => controller.abort();
  }, [src]);

  const displayText = useMemo(() => {
    if (rawText === null) return "";
    if (isJson && prettyJson) {
      try {
        return JSON.stringify(JSON.parse(rawText), null, 2);
      } catch {
        return rawText;
      }
    }
    return rawText;
  }, [rawText, isJson, prettyJson]);

  const lines = useMemo(
    () => (rawText === null ? [] : displayText.replace(/\r\n/g, "\n").split("\n")),
    [rawText, displayText]
  );

  const csvRows = useMemo(() => {
    if (!isCsv || csvMode !== "table" || rawText === null) return [];
    const ext = getVaultExtension(filename);
    const delimiter = ext === "tsv" || mimeType.includes("tab") ? "\t" : ",";
    return parseDelimitedRows(rawText, delimiter, 250);
  }, [isCsv, csvMode, rawText, filename, mimeType]);

  const handleCopy = async () => {
    if (!displayText) return;
    try {
      await navigator.clipboard.writeText(displayText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (error) {
    return (
      <div className="max-w-md w-full p-6 text-center bg-(--bg-surface) rounded-(--radius-card) border border-(--border-subtle) space-y-3">
        <p className="text-xs font-mono text-rose-400">{error}</p>
        <a
          href={downloadUrl}
          download={filename}
          className="inline-flex items-center justify-center gap-2 text-xs h-9 px-4 font-semibold rounded-(--radius-control) bg-brand text-brand-contrast"
        >
          <Download className="w-3.5 h-3.5" />
          Download File
        </a>
      </div>
    );
  }

  if (rawText === null) {
    return (
      <div className="flex flex-col items-center justify-center gap-2.5 text-(--text-muted)">
        <Loader2 className="w-6 h-6 animate-spin text-(--text-accent)" />
        <span className="text-xs font-mono">Decrypting text preview...</span>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) overflow-hidden shadow-lg">
      {/* Sub-toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-(--border-subtle) bg-(--bg-surface-2) text-[11px] font-mono shrink-0">
        <div className="flex items-center gap-2 text-(--text-muted)">
          <span className="text-(--text-primary) font-semibold uppercase">
            {getVaultExtension(filename) || "TXT"}
          </span>
          <span>·</span>
          <span className="tabular-nums">
            {lines.length.toLocaleString()} {lines.length === 1 ? "line" : "lines"}
          </span>
          {truncated && (
            <span className="text-amber-400">(First 512 KB shown)</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isCsv && (
            <button
              type="button"
              onClick={() => setCsvMode((m) => (m === "table" ? "raw" : "table"))}
              className="h-7 px-2 rounded-(--radius-control) border border-(--border-subtle) bg-(--bg-surface) hover:border-brand/50 text-(--text-primary) inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {csvMode === "table" ? (
                <>
                  <Code2 className="w-3 h-3 text-(--text-accent)" />
                  <span>Raw</span>
                </>
              ) : (
                <>
                  <TableIcon className="w-3 h-3 text-(--text-accent)" />
                  <span>Table</span>
                </>
              )}
            </button>
          )}

          {isJson && (
            <button
              type="button"
              onClick={() => setPrettyJson((p) => !p)}
              className="h-7 px-2 rounded-(--radius-control) border border-(--border-subtle) bg-(--bg-surface) hover:border-brand/50 text-(--text-primary) inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Code2 className="w-3 h-3 text-(--text-accent)" />
              <span>{prettyJson ? "Raw" : "Pretty"}</span>
            </button>
          )}

          {!(isCsv && csvMode === "table") && (
            <button
              type="button"
              onClick={() => setWordWrap((w) => !w)}
              className={cn(
                "h-7 px-2 rounded-(--radius-control) border inline-flex items-center gap-1.5 cursor-pointer transition-colors",
                wordWrap
                  ? "border-brand/50 bg-(--bg-badge-highlight) text-(--text-accent)"
                  : "border-(--border-subtle) bg-(--bg-surface) text-(--text-muted) hover:text-(--text-primary)"
              )}
              aria-pressed={wordWrap}
            >
              <WrapText className="w-3 h-3" />
              <span className="hidden min-[400px]:inline">Wrap</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="h-7 px-2 rounded-(--radius-control) border border-(--border-subtle) bg-(--bg-surface) hover:border-brand/50 text-(--text-primary) inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3 text-(--text-muted)" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Content Stage */}
      <ScrollArea
        orientation="both"
        fadeEdges={false}
        scrollbarVariant="accent"
        className="flex-1 min-h-0 bg-(--bg-canvas)/60"
        viewportClassName="overscroll-contain pr-0"
      >
        {isCsv && csvMode === "table" && csvRows.length > 0 ? (
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead className="sticky top-0 bg-(--bg-surface-2) z-10 border-b border-(--border-subtle)">
              <tr>
                <th className="py-2 px-2.5 text-[10px] text-(--text-muted) w-10 text-right border-r border-(--border-subtle)/60">
                  #
                </th>
                {csvRows[0].map((cell, ci) => (
                  <th
                    key={ci}
                    className="py-2 px-3 text-[11px] font-semibold text-(--text-primary) whitespace-nowrap border-r border-(--border-subtle)/50 last:border-r-0"
                  >
                    {cell || `Col ${ci + 1}`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-(--border-subtle)/60">
              {csvRows.slice(1).map((row, ri) => (
                <tr key={ri} className="hover:bg-(--bg-surface-2)/40">
                  <td className="py-1.5 px-2.5 text-[10px] text-(--text-muted) text-right tabular-nums border-r border-(--border-subtle)/60">
                    {ri + 1}
                  </td>
                  {csvRows[0].map((_, ci) => (
                    <td
                      key={ci}
                      className="py-1.5 px-3 text-(--text-secondary) whitespace-nowrap max-w-xs truncate border-r border-(--border-subtle)/40 last:border-r-0"
                    >
                      {row[ci] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-3 sm:p-4 font-mono text-xs leading-relaxed text-(--text-primary)">
            {lines.map((line, idx) => (
              <div key={idx} className="flex items-start gap-3">
                <span className="select-none text-[10.5px] text-(--text-muted)/60 w-8 sm:w-10 text-right shrink-0 tabular-nums pt-px">
                  {idx + 1}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1",
                    wordWrap ? "whitespace-pre-wrap wrap-break-word" : "whitespace-pre"
                  )}
                >
                  {line || "\u00A0"}
                </span>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

function VaultExtractPreview({
  extractUrl,
  downloadUrl,
  filename,
  title,
  fileSize,
  isDocx,
}: {
  extractUrl: string;
  downloadUrl: string;
  filename: string;
  title: string;
  fileSize: number;
  isDocx: boolean;
}) {
  const [payload, setPayload] = useState<ExtractedPreviewPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(extractUrl, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        return res.json() as Promise<ExtractedPreviewPayload>;
      })
      .then((data) => setPayload(data))
      .catch((err) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not extract inline preview."
        );
      });

    return () => controller.abort();
  }, [extractUrl]);

  const handleCopyDocx = async () => {
    if (!payload?.text) return;
    try {
      await navigator.clipboard.writeText(payload.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (error) {
    return (
      <div className="max-w-md w-full p-6 sm:p-8 text-center bg-(--bg-surface) rounded-(--radius-card) border border-(--border-subtle) shadow-xl space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-brand/10 border border-brand/25 mx-auto flex items-center justify-center text-(--text-accent)">
          {isDocx ? (
            <FileText className="w-8 h-8" />
          ) : (
            <FileArchive className="w-8 h-8" />
          )}
        </div>
        <div>
          <h4 className="text-base font-semibold text-(--text-primary)">
            {title}
          </h4>
          <p className="text-xs text-(--text-muted) font-mono mt-1">
            {filename} ({formatVaultBytes(fileSize)})
          </p>
          <p className="text-xs text-(--text-muted) mt-2">{error}</p>
        </div>
        <a
          href={downloadUrl}
          download={filename}
          className="inline-flex items-center justify-center w-full gap-2 text-xs h-10 px-4 font-semibold rounded-(--radius-control) bg-brand text-brand-contrast hover:brightness-110 transition-all"
        >
          <Download className="w-4 h-4" />
          <span>Download Secure Copy</span>
        </a>
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="flex flex-col items-center justify-center gap-2.5 text-(--text-muted)">
        <Loader2 className="w-6 h-6 animate-spin text-(--text-accent)" />
        <span className="text-xs font-mono">
          {isDocx ? "Extracting Word document preview..." : "Inspecting archive contents..."}
        </span>
      </div>
    );
  }

  if (payload.kind === "docx-text") {
    return (
      <div className="w-full max-w-3xl h-full flex flex-col bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) overflow-hidden shadow-xl">
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-(--border-subtle) bg-(--bg-surface-2) text-[11px] font-mono shrink-0">
          <span className="inline-flex items-center gap-1.5 text-(--text-muted)">
            <FileText className="w-3.5 h-3.5 text-(--text-accent)" />
            <span>DOCX Readable Text Preview</span>
          </span>
          <button
            type="button"
            onClick={handleCopyDocx}
            className="h-7 px-2 rounded-(--radius-control) border border-(--border-subtle) bg-(--bg-surface) hover:border-brand/50 text-(--text-primary) inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3 text-(--text-muted)" />
                <span>Copy Text</span>
              </>
            )}
          </button>
        </div>

        <ScrollArea
          orientation="vertical"
          fadeEdges
          scrollbarVariant="accent"
          className="flex-1 min-h-0"
          viewportClassName="overscroll-contain p-5 sm:p-8"
        >
          {payload.text ? (
            <div className="text-sm leading-relaxed text-(--text-primary) whitespace-pre-wrap wrap-break-word">
              {payload.text}
            </div>
          ) : (
            <p className="text-xs font-mono text-(--text-muted) text-center py-8">
              No text paragraphs were found in this document. Download the DOCX file to view embedded images or shapes.
            </p>
          )}
        </ScrollArea>
      </div>
    );
  }

  const entries = payload.entries || [];
  return (
    <div className="w-full max-w-3xl h-full flex flex-col bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) overflow-hidden shadow-xl">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-(--border-subtle) bg-(--bg-surface-2) text-[11px] font-mono shrink-0">
        <span className="inline-flex items-center gap-1.5 text-(--text-primary) font-semibold">
          <FileArchive className="w-3.5 h-3.5 text-(--text-accent)" />
          <span>Archive Contents</span>
        </span>
        <span className="text-(--text-muted) tabular-nums">
          {entries.length} {entries.length === 1 ? "entry" : "entries"}
        </span>
      </div>

      <ScrollArea
        orientation="vertical"
        fadeEdges
        scrollbarVariant="accent"
        className="flex-1 min-h-0"
        viewportClassName="overscroll-contain divide-y divide-(--border-subtle)/60 pr-0"
      >
        {entries.length === 0 ? (
          <p className="p-8 text-center text-xs font-mono text-(--text-muted)">
            This archive is empty.
          </p>
        ) : (
          entries.map((entry, idx) => (
            <div
              key={`${entry.name}-${idx}`}
              className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs hover:bg-(--bg-surface-2)/50 transition-colors"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                {entry.isDir ? (
                  <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : (
                  <File className="w-3.5 h-3.5 text-(--text-muted) shrink-0" />
                )}
                <span className="font-mono text-(--text-primary) truncate">
                  {entry.name}
                </span>
              </span>
              {!entry.isDir && (
                <span className="font-mono text-[10.5px] text-(--text-muted) shrink-0 tabular-nums">
                  {formatVaultBytes(entry.size)}
                </span>
              )}
            </div>
          ))
        )}
      </ScrollArea>
    </div>
  );
}

export function VaultViewerModal({
  document,
  open,
  onClose,
}: VaultViewerModalProps) {
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activePage, setActivePage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  if (!document) return null;

  const fileStreamUrl = `/api/admin/vault/file/${document.id}`;
  const downloadUrl = `/api/admin/vault/file/${document.id}?download=true`;
  const extractUrl = `/api/admin/vault/file/${document.id}?preview=extract`;

  const originalName = getVaultFilename(document);
  const fileSizeNum = getVaultFileSize(document);
  const fileKind = resolveVaultFileKind(document);
  const fileBadge = getVaultFileBadge(document);

  const isPdf = fileKind === "pdf";
  const isImage = fileKind === "image";
  const isVideo = fileKind === "video";
  const isAudio = fileKind === "audio";
  const isText = fileKind === "text";
  const isDocx = isDocxDocument(document);
  const isZip = isZipArchive(document);
  const supportsZoom = isPdf || isImage;

  const handleZoom = (delta: number) => {
    setZoomPercent((prev) =>
      Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev + delta))
    );
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      backdropClassName={isFullscreen ? "p-0 z-145" : undefined}
      maxWidthClassName={isFullscreen ? "max-w-none" : "max-w-5xl"}
      panelClassName={
        isFullscreen
          ? "bg-(--bg-surface) rounded-none border-0 h-dvh max-h-dvh sm:max-h-dvh w-screen flex flex-col"
          : "bg-(--bg-surface) h-[88dvh] sm:h-[90dvh] max-h-[calc(100dvh-1.5rem)] sm:max-h-[92dvh] w-full flex flex-col"
      }
      ariaLabelledBy="vault-viewer-title"
    >
      <div className="flex flex-col flex-1 h-full min-h-0 w-full overflow-hidden">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-5 py-2.5 sm:py-3.5 border-b border-(--border-subtle) bg-(--bg-surface-2) shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <span className="w-8 h-8 rounded-full bg-brand/15 border border-brand/35 flex items-center justify-center text-(--text-accent) shrink-0">
              {getVaultFileKindIcon(document, "w-4 h-4")}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <StatusPill
                  label={document.category}
                  variant={getCategoryVariant(document.category)}
                  size="xs"
                />
                <span className="text-[10px] sm:text-[11px] font-mono text-(--text-muted) truncate">
                  {formatVaultBytes(fileSizeNum)}
                  <span className="hidden sm:inline"> · {document.mimeType}</span>
                </span>
              </div>
              <h3
                id="vault-viewer-title"
                className="text-xs sm:text-base font-semibold text-(--text-primary) truncate mt-0.5"
              >
                {document.title}
              </h3>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {supportsZoom && (
              <div className="hidden sm:flex items-center gap-1 mr-1.5 px-2 py-1 bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-control)">
                <button
                  type="button"
                  onClick={() => handleZoom(-ZOOM_STEP)}
                  disabled={zoomPercent <= MIN_ZOOM}
                  className="w-6 h-6 flex items-center justify-center text-(--text-muted) hover:text-(--text-primary) disabled:opacity-40 cursor-pointer"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomPercent(100)}
                  className="text-[11px] font-mono w-10 text-center text-(--text-primary) hover:text-(--text-accent) tabular-nums cursor-pointer"
                  title="Reset zoom to 100%"
                >
                  {zoomPercent}%
                </button>
                <button
                  type="button"
                  onClick={() => handleZoom(ZOOM_STEP)}
                  disabled={zoomPercent >= MAX_ZOOM}
                  className="w-6 h-6 flex items-center justify-center text-(--text-muted) hover:text-(--text-primary) disabled:opacity-40 cursor-pointer"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <a
              href={downloadUrl}
              download={originalName}
              className="inline-flex items-center h-8 px-2.5 text-xs gap-1.5 text-(--text-primary) border border-(--border-subtle) rounded-(--radius-control) bg-(--bg-surface) hover:border-(--border-strong) transition-colors"
              aria-label="Download document"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </a>

            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="hidden sm:flex w-8 h-8 rounded-full items-center justify-center text-(--text-muted) hover:text-(--text-primary) hover:bg-(--bg-surface) transition-colors cursor-pointer"
              title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center text-(--text-muted) hover:text-(--text-primary) hover:bg-(--bg-surface) transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Zoom & Page Strip (< sm) for PDFs and Images */}
        {supportsZoom && (
          <div className="flex sm:hidden items-center justify-between gap-2 px-3 py-1.5 border-b border-(--border-subtle) bg-(--bg-surface) text-[11px] font-mono shrink-0">
            <span className="text-(--text-muted) tabular-nums">
              {isPdf
                ? totalPages > 0
                  ? `Page ${activePage} / ${totalPages}`
                  : "PDF Preview"
                : `${fileBadge} Image`}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleZoom(-ZOOM_STEP)}
                disabled={zoomPercent <= MIN_ZOOM}
                className="w-6.5 h-6.5 rounded-full border border-(--border-subtle) bg-(--bg-surface-2) flex items-center justify-center text-(--text-muted) hover:text-(--text-primary) disabled:opacity-40 cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoomPercent(100)}
                className="text-[10px] w-9 text-center text-(--text-primary) tabular-nums cursor-pointer"
              >
                {zoomPercent}%
              </button>
              <button
                type="button"
                onClick={() => handleZoom(ZOOM_STEP)}
                disabled={zoomPercent >= MAX_ZOOM}
                className="w-6.5 h-6.5 rounded-full border border-(--border-subtle) bg-(--bg-surface-2) flex items-center justify-center text-(--text-muted) hover:text-(--text-primary) disabled:opacity-40 cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

        {/* Content Viewer Body */}
        <ScrollArea
          orientation="both"
          viewportRef={scrollContainerRef}
          fadeEdges={false}
          scrollbarVariant="accent"
          className="flex-1 min-h-0 bg-(--bg-canvas)"
          viewportClassName={cn(
            "overscroll-contain p-2.5 sm:p-4 pr-2.5 sm:pr-4",
            isPdf
              ? "flex flex-col items-center"
              : "flex items-center justify-center"
          )}
        >
          {isPdf ? (
            <div className="w-full h-full flex flex-col items-center">
              <PdfDocumentCanvas
                open={open}
                pdfUrl={fileStreamUrl}
                fullName={document.title}
                zoomPercent={zoomPercent}
                isFullscreen={isFullscreen}
                scrollContainerRef={scrollContainerRef}
                onDocumentLoaded={(info) => {
                  setTotalPages(info.numPages);
                }}
                onFirstPageRendered={() => {}}
                onActivePageChange={setActivePage}
                onLoadError={() => {}}
              />
            </div>
          ) : isImage ? (
            <VaultImagePreview
              key={document.id}
              src={fileStreamUrl}
              downloadUrl={downloadUrl}
              title={document.title}
              filename={originalName}
              mimeType={document.mimeType}
              zoomPercent={zoomPercent}
            />
          ) : isVideo ? (
            <VaultVideoPreview
              key={document.id}
              src={fileStreamUrl}
              downloadUrl={downloadUrl}
              filename={originalName}
              fileSize={fileSizeNum}
            />
          ) : isAudio ? (
            <div className="max-w-lg w-full p-6 sm:p-8 text-center bg-(--bg-surface) rounded-(--radius-card) border border-(--border-subtle) shadow-xl space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-brand/10 border border-brand/25 mx-auto flex items-center justify-center text-(--text-accent)">
                <Music className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-base font-semibold text-(--text-primary)">
                  {document.title}
                </h4>
                <p className="text-xs text-(--text-muted) font-mono mt-1">
                  {originalName} · {formatVaultBytes(fileSizeNum)}
                </p>
              </div>
              <audio
                key={document.id}
                src={fileStreamUrl}
                controls
                preload="metadata"
                className="w-full"
              />
              {document.notes && (
                <div className="p-3 bg-(--bg-surface-2) rounded-(--radius-control) text-xs text-(--text-secondary) text-left">
                  <span className="font-semibold text-(--text-primary) block mb-0.5 font-mono text-[10px] uppercase">
                    Notes:
                  </span>
                  {document.notes}
                </div>
              )}
            </div>
          ) : isText ? (
            <VaultTextPreview
              key={document.id}
              src={fileStreamUrl}
              filename={originalName}
              mimeType={document.mimeType}
              downloadUrl={downloadUrl}
            />
          ) : isDocx || isZip ? (
            <VaultExtractPreview
              key={document.id}
              extractUrl={extractUrl}
              downloadUrl={downloadUrl}
              filename={originalName}
              title={document.title}
              fileSize={fileSizeNum}
              isDocx={isDocx}
            />
          ) : (
            <div className="max-w-md w-full p-6 sm:p-8 text-center bg-(--bg-surface) rounded-(--radius-card) border border-(--border-subtle) shadow-xl space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-brand/10 border border-brand/25 mx-auto flex items-center justify-center text-(--text-accent)">
                {getVaultFileKindIcon(document, "w-8 h-8")}
              </div>
              <div>
                <h4 className="text-base font-semibold text-(--text-primary)">
                  {document.title}
                </h4>
                <p className="text-xs text-(--text-muted) font-mono mt-1">
                  {originalName} ({formatVaultBytes(fileSizeNum)})
                </p>
              </div>

              {document.notes && (
                <div className="p-3 bg-(--bg-surface-2) rounded-(--radius-control) text-xs text-(--text-secondary) text-left">
                  <span className="font-semibold text-(--text-primary) block mb-0.5 font-mono text-[10px] uppercase">
                    Document Notes:
                  </span>
                  {document.notes}
                </div>
              )}

              {document.tags && document.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 justify-center">
                  {document.tags.map((t) => (
                    <span
                      key={t}
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-(--bg-surface-2) border border-(--border-subtle) text-(--text-muted)"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}

              <a
                href={downloadUrl}
                download={originalName}
                className="inline-flex items-center justify-center w-full gap-2 text-xs h-10 px-4 font-semibold rounded-(--radius-control) bg-brand text-brand-contrast hover:brightness-110 transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Download Secure Copy</span>
              </a>
            </div>
          )}
        </ScrollArea>

        {/* Footer Info Bar */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 sm:py-3 border-t border-(--border-subtle) bg-(--bg-surface-2) text-[11px] sm:text-xs text-(--text-muted) shrink-0">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="font-mono text-[10.5px] sm:text-[11px] truncate">
              {originalName}
            </span>
            {isPdf && totalPages > 1 && (
              <span className="hidden sm:inline font-mono text-[11px] text-(--text-primary) shrink-0">
                · Page {activePage} of {totalPages}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10.5px] sm:text-[11px] font-mono">
              {new Date(document.uploadedAt).toLocaleDateString()}
            </span>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
