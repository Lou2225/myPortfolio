"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Metric, MetricLiveSource, SectionHeaders } from "@/types/portfolio";
import { usePortfolio } from "@/context/PortfolioContext";
import { queryKeys } from "@/lib/queryClient";
import {
  fetchPublicGitHubSnapshot,
  GitHubProofBar,
} from "@/components/sections/GitHubProofBar";
import { ScrollReveal } from "@/components/motion/ScrollReveal";
import { CountUpMetric } from "@/components/motion/CountUpMetric";
import {
  Eyebrow,
  DisplayHeading,
  BodyText,
} from "@/components/ui/Typography";
import { cn } from "@/lib/utils";

export interface ImpactProps {
  impactMetrics?: Metric[];
  sectionHeaders?: SectionHeaders;
}

export function Impact({
  impactMetrics: propImpactMetrics,
  sectionHeaders: propSectionHeaders,
}: ImpactProps) {
  const portfolio = usePortfolio();
  const impactMetrics =
    portfolio.impactMetrics && portfolio.impactMetrics.length > 0
      ? portfolio.impactMetrics
      : propImpactMetrics ?? [];
  const sectionHeaders = portfolio.sectionHeaders ?? propSectionHeaders;

  const hasGithubLiveMetric = impactMetrics.some(
    (m) =>
      m.cardType === "live" &&
      (m.liveSource === "github_repos" ||
        m.liveSource === "github_stars" ||
        m.liveSource === "github_followers")
  );

  const { data: githubSnapshot = null } = useQuery({
    queryKey: queryKeys.publicGithub,
    queryFn: fetchPublicGitHubSnapshot,
    enabled: hasGithubLiveMetric,
    staleTime: 10 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const liveCounts = useMemo<Record<MetricLiveSource, string>>(() => {
    const publishedProjects = portfolio.projects.filter(
      (p) => p.published !== false
    ).length;
    const publishedCertificates = (portfolio.certificates || []).filter(
      (c) => c.published !== false
    ).length;
    const totalSkills = portfolio.skills.reduce(
      (sum, cat) => sum + (cat.skills?.length || 0),
      0
    );

    return {
      projects: String(publishedProjects),
      certificates: String(publishedCertificates),
      skills: String(totalSkills),
      github_repos: String(githubSnapshot?.publicRepos ?? 0),
      github_stars: String(githubSnapshot?.totalStars ?? 0),
      github_followers: String(githubSnapshot?.followers ?? 0),
    };
  }, [
    portfolio.projects,
    portfolio.certificates,
    portfolio.skills,
    githubSnapshot,
  ]);

  const count = impactMetrics.length;
  const gridColsClass =
    count <= 1
      ? "grid-cols-1"
      : count === 2
        ? "grid-cols-2"
        : count === 3
          ? "grid-cols-1 sm:grid-cols-3"
          : count % 3 === 0 && count > 4
            ? "grid-cols-2 lg:grid-cols-3"
            : "grid-cols-2 lg:grid-cols-4";

  const desktopCols =
    count <= 1 ? 1 : count === 2 ? 2 : count === 3 || (count % 3 === 0 && count > 4) ? 3 : 4;

  return (
    <section
      id="impact"
      aria-label="Impact Metrics"
      className="relative z-10 scroll-mt-20 w-full py-(--section-py) px-(--gutter) border-b border-(--border-subtle) bg-(--bg-canvas)/74"
    >
      <div className="max-w-(--container-max) mx-auto w-full flex flex-col gap-6 sm:gap-12">
        {/* Header */}
        <ScrollReveal variant="fade-up">
          <Eyebrow withDot className="mb-2.5">
            {sectionHeaders.impactEyebrow}
          </Eyebrow>
          <DisplayHeading as="h2" size="lg">
            {sectionHeaders.impactHeading}
          </DisplayHeading>
        </ScrollReveal>

        {/* Adaptive Metrics Grid */}
        {count > 0 && (
          <div className="w-full">
            <dl
              className={cn(
                "grid border-t border-(--border-subtle) w-full",
                gridColsClass
              )}
            >
              {impactMetrics.map((stat, i) => {
                const resolvedValue =
                  stat.cardType === "live" && stat.liveSource
                    ? liveCounts[stat.liveSource]
                    : stat.value;
                const isTextCard = stat.cardType === "text";
                const isDesktopRowStart = i % desktopCols === 0;

                return (
                  <ScrollReveal
                    key={`${stat.label}-${i}`}
                    variant="fade-up"
                    delayMs={i * 75}
                    className={cn(
                      "impact-stat-cell flex flex-col justify-between py-5 sm:py-8 lg:py-10 border-b border-(--border-subtle) group",
                      count === 3
                        ? i > 0
                          ? "sm:border-l sm:border-(--border-subtle) sm:pl-6 xl:pl-8"
                          : "sm:pr-6"
                        : i % 2 === 1
                          ? "border-l border-(--border-subtle) pl-4 sm:pl-6"
                          : "pr-4 sm:pr-6",
                      count !== 3 &&
                        (isDesktopRowStart
                          ? "lg:border-l-0 lg:pl-0 lg:pr-4"
                          : "lg:border-l lg:border-(--border-subtle) lg:pl-6 xl:pl-8")
                    )}
                  >
                    <dt className="order-2 mt-2.5 sm:mt-4">
                      <DisplayHeading as="span" size="sm" className="block">
                        {stat.label}
                      </DisplayHeading>
                      <BodyText size="xs" tone="secondary" className="mt-1 block">
                        {stat.description}
                      </BodyText>
                    </dt>
                    <dd className="order-1 font-display text-[calc(clamp(2.125rem,1.35rem+3.4vw,4.5rem)*var(--public-scale,1))] leading-[0.95] uppercase tracking-tight text-(--text-primary) group-hover:text-(--text-accent) transition-colors duration-300 tabular-nums">
                      {stat.prefix}
                      {isTextCard ? (
                        <span>{resolvedValue}</span>
                      ) : (
                        <CountUpMetric value={resolvedValue} />
                      )}
                      <span className="text-(--text-accent)">
                        {stat.suffix}
                      </span>
                    </dd>
                  </ScrollReveal>
                );
              })}
            </dl>
          </div>
        )}

        <ScrollReveal variant="fade-up" delayMs={140}>
          <GitHubProofBar />
        </ScrollReveal>
      </div>
    </section>
  );
}
