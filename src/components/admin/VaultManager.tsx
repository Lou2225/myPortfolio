"use client";

import React, { useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryClient";
import { VaultCategory, VaultDocument, VaultStats } from "@/types/vault";
import { AdminModuleHeaderBar } from "@/components/admin/AdminModuleHeaderBar";
import {
  VaultDocumentCard,
  getCategoryVariant,
  getCategoryIcon,
  getVaultFileKindIcon,
} from "@/components/admin/vault/VaultDocumentCard";
import { VaultViewerModal } from "@/components/admin/vault/VaultViewerModal";
import { VaultEditModal } from "@/components/admin/vault/VaultEditModal";
import {
  VaultFolderDefinition,
  VaultFolderView,
} from "@/components/admin/vault/VaultFolderView";
import {
  VaultUploadItem,
  VaultUploadTray,
} from "@/components/admin/vault/VaultUploadTray";
import {
  formatVaultBytes,
  VAULT_DIRECT_UPLOAD_THRESHOLD,
  VAULT_MAX_FILE_BYTES,
} from "@/lib/vaultFileUtils";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { DropdownPopover } from "@/components/ui/DropdownPopover";
import { Tabs, TabItem } from "@/components/ui/Tabs";
import { TabPanel } from "@/components/ui/TabPanel";
import { StatusPill } from "@/components/ui/StatusPill";
import { Button } from "@/components/ui/Button";
import { IconActionButton } from "@/components/ui/ActionButtons";
import { ViewToggle } from "@/components/ui/ViewToggle";
import { InfoTooltip, Tooltip } from "@/components/ui/Tooltip";
import { AnimatedCounter } from "@/components/motion/AdminMotion";
import { announceBrandPortalStatus } from "@/lib/brandPortalStatus";
import {
  ArrowLeft,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Edit2,
  Eye,
  FolderOpen,
  Grid,
  HardDrive,
  List,
  ListFilter,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const MAX_STORAGE_BYTES = 500 * 1024 * 1024; // 500 MB capacity
const EMPTY_DOCUMENTS: VaultDocument[] = [];
const DEFAULT_STATS: VaultStats = {
  totalFiles: 0,
  totalDocuments: 0,
  totalSizeBytes: 0,
  categoryCounts: {
    academic: 0,
    government: 0,
    career: 0,
    legal: 0,
    personal: 0,
  },
  byCategory: {
    academic: 0,
    government: 0,
    career: 0,
    legal: 0,
    personal: 0,
  },
};

const CATEGORIES: readonly VaultFolderDefinition[] = [
  {
    id: "academic",
    label: "Academic Records",
    hint: "TOR, Diplomas, Transcripts & Honors",
  },
  {
    id: "government",
    label: "Government IDs",
    hint: "National ID, Driver's License, Passports & Clearances",
  },
  {
    id: "career",
    label: "Career & Contracts",
    hint: "Employment, NDAs, COE & Offers",
  },
  {
    id: "legal",
    label: "Legal & Financial",
    hint: "Tax, Receipts, Payment QRs & Legal",
  },
  {
    id: "personal",
    label: "Personal Files",
    hint: "Medical, Private Notes & Miscellaneous",
  },
];

const SORT_OPTIONS = [
  { id: "date-desc", label: "Newest First" },
  { id: "date-asc", label: "Oldest First" },
  { id: "name", label: "Name (A-Z)" },
  { id: "size", label: "Size (Largest)" },
] as const;

type SortOption = (typeof SORT_OPTIONS)[number]["id"];

const VIEW_MODE_OPTIONS = [
  { id: "grid", label: "Grid View", icon: <Grid className="w-3.5 h-3.5" /> },
  { id: "table", label: "Table View", icon: <List className="w-3.5 h-3.5" /> },
] as const;

function formatBytes(bytes: number) {
  return formatVaultBytes(bytes);
}

function createUploadItemId(): string {
  return `vault-up-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function xhrSend(
  method: "POST" | "PUT",
  url: string,
  body: FormData | File,
  headers: Record<string, string>,
  onProgress: (percent: number) => void,
  onUploadComplete: () => void
): Promise<{ status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    for (const [k, v] of Object.entries(headers)) {
      xhr.setRequestHeader(k, v);
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(92, Math.max(2, Math.round((evt.loaded / evt.total) * 92)));
        onProgress(pct);
      }
    };

    xhr.upload.onload = () => {
      onUploadComplete();
    };

    xhr.onload = () => {
      resolve({ status: xhr.status, responseText: xhr.responseText || "" });
    };

    xhr.onerror = () => {
      reject(new Error("Network error during file upload. Please check your connection."));
    };

    xhr.ontimeout = () => {
      reject(new Error("Upload timed out. Please try again."));
    };

    xhr.send(body);
  });
}

export function VaultManager() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeCategory, setActiveCategory] = useState<VaultCategory | "all">(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [sortBy, setSortBy] = useState<SortOption>("date-desc");
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<VaultUploadItem[]>([]);
  const [uploadCategory, setUploadCategory] =
    useState<VaultCategory>("personal");
  const pendingUploadCategoryRef = useRef<VaultCategory | null>(null);

  const handleSelectCategory = (next: VaultCategory | "all") => {
    setActiveCategory(next);
    if (next !== "all") {
      setUploadCategory(next);
    }
  };

  const isUploading = uploadQueue.some(
    (item) =>
      item.status === "queued" ||
      item.status === "uploading" ||
      item.status === "processing"
  );

  // Modals state
  const [previewDoc, setPreviewDoc] = useState<VaultDocument | null>(null);
  const [editingDoc, setEditingDoc] = useState<VaultDocument | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<VaultDocument | null>(null);

  // 1. Load Vault Documents & Stats
  const vaultQuery = useQuery({
    queryKey: queryKeys.adminVault,
    queryFn: async (): Promise<{
      documents: VaultDocument[];
      stats: VaultStats;
    }> => {
      const res = await fetch("/api/admin/vault", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Failed to load vault documents (HTTP ${res.status})`);
      }
      return res.json();
    },
    staleTime: 15 * 1000,
  });

  const documents = vaultQuery.data?.documents ?? EMPTY_DOCUMENTS;
  const stats = vaultQuery.data?.stats ?? DEFAULT_STATS;

  const categoryMap = useMemo(() => {
    return (
      stats.byCategory ||
      stats.categoryCounts || {
        academic: 0,
        government: 0,
        career: 0,
        legal: 0,
        personal: 0,
      }
    );
  }, [stats.byCategory, stats.categoryCounts]);

  const patchUploadItem = (
    id: string,
    patch: Partial<VaultUploadItem>
  ) => {
    setUploadQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  // 2. XHR Upload Engine (Google Drive-style per-file progress + >4MB direct signed upload)
  const uploadSingleItem = async (item: VaultUploadItem): Promise<boolean> => {
    if (item.fileSize > VAULT_MAX_FILE_BYTES) {
      patchUploadItem(item.id, {
        status: "error",
        progress: 0,
        error: "File exceeds the 50 MB size limit.",
      });
      return false;
    }

    if (item.fileSize < 4) {
      patchUploadItem(item.id, {
        status: "error",
        progress: 0,
        error: "File is empty or too small to store.",
      });
      return false;
    }

    patchUploadItem(item.id, {
      status: "uploading",
      progress: 3,
      error: undefined,
    });

    try {
      // Large files (> 4 MB) attempt direct signed Supabase upload first to bypass Vercel's 4.5 MB cap
      if (item.fileSize > VAULT_DIRECT_UPLOAD_THRESHOLD) {
        const presignRes = await fetch("/api/admin/vault", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "presign",
            filename: item.filename,
            fileSize: item.fileSize,
            mimeType: item.mimeType,
          }),
        });

        if (presignRes.ok) {
          const presignData = (await presignRes.json().catch(() => null)) as {
            supported?: boolean;
            docId?: string;
            signedUrl?: string;
            storageKey?: string;
          } | null;

          if (
            presignData?.supported &&
            presignData.signedUrl &&
            presignData.docId &&
            presignData.storageKey
          ) {
            const putRes = await xhrSend(
              "PUT",
              presignData.signedUrl,
              item.file,
              {
                "Content-Type": item.mimeType || "application/octet-stream",
                "x-upsert": "true",
              },
              (pct) => patchUploadItem(item.id, { progress: pct }),
              () =>
                patchUploadItem(item.id, {
                  status: "processing",
                  progress: 95,
                })
            );

            if (putRes.status < 200 || putRes.status >= 300) {
              throw new Error(`Cloud storage upload failed (HTTP ${putRes.status}).`);
            }

            const finRes = await fetch("/api/admin/vault", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "finalize",
                docId: presignData.docId,
                storageKey: presignData.storageKey,
                originalFilename: item.filename,
                title: item.filename.replace(/\.[^/.]+$/, "") || "Uploaded File",
                fileSize: item.fileSize,
                mimeType: item.mimeType || "application/octet-stream",
                category: item.category,
              }),
            });

            const finData = await finRes.json().catch(() => ({}));
            if (!finRes.ok) {
              throw new Error(finData?.error || "Failed to finalize vault upload.");
            }

            patchUploadItem(item.id, {
              status: "done",
              progress: 100,
              document: finData.document as VaultDocument | undefined,
            });
            await queryClient.invalidateQueries({ queryKey: queryKeys.adminVault });
            return true;
          }
        } else {
          const errData = await presignRes.json().catch(() => ({}));
          if (presignRes.status === 400 && errData?.error) {
            throw new Error(errData.error);
          }
        }
      }

      // Standard encrypted server upload via FormData + XHR progress
      const formData = new FormData();
      formData.append("file", item.file);
      formData.append(
        "title",
        item.filename.replace(/\.[^/.]+$/, "") || "Uploaded File"
      );
      formData.append("category", item.category);

      const postRes = await xhrSend(
        "POST",
        "/api/admin/vault",
        formData,
        {},
        (pct) => patchUploadItem(item.id, { progress: pct }),
        () =>
          patchUploadItem(item.id, {
            status: "processing",
            progress: 95,
          })
      );

      const parsed = (() => {
        try {
          return JSON.parse(postRes.responseText) as {
            error?: string;
            document?: VaultDocument;
          };
        } catch {
          return null;
        }
      })();

      if (postRes.status < 200 || postRes.status >= 300) {
        throw new Error(
          parsed?.error || `Failed to upload ${item.filename} (HTTP ${postRes.status}).`
        );
      }

      patchUploadItem(item.id, {
        status: "done",
        progress: 100,
        document: parsed?.document,
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminVault });
      return true;
    } catch (err) {
      patchUploadItem(item.id, {
        status: "error",
        progress: 0,
        error: err instanceof Error ? err.message : "Upload failed.",
      });
      return false;
    }
  };

  const handleUploadFiles = async (
    files: FileList | File[],
    explicitCategory?: VaultCategory
  ) => {
    const fileList = Array.from(files || []);
    if (fileList.length === 0) return;

    const targetCategory =
      explicitCategory ?? pendingUploadCategoryRef.current ?? uploadCategory;
    pendingUploadCategoryRef.current = null;

    const batchItems: VaultUploadItem[] = fileList.map((file, idx) => {
      const safeName =
        (file.name && file.name.trim()) ||
        `media-${Date.now()}-${idx + 1}`;
      return {
        id: createUploadItemId(),
        file,
        filename: safeName,
        fileSize: file.size,
        mimeType: file.type || "application/octet-stream",
        category: targetCategory,
        progress: 0,
        status: "queued",
      };
    });

    setUploadQueue((prev) => [...batchItems, ...prev.slice(0, 14)]);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    announceBrandPortalStatus({
      tone: "saving",
      label: "Vault Upload",
      detail: `Uploading ${batchItems.length} file${batchItems.length === 1 ? "" : "s"} to Vault...`,
      durationMs: 0,
    });

    let successCount = 0;
    let failCount = 0;
    for (const item of batchItems) {
      const ok = await uploadSingleItem(item);
      if (ok) successCount++;
      else failCount++;
    }

    if (failCount === 0) {
      announceBrandPortalStatus({
        tone: "live",
        label: "Upload Complete",
        detail: `Stored ${successCount} file${successCount === 1 ? "" : "s"} in Vault`,
      });
    } else if (successCount > 0) {
      announceBrandPortalStatus({
        tone: "error",
        label: "Partial Upload",
        detail: `${successCount} stored · ${failCount} failed`,
      });
    } else {
      announceBrandPortalStatus({
        tone: "error",
        label: "Upload Failed",
        detail: "Check the upload tray to retry failed files",
      });
    }
  };

  const handleUploadToFolder = (
    category: VaultCategory,
    droppedFiles?: FileList | File[]
  ) => {
    setUploadCategory(category);
    if (droppedFiles && droppedFiles.length > 0) {
      void handleUploadFiles(droppedFiles, category);
      return;
    }
    pendingUploadCategoryRef.current = category;
    fileInputRef.current?.click();
  };

  const handleRetryUpload = async (id: string) => {
    const target = uploadQueue.find((i) => i.id === id);
    if (!target) return;
    announceBrandPortalStatus({
      tone: "saving",
      label: "Retrying Upload",
      detail: `Uploading ${target.filename} to Vault...`,
      durationMs: 0,
    });
    const ok = await uploadSingleItem(target);
    if (ok) {
      announceBrandPortalStatus({
        tone: "live",
        label: "Retry Complete",
        detail: `Stored ${target.filename} in Vault`,
      });
    } else {
      announceBrandPortalStatus({
        tone: "error",
        label: "Retry Failed",
        detail: `Could not upload ${target.filename}`,
      });
    }
  };

  const handleDismissUploadItem = (id: string) => {
    setUploadQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearUploadTray = () => {
    setUploadQueue((prev) =>
      prev.filter(
        (item) =>
          item.status === "queued" ||
          item.status === "uploading" ||
          item.status === "processing"
      )
    );
  };

  // 3. Edit Metadata Mutation
  const editMutation = useMutation({
    onMutate: (payload) => {
      announceBrandPortalStatus({
        tone: "saving",
        label: "Saving File",
        detail: `Updating "${payload.title}" in Vault...`,
        durationMs: 0,
      });
    },
    mutationFn: async (payload: {
      id: string;
      title: string;
      category: VaultCategory;
      tags: string[];
      notes?: string;
      pinned: boolean;
    }) => {
      const res = await fetch("/api/admin/vault", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData?.error || "Failed to update document metadata."
        );
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminVault });
      announceBrandPortalStatus({
        tone: "live",
        label: "Metadata Updated",
        detail: "Document changes saved in vault registry",
      });
    },
    onError: (err) => {
      announceBrandPortalStatus({
        tone: "error",
        label: "Update Failed",
        detail: err instanceof Error ? err.message : "Failed to update metadata",
      });
    },
  });

  // 4. Pin Toggle Mutation
  const handleTogglePin = async (doc: VaultDocument) => {
    try {
      await editMutation.mutateAsync({
        id: doc.id,
        title: doc.title,
        category: doc.category,
        tags: doc.tags || [],
        notes: doc.notes,
        pinned: !doc.pinned,
      });
    } catch {
      // Handled by onError
    }
  };

  // 5. Delete Mutation
  const deleteMutation = useMutation({
    onMutate: () => {
      announceBrandPortalStatus({
        tone: "saving",
        label: "Deleting File",
        detail: "Removing file and encrypted record...",
        durationMs: 0,
      });
    },
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/vault?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData?.error || "Failed to delete document from vault."
        );
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminVault });
      announceBrandPortalStatus({
        tone: "live",
        label: "Document Removed",
        detail: "File and cryptographic records deleted",
      });
    },
    onError: (err) => {
      announceBrandPortalStatus({
        tone: "error",
        label: "Delete Failed",
        detail: err instanceof Error ? err.message : "Failed to delete document",
      });
    },
  });

  // Filter & Sort
  const filteredDocuments = useMemo(() => {
    let result = documents;

    if (activeCategory !== "all") {
      result = result.filter((d) => d.category === activeCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          (d.originalFilename ?? d.originalFileName ?? "")
            .toLowerCase()
            .includes(q) ||
          (d.tags && d.tags.some((t) => t.toLowerCase().includes(q))) ||
          (d.notes && d.notes.toLowerCase().includes(q))
      );
    }

    return [...result].sort((a, b) => {
      // Pinned documents always float to the top
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;

      switch (sortBy) {
        case "date-asc":
          return (
            new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime()
          );
        case "name":
          return a.title.localeCompare(b.title);
        case "size":
          return (
            (b.fileSize ?? b.fileSizeBytes ?? 0) -
            (a.fileSize ?? a.fileSizeBytes ?? 0)
          );
        case "date-desc":
        default:
          return (
            new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
          );
      }
    });
  }, [documents, activeCategory, searchQuery, sortBy]);

  const storageUsagePercent = Math.min(
    100,
    Math.round((stats.totalSizeBytes / MAX_STORAGE_BYTES) * 100)
  );

  const filterTabs: TabItem<VaultCategory | "all">[] = useMemo(() => {
    return [
      { id: "all", label: "All", badge: documents.length },
      { id: "academic", label: "Academic", badge: categoryMap.academic || 0 },
      {
        id: "government",
        label: "Government",
        badge: categoryMap.government || 0,
      },
      { id: "career", label: "Career", badge: categoryMap.career || 0 },
      { id: "legal", label: "Legal", badge: categoryMap.legal || 0 },
      { id: "personal", label: "Personal", badge: categoryMap.personal || 0 },
    ];
  }, [documents.length, categoryMap]);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Top Header Bar matching Projects & Certificates CRUD */}
      <AdminModuleHeaderBar
        dataCascade
        icon={<HardDrive className="w-4 h-4 sm:w-5 sm:h-5 text-(--text-accent)" />}
        title="Personal Document Vault (My Drive)"
        tooltipLabel="Encrypted Private Cloud Storage"
        tooltipContent="Store, view, and organize official records, diplomas, transcripts of records (TOR), government IDs, contracts, and certifications with AES-256 server-side encryption."
        subtitle={`${documents.length} Total Documents · ${formatBytes(
          stats.totalSizeBytes
        )} of ${formatBytes(MAX_STORAGE_BYTES)} Used`}
        showSubtitleOnMobile
        extraAction={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            fullWidth
            onClick={() => {
              pendingUploadCategoryRef.current = null;
              fileInputRef.current?.click();
            }}
            className="h-10 px-3 sm:px-4 font-mono"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Upload Files</span>
          </Button>
        }
      />

      {/* Row 1: Executive Matrix & Command Split (matching Overview Dashboard layout exactly) */}
      <div
        data-cascade
        className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch"
      >
        {/* Left Anchor: 1-Card Document & Storage Matrix (xl:col-span-7) */}
        <div className="xl:col-span-7 flex flex-col [&>section]:flex-1">
          <section
            aria-label="Vault Storage Matrix"
            className="bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) overflow-hidden shadow-lg h-full"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-px bg-(--border-subtle) h-full">
              {/* Left Hero Anchor: Primary Metric with Circular Icon Badge */}
              <div className="md:col-span-6 bg-(--bg-surface) p-4 sm:p-5 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono uppercase tracking-[0.16em] font-semibold text-(--text-primary) truncate">
                        Total Vault Files
                      </span>
                      <InfoTooltip
                        label="Vault document storage"
                        content="Real-time document count and AES-256-GCM encrypted byte volume stored in your private drive vault."
                      />
                    </div>
                    <p className="text-[10.5px] font-mono text-(--text-muted) truncate mt-0.5">
                      {formatBytes(stats.totalSizeBytes)} of{" "}
                      {formatBytes(MAX_STORAGE_BYTES)} used ({storageUsagePercent}%)
                    </p>
                  </div>

                  <span className="w-8 h-8 rounded-full bg-(--bg-badge-highlight) border border-brand/35 flex items-center justify-center text-(--text-accent) shrink-0">
                    <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </div>

                <div className="space-y-2.5 my-auto">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-display text-5xl sm:text-6xl xl:text-[4.25rem] text-(--text-primary) leading-none tracking-tight">
                      <AnimatedCounter
                        value={
                          stats.totalFiles ??
                          stats.totalDocuments ??
                          documents.length
                        }
                        durationMs={850}
                      />
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 border border-emerald-500/30 font-mono text-emerald-400 tabular-nums px-2 py-0.5 text-[10.5px]">
                      <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                      AES-256 GCM
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] font-mono text-(--text-muted)">
                    <span>
                      Allocated{" "}
                      <strong className="text-(--text-primary) tabular-nums">
                        500 MB
                      </strong>
                    </span>
                    <span aria-hidden="true" className="text-(--border-strong)">
                      ·
                    </span>
                    <span>
                      Used{" "}
                      <strong className="text-(--text-primary) tabular-nums">
                        {formatBytes(stats.totalSizeBytes)}
                      </strong>
                    </span>
                    <span aria-hidden="true" className="text-(--border-strong)">
                      ·
                    </span>
                    <span>
                      Free{" "}
                      <strong className="text-(--text-primary) tabular-nums">
                        {formatBytes(
                          Math.max(0, MAX_STORAGE_BYTES - stats.totalSizeBytes)
                        )}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-(--border-subtle)/60">
                  <div className="flex items-center justify-between text-[9.5px] font-mono uppercase tracking-[0.14em] text-(--text-muted) mb-1.5">
                    <span>Storage Capacity Bar</span>
                    <span className="tabular-nums">{storageUsagePercent}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-(--bg-surface-2) overflow-hidden border border-(--border-subtle)">
                    <div
                      className="h-full bg-linear-to-r from-brand to-amber-500 transition-all duration-500 rounded-full"
                      style={{
                        width: `${Math.max(2, storageUsagePercent)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Right Stack: 2x2 Compact Grid on Mobile (< md), 4-Row Stack on md+ matching AnalyticsKpiGrid */}
              <div className="md:col-span-6 grid grid-cols-2 md:flex md:flex-col gap-px bg-(--border-subtle)">
                {[
                  {
                    cat: "academic" as const,
                    label: "Academic Records",
                    hint: "TOR, Diplomas, Transcripts",
                    count: categoryMap.academic || 0,
                  },
                  {
                    cat: "government" as const,
                    label: "Government IDs",
                    hint: "Passports, Clearances, Valid IDs",
                    count: categoryMap.government || 0,
                  },
                  {
                    cat: "career" as const,
                    label: "Career & Contracts",
                    hint: "Employment, NDAs, COE, Offers",
                    count: categoryMap.career || 0,
                  },
                  {
                    cat: "legal" as const,
                    label: "Legal & Personal",
                    hint: "Tax, Legal, Medical, Private",
                    count:
                      (categoryMap.legal || 0) + (categoryMap.personal || 0),
                  },
                ].map(({ cat, label, hint, count }) => {
                  const isSelected = activeCategory === cat;
                  return (
                    <div
                      key={cat}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        handleSelectCategory(isSelected ? "all" : cat)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectCategory(isSelected ? "all" : cat);
                        }
                      }}
                      className={cn(
                        "flex-1 text-left bg-(--bg-surface) hover:bg-(--bg-surface-2)/75 px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col justify-between gap-1.5 cursor-pointer transition-colors duration-200 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand select-none relative overflow-hidden border-l-2 border-l-transparent",
                        isSelected &&
                          "bg-(--bg-surface-2) border-l-brand"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5 sm:gap-2 text-(--text-muted) w-full">
                        <div className="flex items-center gap-1 min-w-0">
                          <span
                            className={cn(
                              "text-[9.5px] sm:text-[10.5px] font-mono uppercase tracking-[0.12em] sm:tracking-[0.15em] truncate transition-colors",
                              isSelected
                                ? "text-(--text-accent) font-semibold"
                                : "group-hover:text-(--text-primary)"
                            )}
                          >
                            {label}
                          </span>
                          <span className="hidden sm:inline-flex">
                            <InfoTooltip
                              label={label}
                              content={`Filter and inspect all encrypted ${label.toLowerCase()} stored in your private vault.`}
                            />
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <span className="text-(--text-accent)">
                            {getCategoryIcon(cat, "w-3.5 h-3.5")}
                          </span>
                          <ArrowUpRight
                            className="hidden sm:inline w-3.5 h-3.5 text-(--text-muted) opacity-75 group-hover:opacity-100 group-hover:text-(--text-accent) group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                            aria-hidden="true"
                          />
                        </span>
                      </div>

                      <div className="flex items-end justify-between gap-2 sm:gap-3 w-full">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                            <span className="font-display text-xl sm:text-3xl text-(--text-primary) leading-none">
                              <AnimatedCounter value={count} durationMs={900} />
                            </span>
                            <span className="text-[10px] sm:text-[10.5px] font-mono text-(--text-muted)">
                              {count === 1 ? "file" : "files"}
                            </span>
                          </div>
                          <span className="text-[10px] sm:text-[10.5px] text-(--text-muted) block mt-0.5 sm:mt-1 truncate">
                            {hint}
                          </span>
                        </div>

                        <span className="hidden sm:inline-flex shrink-0">
                          <StatusPill
                            label={cat}
                            variant={getCategoryVariant(cat)}
                            size="xs"
                          />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Vault Command Card matching AnalyticsCommandCard */}
        <div className="xl:col-span-5 flex flex-col [&>section]:flex-1">
          <section
            aria-label="Vault Command & Upload Operations"
            className="bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 shadow-lg h-full"
          >
            {/* Header: Non-shifting single-row toolbar matching AnalyticsCommandCard */}
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-(--border-subtle)">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-(--radius-control) bg-(--bg-badge-highlight) border border-brand/35 flex items-center justify-center text-(--text-accent) shrink-0">
                  <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-mono uppercase tracking-[0.14em] font-semibold text-(--text-primary) truncate">
                      Vault Command &amp; Storage
                    </span>
                    <InfoTooltip
                      label="About vault storage & encryption"
                      content="Client-authenticated binary storage with AES-256-GCM encryption. Drop files into this panel to stage them directly to cloud storage."
                      side="bottom"
                    />
                  </div>
                  <p
                    suppressHydrationWarning
                    className="text-[10px] font-mono text-(--text-muted) truncate"
                  >
                    {documents.length} files · {formatBytes(stats.totalSizeBytes)} allocated
                  </p>
                </div>
              </div>

              {/* Fixed Control Cluster matching AnalyticsCommandCard */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant={activeCategory !== "all" || searchQuery ? "secondary" : "ghost"}
                  size="sm"
                  disabled={activeCategory === "all" && !searchQuery}
                  onClick={() => {
                    setActiveCategory("all");
                    setSearchQuery("");
                  }}
                  aria-label="Reset vault filters"
                  className={cn(
                    "h-7.5 px-2.5 text-[10px] font-mono transition-opacity",
                    activeCategory !== "all" || searchQuery
                      ? "opacity-100 border-brand/40 text-(--text-accent)"
                      : "opacity-35"
                  )}
                >
                  <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                  <span className="hidden min-[380px]:inline">Reset</span>
                </Button>

                <Tooltip content="Sync live vault contents" side="bottom">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() =>
                      queryClient.invalidateQueries({
                        queryKey: queryKeys.adminVault,
                      })
                    }
                    aria-label="Refresh vault documents"
                    className="h-7.5 w-7.5"
                  >
                    <RefreshCw className="w-3 h-3 text-(--text-accent)" />
                  </Button>
                </Tooltip>
              </div>
            </div>

            {/* Center Drag & Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                handleUploadFiles(e.dataTransfer.files);
              }}
              className={cn(
                "border-2 border-dashed rounded-(--radius-card) p-4 sm:p-5 transition-all text-center flex flex-col items-center justify-center gap-2.5 my-auto",
                isDragOver
                  ? "border-brand bg-brand/5 scale-[1.01]"
                  : "border-(--border-subtle) bg-(--bg-surface-2)/40 hover:border-brand/40"
              )}
            >
              <span className="w-10 h-10 rounded-xl bg-brand/10 border border-brand/25 flex items-center justify-center text-(--text-accent) shadow-xs">
                <UploadCloud className="w-5 h-5" />
              </span>
              <div className="space-y-0.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-(--text-primary)">
                  {isUploading
                    ? "Uploading & Encrypting Files..."
                    : "Drop Files Here to Store"}
                </p>
                <p className="text-[10.5px] text-(--text-muted) font-mono">
                  Images, Videos, Audio, PDF, Docs, Archives &amp; Files (up to 50 MB each)
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <DropdownPopover
                  portal
                  align="center"
                  minWidth={210}
                  estimatedHeight={200}
                  trigger={({ isOpen, toggle }) => {
                    const currentCat =
                      CATEGORIES.find((c) => c.id === uploadCategory) ??
                      CATEGORIES[0];
                    return (
                      <button
                        type="button"
                        onClick={toggle}
                        aria-label="Select destination category"
                        aria-expanded={isOpen}
                        className={cn(
                          "h-8 px-2.5 rounded-(--radius-control) border text-xs font-mono inline-flex items-center gap-1.5 transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand",
                          isOpen
                            ? "border-brand bg-(--bg-badge-highlight) text-(--text-primary)"
                            : "border-(--border-subtle) bg-(--bg-surface-2) text-(--text-primary) hover:border-brand/60"
                        )}
                      >
                        <span className="text-(--text-accent)">
                          {getCategoryIcon(currentCat.id, "w-3.5 h-3.5")}
                        </span>
                        <span className="font-medium text-[11px]">
                          {currentCat.label}
                        </span>
                        <ChevronDown
                          className={cn(
                            "w-3 h-3 text-(--text-muted) transition-transform duration-200",
                            isOpen && "rotate-180 text-(--text-accent)"
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  }}
                >
                  {({ close }) => (
                    <div
                      role="menu"
                      aria-label="Select destination category"
                      className="p-1.5 space-y-0.5 bg-(--bg-surface-elevated)"
                    >
                      {CATEGORIES.map((cat) => {
                        const isSelected = cat.id === uploadCategory;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={isSelected}
                            onClick={() => {
                              setUploadCategory(cat.id);
                              close();
                            }}
                            className={cn(
                              "w-full px-2.5 py-1.5 rounded-(--radius-control) text-xs font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer",
                              isSelected
                                ? "bg-(--bg-badge-highlight) text-(--text-accent) font-semibold"
                                : "text-(--text-primary) hover:bg-(--bg-surface-2)"
                            )}
                          >
                            <span className="inline-flex items-center gap-2">
                              <span className="text-(--text-accent)">
                                {getCategoryIcon(cat.id, "w-3.5 h-3.5")}
                              </span>
                              <span>{cat.label}</span>
                            </span>
                            {isSelected && (
                              <Check
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </DropdownPopover>

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    pendingUploadCategoryRef.current = null;
                    fileInputRef.current?.click();
                  }}
                  className="h-8 px-3 text-xs gap-1.5 font-mono"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Browse Files</span>
                </Button>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={(e) =>
                    e.target.files && handleUploadFiles(e.target.files)
                  }
                  className="sr-only"
                />
              </div>
            </div>

            {/* Operations & Reports Footer matching AnalyticsCommandCard */}
            <div className="pt-2.5 border-t border-(--border-subtle) flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] sm:text-[10.5px] font-mono text-(--text-muted)">
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Cipher: AES-256-GCM
              </span>
              <span>Capacity: 500 MB Encrypted</span>
            </div>
          </section>
        </div>
      </div>

      {/* Row 2: Responsive Filter & Search Toolbar (Zero Mobile Cramping, Unified Desktop Row) */}
      <div
        data-cascade
        className="bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) p-3 sm:px-5 sm:py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3"
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          {/* Mobile (< sm): Full-width Pill Dropdown Filter with zero gap */}
          <div className="sm:hidden flex-1 min-w-0">
            <DropdownPopover
              portal
              align="start"
              className="flex w-full"
              minWidth={210}
              estimatedHeight={240}
              trigger={({ isOpen, toggle }) => {
                const activeFilter =
                  filterTabs.find((t) => t.id === activeCategory) ??
                  filterTabs[0];
                return (
                  <button
                    type="button"
                    onClick={toggle}
                    aria-label="Filter vault documents"
                    aria-expanded={isOpen}
                    className={cn(
                      "w-full h-9 px-3.5 rounded-full border text-xs leading-none font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                      isOpen
                        ? "border-brand bg-(--bg-badge-highlight) text-(--text-primary)"
                        : "border-(--border-strong) bg-(--bg-surface-2) text-(--text-primary) hover:border-brand/60"
                    )}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 leading-none">
                      <ListFilter
                        className="w-3.5 h-3.5 text-(--text-accent) shrink-0"
                        aria-hidden="true"
                      />
                      <span className="uppercase tracking-wider font-medium leading-none truncate">
                        {activeFilter.label}
                      </span>
                      <span className="text-xs leading-none font-mono text-(--text-accent) tabular-nums shrink-0">
                        ({activeFilter.badge ?? 0})
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "w-3.5 h-3.5 text-(--text-muted) transition-transform duration-200 shrink-0",
                        isOpen && "rotate-180 text-(--text-accent)"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                );
              }}
            >
              {({ close }) => (
                <div
                  role="menu"
                  aria-label="Filter vault documents"
                  className="p-1.5 space-y-0.5 bg-(--bg-surface-elevated)"
                >
                  {filterTabs.map((tab) => {
                    const selected = tab.id === activeCategory;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          handleSelectCategory(tab.id);
                          close();
                        }}
                        className={cn(
                          "w-full px-2.5 py-2 rounded-(--radius-control) text-xs font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer",
                          selected
                            ? "bg-(--bg-badge-highlight) text-(--text-accent) font-semibold"
                            : "text-(--text-primary) hover:bg-(--bg-surface-2)"
                        )}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Check
                            className={cn(
                              "w-3.5 h-3.5",
                              selected ? "opacity-100" : "opacity-0"
                            )}
                            aria-hidden="true"
                          />
                          <span className="uppercase tracking-wider">
                            {tab.label}
                          </span>
                        </span>
                        <span className="text-[11px] font-mono text-(--text-muted) tabular-nums">
                          {tab.badge ?? 0}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </DropdownPopover>
          </div>

          {/* Tablet & Desktop (>= sm): Reusable Segmented Tabs */}
          <div className="hidden sm:block min-w-0 overflow-x-auto">
            <Tabs
              items={filterTabs}
              value={activeCategory}
              onChange={handleSelectCategory}
              ariaLabel="Filter vault documents"
              size="sm"
              variant="accent"
            />
          </div>

          {/* Mobile/Tablet Sort & View Controls inline with Filter Row (< lg) */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            <DropdownPopover
              portal
              align="end"
              minWidth={170}
              estimatedHeight={160}
              trigger={({ isOpen, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-label="Sort documents"
                  aria-expanded={isOpen}
                  className={cn(
                    "h-8.5 px-2.5 rounded-(--radius-control) border text-xs font-mono inline-flex items-center gap-1.5 transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand",
                    isOpen
                      ? "border-brand bg-(--bg-badge-highlight) text-(--text-primary)"
                      : "border-(--border-subtle) bg-(--bg-surface-2) text-(--text-primary) hover:border-brand/60"
                  )}
                >
                  <ArrowUpDown className="w-3 h-3 text-(--text-muted)" />
                  <ChevronDown
                    className={cn(
                      "w-3 h-3 text-(--text-muted) transition-transform duration-200",
                      isOpen && "rotate-180 text-(--text-accent)"
                    )}
                    aria-hidden="true"
                  />
                </button>
              )}
            >
              {({ close }) => (
                <div
                  role="menu"
                  aria-label="Sort documents"
                  className="p-1.5 space-y-0.5 bg-(--bg-surface-elevated)"
                >
                  {SORT_OPTIONS.map((opt) => {
                    const isSelected = opt.id === sortBy;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setSortBy(opt.id);
                          close();
                        }}
                        className={cn(
                          "w-full px-2.5 py-1.5 rounded-(--radius-control) text-xs font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer",
                          isSelected
                            ? "bg-(--bg-badge-highlight) text-(--text-accent) font-semibold"
                            : "text-(--text-primary) hover:bg-(--bg-surface-2)"
                        )}
                      >
                        <span>{opt.label}</span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </DropdownPopover>

            <ViewToggle
              value={viewMode}
              onChange={setViewMode}
              options={VIEW_MODE_OPTIONS}
              ariaLabel="Toggle vault view mode"
              size="sm"
            />
          </div>
        </div>

        {/* Search Input (full-width on mobile/tablet, compact inline on desktop) + Desktop Sort/View */}
        <div className="flex items-center gap-2 w-full lg:w-auto shrink-0">
          <div className="relative flex-1 lg:w-48 lg:flex-initial">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-(--text-muted)" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vault documents..."
              aria-label="Search vault documents"
              className="w-full h-9 lg:h-8.5 pl-8 pr-7 text-xs bg-(--bg-surface-2) border border-(--border-subtle) rounded-(--radius-control) text-(--text-primary) focus:border-brand focus:outline-none placeholder:text-(--text-muted) font-mono"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-(--text-muted) hover:text-(--text-primary) cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Desktop Sort Dropdown & ViewToggle (>= lg) */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <DropdownPopover
              portal
              align="end"
              minWidth={170}
              estimatedHeight={160}
              trigger={({ isOpen, toggle }) => {
                const currentSort =
                  SORT_OPTIONS.find((s) => s.id === sortBy) ?? SORT_OPTIONS[0];
                return (
                  <button
                    type="button"
                    onClick={toggle}
                    aria-label="Sort documents"
                    aria-expanded={isOpen}
                    className={cn(
                      "h-8.5 px-2.5 rounded-(--radius-control) border text-xs font-mono inline-flex items-center gap-1.5 transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand",
                      isOpen
                        ? "border-brand bg-(--bg-badge-highlight) text-(--text-primary)"
                        : "border-(--border-subtle) bg-(--bg-surface-2) text-(--text-primary) hover:border-brand/60"
                    )}
                  >
                    <ArrowUpDown className="w-3 h-3 text-(--text-muted)" />
                    <span>{currentSort.label}</span>
                    <ChevronDown
                      className={cn(
                        "w-3 h-3 text-(--text-muted) transition-transform duration-200",
                        isOpen && "rotate-180 text-(--text-accent)"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                );
              }}
            >
              {({ close }) => (
                <div
                  role="menu"
                  aria-label="Sort documents"
                  className="p-1.5 space-y-0.5 bg-(--bg-surface-elevated)"
                >
                  {SORT_OPTIONS.map((opt) => {
                    const isSelected = opt.id === sortBy;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setSortBy(opt.id);
                          close();
                        }}
                        className={cn(
                          "w-full px-2.5 py-1.5 rounded-(--radius-control) text-xs font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer",
                          isSelected
                            ? "bg-(--bg-badge-highlight) text-(--text-accent) font-semibold"
                            : "text-(--text-primary) hover:bg-(--bg-surface-2)"
                        )}
                      >
                        <span>{opt.label}</span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </DropdownPopover>

            <ViewToggle
              value={viewMode}
              onChange={setViewMode}
              options={VIEW_MODE_OPTIONS}
              ariaLabel="Toggle vault view mode"
              size="sm"
            />
          </div>
        </div>
      </div>

      {/* Row 3: Folder Directory in All Tab (when not searching) vs Documents Grid/Table */}
      <TabPanel activeKey={activeCategory}>
        {activeCategory !== "all" && (() => {
          const activeFolder = CATEGORIES.find((c) => c.id === activeCategory);
          const folderBytes = filteredDocuments.reduce(
            (sum, d) => sum + (d.fileSize ?? d.fileSizeBytes ?? 0),
            0
          );
          return (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-(--radius-card) bg-(--bg-surface) border border-(--border-subtle)">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => handleSelectCategory("all")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-(--radius-control) bg-(--bg-surface-2) border border-(--border-subtle) hover:border-brand/55 text-[11px] font-mono text-(--text-primary) hover:text-(--text-accent) transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                  <span>All Folders</span>
                </button>
                <ChevronRight
                  className="w-3.5 h-3.5 text-(--text-muted) shrink-0"
                  aria-hidden="true"
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-(--text-primary) truncate">
                  <span className="text-(--text-accent) shrink-0">
                    {getCategoryIcon(activeCategory, "w-3.5 h-3.5")}
                  </span>
                  <span className="truncate">
                    {activeFolder?.label ?? activeCategory}
                  </span>
                </span>
                <span className="hidden sm:inline text-[11px] font-mono text-(--text-muted) tabular-nums shrink-0">
                  · {filteredDocuments.length}{" "}
                  {filteredDocuments.length === 1 ? "file" : "files"} ·{" "}
                  {formatBytes(folderBytes)}
                </span>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleUploadToFolder(activeCategory)}
                className="h-7.5 px-2.5 text-[11px] gap-1.5 font-mono shrink-0"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                <span>Upload to Folder</span>
              </Button>
            </div>
          );
        })()}

        {activeCategory === "all" && !searchQuery.trim() ? (
          <VaultFolderView
            folders={CATEGORIES}
            documents={documents}
            viewMode={viewMode}
            sortBy={sortBy}
            onOpenFolder={(cat) => handleSelectCategory(cat)}
            onUploadToFolder={handleUploadToFolder}
            formatBytes={formatBytes}
          />
        ) : filteredDocuments.length === 0 ? (
          <div
            data-cascade
            className="p-10 sm:p-16 text-center border border-dashed border-(--border-subtle) rounded-(--radius-card) bg-(--bg-surface)/40 flex flex-col items-center justify-center gap-3"
          >
            <FolderOpen
              className="w-10 h-10 sm:w-12 sm:h-12 text-(--text-muted) opacity-50"
              aria-hidden="true"
            />
            <h4 className="text-sm font-semibold uppercase tracking-wider text-(--text-primary)">
              No documents in this view
            </h4>
            <p className="text-xs text-(--text-muted) max-w-sm mx-auto">
              {searchQuery || activeCategory !== "all"
                ? "No vault files match your filter criteria."
                : "Store your TOR, diploma, certifications, and contracts safely in this vault."}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="mt-2 text-xs gap-1.5 font-mono"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Upload Document</span>
            </Button>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
            {filteredDocuments.map((doc) => (
              <div key={doc.id} data-cascade data-vault-doc-id={doc.id}>
                <VaultDocumentCard
                  document={doc}
                  onPreview={(d) => setPreviewDoc(d)}
                  onEdit={(d) => setEditingDoc(d)}
                  onTogglePin={handleTogglePin}
                  onDelete={(d) => setDeletingDoc(d)}
                  formatBytes={formatBytes}
                />
              </div>
            ))}
          </div>
        ) : (
          <div data-cascade>
            {/* Mobile (< md): Stacked Zero-Overflow List Cards matching Projects/Certificates CRUD */}
            <div className="md:hidden space-y-3">
              {filteredDocuments.map((doc) => {
                const docFilename =
                  doc.originalFilename ?? doc.originalFileName ?? "";
                return (
                  <article
                    key={doc.id}
                    className="bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) p-3.5 space-y-3 shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      className="flex items-start gap-3 w-full text-left min-w-0 cursor-pointer group"
                    >
                      <span className="w-9 h-9 rounded-(--radius-control) bg-(--bg-surface-2) border border-(--border-subtle) flex items-center justify-center text-(--text-accent) shrink-0 mt-0.5">
                        {getVaultFileKindIcon(doc, "w-4 h-4")}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusPill
                            label={doc.category}
                            variant={getCategoryVariant(doc.category)}
                            size="xs"
                          />
                          {doc.pinned && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/35 text-[9.5px] font-mono uppercase">
                              <Pin className="w-2.5 h-2.5 fill-current" />
                              Pinned
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-semibold text-(--text-primary) group-hover:text-(--text-accent) transition-colors line-clamp-2 leading-snug">
                          {doc.title}
                        </h4>
                        <p className="text-[11px] font-mono text-(--text-muted) truncate">
                          {formatBytes(doc.fileSize ?? doc.fileSizeBytes ?? 0)}{" "}
                          · {new Date(doc.uploadedAt).toLocaleDateString()}
                          {docFilename ? ` · ${docFilename}` : ""}
                        </p>
                      </div>
                    </button>

                    <div className="pt-2.5 border-t border-(--border-subtle)/60 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <IconActionButton
                          label="Preview"
                          size="compact"
                          onClick={() => setPreviewDoc(doc)}
                          icon={<Eye className="w-3.5 h-3.5" />}
                        />
                        <IconActionButton
                          label="Edit Info"
                          size="compact"
                          onClick={() => setEditingDoc(doc)}
                          icon={<Edit2 className="w-3.5 h-3.5" />}
                        />
                        <a
                          href={`/api/admin/vault/file/${doc.id}?download=true`}
                          download={docFilename || "document"}
                          className="h-8.5 w-8.5 rounded-full inline-flex items-center justify-center bg-(--bg-surface-2) hover:bg-(--bg-badge-highlight) border border-(--border-strong) hover:border-brand text-(--text-muted) hover:text-(--text-accent) transition-all duration-200 cursor-pointer"
                          title="Download Document"
                          aria-label="Download Document"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      </div>

                      <IconActionButton
                        label="Delete"
                        size="compact"
                        intent="danger"
                        onClick={() => setDeletingDoc(doc)}
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                      />
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Tablet & Desktop (>= md): Sleek Table List View */}
            <div className="hidden md:block bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) overflow-x-auto shadow-xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-(--border-subtle) bg-(--bg-surface-2) text-(--text-muted) font-mono uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4 font-semibold">Title &amp; Filename</th>
                    <th className="py-3 px-4 font-semibold">Category</th>
                    <th className="py-3 px-4 font-semibold">Size</th>
                    <th className="py-3 px-4 font-semibold">Uploaded</th>
                    <th className="py-3 px-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--border-subtle)">
                  {filteredDocuments.map((doc) => {
                    const docFilename =
                      doc.originalFilename ?? doc.originalFileName ?? "";
                    return (
                      <tr
                        key={doc.id}
                        className="hover:bg-(--bg-surface-2)/60 transition-colors group"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            {doc.pinned && (
                              <span className="p-1 rounded bg-amber-500/20 text-amber-400 border border-amber-500/40 shrink-0">
                                <Pin className="w-3 h-3 text-amber-400 fill-current" />
                              </span>
                            )}
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(doc)}
                                className="font-semibold text-(--text-primary) hover:text-(--text-accent) text-left truncate max-w-xs block cursor-pointer transition-colors"
                              >
                                {doc.title}
                              </button>
                              <span className="text-[11px] font-mono text-(--text-muted) truncate max-w-xs block">
                                {docFilename}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <StatusPill
                            label={doc.category}
                            variant={getCategoryVariant(doc.category)}
                            size="xs"
                          />
                        </td>
                        <td className="py-3 px-4 font-mono text-(--text-muted) text-[11px] whitespace-nowrap">
                          {formatBytes(doc.fileSize ?? doc.fileSizeBytes ?? 0)}
                        </td>
                        <td className="py-3 px-4 font-mono text-(--text-muted) text-[11px] whitespace-nowrap">
                          {new Date(doc.uploadedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <IconActionButton
                              label="Preview"
                              size="compact"
                              onClick={() => setPreviewDoc(doc)}
                              icon={<Eye className="w-3.5 h-3.5" />}
                            />
                            <IconActionButton
                              label="Edit Info"
                              size="compact"
                              onClick={() => setEditingDoc(doc)}
                              icon={<Edit2 className="w-3.5 h-3.5" />}
                            />
                            <a
                              href={`/api/admin/vault/file/${doc.id}?download=true`}
                              download={docFilename || "document"}
                              className="h-8.5 w-8.5 rounded-full inline-flex items-center justify-center bg-(--bg-surface-2) hover:bg-(--bg-badge-highlight) border border-(--border-strong) hover:border-brand text-(--text-muted) hover:text-(--text-accent) transition-all duration-200 cursor-pointer"
                              title="Download Document"
                              aria-label="Download Document"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>
                            <IconActionButton
                              label="Delete"
                              size="compact"
                              intent="danger"
                              onClick={() => setDeletingDoc(doc)}
                              icon={<Trash2 className="w-3.5 h-3.5" />}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </TabPanel>

      {/* Viewer Modal */}
      <VaultViewerModal
        document={previewDoc}
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
      />

      {/* Edit Metadata Modal */}
      <VaultEditModal
        document={editingDoc}
        open={Boolean(editingDoc)}
        onClose={() => setEditingDoc(null)}
        onSave={async (updated) => {
          await editMutation.mutateAsync(updated);
        }}
      />

      {/* Delete Confirmation Modal */}
      {deletingDoc && (
        <ConfirmModal
          open={Boolean(deletingDoc)}
          title="Delete Document from Vault?"
          description={`Permanently delete "${deletingDoc.title}" (${
            deletingDoc.originalFilename ??
            deletingDoc.originalFileName ??
            "document"
          }) from your private vault? The binary file and metadata records will be removed.`}
          confirmLabel="Permanently Delete"
          variant="danger"
          onConfirm={async () => {
            await deleteMutation.mutateAsync(deletingDoc.id);
            setDeletingDoc(null);
          }}
          onCancel={() => setDeletingDoc(null)}
        />
      )}
      {/* Google Drive-Style Floating Upload Progress Tray */}
      <VaultUploadTray
        items={uploadQueue}
        onRetry={handleRetryUpload}
        onOpenDocument={(doc) => setPreviewDoc(doc)}
        onDismissItem={handleDismissUploadItem}
        onClearAll={handleClearUploadTray}
      />
    </div>
  );
}
