"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Certificate, CertificateCategory } from "@/types/portfolio";
import { AdminMobileStepView } from "@/components/admin/AdminMobileStepView";
import { Button } from "@/components/ui/Button";
import { IconActionButton } from "@/components/ui/ActionButtons";
import {
  ActionMenuButton,
  buildReorderMenuItems,
} from "@/components/ui/ActionMenuButton";
import {
  FieldWrapper,
  MessageField,
  SubjectField,
  TextField,
} from "@/components/ui/fields";
import { PdfThumbnailPreview } from "@/components/common/PdfThumbnailPreview";
import { renderPdfFileToThumbnail } from "@/lib/pdfThumbnail";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { validateProjectYear } from "@/lib/validation";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  FileText,
  ImageIcon,
  Loader2,
  RotateCcw,
  Star,
  Trash2,
  Upload,
} from "lucide-react";

export type CertificateDetailStep = 0 | 1 | 2;

const CERTIFICATE_STEPS: readonly {
  step: CertificateDetailStep;
  shortCode: string;
  shortTitle: string;
  heading: string;
  subtitle: string;
}[] = [
  {
    step: 0,
    shortCode: "01",
    shortTitle: "Info",
    heading: "01 · Identity & Classification",
    subtitle: "Title, Category, Issuing Authority & Dates",
  },
  {
    step: 1,
    shortCode: "02",
    shortTitle: "Details",
    heading: "02 · Credential Details",
    subtitle: "Credential ID & Demonstrated Competencies",
  },
  {
    step: 2,
    shortCode: "03",
    shortTitle: "Media",
    heading: "03 · Document & Preview File",
    subtitle: "PDF (Auto-Cover) or High-Res Image Scan",
  },
];

/** Maps a validation error message onto its owning step (`01..03`). */
export function classifyCertificateErrorStep(
  errorMessage: string
): CertificateDetailStep {
  const lower = errorMessage.toLowerCase();
  if (
    lower.includes("file") ||
    lower.includes("preview") ||
    lower.includes("url")
  ) {
    return 2;
  }
  if (lower.includes("description") || lower.includes("credential id")) {
    return 1;
  }
  return 0;
}

export interface CertificateDetailEditorProps {
  certificate: Certificate;
  index: number;
  totalCount: number;
  activeStep: CertificateDetailStep;
  onChangeStep: (step: CertificateDetailStep) => void;
  forceTouched: boolean;
  errors?: string[];
  isFileDirty?: boolean;
  canRevertFile?: boolean;
  pendingFile: File | null;
  stagedPreviewUrl: string | null;
  onBack: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onUpdateField: <K extends keyof Certificate>(
    field: K,
    value: Certificate[K]
  ) => void;
  onPendingFileChange: (
    file: File | null,
    thumbnailFile: File | null,
    previewUrl: string | null
  ) => void;
  onRevertFile: () => void;
  onClearFile: () => void;
}

const CATEGORIES: {
  id: CertificateCategory;
  label: string;
  shortLabel: string;
}[] = [
  { id: "academic", label: "Academic Honors & Degrees", shortLabel: "Academic" },
  { id: "analytics", label: "Business Analytics & Data", shortLabel: "Analytics" },
  { id: "fullstack", label: "Full-Stack Architecture", shortLabel: "Full-Stack" },
  { id: "industry", label: "Industry Certifications", shortLabel: "Industry" },
];

/**
 * Focused Single-Credential Drill-Down Workspace matching `ProjectDetailEditor`:
 * - Desktop (`>= lg`): All 3 clean Profile-style section cards + bottom Back bar.
 * - Mobile / Tablet (`< lg`): Guided 3-step view (`01 Info · 02 Details · 03 Media`)
 *   with error indicators and zero-overflow bottom Prev/Next/Done navigation.
 * - Uploading a PDF automatically rasterizes Page 1 into a crisp WebP cover preview.
 */
export function CertificateDetailEditor({
  certificate,
  index,
  totalCount,
  activeStep,
  onChangeStep,
  forceTouched,
  errors = [],
  isFileDirty = false,
  canRevertFile = false,
  pendingFile,
  stagedPreviewUrl,
  onBack,
  onMoveUp,
  onMoveDown,
  onDelete,
  onUpdateField,
  onPendingFileChange,
  onRevertFile,
  onClearFile,
}: CertificateDetailEditorProps) {
  const isMobileOrTablet = useMediaQuery("(max-width: 1023px)");
  const [stepDirection, setStepDirection] = useState<"forward" | "back">(
    "forward"
  );
  const [generatingThumb, setGeneratingThumb] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const isPublished = certificate.published !== false;
  const hasFileUrl = Boolean(certificate.fileUrl?.trim());
  const isPdf =
    pendingFile?.type === "application/pdf" ||
    (hasFileUrl &&
      (certificate.fileType === "pdf" ||
        certificate.fileUrl.toLowerCase().endsWith(".pdf")));

  const savedImageCandidate =
    certificate.thumbnailUrl?.trim() ||
    (!isPdf && hasFileUrl ? certificate.fileUrl : "");

  const switchStep = (nextStep: CertificateDetailStep) => {
    if (nextStep === activeStep) return;
    setStepDirection(nextStep > activeStep ? "forward" : "back");
    onChangeStep(nextStep);
  };

  const stepHasError: Record<CertificateDetailStep, boolean> = {
    0: false,
    1: false,
    2: false,
  };
  if (forceTouched && errors.length > 0) {
    for (const err of errors) {
      stepHasError[classifyCertificateErrorStep(err)] = true;
    }
  }

  const mobileSteps = CERTIFICATE_STEPS.map((item) => ({
    code: item.shortCode,
    shortTitle: item.shortTitle,
    ariaLabel: `${item.shortCode} ${item.shortTitle}`,
    hasError: stepHasError[item.step],
  }));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const isPdfFile =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    const isImageFile = file.type.startsWith("image/");

    if (!isPdfFile && !isImageFile) {
      setUploadError(
        "Unsupported format. Choose a PDF (.pdf) or image (.png, .jpg, .webp, .avif)."
      );
      return;
    }

    const maxBytes = isPdfFile ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setUploadError(
        isPdfFile
          ? "PDF document must not exceed 10 MB."
          : "Image scan must not exceed 5 MB."
      );
      return;
    }

    setUploadError(null);

    if (isImageFile) {
      const url = URL.createObjectURL(file);
      onPendingFileChange(file, null, url);
      return;
    }

    // PDF file: stage immediately and rasterize Page 1 into a crisp WebP cover image
    onPendingFileChange(file, null, null);
    setGeneratingThumb(true);
    try {
      const { file: thumbFile, previewUrl } = await renderPdfFileToThumbnail(
        file,
        { maxWidth: 960, quality: 0.86 }
      );
      onPendingFileChange(file, thumbFile, previewUrl);
    } catch {
      // Keep the PDF staged; live viewer & PdfThumbnailPreview still handle fallback cleanly
      onPendingFileChange(file, null, null);
    } finally {
      setGeneratingThumb(false);
    }
  };

  const renderPanelHeader = (stepMeta: (typeof CERTIFICATE_STEPS)[number]) => (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2 border-b border-(--border-subtle) pb-3">
      <span className="font-display text-lg sm:text-xl uppercase tracking-tight text-(--text-primary) block">
        {stepMeta.heading}
      </span>
      <span className="text-[11px] font-mono text-(--text-muted)">
        {stepMeta.subtitle}
      </span>
    </div>
  );

  const panel01Body = (
    <div className="space-y-4">
      <SubjectField
        id={`cert-${certificate.id}-title`}
        label="Certificate Title"
        value={certificate.title}
        onChange={(val) => onUpdateField("title", val)}
        placeholder="e.g. Google Advanced Data Analytics Professional Certificate"
        required
        minLength={3}
        maxLength={120}
        showCounter
        showIcon={false}
        forceTouched={forceTouched}
      />

      {/* Category Pill Radio Selector */}
      <FieldWrapper
        id={`cert-${certificate.id}-category`}
        label="Credential Category"
        required
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {CATEGORIES.map((cat) => {
            const isSelected = certificate.category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onUpdateField("category", cat.id)}
                className={cn(
                  "p-2.5 sm:p-3 rounded-(--radius-control) border text-left transition-all cursor-pointer font-mono select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                  isSelected
                    ? "border-brand bg-(--bg-badge-highlight) text-(--text-primary) ring-1 ring-brand/50 shadow-xs"
                    : "border-(--border-subtle) bg-(--bg-surface-2) text-(--text-secondary) hover:border-(--border-strong) hover:text-(--text-primary)"
                )}
              >
                <span className="text-xs font-semibold block truncate">
                  {cat.shortLabel}
                </span>
                <span className="text-[10px] text-(--text-muted) block truncate mt-0.5">
                  {cat.id}
                </span>
              </button>
            );
          })}
        </div>
      </FieldWrapper>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <TextField
          id={`cert-${certificate.id}-issuer`}
          className="md:col-span-6"
          label="Issuing Organization"
          value={certificate.issuer}
          onChange={(val) => onUpdateField("issuer", val)}
          placeholder="e.g. Laguna University (LU) / Coursera"
          required
          minLength={2}
          maxLength={100}
          showCounter
          forceTouched={forceTouched}
        />
        <TextField
          id={`cert-${certificate.id}-issue-date`}
          className="md:col-span-3"
          label="Issue Date"
          value={certificate.issueDate}
          onChange={(val) => onUpdateField("issueDate", val)}
          validate={(val) =>
            validateProjectYear(val, `Certificate #${index + 1} Issue Date`)
          }
          placeholder="e.g. 2026-03"
          required
          minLength={2}
          maxLength={20}
          mono
          forceTouched={forceTouched}
        />
        <TextField
          id={`cert-${certificate.id}-expiry-date`}
          className="md:col-span-3"
          label="Expiry Date"
          value={certificate.expiryDate || ""}
          onChange={(val) => onUpdateField("expiryDate", val || undefined)}
          placeholder="Optional"
          required={false}
          maxLength={40}
          mono
        />
      </div>
    </div>
  );

  const panel02Body = (
    <div className="space-y-4">
      <TextField
        id={`cert-${certificate.id}-credential-id`}
        label="Credential ID"
        value={certificate.credentialId || ""}
        onChange={(val) => onUpdateField("credentialId", val || undefined)}
        placeholder="e.g. LU:AA-CE-196.01.39"
        required={false}
        maxLength={80}
        mono
      />

      <MessageField
        id={`cert-${certificate.id}-description`}
        label="Description & Key Competencies"
        value={certificate.description || ""}
        onChange={(val) => onUpdateField("description", val || undefined)}
        placeholder="Highlights of demonstrated competencies, curriculum, and academic review outcomes..."
        required={false}
        maxLength={280}
        rows={3}
      />
    </div>
  );

  const hasAnyFile = Boolean(pendingFile || hasFileUrl);

  const panel03Body = (
    <div className="space-y-4">
      {uploadError && (
        <div
          role="alert"
          className="p-3 text-xs rounded-(--radius-control) bg-rose-500/12 text-rose-400 border border-rose-500/30 font-mono"
        >
          {uploadError}
        </div>
      )}

      <div
        className={cn(
          "flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-6 p-4 sm:p-5 rounded-(--radius-card) border border-dashed bg-(--bg-surface-2)/40 transition-colors",
          stepHasError[2]
            ? "border-brand/70"
            : isFileDirty
              ? "border-amber-400/60"
              : "border-(--border-strong)"
        )}
      >
        {/* 16:10 Visual Preview / Empty Placeholder Frame */}
        <div className="flex items-center justify-center sm:block shrink-0">
          <div
            className={cn(
              "relative w-full max-w-64 sm:w-52 aspect-16/10 rounded-(--radius-control) bg-(--bg-surface) border flex items-center justify-center overflow-hidden shadow-sm",
              isFileDirty
                ? "border-amber-400/70"
                : !hasAnyFile
                  ? "border-dashed border-(--border-strong)"
                  : "border-(--border-subtle)"
            )}
          >
            {generatingThumb ? (
              <div className="flex flex-col items-center justify-center gap-1.5 p-3 text-center text-(--text-muted)">
                <Loader2
                  className="w-5 h-5 animate-spin text-(--text-accent)"
                  aria-hidden="true"
                />
                <span className="text-[10px] font-mono uppercase tracking-wider">
                  Rendering Cover...
                </span>
              </div>
            ) : stagedPreviewUrl ? (
              <Image
                src={stagedPreviewUrl}
                alt="Staged certificate cover preview"
                fill
                className="object-cover object-top"
                unoptimized
              />
            ) : savedImageCandidate ? (
              <Image
                src={savedImageCandidate}
                alt={certificate.title || "Current credential preview"}
                fill
                className="object-cover object-top"
                unoptimized
              />
            ) : isPdf && hasFileUrl ? (
              <PdfThumbnailPreview
                pdfUrl={certificate.fileUrl}
                alt={certificate.title || "Current PDF preview"}
                maxWidth={480}
              />
            ) : isPdf && pendingFile ? (
              <div className="flex flex-col items-center justify-center text-center p-3 text-(--text-muted)">
                <FileText className="w-7 h-7 mb-1.5 text-(--text-accent)" />
                <span className="text-[10px] font-mono uppercase tracking-wider">
                  PDF Staged
                </span>
              </div>
            ) : (
              /* Clean Empty Image/Document Placeholder matching ImageUploadField */
              <div className="flex flex-col items-center justify-center text-center p-3 gap-1.5 text-(--text-muted)">
                <span className="w-10 h-10 rounded-xl bg-(--bg-surface-2) border border-dashed border-(--border-strong) flex items-center justify-center">
                  <ImageIcon
                    className="w-5 h-5 text-(--text-muted)"
                    aria-hidden="true"
                  />
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider">
                  No Image / PDF
                </span>
              </div>
            )}

            {pendingFile && (
              <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-amber-500/90 text-black font-mono text-[9px] font-bold uppercase tracking-wider shadow">
                Staged
              </span>
            )}
          </div>
        </div>

        {/* File Meta & Responsive Action Controls */}
        <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-(--text-primary) truncate">
              {pendingFile
                ? pendingFile.name
                : hasFileUrl
                  ? certificate.fileUrl.split("/").pop()
                  : "No certificate document attached"}
            </p>
            <p className="text-[11px] font-mono text-(--text-muted) mt-0.5">
              {pendingFile
                ? `${(pendingFile.size / 1024).toFixed(1)} KB staged${
                    isPdf ? " · Page 1 cover auto-generated" : ""
                  }`
                : hasFileUrl
                  ? isPdf
                    ? certificate.thumbnailUrl
                      ? "Official PDF with saved cover preview"
                      : "Official PDF · Live Page 1 preview active"
                    : "High-resolution certificate scan"
                  : "Upload a PDF or image scan to display on the public 3D showcase"}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <label className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-(--radius-control) bg-(--bg-surface) border border-(--border-strong) hover:border-brand text-xs font-mono uppercase tracking-wider text-(--text-primary) cursor-pointer transition-colors shadow-xs w-full sm:w-auto">
              <Upload className="w-3.5 h-3.5 text-(--text-accent)" aria-hidden="true" />
              <span>{hasAnyFile ? "Replace File" : "Choose Document / Image"}</span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.avif"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {canRevertFile && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setUploadError(null);
                  onRevertFile();
                }}
                className="h-9 px-3 text-xs font-mono gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Revert</span>
              </Button>
            )}

            {hasAnyFile && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setUploadError(null);
                  onClearFile();
                }}
                className="h-9 px-3 text-xs font-mono gap-1.5 text-(--text-muted) hover:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </Button>
            )}
          </div>

          <p className="text-[10px] font-mono text-(--text-muted)">
            PDF (.pdf up to 10 MB — auto-generates WebP cover) or Image (.png, .jpg, .webp, .avif up to 5 MB)
          </p>
        </div>
      </div>
    </div>
  );

  const panels = [
    { meta: CERTIFICATE_STEPS[0], body: panel01Body },
    { meta: CERTIFICATE_STEPS[1], body: panel02Body },
    { meta: CERTIFICATE_STEPS[2], body: panel03Body },
  ];

  const activeMobilePanel = panels[activeStep] ?? panels[0];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Sub-Navigation & Controls Bar matching ProjectDetailEditor (Zero Title Squish on Mobile) */}
      <div className="bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) p-3.5 sm:px-5 sm:py-4 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-3 gap-y-2.5">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onBack}
          aria-label="Back to all certificates"
          className="order-1 font-mono text-xs h-9 pl-2.5 pr-3.5 gap-1 leading-none shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Certificates</span>
        </Button>

        <div className="order-3 lg:order-2 basis-full lg:basis-auto lg:flex-1 min-w-0 pt-2.5 lg:pt-0 border-t lg:border-t-0 border-(--border-subtle)/60 flex items-start sm:items-center justify-between gap-2">
          <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
            <span className="text-xs font-mono font-semibold text-(--text-accent) tabular-nums mt-0.5 sm:mt-0 shrink-0">
              #{String(index + 1).padStart(2, "0")}
            </span>
            <span className="text-sm sm:text-base font-semibold text-(--text-primary) leading-snug wrap-break-word lg:truncate">
              {certificate.title || "Untitled Credential"}
            </span>
            {isFileDirty && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 mt-1.5 sm:mt-0"
                title="Unsaved document changes"
              />
            )}
          </div>

          {forceTouched && errors.length > 0 && (
            <span className="text-[11px] font-mono uppercase tracking-wider text-rose-400 shrink-0">
              {errors.length} {errors.length === 1 ? "Issue" : "Issues"}
            </span>
          )}
        </div>

        <div className="order-2 lg:order-3 flex items-center gap-1.5 shrink-0 ml-auto lg:ml-0">
          <Button
            type="button"
            variant={isPublished ? "secondary" : "outline"}
            size="sm"
            onClick={() => onUpdateField("published", !isPublished)}
            className={cn(
              "h-9 px-3 font-mono text-[11px]",
              isPublished
                ? "border-emerald-500/35 bg-emerald-500/10 text-(--text-success) hover:text-(--text-success) hover:border-emerald-500/60"
                : "text-(--text-muted)"
            )}
            aria-label={
              isPublished
                ? `Set ${certificate.title} to Draft`
                : `Publish ${certificate.title} Live`
            }
          >
            {isPublished ? (
              <>
                <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Live</span>
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Draft</span>
              </>
            )}
          </Button>

          <IconActionButton
            label={
              certificate.featured
                ? `Unmark ${certificate.title || "credential"} as featured`
                : `Mark ${certificate.title || "credential"} as featured`
            }
            size="compact"
            onClick={() => onUpdateField("featured", !certificate.featured)}
            className={
              certificate.featured
                ? "border-brand/55 bg-(--bg-badge-highlight) text-(--text-accent)"
                : undefined
            }
            icon={
              <Star
                className={cn(
                  "w-3.5 h-3.5",
                  certificate.featured && "fill-current"
                )}
                aria-hidden="true"
              />
            }
          />

          <ActionMenuButton
            label={`Actions for certificate ${index + 1}`}
            size="compact"
            items={buildReorderMenuItems({
              index,
              total: totalCount,
              onMoveUp,
              onMoveDown,
              removeLabel: "Delete Credential",
              canRemove: totalCount > 1,
              onRemove: onDelete,
            })}
          />
        </div>
      </div>

      {/* Validation Errors Notice (shown when form validation has been triggered) */}
      {forceTouched && errors.length > 0 && (
        <div className="p-3.5 rounded-(--radius-card) bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-mono space-y-1">
          <span className="font-semibold uppercase tracking-wider block">
            {errors.length} Required{" "}
            {errors.length === 1 ? "Field Issue" : "Field Issues"}:
          </span>
          <ul className="list-disc list-inside space-y-0.5">
            {errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {isMobileOrTablet ? (
        <AdminMobileStepView
          ariaLabel="Certificate editing steps"
          steps={mobileSteps}
          activeStep={activeStep}
          direction={stepDirection}
          onChangeStep={(next) => switchStep(next as CertificateDetailStep)}
          finalAction={{
            label: "Done",
            variant: "primary",
            onClick: onBack,
            icon: <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
          }}
        >
          <section className="bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) p-3.5 sm:p-6 space-y-4 min-w-0">
            {renderPanelHeader(activeMobilePanel.meta)}
            {activeMobilePanel.body}
          </section>
        </AdminMobileStepView>
      ) : (
        /* Desktop: Clean Stacked Profile-Style Section Cards + Seamless Bottom Back Bar */
        <>
          <div className="space-y-6">
            {panels.map(({ meta, body }) => (
              <section
                key={meta.step}
                className="bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) p-6 space-y-5 min-w-0"
              >
                {renderPanelHeader(meta)}
                {body}
              </section>
            ))}
          </div>

          <div className="bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) p-4 sm:px-6 flex items-center justify-between gap-4">
            <span className="text-xs font-mono text-(--text-muted)">
              Editing Credential #{String(index + 1).padStart(2, "0")} of{" "}
              {totalCount}
            </span>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onBack}
              className="h-10 px-5 font-mono text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Back to All Certificates</span>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
