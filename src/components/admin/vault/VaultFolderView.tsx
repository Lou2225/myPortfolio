"use client";

import React, { useMemo, useState } from "react";
import type { VaultCategory, VaultDocument } from "@/types/vault";
import {
  getCategoryAccentTextClass,
  getCategoryIcon,
  getVaultFileKindIcon,
} from "@/components/admin/vault/VaultDocumentCard";
import { getVaultFileSize } from "@/lib/vaultFileUtils";
import { IconActionButton } from "@/components/ui/ActionButtons";
import {
  ChevronRight,
  Folder,
  FolderOpen,
  Pin,
  UploadCloud,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface VaultFolderDefinition {
  id: VaultCategory;
  label: string;
  hint: string;
}

export interface VaultFolderViewProps {
  folders: readonly VaultFolderDefinition[];
  documents: VaultDocument[];
  viewMode: "grid" | "table";
  sortBy: "date-desc" | "date-asc" | "name" | "size";
  onOpenFolder: (category: VaultCategory) => void;
  onUploadToFolder: (category: VaultCategory, files?: FileList | File[]) => void;
  formatBytes: (bytes: number) => string;
}

interface FolderSummary {
  def: VaultFolderDefinition;
  orderIndex: number;
  items: VaultDocument[];
  totalBytes: number;
  pinnedCount: number;
  latestMs: number;
  latestLabel: string | null;
}

function getFolderIconSurface(cat: VaultCategory): string {
  switch (cat) {
    case "academic":
      return "bg-amber-500/12 border-amber-500/35 text-amber-400";
    case "government":
      return "bg-rose-500/12 border-rose-500/35 text-rose-400";
    case "career":
      return "bg-sky-500/12 border-sky-500/35 text-sky-400";
    case "legal":
      return "bg-brand/12 border-brand/35 text-(--text-accent)";
    case "personal":
    default:
      return "bg-emerald-500/12 border-emerald-500/35 text-emerald-400";
  }
}

export function VaultFolderView({
  folders,
  documents,
  viewMode,
  sortBy,
  onOpenFolder,
  onUploadToFolder,
  formatBytes,
}: VaultFolderViewProps) {
  const [dragTarget, setDragTarget] = useState<VaultCategory | null>(null);

  const folderSummaries = useMemo<FolderSummary[]>(() => {
    const grouped = new Map<VaultCategory, VaultDocument[]>();
    for (const def of folders) {
      grouped.set(def.id, []);
    }
    for (const doc of documents) {
      const bucket = grouped.get(doc.category);
      if (bucket) bucket.push(doc);
    }

    const summaries: FolderSummary[] = folders.map((def, orderIndex) => {
      const items = [...(grouped.get(def.id) ?? [])].sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return (
          new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
        );
      });

      let totalBytes = 0;
      let pinnedCount = 0;
      let latestMs = 0;

      for (const doc of items) {
        totalBytes += getVaultFileSize(doc);
        if (doc.pinned) pinnedCount++;
        const ts = new Date(doc.uploadedAt).getTime();
        if (!Number.isNaN(ts) && ts > latestMs) {
          latestMs = ts;
        }
      }

      return {
        def,
        orderIndex,
        items,
        totalBytes,
        pinnedCount,
        latestMs,
        latestLabel:
          latestMs > 0 ? new Date(latestMs).toLocaleDateString() : null,
      };
    });

    return summaries.sort((a, b) => {
      switch (sortBy) {
        case "name":
          return a.def.label.localeCompare(b.def.label);
        case "size":
          if (b.totalBytes !== a.totalBytes) return b.totalBytes - a.totalBytes;
          if (b.items.length !== a.items.length)
            return b.items.length - a.items.length;
          return a.orderIndex - b.orderIndex;
        case "date-asc":
          if (a.items.length === 0 && b.items.length > 0) return 1;
          if (a.items.length > 0 && b.items.length === 0) return -1;
          if (a.latestMs !== b.latestMs) return a.latestMs - b.latestMs;
          return a.orderIndex - b.orderIndex;
        case "date-desc":
        default:
          if (a.items.length === 0 && b.items.length > 0) return 1;
          if (a.items.length > 0 && b.items.length === 0) return -1;
          if (b.latestMs !== a.latestMs) return b.latestMs - a.latestMs;
          return a.orderIndex - b.orderIndex;
      }
    });
  }, [folders, documents, sortBy]);

  if (viewMode === "grid") {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
        {folderSummaries.map(
          ({ def, items, totalBytes, pinnedCount, latestLabel }) => {
            const count = items.length;
            const isDragging = dragTarget === def.id;
            const previewItems = items.slice(0, 3);
            const remaining = Math.max(0, count - previewItems.length);

            return (
              <article
                key={def.id}
                data-cascade
                data-vault-folder={def.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragTarget(def.id);
                }}
                onDragLeave={() =>
                  setDragTarget((prev) => (prev === def.id ? null : prev))
                }
                onDrop={(e) => {
                  e.preventDefault();
                  setDragTarget(null);
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    onUploadToFolder(def.id, e.dataTransfer.files);
                  }
                }}
                className={cn(
                  "group relative flex flex-col justify-between bg-(--bg-surface) border rounded-(--radius-card) overflow-hidden shadow-xs hover:shadow-md transition-all duration-300",
                  isDragging
                    ? "border-brand bg-brand/5 ring-2 ring-brand/35 scale-[1.01]"
                    : count > 0
                      ? "border-(--border-subtle) hover:border-brand/55"
                      : "border-(--border-subtle)/80 hover:border-(--border-strong)"
                )}
              >
                {/* Clickable Folder Header + Preview Body */}
                <button
                  type="button"
                  onClick={() => onOpenFolder(def.id)}
                  aria-label={`Open ${def.label} folder (${count} ${count === 1 ? "file" : "files"})`}
                  className="flex-1 text-left p-4 sm:p-5 flex flex-col gap-3.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                >
                  {/* Top Folder Visual Row */}
                  <div className="flex items-start justify-between gap-3 w-full">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={cn(
                          "relative w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105",
                          getFolderIconSurface(def.id)
                        )}
                      >
                        {count > 0 ? (
                          <FolderOpen className="w-5 h-5" aria-hidden="true" />
                        ) : (
                          <Folder className="w-5 h-5" aria-hidden="true" />
                        )}
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={getCategoryAccentTextClass(def.id)}>
                            {getCategoryIcon(def.id, "w-3 h-3")}
                          </span>
                          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-(--text-muted) truncate">
                            {def.id}
                          </span>
                        </div>
                        <h4 className="text-sm sm:text-base font-semibold text-(--text-primary) group-hover:text-(--text-accent) transition-colors truncate mt-0.5">
                          {def.label}
                        </h4>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-(--radius-control) border text-[10.5px] font-mono font-semibold tabular-nums shrink-0",
                        count > 0
                          ? "bg-(--bg-badge-highlight) border-brand/35 text-(--text-accent)"
                          : "bg-(--bg-surface-2) border-(--border-subtle) text-(--text-muted)"
                      )}
                    >
                      {count} {count === 1 ? "file" : "files"}
                    </span>
                  </div>

                  <p className="text-[11px] font-mono text-(--text-muted) truncate w-full">
                    {def.hint}
                  </p>

                  {/* Mini Folder Contents Preview */}
                  {count > 0 ? (
                    <div className="w-full rounded-(--radius-control) bg-(--bg-surface-2)/70 border border-(--border-subtle)/80 divide-y divide-(--border-subtle)/50 overflow-hidden mt-auto">
                      {previewItems.map((doc) => (
                        <div
                          key={doc.id}
                          className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span className="text-(--text-accent) shrink-0">
                              {getVaultFileKindIcon(doc, "w-3 h-3")}
                            </span>
                            <span className="text-(--text-primary) truncate">
                              {doc.title}
                            </span>
                            {doc.pinned && (
                              <Pin
                                className="w-2.5 h-2.5 text-amber-400 fill-current shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </span>
                          <span className="font-mono text-[10px] text-(--text-muted) shrink-0 tabular-nums">
                            {formatBytes(getVaultFileSize(doc))}
                          </span>
                        </div>
                      ))}
                      {remaining > 0 && (
                        <div className="px-2.5 py-1 text-[10px] font-mono text-(--text-muted) bg-(--bg-surface)/50">
                          +{remaining} more {remaining === 1 ? "file" : "files"} inside
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-full rounded-(--radius-control) border border-dashed border-(--border-subtle) bg-(--bg-surface-2)/30 px-3 py-4 text-center mt-auto">
                      <span className="text-[11px] font-mono text-(--text-muted)">
                        {isDragging
                          ? `Drop to store in ${def.label}`
                          : "Empty folder · drop files here"}
                      </span>
                    </div>
                  )}
                </button>

                {/* Folder Footer Metadata & Quick Upload */}
                <div className="px-4 sm:px-5 py-2.5 border-t border-(--border-subtle) bg-(--bg-surface-2)/40 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[10.5px] font-mono text-(--text-muted) min-w-0 truncate tabular-nums">
                    <span className="text-(--text-primary) font-semibold">
                      {formatBytes(totalBytes)}
                    </span>
                    <span aria-hidden="true" className="text-(--border-strong)">
                      ·
                    </span>
                    <span className="truncate">
                      {latestLabel
                        ? `Updated ${latestLabel}`
                        : "No uploads yet"}
                    </span>
                    {pinnedCount > 0 && (
                      <>
                        <span
                          aria-hidden="true"
                          className="text-(--border-strong)"
                        >
                          ·
                        </span>
                        <span className="text-amber-400 shrink-0">
                          {pinnedCount} pinned
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <IconActionButton
                      label={`Upload files to ${def.label}`}
                      size="compact"
                      onClick={() => onUploadToFolder(def.id)}
                      icon={<UploadCloud className="w-3.5 h-3.5" />}
                    />
                    <button
                      type="button"
                      onClick={() => onOpenFolder(def.id)}
                      aria-label={`Open ${def.label}`}
                      className="h-8.5 px-2.5 rounded-full bg-(--bg-surface-2) hover:bg-(--bg-badge-highlight) border border-(--border-strong) hover:border-brand text-[11px] font-mono text-(--text-primary) hover:text-(--text-accent) inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>Open</span>
                      <ChevronRight
                        className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>
              </article>
            );
          }
        )}
      </div>
    );
  }

  return (
    <div data-cascade>
      {/* Mobile (< md): Stacked Folder List */}
      <div className="md:hidden space-y-2.5">
        {folderSummaries.map(({ def, items, totalBytes, latestLabel }) => {
          const count = items.length;
          return (
            <article
              key={def.id}
              className="bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) p-3.5 flex items-center justify-between gap-3 shadow-xs"
            >
              <button
                type="button"
                onClick={() => onOpenFolder(def.id)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
              >
                <span
                  className={cn(
                    "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0",
                    getFolderIconSurface(def.id)
                  )}
                >
                  {count > 0 ? (
                    <FolderOpen className="w-4.5 h-4.5" aria-hidden="true" />
                  ) : (
                    <Folder className="w-4.5 h-4.5" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-semibold text-(--text-primary) group-hover:text-(--text-accent) transition-colors truncate">
                    {def.label}
                  </h4>
                  <p className="text-[11px] font-mono text-(--text-muted) truncate tabular-nums">
                    {count} {count === 1 ? "file" : "files"} ·{" "}
                    {formatBytes(totalBytes)}
                    {latestLabel ? ` · ${latestLabel}` : ""}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <IconActionButton
                  label={`Upload to ${def.label}`}
                  size="compact"
                  onClick={() => onUploadToFolder(def.id)}
                  icon={<UploadCloud className="w-3.5 h-3.5" />}
                />
                <IconActionButton
                  label={`Open ${def.label}`}
                  size="compact"
                  onClick={() => onOpenFolder(def.id)}
                  icon={<ChevronRight className="w-4 h-4" />}
                />
              </div>
            </article>
          );
        })}
      </div>

      {/* Tablet & Desktop (>= md): Folder Directory Table */}
      <div className="hidden md:block bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) overflow-x-auto shadow-xs">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-(--border-subtle) bg-(--bg-surface-2) text-(--text-muted) font-mono uppercase tracking-wider text-[11px]">
              <th className="py-3 px-4 font-semibold">Folder</th>
              <th className="py-3 px-4 font-semibold">Files</th>
              <th className="py-3 px-4 font-semibold">Total Size</th>
              <th className="py-3 px-4 font-semibold">Last Updated</th>
              <th className="py-3 px-4 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-(--border-subtle)">
            {folderSummaries.map(({ def, items, totalBytes, latestLabel }) => {
              const count = items.length;
              const isDragging = dragTarget === def.id;
              return (
                <tr
                  key={def.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragTarget(def.id);
                  }}
                  onDragLeave={() =>
                    setDragTarget((prev) => (prev === def.id ? null : prev))
                  }
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragTarget(null);
                    if (
                      e.dataTransfer.files &&
                      e.dataTransfer.files.length > 0
                    ) {
                      onUploadToFolder(def.id, e.dataTransfer.files);
                    }
                  }}
                  className={cn(
                    "transition-colors group",
                    isDragging
                      ? "bg-brand/10"
                      : "hover:bg-(--bg-surface-2)/60"
                  )}
                >
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onOpenFolder(def.id)}
                      className="flex items-center gap-3 text-left cursor-pointer group/btn"
                    >
                      <span
                        className={cn(
                          "w-9 h-9 rounded-lg border flex items-center justify-center shrink-0",
                          getFolderIconSurface(def.id)
                        )}
                      >
                        {count > 0 ? (
                          <FolderOpen className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Folder className="w-4 h-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <span className="font-semibold text-(--text-primary) group-hover/btn:text-(--text-accent) transition-colors block">
                          {def.label}
                        </span>
                        <span className="text-[11px] font-mono text-(--text-muted) block">
                          {def.hint}
                        </span>
                      </div>
                    </button>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-(--text-primary) tabular-nums whitespace-nowrap">
                    {count} {count === 1 ? "file" : "files"}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-(--text-muted) tabular-nums whitespace-nowrap">
                    {formatBytes(totalBytes)}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-(--text-muted) tabular-nums whitespace-nowrap">
                    {latestLabel ?? "—"}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <IconActionButton
                        label={`Upload files to ${def.label}`}
                        size="compact"
                        onClick={() => onUploadToFolder(def.id)}
                        icon={<UploadCloud className="w-3.5 h-3.5" />}
                      />
                      <button
                        type="button"
                        onClick={() => onOpenFolder(def.id)}
                        className="h-8.5 px-3 rounded-full bg-(--bg-surface-2) hover:bg-(--bg-badge-highlight) border border-(--border-strong) hover:border-brand text-[11px] font-mono text-(--text-primary) hover:text-(--text-accent) inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span>Open Folder</span>
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
