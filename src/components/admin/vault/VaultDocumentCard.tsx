"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { VaultCategory, VaultDocument } from "@/types/vault";
import { StatusPill } from "@/components/ui/StatusPill";
import { IconActionButton } from "@/components/ui/ActionButtons";
import { PdfThumbnailPreview } from "@/components/common/PdfThumbnailPreview";
import {
  getVaultExtension,
  getVaultFileBadge,
  getVaultFilename,
  getVaultFileSize,
  isHeicOrRawImage,
  resolveVaultFileKind,
} from "@/lib/vaultFileUtils";
import {
  Briefcase,
  Download,
  Edit2,
  Eye,
  File,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  GraduationCap,
  Image as ImageIcon,
  Landmark,
  Lock,
  Music,
  Pin,
  Play,
  Scale,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface VaultDocumentCardProps {
  document: VaultDocument;
  onPreview: (doc: VaultDocument) => void;
  onEdit: (doc: VaultDocument) => void;
  onTogglePin: (doc: VaultDocument) => void;
  onDelete: (doc: VaultDocument) => void;
  formatBytes: (bytes: number) => string;
}

export function getCategoryVariant(cat: VaultCategory) {
  switch (cat) {
    case "academic":
      return "warning" as const;
    case "government":
      return "danger" as const;
    case "career":
      return "accent" as const;
    case "legal":
      return "solid" as const;
    case "personal":
    default:
      return "neutral" as const;
  }
}

export function getCategoryAccentTextClass(cat: VaultCategory): string {
  switch (cat) {
    case "academic":
      return "text-amber-400";
    case "government":
      return "text-rose-400";
    case "career":
      return "text-sky-400";
    case "legal":
      return "text-brand";
    case "personal":
    default:
      return "text-emerald-400";
  }
}

export function getCategoryOverlayPillClass(cat: VaultCategory): string {
  switch (cat) {
    case "academic":
      return "bg-zinc-950/92 text-amber-100 border-amber-400/55 shadow-md backdrop-blur-md";
    case "government":
      return "bg-zinc-950/92 text-rose-100 border-rose-400/60 shadow-md backdrop-blur-md";
    case "career":
      return "bg-zinc-950/92 text-sky-100 border-sky-400/55 shadow-md backdrop-blur-md";
    case "legal":
      return "bg-zinc-950/92 text-red-100 border-brand/70 shadow-md backdrop-blur-md";
    case "personal":
    default:
      return "bg-zinc-950/92 text-zinc-100 border-white/25 shadow-md backdrop-blur-md";
  }
}

export function getCategoryIcon(cat: VaultCategory, className = "w-3.5 h-3.5") {
  switch (cat) {
    case "academic":
      return <GraduationCap className={className} aria-hidden="true" />;
    case "government":
      return <Landmark className={className} aria-hidden="true" />;
    case "career":
      return <Briefcase className={className} aria-hidden="true" />;
    case "legal":
      return <Scale className={className} aria-hidden="true" />;
    case "personal":
    default:
      return <Lock className={className} aria-hidden="true" />;
  }
}

export function getVaultFileKindIcon(
  doc: Pick<VaultDocument, "fileType" | "mimeType" | "originalFilename" | "originalFileName">,
  className = "w-5 h-5"
) {
  const kind = resolveVaultFileKind(doc);
  const ext = getVaultExtension(getVaultFilename(doc));
  switch (kind) {
    case "image":
      return <ImageIcon className={className} aria-hidden="true" />;
    case "video":
      return <Film className={className} aria-hidden="true" />;
    case "audio":
      return <Music className={className} aria-hidden="true" />;
    case "text":
      return <FileCode2 className={className} aria-hidden="true" />;
    case "pdf":
      return <FileText className={className} aria-hidden="true" />;
    case "document":
      if (ext === "xlsx" || ext === "xls" || ext === "ods") {
        return <FileSpreadsheet className={className} aria-hidden="true" />;
      }
      return <FileText className={className} aria-hidden="true" />;
    case "archive":
      return <FileArchive className={className} aria-hidden="true" />;
    default:
      return <File className={className} aria-hidden="true" />;
  }
}

// Viewport-gated snippet cache (0% idle CPU off-screen, no duplicate fetches on tab switches)
const textSnippetCache = new Map<string, string>();
const MAX_SNIPPET_CACHE = 100;

function VaultTextCardPreview({
  fileUrl,
  badge,
}: {
  fileUrl: string;
  badge: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [snippet, setSnippet] = useState<string | null>(
    () => textSnippetCache.get(fileUrl) ?? null
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (snippet !== null) return;
    const node = hostRef.current;
    if (!node) return;

    let cancelled = false;
    const controller = new AbortController();

    const loadSnippet = async () => {
      try {
        const res = await fetch(fileUrl, {
          headers: { Range: "bytes=0-600" },
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("fetch failed");
        const raw = await res.text();
        const cleaned = raw.replace(/\r\n/g, "\n").slice(0, 520).trim();
        if (!cancelled) {
          if (textSnippetCache.size >= MAX_SNIPPET_CACHE) {
            const firstKey = textSnippetCache.keys().next().value;
            if (firstKey) textSnippetCache.delete(firstKey);
          }
          textSnippetCache.set(fileUrl, cleaned || "(Empty file)");
          setSnippet(cleaned || "(Empty file)");
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };

    if (typeof IntersectionObserver === "undefined") {
      loadSnippet();
      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          loadSnippet();
        }
      },
      { rootMargin: "120px" }
    );
    observer.observe(node);

    return () => {
      cancelled = true;
      observer.disconnect();
      controller.abort();
    };
  }, [fileUrl, snippet]);

  return (
    <div
      ref={hostRef}
      className="relative w-full h-full bg-(--bg-surface) p-3 pt-9 overflow-hidden text-left"
    >
      {failed ? (
        <div className="w-full h-full flex flex-col items-center justify-center text-center">
          <FileCode2
            className="w-7 h-7 text-(--text-accent) mb-1.5"
            aria-hidden="true"
          />
          <span className="text-[10px] font-mono uppercase tracking-wider text-(--text-muted)">
            {badge}
          </span>
        </div>
      ) : snippet === null ? (
        <div className="space-y-1.5 animate-pulse opacity-60">
          <div className="h-2 w-4/5 rounded bg-(--bg-surface-2)" />
          <div className="h-2 w-full rounded bg-(--bg-surface-2)" />
          <div className="h-2 w-3/4 rounded bg-(--bg-surface-2)" />
          <div className="h-2 w-5/6 rounded bg-(--bg-surface-2)" />
          <div className="h-2 w-2/3 rounded bg-(--bg-surface-2)" />
        </div>
      ) : (
        <pre className="font-mono text-[9.5px] leading-[1.45] text-(--text-secondary) whitespace-pre-wrap wrap-break-word select-none">
          {snippet}
        </pre>
      )}

      {/* Soft bottom fade & file type pill */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-(--bg-surface) via-(--bg-surface)/85 to-transparent" />
      <span className="pointer-events-none absolute bottom-2 right-2.5 px-1.5 py-0.5 rounded bg-(--bg-surface-2)/95 border border-(--border-subtle) text-[9.5px] font-mono font-semibold uppercase tracking-wider text-(--text-accent)">
        {badge}
      </span>
    </div>
  );
}

export function VaultDocumentCard({
  document,
  onPreview,
  onEdit,
  onTogglePin,
  onDelete,
  formatBytes,
}: VaultDocumentCardProps) {
  const [imgError, setImgError] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const docFilename = getVaultFilename(document);
  const fileKind = resolveVaultFileKind(document);
  const fileBadge = getVaultFileBadge(document);
  const fileUrl = `/api/admin/vault/file/${document.id}`;
  const isHeic = isHeicOrRawImage(docFilename, document.mimeType);

  return (
    <article className="group relative flex flex-col justify-between bg-(--bg-surface) border border-(--border-subtle) hover:border-(--border-strong) rounded-(--radius-card) overflow-hidden shadow-xs hover:shadow-md transition-all duration-300">
      {/* 16:10 Live Content Preview Area */}
      <div
        onClick={() => onPreview(document)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onPreview(document);
          }
        }}
        aria-label={`Preview ${document.title}`}
        className="relative aspect-16/10 w-full bg-(--bg-surface-2) border-b border-(--border-subtle) cursor-pointer overflow-hidden flex items-center justify-center select-none"
      >
        {fileKind === "image" && !imgError ? (
          <Image
            src={fileUrl}
            alt={document.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
            unoptimized
            onError={() => setImgError(true)}
          />
        ) : fileKind === "pdf" ? (
          <PdfThumbnailPreview
            pdfUrl={fileUrl}
            alt={document.title}
            maxWidth={480}
            imgClassName="group-hover:scale-105"
          />
        ) : fileKind === "video" && !videoError ? (
          <div className="relative w-full h-full bg-black flex items-center justify-center">
            <video
              src={`${fileUrl}#t=0.1`}
              muted
              playsInline
              preload="metadata"
              onError={() => setVideoError(true)}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="w-10 h-10 rounded-full bg-black/65 border border-white/25 text-white flex items-center justify-center shadow-lg backdrop-blur-xs">
                <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
              </span>
            </span>
            <span className="pointer-events-none absolute bottom-2 right-2.5 px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[9.5px] font-mono font-semibold uppercase tracking-wider text-white">
              {fileBadge}
            </span>
          </div>
        ) : fileKind === "text" ? (
          <VaultTextCardPreview fileUrl={fileUrl} badge={fileBadge} />
        ) : (
          <div className="flex flex-col items-center justify-center p-4 text-center">
            <span className="w-12 h-12 rounded-xl bg-brand/10 border border-brand/25 flex items-center justify-center text-(--text-accent) mb-2 transition-transform duration-300 group-hover:scale-110">
              {getVaultFileKindIcon(document, "w-6 h-6")}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-(--bg-surface) border border-(--border-subtle) text-[10px] font-mono font-semibold uppercase tracking-wider text-(--text-primary)">
              {isHeic ? `${fileBadge} PHOTO` : fileBadge}
            </span>
          </div>
        )}

        {/* Subtle top edge scrim so overlay pills stay crisp over white/bright scans */}
        {(fileKind === "image" || fileKind === "pdf" || fileKind === "video") && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-linear-to-b from-black/50 via-black/15 to-transparent"
          />
        )}

        {/* High-Contrast Top Overlay Badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5 pointer-events-none">
          <StatusPill
            label={document.category}
            variant={getCategoryVariant(document.category)}
            size="xs"
            icon={
              <span className={getCategoryAccentTextClass(document.category)}>
                {getCategoryIcon(document.category, "w-2.5 h-2.5")}
              </span>
            }
            className={getCategoryOverlayPillClass(document.category)}
          />
          {document.pinned && (
            <span
              aria-label="Pinned document"
              className="p-1.5 rounded-(--radius-control) bg-zinc-950/92 text-amber-300 border border-amber-400/60 shadow-md backdrop-blur-md"
            >
              <Pin className="w-3 h-3 text-amber-300 fill-current" />
            </span>
          )}
        </div>

        {/* Hover Inspect Sheen Overlay (desktop hover pointers only) */}
        <div className="absolute inset-0 bg-(--bg-canvas)/50 opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[2px] pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-(--radius-control) bg-brand text-brand-contrast font-mono text-[11px] font-semibold uppercase tracking-wider shadow-lg">
            <Eye className="w-3.5 h-3.5" /> Preview
          </span>
        </div>
      </div>

      {/* Details & Metadata */}
      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-(--text-muted) font-mono">
            <span>{formatBytes(getVaultFileSize(document))}</span>
            <span>{new Date(document.uploadedAt).toLocaleDateString()}</span>
          </div>

          <h4
            onClick={() => onPreview(document)}
            className="text-sm font-semibold text-(--text-primary) line-clamp-2 leading-snug cursor-pointer hover:text-(--text-accent) transition-colors"
          >
            {document.title}
          </h4>

          <p className="text-[11px] text-(--text-muted) truncate font-mono">
            {docFilename}
          </p>

          {document.tags && document.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {document.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-(--bg-surface-2) border border-(--border-subtle) text-(--text-muted)"
                >
                  #{tag}
                </span>
              ))}
              {document.tags.length > 3 && (
                <span className="text-[10px] font-mono text-(--text-muted)">
                  +{document.tags.length - 3}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Footer Action Icons */}
        <div className="pt-2.5 border-t border-(--border-subtle) flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <IconActionButton
              label={document.pinned ? "Unpin Document" : "Pin Document"}
              size="compact"
              onClick={() => onTogglePin(document)}
              className={
                document.pinned
                  ? "border-amber-400/50 bg-amber-500/10 text-amber-400"
                  : undefined
              }
              icon={
                <Pin
                  className={cn(
                    "w-3.5 h-3.5",
                    document.pinned && "fill-current"
                  )}
                />
              }
            />

            <IconActionButton
              label="Edit Info"
              size="compact"
              onClick={() => onEdit(document)}
              icon={<Edit2 className="w-3.5 h-3.5" />}
            />

            <a
              href={`/api/admin/vault/file/${document.id}?download=true`}
              download={docFilename || "document"}
              className="h-8.5 w-8.5 rounded-full inline-flex items-center justify-center bg-(--bg-surface-2) hover:bg-(--bg-badge-highlight) border border-(--border-strong) hover:border-brand text-(--text-muted) hover:text-(--text-accent) transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              title="Download Document"
              aria-label="Download Document"
            >
              <Download className="w-3.5 h-3.5" />
            </a>
          </div>

          <IconActionButton
            label="Delete from Vault"
            size="compact"
            intent="danger"
            onClick={() => onDelete(document)}
            icon={<Trash2 className="w-3.5 h-3.5" />}
          />
        </div>
      </div>
    </article>
  );
}
