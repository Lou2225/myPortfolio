"use client";

import React, { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { VaultCategory, VaultDocument } from "@/types/vault";
import { ScrollArea } from "@/components/ui/ScrollArea";
import {
  formatVaultBytes,
  resolveVaultFileKind,
} from "@/lib/vaultFileUtils";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  File,
  FileArchive,
  FileCode2,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  RotateCcw,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type VaultUploadStatus =
  | "queued"
  | "uploading"
  | "processing"
  | "done"
  | "error";

export interface VaultUploadItem {
  id: string;
  file: File;
  filename: string;
  fileSize: number;
  mimeType: string;
  category: VaultCategory;
  progress: number;
  status: VaultUploadStatus;
  error?: string;
  document?: VaultDocument;
}

export interface VaultUploadTrayProps {
  items: VaultUploadItem[];
  onRetry: (id: string) => void;
  onOpenDocument: (doc: VaultDocument) => void;
  onDismissItem: (id: string) => void;
  onClearAll: () => void;
}

function renderUploadFileIcon(item: VaultUploadItem) {
  const kind = resolveVaultFileKind({
    mimeType: item.mimeType,
    originalFilename: item.filename,
  });
  const cls = "w-4 h-4 shrink-0";
  switch (kind) {
    case "image":
      return <ImageIcon className={cls} aria-hidden="true" />;
    case "video":
      return <Film className={cls} aria-hidden="true" />;
    case "audio":
      return <Music className={cls} aria-hidden="true" />;
    case "text":
      return <FileCode2 className={cls} aria-hidden="true" />;
    case "pdf":
    case "document":
      return <FileText className={cls} aria-hidden="true" />;
    case "archive":
      return <FileArchive className={cls} aria-hidden="true" />;
    default:
      return <File className={cls} aria-hidden="true" />;
  }
}

const emptySubscribe = () => () => {};

export function VaultUploadTray({
  items,
  onRetry,
  onOpenDocument,
  onDismissItem,
  onClearAll,
}: VaultUploadTrayProps) {
  const [collapsed, setCollapsed] = useState(false);
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!isClient || items.length === 0) return null;

  const activeItems = items.filter(
    (i) =>
      i.status === "queued" ||
      i.status === "uploading" ||
      i.status === "processing"
  );
  const doneCount = items.filter((i) => i.status === "done").length;
  const errorCount = items.filter((i) => i.status === "error").length;
  const hasActive = activeItems.length > 0;

  const totalBytes = items.reduce((sum, i) => sum + Math.max(1, i.fileSize), 0);
  const completedBytes = items.reduce((sum, i) => {
    const pct =
      i.status === "done" ? 100 : i.status === "error" ? 0 : i.progress;
    return sum + (Math.max(1, i.fileSize) * pct) / 100;
  }, 0);
  const overallPercent = Math.min(
    100,
    Math.round((completedBytes / totalBytes) * 100)
  );

  const headerTitle = hasActive
    ? `Uploading ${activeItems.length} of ${items.length} item${items.length === 1 ? "" : "s"}`
    : errorCount > 0 && doneCount > 0
      ? `${doneCount} complete · ${errorCount} failed`
      : errorCount > 0
        ? `${errorCount} upload${errorCount === 1 ? "" : "s"} failed`
        : `${doneCount} upload${doneCount === 1 ? "" : "s"} complete`;

  return createPortal(
    <aside
      aria-label="Vault upload progress"
      aria-live="polite"
      className="fixed bottom-22 inset-x-3 sm:inset-x-auto sm:right-4 sm:w-96 md:bottom-6 md:right-24 z-90 bg-(--bg-surface-elevated) border border-(--border-strong) rounded-(--radius-card) shadow-2xl overflow-hidden"
    >
      {/* Google Drive-style Tray Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-(--bg-surface-2) border-b border-(--border-subtle)">
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none"
        >
          {hasActive ? (
            <Loader2
              className="w-4 h-4 text-(--text-accent) animate-spin shrink-0"
              aria-hidden="true"
            />
          ) : errorCount > 0 ? (
            <AlertCircle
              className="w-4 h-4 text-rose-400 shrink-0"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="w-4 h-4 text-emerald-400 shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="text-xs font-semibold text-(--text-primary) truncate">
            {headerTitle}
          </span>
          {hasActive && (
            <span className="text-[10.5px] font-mono text-(--text-accent) tabular-nums shrink-0">
              {overallPercent}%
            </span>
          )}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="w-7 h-7 rounded-full flex items-center justify-center text-(--text-muted) hover:text-(--text-primary) hover:bg-(--bg-surface) transition-colors cursor-pointer"
            aria-label={collapsed ? "Expand upload tray" : "Minimize upload tray"}
          >
            {collapsed ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {!hasActive && (
            <button
              type="button"
              onClick={onClearAll}
              className="w-7 h-7 rounded-full flex items-center justify-center text-(--text-muted) hover:text-(--text-primary) hover:bg-(--bg-surface) transition-colors cursor-pointer"
              aria-label="Close upload tray"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Collapsed Aggregate Progress Bar */}
      {collapsed && hasActive && (
        <div className="h-1 w-full bg-(--bg-surface-2) overflow-hidden">
          <div
            className="h-full w-full origin-left bg-linear-to-r from-brand to-amber-500 transition-transform duration-150 will-change-transform"
            style={{ transform: `scaleX(${Math.max(0.04, overallPercent / 100)})` }}
          />
        </div>
      )}

      {/* Per-File Upload List */}
      {!collapsed && (
        <ScrollArea
          maxHeight={288}
          fadeEdges={false}
          scrollbarVariant="accent"
          viewportClassName="overscroll-contain divide-y divide-(--border-subtle)/60 pr-0"
        >
          {items.map((item) => {
            const isWorking =
              item.status === "queued" ||
              item.status === "uploading" ||
              item.status === "processing";

            return (
              <div
                key={item.id}
                className="px-3.5 py-2.5 flex items-center gap-2.5 bg-(--bg-surface) hover:bg-(--bg-surface-2)/40 transition-colors"
              >
                <span
                  className={cn(
                    "w-8 h-8 rounded-lg border flex items-center justify-center shrink-0",
                    item.status === "done"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                      : item.status === "error"
                        ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
                        : "bg-brand/10 border-brand/25 text-(--text-accent)"
                  )}
                >
                  {renderUploadFileIcon(item)}
                </span>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-(--text-primary) truncate">
                      {item.filename}
                    </p>
                    <span className="text-[10px] font-mono text-(--text-muted) shrink-0 tabular-nums">
                      {formatVaultBytes(item.fileSize)}
                    </span>
                  </div>

                  {isWorking && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-(--bg-surface-2) overflow-hidden border border-(--border-subtle)/60">
                        <div
                          className="h-full w-full origin-left bg-linear-to-r from-brand to-amber-500 transition-transform duration-150 will-change-transform rounded-full"
                          style={{
                            transform: `scaleX(${Math.max(0.04, item.progress / 100)})`,
                          }}
                        />
                      </div>
                      <p className="text-[10px] font-mono text-(--text-muted) tabular-nums">
                        {item.status === "queued"
                          ? "Waiting in queue..."
                          : item.status === "processing"
                            ? "Encrypting & saving..."
                            : `Uploading · ${item.progress}%`}
                      </p>
                    </div>
                  )}

                  {item.status === "done" && (
                    <p className="text-[10px] font-mono text-emerald-400">
                      Stored securely in Vault
                    </p>
                  )}

                  {item.status === "error" && (
                    <p className="text-[10px] font-mono text-rose-400 line-clamp-2">
                      {item.error || "Upload failed"}
                    </p>
                  )}
                </div>

                {/* Right Status / Action Controls */}
                <div className="flex items-center gap-1 shrink-0">
                  {isWorking && (
                    <span className="text-[10.5px] font-mono text-(--text-accent) tabular-nums w-8 text-right">
                      {item.progress}%
                    </span>
                  )}

                  {item.status === "done" && item.document && (
                    <button
                      type="button"
                      onClick={() => item.document && onOpenDocument(item.document)}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-(--text-muted) hover:text-(--text-accent) hover:bg-(--bg-surface-2) transition-colors cursor-pointer"
                      title="Preview uploaded file"
                      aria-label={`Preview ${item.filename}`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {item.status === "done" && (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                  )}

                  {item.status === "error" && (
                    <>
                      <button
                        type="button"
                        onClick={() => onRetry(item.id)}
                        className="w-7 h-7 rounded-full flex items-center justify-center text-(--text-accent) hover:bg-brand/15 transition-colors cursor-pointer"
                        title="Retry upload"
                        aria-label={`Retry uploading ${item.filename}`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDismissItem(item.id)}
                        className="w-7 h-7 rounded-full flex items-center justify-center text-(--text-muted) hover:text-(--text-primary) hover:bg-(--bg-surface-2) transition-colors cursor-pointer"
                        title="Dismiss failed item"
                        aria-label={`Dismiss ${item.filename}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </ScrollArea>
      )}
    </aside>,
    document.body
  );
}
