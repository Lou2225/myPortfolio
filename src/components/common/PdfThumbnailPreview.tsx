"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { FileText } from "lucide-react";
import { renderPdfUrlToDataUrl } from "@/lib/pdfThumbnail";
import { cn } from "@/lib/utils";

export interface PdfThumbnailPreviewProps {
  pdfUrl: string;
  alt: string;
  maxWidth?: number;
  className?: string;
  imgClassName?: string;
  compact?: boolean;
  fallback?: React.ReactNode;
}

/**
 * Viewport-gated live PDF Page 1 thumbnail renderer with in-memory session caching.
 * Keeps off-screen cards at 0% idle CPU via IntersectionObserver and falls back
 * gracefully to a clean PDF placeholder if fetching or rasterization fails.
 */
export function PdfThumbnailPreview({
  pdfUrl,
  alt,
  maxWidth = 720,
  className,
  imgClassName,
  compact = false,
  fallback,
}: PdfThumbnailPreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [result, setResult] = useState<{
    url: string;
    dataUrl: string | null;
    status: "loaded" | "error";
  } | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const raf = requestAnimationFrame(() => setInView(true));
      return () => cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "180px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [pdfUrl]);

  useEffect(() => {
    if (!inView || !pdfUrl) return;
    let cancelled = false;

    void renderPdfUrlToDataUrl(pdfUrl, { maxWidth }).then((dataUrl) => {
      if (cancelled) return;
      if (dataUrl) {
        setResult({ url: pdfUrl, dataUrl, status: "loaded" });
      } else {
        setResult({ url: pdfUrl, dataUrl: null, status: "error" });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [inView, pdfUrl, maxWidth]);

  const activeResult = result?.url === pdfUrl ? result : null;

  return (
    <div
      ref={hostRef}
      className={cn("relative w-full h-full overflow-hidden", className)}
    >
      {activeResult?.status === "loaded" && activeResult.dataUrl ? (
        <Image
          src={activeResult.dataUrl}
          alt={alt}
          fill
          unoptimized
          sizes="(max-width: 640px) 100vw, 480px"
          className={cn(
            "object-cover object-top transition-transform duration-500",
            imgClassName
          )}
        />
      ) : activeResult?.status === "error" ? (
        fallback ?? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-linear-to-br from-brand/5 via-(--bg-surface-2) to-brand/10">
            <span
              className={cn(
                "rounded-xl bg-brand/10 border border-brand/25 flex items-center justify-center text-(--text-accent)",
                compact ? "w-8 h-8" : "w-12 h-12 mb-2"
              )}
            >
              <FileText
                className={compact ? "w-4 h-4" : "w-6 h-6"}
                aria-hidden="true"
              />
            </span>
            {!compact && (
              <span className="text-[10px] font-mono uppercase tracking-widest text-(--text-muted)">
                PDF Document
              </span>
            )}
          </div>
        )
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex flex-col items-center justify-center bg-(--bg-surface-2) animate-pulse"
        >
          <FileText
            className={cn(
              "text-(--text-muted)/50",
              compact ? "w-4 h-4" : "w-7 h-7"
            )}
          />
        </div>
      )}
    </div>
  );
}
