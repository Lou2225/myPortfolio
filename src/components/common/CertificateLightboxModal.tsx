"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Award,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  X,
} from "lucide-react";
import { Certificate } from "@/types/portfolio";
import { ModalShell } from "@/components/ui/ModalShell";
import { PdfDocumentCanvas } from "@/components/common/PdfDocumentCanvas";

interface CertificateLightboxModalProps {
  certificate: Certificate | null;
  isOpen: boolean;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

export function CertificateLightboxModal({
  certificate,
  isOpen,
  onClose,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
}: CertificateLightboxModalProps) {
  const [copiedId, setCopiedId] = useState(false);
  const stageContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && hasPrev && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight" && hasNext && onNext) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, hasPrev, hasNext, onPrev, onNext]);

  if (!certificate) return null;

  const isPdf =
    certificate.fileType === "pdf" ||
    certificate.fileUrl.toLowerCase().endsWith(".pdf");

  const handleCopyCredentialId = async () => {
    if (!certificate.credentialId) return;
    try {
      await navigator.clipboard.writeText(certificate.credentialId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Ignore clipboard write failures
    }
  };

  const getCategoryColor = (cat: Certificate["category"]) => {
    switch (cat) {
      case "academic":
        return "bg-amber-500/10 text-amber-400 border-amber-500/30";
      case "analytics":
        return "bg-cyan-500/10 text-cyan-400 border-cyan-500/30";
      case "fullstack":
        return "bg-brand/10 text-(--text-accent) border-brand/30";
      case "industry":
      default:
        return "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
    }
  };

  return (
    <ModalShell
      open={isOpen}
      onClose={onClose}
      maxWidthClassName="max-w-3xl"
      ariaLabelledBy="certificate-modal-title"
    >
      <div className="flex flex-col w-full bg-(--bg-surface) overflow-hidden">
        {/* Compact Header Bar */}
        <div className="flex items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-(--border-subtle) bg-(--bg-surface) shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <span className="w-8 h-8 rounded-full bg-brand/15 border border-brand/35 flex items-center justify-center shrink-0 text-(--text-accent)">
              <Award className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`text-[9px] sm:text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-full border shrink-0 ${getCategoryColor(
                    certificate.category
                  )}`}
                >
                  {certificate.category}
                </span>
                <span className="text-[10px] sm:text-[11px] font-mono text-(--text-muted) truncate hidden sm:inline">
                  {certificate.issuer}
                </span>
              </div>
              <h2
                id="certificate-modal-title"
                className="font-display text-sm sm:text-lg uppercase tracking-tight text-(--text-primary) truncate leading-tight mt-0.5"
              >
                {certificate.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {hasPrev && onPrev && (
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous certificate"
                className="w-8 h-8 rounded-(--radius-control) border border-(--border-subtle) bg-(--bg-canvas) hover:border-brand text-(--text-secondary) hover:text-(--text-primary) flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {hasNext && onNext && (
              <button
                type="button"
                onClick={onNext}
                aria-label="Next certificate"
                className="w-8 h-8 rounded-(--radius-control) border border-(--border-subtle) bg-(--bg-canvas) hover:border-brand text-(--text-secondary) hover:text-(--text-primary) flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate lightbox"
              className="w-8 h-8 rounded-(--radius-control) border border-(--border-subtle) bg-(--bg-canvas) hover:border-brand text-(--text-secondary) hover:text-(--text-primary) flex items-center justify-center transition-colors cursor-pointer ml-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Compact Visual Stage — fits viewport on mobile & desktop with zero scroll area */}
        <div className="p-2.5 sm:p-4 bg-(--bg-canvas)">
          <div
            ref={stageContainerRef}
            className="relative w-full h-56 sm:h-84 md:h-96 max-h-[54dvh] rounded-(--radius-card) border border-(--border-subtle) bg-black/50 overflow-hidden flex items-center justify-center"
          >
            {isPdf ? (
              <PdfDocumentCanvas
                open={isOpen}
                pdfUrl={certificate.fileUrl}
                fullName={certificate.title}
                zoomPercent={100}
                isFullscreen={false}
                fitContainerHeight
                scrollContainerRef={stageContainerRef}
                onDocumentLoaded={() => {}}
                onFirstPageRendered={() => {}}
                onActivePageChange={() => {}}
                onLoadError={() => {}}
              />
            ) : (
              <Image
                src={certificate.fileUrl}
                alt={certificate.title}
                fill
                sizes="(max-width: 768px) 100vw, 768px"
                className="object-contain p-2 sm:p-3"
                priority
              />
            )}
          </div>
        </div>

        {/* Compact Footer Strip — single sleek strip, zero scrolling */}
        <div className="px-3.5 sm:px-5 py-2 sm:py-2.5 border-t border-(--border-subtle) bg-(--bg-surface) flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs font-mono shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-4 text-(--text-secondary) min-w-0 flex-1">
            <span className="sm:hidden truncate font-medium text-(--text-primary)">
              {certificate.issuer}
            </span>
            <span className="inline-flex items-center gap-1.5 text-(--text-muted) shrink-0">
              <Calendar className="w-3.5 h-3.5 text-(--text-accent)" aria-hidden="true" />
              <span>{certificate.issueDate}</span>
              {certificate.expiryDate && (
                <span className="hidden sm:inline">(Exp: {certificate.expiryDate})</span>
              )}
            </span>
          </div>

          {certificate.credentialId && (
            <button
              type="button"
              onClick={handleCopyCredentialId}
              className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] text-(--text-muted) hover:text-(--text-primary) transition-colors cursor-pointer bg-(--bg-surface-2) px-2.5 py-1 rounded-full border border-(--border-subtle) hover:border-brand/40 shrink-0 max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              title="Click to copy credential ID"
            >
              <span className="truncate max-w-44 sm:max-w-none">
                ID: {certificate.credentialId}
              </span>
              {copiedId ? (
                <Check className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="w-3 h-3 text-(--text-muted) shrink-0" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
