"use client";

import { useEffect, useState, useRef } from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { usePortfolio } from "@/context/PortfolioContext";
import { MonogramBadge } from "@/components/common/MonogramBadge";
import { preloadDeferredSections } from "@/components/sections/DeferredSections";
import { fetchPublicGitHubSnapshot } from "@/components/sections/GitHubProofBar";
import {
  PRELOADER_SEEN_SESSION_KEY,
  resolveEffectiveReducedMotion,
} from "@/lib/appearance";
import {
  isWorkspaceBootReady,
  PRELOADER_ARM_EVENT,
  PRELOADER_START_EVENT,
} from "@/lib/brandPortalStatus";
import { resolveInstantImageUrl } from "@/lib/instantImageCache";
import { preloadJumpscareAudio } from "@/lib/jumpscareAudio";
import { queryKeys } from "@/lib/queryClient";

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);
    promise.then(done, done);
  });
}

function preloadImageAsset(rawUrl: string, timeoutMs = 2400): Promise<void> {
  const src = resolveInstantImageUrl(rawUrl).trim();
  if (!src || typeof window === "undefined" || typeof Image === "undefined") {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (typeof img.decode === "function") {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    };
    img.onerror = finish;
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === "function") {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    }
  });
}

export function Preloader() {
  const {
    profile,
    projects,
    certificates,
    appearance,
    isPublicPortfolioSettled,
  } = usePortfolio();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const preloaderMode = appearance.preloaderMode;
  const reducedMotion = resolveEffectiveReducedMotion(appearance);

  const [complete, setComplete] = useState(() => preloaderMode === "off");
  const [exiting, setExiting] = useState(false);
  const [armedHold, setArmedHold] = useState(false);
  const [forceRun, setForceRun] = useState(false);
  const [runNonce, setRunNonce] = useState(0);
  const countRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);

  // Live refs read by the RAF loop so incoming data/assets never restart the curtain animation
  const portfolioSettledRef = useRef(isPublicPortfolioSettled);
  const baseChunksReadyRef = useRef(false);
  const mediaPreloadDoneRef = useRef(false);
  const completedMediaSigRef = useRef<string | null>(null);

  useEffect(() => {
    portfolioSettledRef.current = isPublicPortfolioSettled;
  }, [isPublicPortfolioSettled]);

  // Listen for Admin -> Public Portfolio curtain handoff so the sliding curtain exits
  // directly onto the "Preparing workspace & systems" loading screen with zero Hero flash.
  useEffect(() => {
    const handleArm = () => {
      if (preloaderMode === "off" || reducedMotion) return;
      completedMediaSigRef.current = null;
      mediaPreloadDoneRef.current = false;
      setComplete(false);
      setExiting(false);
      setForceRun(true);
      setArmedHold(true);
      if (countRef.current) countRef.current.textContent = "0";
      if (barRef.current) barRef.current.style.transform = "scaleX(0)";
    };

    const handleStart = () => {
      setArmedHold(false);
      setRunNonce((n) => n + 1);
    };

    window.addEventListener(PRELOADER_ARM_EVENT, handleArm);
    window.addEventListener(PRELOADER_START_EVENT, handleStart);
    return () => {
      window.removeEventListener(PRELOADER_ARM_EVENT, handleArm);
      window.removeEventListener(PRELOADER_START_EVENT, handleStart);
    };
  }, [preloaderMode, reducedMotion]);

  // Safety fallback: never stay paused at 0% if a curtain transition is interrupted
  useEffect(() => {
    if (!armedHold) return;
    const timer = window.setTimeout(() => {
      setArmedHold(false);
      setRunNonce((n) => n + 1);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [armedHold]);

  // Mount the full-viewport curtain on "/" (and while armed behind the exiting Admin slide curtain).
  const skipPreloader = !armedHold && (!pathname || pathname !== "/");

  // Stage 1: Eagerly preload split section bundles (Projects, Certificates, Contact),
  // live GitHub stats, and web fonts while the Preloader is active.
  useEffect(() => {
    if (skipPreloader || complete || armedHold) return;
    let cancelled = false;
    baseChunksReadyRef.current = false;

    const fontsTask =
      typeof document !== "undefined" && document.fonts?.ready
        ? withTimeout(document.fonts.ready, 1600)
        : Promise.resolve();

    const githubTask = withTimeout(
      queryClient.prefetchQuery({
        queryKey: queryKeys.publicGithub,
        queryFn: fetchPublicGitHubSnapshot,
        staleTime: 10 * 60 * 1000,
      }),
      2200
    );

    const sectionsTask = withTimeout(preloadDeferredSections(), 3000);

    void Promise.allSettled([sectionsTask, githubTask, fontsTask]).then(() => {
      if (!cancelled) {
        baseChunksReadyRef.current = true;
      }
    });

    return () => {
      cancelled = true;
    };
  }, [skipPreloader, complete, armedHold, runNonce, queryClient]);

  // Stage 2: Once live `/api/portfolio` data has settled, preload all critical visual assets
  // (Hero avatar, monogram, published project & certificate covers) AND jumpscare audio/visual
  // inside the Preloader so everything renders & plays with zero delay when the curtain lifts.
  useEffect(() => {
    if (skipPreloader || complete || armedHold) return;
    if (!isPublicPortfolioSettled) return;

    const imageUrls = new Set<string>();
    const avatarUrl = (profile.avatarUrl || "").trim();
    if (avatarUrl) imageUrls.add(avatarUrl);
    if (profile.monogramImageUrl?.trim()) {
      imageUrls.add(profile.monogramImageUrl.trim());
    }

    for (const proj of projects
      .filter((p) => p.published !== false)
      .slice(0, 6)) {
      if (proj.image?.trim()) imageUrls.add(proj.image.trim());
    }

    for (const cert of certificates
      .filter((c) => c.published !== false)
      .slice(0, 3)) {
      const isPdf =
        cert.fileType === "pdf" ||
        cert.fileUrl?.toLowerCase().endsWith(".pdf");
      const thumb =
        cert.thumbnailUrl?.trim() || (!isPdf ? cert.fileUrl?.trim() : "");
      if (thumb) imageUrls.add(thumb);
    }

    if (appearance.jumpscareEnabled && appearance.jumpscareImageUrl?.trim()) {
      imageUrls.add(appearance.jumpscareImageUrl.trim());
    }

    const scareAudioUrl =
      appearance.jumpscareEnabled && appearance.jumpscareAudioUrl?.trim()
        ? appearance.jumpscareAudioUrl.trim()
        : "";

    const mediaSignature = `${runNonce}|${Array.from(imageUrls).join(",")}|${scareAudioUrl}`;
    if (completedMediaSigRef.current === mediaSignature) {
      mediaPreloadDoneRef.current = true;
      return;
    }

    let cancelled = false;
    mediaPreloadDoneRef.current = false;

    const tasks: Promise<void>[] = [
      withTimeout(
        Promise.allSettled(
          Array.from(imageUrls).map((url) => preloadImageAsset(url, 2400))
        ),
        2600
      ),
    ];

    if (scareAudioUrl) {
      tasks.push(
        withTimeout(
          preloadJumpscareAudio(scareAudioUrl, {
            eagerOnset: true,
          }),
          3200
        )
      );
    }

    void Promise.allSettled(tasks).then(() => {
      if (cancelled) return;
      // Wait 1 paint frame so React has flushed all fresh portfolio DOM before revealing
      requestAnimationFrame(() => {
        if (!cancelled) {
          completedMediaSigRef.current = mediaSignature;
          mediaPreloadDoneRef.current = true;
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, [
    skipPreloader,
    complete,
    armedHold,
    runNonce,
    isPublicPortfolioSettled,
    profile.avatarUrl,
    profile.monogramImageUrl,
    projects,
    certificates,
    appearance.jumpscareEnabled,
    appearance.jumpscareImageUrl,
    appearance.jumpscareAudioUrl,
  ]);

  useEffect(() => {
    if (skipPreloader || complete || armedHold) {
      return;
    }

    if (preloaderMode === "off") {
      const id = requestAnimationFrame(() => {
        setForceRun(false);
        setComplete(true);
      });
      return () => cancelAnimationFrame(id);
    }

    if (preloaderMode === "once-per-session" && !forceRun) {
      try {
        if (window.sessionStorage.getItem(PRELOADER_SEEN_SESSION_KEY) === "1") {
          const id = requestAnimationFrame(() => {
            setComplete(true);
          });
          return () => cancelAnimationFrame(id);
        }
      } catch {
        // Ignore storage access errors
      }
    }

    if (reducedMotion) {
      const id = requestAnimationFrame(() => {
        setForceRun(false);
        setComplete(true);
      });
      return () => cancelAnimationFrame(id);
    }

    const markSeen = () => {
      if (preloaderMode === "once-per-session") {
        try {
          window.sessionStorage.setItem(PRELOADER_SEEN_SESSION_KEY, "1");
        } catch {
          // Ignore storage access errors
        }
      }
    };

    const minCountDurationMs = forceRun ? 760 : 440;
    const maxWorkspaceWaitMs = 1500;
    const maxBootWaitMs = 6200;
    const holdAtFullMs = forceRun ? 110 : 50;
    const exitDurationMs = 500;
    const startTime = performance.now();
    let rafId = 0;
    let lastShown = -1;
    let lastCommitAt = 0;
    let lastStatus = "";
    let pauseTimer: ReturnType<typeof setTimeout> | null = null;
    let doneTimer: ReturnType<typeof setTimeout> | null = null;

    if (countRef.current) countRef.current.textContent = "0";
    if (barRef.current) barRef.current.style.transform = "scaleX(0)";

    const setStatusText = (next: string) => {
      if (statusRef.current && next !== lastStatus) {
        lastStatus = next;
        statusRef.current.textContent = next;
      }
    };

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const portfolioReady = portfolioSettledRef.current;
      const chunksReady = baseChunksReadyRef.current;
      const mediaReady = mediaPreloadDoneRef.current;
      const workspaceReady =
        isWorkspaceBootReady() || elapsed >= maxWorkspaceWaitMs;

      const allDataLoaded =
        (portfolioReady && chunksReady && mediaReady && workspaceReady) ||
        elapsed >= maxBootWaitMs;
      const minElapsedReached = elapsed >= minCountDurationMs;
      const readyToComplete = minElapsedReached && allDataLoaded;

      const t = Math.min(1, elapsed / minCountDurationMs);
      const baseEased = 1 - Math.pow(1 - t, 3);

      // Smooth milestone ceiling reflecting real live-data, media, and audio preload phases
      let progressCap = 0.94;
      if (!portfolioReady) {
        progressCap = 0.68;
        setStatusText("Syncing live portfolio & projects");
      } else if (!chunksReady || !mediaReady) {
        progressCap = 0.92;
        setStatusText("Preloading systems, media & audio");
      } else if (!workspaceReady) {
        progressCap = 0.96;
        setStatusText("Preparing workspace & systems");
      } else {
        setStatusText("Workspace & systems ready");
      }

      const slowDrift =
        elapsed > minCountDurationMs
          ? Math.min(0.06, ((elapsed - minCountDurationMs) / maxBootWaitMs) * 0.08)
          : 0;

      const progress = readyToComplete
        ? 1
        : allDataLoaded
          ? baseEased
          : Math.min(progressCap, baseEased * (progressCap - 0.04) + slowDrift);
      const nextVal = readyToComplete ? 100 : Math.round(progress * 100);

      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${readyToComplete ? 1 : progress.toFixed(4)})`;
      }

      if (
        nextVal !== lastShown &&
        (now - lastCommitAt >= 32 || readyToComplete) &&
        countRef.current
      ) {
        lastShown = nextVal;
        lastCommitAt = now;
        countRef.current.textContent = String(nextVal);
      }

      if (!readyToComplete) {
        rafId = requestAnimationFrame(tick);
      } else {
        pauseTimer = setTimeout(() => {
          setExiting(true);
          doneTimer = setTimeout(() => {
            markSeen();
            setForceRun(false);
            setComplete(true);
          }, exitDurationMs);
        }, holdAtFullMs);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      if (pauseTimer !== null) clearTimeout(pauseTimer);
      if (doneTimer !== null) clearTimeout(doneTimer);
    };
  }, [skipPreloader, complete, armedHold, forceRun, runNonce, preloaderMode, reducedMotion]);

  if (complete || skipPreloader || preloaderMode === "off") {
    return null;
  }

  const displayFirst = (profile.name || profile.fullName || "").trim();
  const displayLast = (profile.lastName || "").trim();
  const featuredRoles = profile.roles.slice(0, 3).filter(Boolean);

  return (
    <aside
      aria-label="Site loader"
      style={{
        contain: "layout style paint",
        transform: exiting ? "translate3d(0, -100%, 0)" : "translate3d(0, 0, 0)",
        transition: "transform 0.5s cubic-bezier(0.76, 0, 0.24, 1)",
      }}
      className={`fixed inset-0 z-200 overflow-hidden bg-(--bg-canvas) text-(--text-primary) border-b border-(--border-strong) px-5 sm:px-10 py-6 sm:py-9 select-none shadow-2xl will-change-transform flex flex-col justify-between ${
        exiting ? "pointer-events-none" : "pointer-events-auto"
      }`}
    >
      {/* Subtle Atmospheric Accent Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 42%, var(--accent-glow) 0%, transparent 62%)",
        }}
      />

      {/* Top Curtain Identity Bar */}
      <div
        style={{
          transform: exiting ? "translate3d(0, -14px, 0)" : "translate3d(0, 0, 0)",
          opacity: exiting ? 0.35 : 1,
          transition:
            "transform 0.42s cubic-bezier(0.76, 0, 0.24, 1), opacity 0.32s ease-out",
        }}
        className="relative z-10 max-w-(--container-max) w-full mx-auto flex items-center justify-between gap-4 pb-4 border-b border-(--border-subtle) will-change-transform"
      >
        <div className="flex items-center gap-3 min-w-0">
          <MonogramBadge
            monogram={profile.monogram}
            imageUrl={profile.monogramImageUrl}
            transform={profile.monogramTransform}
            alt={`${profile.fullName} monogram`}
            loading="eager"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-(--border-strong) font-bold text-xs tracking-wider"
          />
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-(--text-primary) truncate">
              {profile.fullName}
            </p>
            <p className="text-[9px] sm:text-[10px] font-mono uppercase tracking-[0.16em] text-(--text-muted) truncate">
              {profile.education.major}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-(--bg-surface) border border-(--border-subtle) text-[10px] font-mono uppercase tracking-[0.18em] text-(--text-secondary) shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-brand animate-pulse shrink-0" />
          <span className="text-(--text-accent) font-bold">CH // 00</span>
          <span className="hidden sm:inline text-(--text-muted)">
            · Warming Up
          </span>
        </div>
      </div>

      {/* Center Editorial Focal Stage */}
      <div
        style={{
          transform: exiting ? "translate3d(0, -24px, 0)" : "translate3d(0, 0, 0)",
          opacity: exiting ? 0.25 : 1,
          transition:
            "transform 0.46s cubic-bezier(0.76, 0, 0.24, 1), opacity 0.34s ease-out",
        }}
        className="relative z-10 max-w-(--container-max) w-full mx-auto my-auto py-6 flex flex-col items-start justify-center min-w-0 will-change-transform"
      >
        <div className="flex items-center gap-2.5 text-[10px] sm:text-xs font-mono uppercase tracking-[0.22em] text-(--text-accent) mb-3 sm:mb-4 max-w-full">
          <span className="w-5 sm:w-8 h-px bg-brand shrink-0" />
          <span className="truncate">
            {profile.headline} · Class of {profile.education.graduationYear}
          </span>
        </div>

        <div className="font-display uppercase tracking-tight leading-[0.86] text-[clamp(2.75rem,11vw,8.25rem)] max-w-full">
          {displayFirst && (
            <span className="block text-(--text-primary) wrap-break-word">
              {displayFirst}
            </span>
          )}
          {displayLast && (
            <span className="block text-(--text-accent) wrap-break-word">
              {displayLast}
            </span>
          )}
        </div>

        {featuredRoles.length > 0 && (
          <div className="mt-4 sm:mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] sm:text-xs font-mono uppercase tracking-[0.16em] text-(--text-muted)">
            {featuredRoles.map((role, idx) => (
              <span key={role} className="inline-flex items-center gap-3">
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="w-1 h-1 rounded-full bg-brand/70"
                  />
                )}
                <span>{role}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Progress Rail & Tabular Counter */}
      <div
        style={{
          transform: exiting ? "translate3d(0, -14px, 0)" : "translate3d(0, 0, 0)",
          opacity: exiting ? 0.35 : 1,
          transition:
            "transform 0.42s cubic-bezier(0.76, 0, 0.24, 1), opacity 0.32s ease-out",
        }}
        className="relative z-10 max-w-(--container-max) w-full mx-auto pt-4 border-t border-(--border-subtle) flex flex-col gap-3 sm:gap-4 will-change-transform"
      >
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-mono uppercase tracking-[0.2em] text-(--text-muted) block truncate">
              {profile.education.status}
            </span>
            <p
              ref={statusRef}
              className="text-xs sm:text-sm text-(--text-secondary) mt-0.5 truncate"
            >
              Preparing workspace &amp; systems
            </p>
          </div>

          <div
            aria-live="off"
            className="font-display text-5xl sm:text-7xl md:text-8xl leading-none tracking-tight tabular-nums font-normal text-(--text-primary) shrink-0"
          >
            <span ref={countRef}>0</span>
            <span className="text-(--text-accent) ml-1">%</span>
          </div>
        </div>

        <div
          aria-hidden="true"
          className="relative h-0.5 w-full bg-(--border-subtle) overflow-hidden"
        >
          <div
            ref={barRef}
            style={{ transform: "scaleX(0)" }}
            className="h-full w-full bg-brand origin-left will-change-transform"
          />
        </div>
      </div>
    </aside>
  );
}
