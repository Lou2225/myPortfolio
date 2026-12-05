"use client";

import Link from "next/link";
import { usePortfolio } from "@/context/PortfolioContext";
import { StarfieldCanvas } from "@/components/motion/StarfieldCanvas";
import { LiquidImage } from "@/components/motion/LiquidImage";
import { Button } from "@/components/ui/Button";
import { StatusPill } from "@/components/ui/StatusPill";
import {
  BodyText,
  DisplayHeading,
  Eyebrow,
  MonoLabel,
  TechBadge,
} from "@/components/ui/Typography";
import type { Project } from "@/types/portfolio";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Github,
  Globe,
  Layers,
  Sparkles,
  Star,
} from "lucide-react";

export interface ProjectCaseStudyViewProps {
  project: Project;
  prevProject: Project | null;
  nextProject: Project | null;
  currentIndex?: number;
  totalCount?: number;
}

export function ProjectCaseStudyView({
  project,
  prevProject,
  nextProject,
  currentIndex,
  totalCount,
}: ProjectCaseStudyViewProps) {
  const { trackEvent } = usePortfolio();

  const websiteUrl = (project.websiteUrl || "").trim();
  const liveUrl = (project.liveUrl || "").trim();
  const githubUrl = (project.githubUrl || "").trim();
  const hasPositionMeta =
    typeof currentIndex === "number" &&
    typeof totalCount === "number" &&
    totalCount > 0;

  return (
    <main className="lou-public-root relative min-h-screen w-full text-(--text-primary) overflow-x-clip">
      <StarfieldCanvas />
      <div className="relative z-10 min-h-screen w-full bg-(--bg-canvas)/76 pt-24 sm:pt-30 pb-20 sm:pb-28 px-(--gutter)">
        <article className="max-w-5xl mx-auto w-full space-y-7 sm:space-y-10">
          {/* Top Breadcrumb & Dossier Position Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-(--border-subtle)">
            <Button
              href="/#projects"
              variant="outline"
              size="sm"
              slideDirection="left"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-(--text-accent) shrink-0" />
              <span>Back to Selected Systems</span>
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              {hasPositionMeta && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-(--radius-control) bg-(--bg-surface) border border-(--border-subtle) font-mono text-[10.5px] uppercase tracking-[0.16em] text-(--text-muted) tabular-nums">
                  <span className="text-(--text-accent) font-bold">
                    {String(currentIndex + 1).padStart(2, "0")}
                  </span>
                  <span>/ {String(totalCount).padStart(2, "0")}</span>
                </span>
              )}
              {project.featured && (
                <StatusPill
                  label="Featured System"
                  variant="accent"
                  size="sm"
                  icon={
                    <Star
                      className="w-3 h-3 fill-current"
                      aria-hidden="true"
                    />
                  }
                />
              )}
              {project.year && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-(--radius-control) bg-(--bg-surface) border border-(--border-subtle) font-mono text-[10.5px] uppercase tracking-[0.14em] text-(--text-secondary) tabular-nums">
                  {project.year}
                </span>
              )}
            </div>
          </div>

          {/* Editorial Split Hero Header */}
          <header className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-end">
            <div className="lg:col-span-8 space-y-3.5 min-w-0">
              {project.category && <Eyebrow withDot>{project.category}</Eyebrow>}
              <DisplayHeading as="h1" size="xl">
                {project.title}
              </DisplayHeading>
              {project.description && (
                <BodyText
                  size="md"
                  tone="secondary"
                  className="max-w-2xl leading-relaxed"
                >
                  {project.description}
                </BodyText>
              )}
            </div>

            {(websiteUrl || liveUrl || githubUrl) && (
              <div className="lg:col-span-4 flex flex-wrap lg:justify-end items-center gap-2.5">
                {websiteUrl && (
                  <Button
                    href={websiteUrl}
                    external
                    variant="primary"
                    size="md"
                    onClick={() =>
                      trackEvent("project_click", `${project.title} (Website)`)
                    }
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <span>Visit Website</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                  </Button>
                )}
                {liveUrl && (
                  <Button
                    href={liveUrl}
                    external
                    variant={websiteUrl ? "secondary" : "primary"}
                    size="md"
                    onClick={() =>
                      trackEvent("project_click", `${project.title} (Live Demo)`)
                    }
                  >
                    <span>Launch Live Demo</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                  </Button>
                )}
                {githubUrl && (
                  <Button
                    href={githubUrl}
                    external
                    variant={websiteUrl || liveUrl ? "outline" : "secondary"}
                    size="md"
                    onClick={() =>
                      trackEvent("project_click", `${project.title} (GitHub)`)
                    }
                  >
                    <Github className="w-4 h-4 shrink-0" />
                    <span>View Repository</span>
                  </Button>
                )}
              </div>
            )}
          </header>

          {/* Hero Visual Stage + Connected 3-Column Architectural Spec Strip */}
          <section
            aria-label="System Overview & Specifications"
            className="rounded-(--radius-card) border border-(--border-subtle) bg-(--bg-surface) overflow-hidden shadow-2xl"
          >
            <LiquidImage
              src={project.image}
              alt={`${project.title} showcase preview`}
              placeholderText={project.title}
              aspectRatio="aspect-16/9"
              className="border-0 rounded-none border-b border-(--border-subtle)"
            />

            <dl className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-(--border-subtle)">
              <div className="p-4 sm:p-6 flex flex-col justify-between gap-1.5">
                <dt>
                  <MonoLabel as="span" tone="muted" className="block">
                    01 · Ownership Role
                  </MonoLabel>
                </dt>
                <dd className="text-sm font-semibold text-(--text-primary) leading-snug">
                  {project.role || "End-to-End Engineering"}
                </dd>
              </div>

              <div className="p-4 sm:p-6 flex flex-col justify-between gap-1.5">
                <dt>
                  <MonoLabel as="span" tone="success" className="block">
                    02 · Delivered Outcome
                  </MonoLabel>
                </dt>
                <dd className="text-sm font-semibold text-(--text-primary) leading-snug flex items-start gap-2">
                  <CheckCircle2
                    className="w-4 h-4 text-(--text-success) shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{project.outcome || "Production System"}</span>
                </dd>
              </div>

              <div className="p-4 sm:p-6 bg-(--bg-badge-highlight)/65 flex flex-col justify-between gap-1.5">
                <dt>
                  <MonoLabel as="span" tone="accent" className="block">
                    03 · Key Impact Metric
                  </MonoLabel>
                </dt>
                <dd className="text-sm font-semibold text-(--text-primary) leading-snug flex items-start gap-2">
                  <Sparkles
                    className="w-4 h-4 text-(--text-accent) shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{project.metrics || "End-to-End Architecture"}</span>
                </dd>
              </div>
            </dl>
          </section>

          {/* Problem & Solution Architectural Deep Dive */}
          <section
            aria-label="Technical Case Study"
            className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 items-stretch"
          >
            <div className="relative overflow-hidden rounded-(--radius-card) bg-(--bg-surface) border border-(--border-subtle) flex flex-col">
              <span
                aria-hidden="true"
                className="h-0.5 w-full bg-brand/75 shrink-0"
              />
              <div className="p-5 sm:p-7 space-y-3 flex-1">
                <MonoLabel as="span" tone="accent" className="block">
                  01 // The Problem
                </MonoLabel>
                <DisplayHeading as="h2" size="sm">
                  Core Engineering Challenge
                </DisplayHeading>
                <BodyText
                  size="sm"
                  tone="secondary"
                  className="leading-relaxed"
                >
                  {project.problem}
                </BodyText>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-(--radius-card) bg-(--bg-surface) border border-(--border-subtle) flex flex-col">
              <span
                aria-hidden="true"
                className="h-0.5 w-full bg-emerald-500/75 shrink-0"
              />
              <div className="p-5 sm:p-7 space-y-3 flex-1">
                <MonoLabel as="span" tone="success" className="block">
                  02 // Engineered Solution
                </MonoLabel>
                <DisplayHeading as="h2" size="sm">
                  Architecture &amp; Execution
                </DisplayHeading>
                <BodyText
                  size="sm"
                  tone="secondary"
                  className="leading-relaxed"
                >
                  {project.solution}
                </BodyText>
              </div>
            </div>
          </section>

          {/* Technology Stack — Balanced Wrap Layout with Zero Orphan Grid Gaps */}
          {project.stack.length > 0 && (
            <section
              aria-label="Technology Stack"
              className="p-5 sm:p-7 rounded-(--radius-card) bg-(--bg-surface) border border-(--border-subtle) space-y-4 w-full"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-(--border-subtle)">
                <MonoLabel as="span" tone="muted" className="block">
                  03 // Production Tech Stack
                </MonoLabel>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.14em] text-(--text-muted) tabular-nums">
                  <Layers
                    className="w-3.5 h-3.5 text-(--text-accent)"
                    aria-hidden="true"
                  />
                  <span>
                    {project.stack.length}{" "}
                    {project.stack.length === 1 ? "Technology" : "Technologies"}
                  </span>
                </span>
              </div>

              <div className="flex flex-wrap gap-2 sm:gap-2.5 w-full">
                {project.stack.map((tech) => (
                  <TechBadge
                    key={tech}
                    label={tech}
                    size="md"
                    className="px-3.5 py-2 justify-center text-center"
                  />
                ))}
              </div>
            </section>
          )}

          {/* Previous / Next Architectural Case Study Cards */}
          {(prevProject || nextProject) && (
            <nav
              aria-label="Other Case Studies"
              className="pt-8 border-t border-(--border-subtle) grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch"
            >
              {prevProject ? (
                <Link
                  href={`/projects/${encodeURIComponent(prevProject.id)}`}
                  onClick={() =>
                    trackEvent(
                      "project_click",
                      `${prevProject.title} (Case Study)`
                    )
                  }
                  className="group relative overflow-hidden rounded-(--radius-card) bg-(--bg-surface) border border-(--border-subtle) hover:border-brand/55 p-4 sm:p-5 flex items-center gap-4 text-left transition-[border-color,background-color,box-shadow] duration-300 hover:bg-(--bg-surface-2)/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-0.5 bg-brand scale-y-0 group-hover:scale-y-100 origin-top transition-transform duration-300"
                  />
                  <span
                    aria-hidden="true"
                    className="w-10 h-10 rounded-full border border-(--border-strong) bg-(--bg-surface-2) group-hover:border-brand/60 group-hover:bg-(--bg-badge-highlight) flex items-center justify-center shrink-0 transition-colors duration-300"
                  >
                    <ArrowLeft className="w-4 h-4 text-(--text-accent) transition-transform duration-300 group-hover:-translate-x-0.5" />
                  </span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block text-[10px] font-mono uppercase tracking-[0.18em] text-(--text-muted) truncate">
                      Previous Case Study
                      {prevProject.category ? ` · ${prevProject.category}` : ""}
                    </span>
                    <span className="block font-display text-lg sm:text-xl uppercase tracking-tight leading-[1.15] text-(--text-primary) group-hover:text-(--text-accent) transition-colors line-clamp-2">
                      {prevProject.title}
                    </span>
                    {(prevProject.year || prevProject.outcome) && (
                      <span className="block text-[11px] font-mono text-(--text-muted) truncate">
                        {[prevProject.year, prevProject.outcome]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </span>
                </Link>
              ) : (
                <div className="hidden md:block" aria-hidden="true" />
              )}

              {nextProject && (
                <Link
                  href={`/projects/${encodeURIComponent(nextProject.id)}`}
                  onClick={() =>
                    trackEvent(
                      "project_click",
                      `${nextProject.title} (Case Study)`
                    )
                  }
                  className="group relative overflow-hidden rounded-(--radius-card) bg-(--bg-surface) border border-(--border-subtle) hover:border-brand/55 p-4 sm:p-5 flex items-center gap-4 text-right transition-[border-color,background-color,box-shadow] duration-300 hover:bg-(--bg-surface-2)/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 right-0 w-0.5 bg-brand scale-y-0 group-hover:scale-y-100 origin-top transition-transform duration-300"
                  />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block text-[10px] font-mono uppercase tracking-[0.18em] text-(--text-muted) truncate">
                      {nextProject.category ? `${nextProject.category} · ` : ""}
                      Next Case Study
                    </span>
                    <span className="block font-display text-lg sm:text-xl uppercase tracking-tight leading-[1.15] text-(--text-primary) group-hover:text-(--text-accent) transition-colors line-clamp-2">
                      {nextProject.title}
                    </span>
                    {(nextProject.year || nextProject.outcome) && (
                      <span className="block text-[11px] font-mono text-(--text-muted) truncate">
                        {[nextProject.outcome, nextProject.year]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className="w-10 h-10 rounded-full border border-(--border-strong) bg-(--bg-surface-2) group-hover:border-brand/60 group-hover:bg-(--bg-badge-highlight) flex items-center justify-center shrink-0 transition-colors duration-300"
                  >
                    <ArrowRight className="w-4 h-4 text-(--text-accent) transition-transform duration-300 group-hover:translate-x-0.5" />
                  </span>
                </Link>
              )}
            </nav>
          )}
        </article>
      </div>
    </main>
  );
}
