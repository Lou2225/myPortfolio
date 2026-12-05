"use client";

import { useQuery } from "@tanstack/react-query";
import { Code2, ExternalLink, FolderGit2, Star, Users } from "lucide-react";
import type { GitHubSnapshot } from "@/lib/github";
import { queryKeys } from "@/lib/queryClient";
import { usePortfolio } from "@/context/PortfolioContext";
import { Button } from "@/components/ui/Button";

/**
 * Fetches live ISR-cached GitHub repository, star, and top language proof.
 * Shared between the Preloader eager warm-up and `GitHubProofBar` so Impact
 * renders with zero delayed pop-in when scrolling down.
 */
export async function fetchPublicGitHubSnapshot(): Promise<GitHubSnapshot | null> {
  try {
    const res = await fetch("/api/github");
    if (!res.ok) return null;
    const data = (await res.json()) as GitHubSnapshot;
    return data && data.configured ? data : null;
  } catch {
    return null;
  }
}

/**
 * Displays live ISR-cached GitHub repository, star, and top language proof
 * inside the Impact section when `GITHUB_USERNAME` or a profile GitHub handle is active.
 */
export function GitHubProofBar() {
  const { sectionHeaders } = usePortfolio();
  const { data: snapshot = null } = useQuery({
    queryKey: queryKeys.publicGithub,
    queryFn: fetchPublicGitHubSnapshot,
    staleTime: 10 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  if (!snapshot || !snapshot.configured || !snapshot.username) {
    return (
      <div
        aria-hidden="true"
        className="h-px w-full pointer-events-none opacity-0"
      />
    );
  }

  const activityTitle =
    sectionHeaders.githubActivityTitle?.trim() || "Live GitHub Activity";
  const profileButtonLabel =
    sectionHeaders.githubProfileButtonLabel?.trim() || "GitHub Profile";

  return (
    <div
      aria-label={activityTitle}
      className="w-full rounded-(--radius-card) border border-(--border-subtle) bg-(--bg-surface) p-4 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3.5 sm:gap-x-6 sm:gap-y-2.5 flex-1 min-w-0">
        <div className="flex items-center justify-between sm:justify-start gap-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-full bg-(--bg-badge-highlight) border border-brand/35 flex items-center justify-center text-(--text-accent) shrink-0">
              <FolderGit2 className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            <div className="text-[0.75rem] font-mono">
              <span className="text-(--text-muted) uppercase tracking-wider text-[0.625rem] block">
                {activityTitle}
              </span>
              <span className="text-(--text-primary) font-semibold">
                @{snapshot.username}
              </span>
            </div>
          </div>

          {snapshot.profileUrl && (
            <Button
              href={snapshot.profileUrl}
              external
              variant="outline"
              size="sm"
              magnetic={false}
              className="sm:hidden h-8 px-3 text-[0.6875rem] font-mono shrink-0"
            >
              <span>{profileButtonLabel}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </Button>
          )}
        </div>

        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 sm:gap-4 text-[0.75rem] font-mono py-2.5 sm:py-0 border-y sm:border-y-0 border-(--border-subtle) w-full sm:w-auto">
          <span className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-(--text-secondary)">
            <Code2 className="w-3.5 h-3.5 text-(--text-accent) shrink-0" aria-hidden="true" />
            <strong className="text-(--text-primary) tabular-nums">
              {snapshot.publicRepos}
            </strong>{" "}
            <span>{snapshot.publicRepos === 1 ? "Repo" : "Repos"}</span>
          </span>
          <span className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-(--text-secondary)">
            <Star className="w-3.5 h-3.5 text-(--text-accent) shrink-0" aria-hidden="true" />
            <strong className="text-(--text-primary) tabular-nums">
              {snapshot.totalStars}
            </strong>{" "}
            <span>{snapshot.totalStars === 1 ? "Star" : "Stars"}</span>
          </span>
          <span className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-(--text-secondary)">
            <Users className="w-3.5 h-3.5 text-(--text-accent) shrink-0" aria-hidden="true" />
            <strong className="text-(--text-primary) tabular-nums">
              {snapshot.followers}
            </strong>{" "}
            <span>{snapshot.followers === 1 ? "Follower" : "Followers"}</span>
          </span>
        </div>

        {snapshot.topLanguages.length > 0 && (
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 w-full sm:w-auto">
            {snapshot.topLanguages.slice(0, 4).map((lang) => (
              <span
                key={lang.name}
                className="h-7 px-2.5 rounded-(--radius-control) bg-(--bg-surface-2) border border-(--border-subtle) text-[0.6875rem] font-mono text-(--text-secondary) inline-flex items-center justify-between sm:justify-center gap-1.5 whitespace-nowrap"
              >
                <span className="truncate">{lang.name}</span>
                <span className="text-(--text-muted) tabular-nums">
                  {lang.pct}%
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {snapshot.profileUrl && (
        <Button
          href={snapshot.profileUrl}
          external
          variant="outline"
          size="sm"
          magnetic={false}
          className="hidden sm:inline-flex h-8.5 px-3.5 text-[0.75rem] font-mono shrink-0 self-center"
        >
          <span>{profileButtonLabel}</span>
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
