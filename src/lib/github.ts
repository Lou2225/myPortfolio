export interface GitHubLanguageShare {
  name: string;
  count: number;
  pct: number;
}

export interface GitHubRepoSummary {
  name: string;
  url: string;
  language: string | null;
  stars: number;
  updatedAt: string;
}

export interface GitHubSnapshot {
  configured: boolean;
  username: string | null;
  profileUrl: string | null;
  publicRepos: number;
  followers: number;
  totalStars: number;
  topLanguages: GitHubLanguageShare[];
  recentRepos: GitHubRepoSummary[];
  fetchedAt: string;
  reason?: string;
}

const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_USERNAME_REGEX =
  /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;
const RESERVED_GITHUB_PATHS = new Set([
  "features",
  "explore",
  "topics",
  "orgs",
  "settings",
  "pricing",
  "login",
  "signup",
  "marketplace",
  "sponsors",
  "collections",
  "trending",
]);

const MEMORY_CACHE_TTL_MS = 30 * 60 * 1000;
const snapshotCache = new Map<
  string,
  { expiresAt: number; payload: GitHubSnapshot }
>();

export function clearGitHubSnapshotCache(): void {
  snapshotCache.clear();
}

/**
 * Extracts a valid GitHub handle either from a plain username string or a `https://github.com/<user>` URL.
 */
export function extractGitHubUsername(raw?: string | null): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

  if (GITHUB_USERNAME_REGEX.test(trimmed)) {
    return trimmed;
  }

  try {
    const candidate = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "github.com") return null;

    const firstSegment = url.pathname.split("/").filter(Boolean)[0] || "";
    if (
      !firstSegment ||
      RESERVED_GITHUB_PATHS.has(firstSegment.toLowerCase()) ||
      !GITHUB_USERNAME_REGEX.test(firstSegment)
    ) {
      return null;
    }
    return firstSegment;
  } catch {
    return null;
  }
}

/**
 * Resolves active GitHub username cleanly: explicit `GITHUB_USERNAME` env var takes precedence
 * over `profile.contact.github` URL configured in CMS.
 */
export function resolveConfiguredGitHubUsername(
  profileGithubUrl?: string | null
): string | null {
  return (
    extractGitHubUsername(process.env.GITHUB_USERNAME) ||
    extractGitHubUsername(profileGithubUrl)
  );
}

interface RawGitHubUser {
  login?: string;
  html_url?: string;
  public_repos?: number;
  followers?: number;
}

interface RawGitHubRepo {
  name?: string;
  html_url?: string;
  language?: string | null;
  languages_url?: string;
  stargazers_count?: number;
  fork?: boolean;
  private?: boolean;
  pushed_at?: string;
  updated_at?: string;
}

const MAX_LANGUAGE_BREAKDOWN_REPOS = 12;

function isSafeGitHubLanguagesUrl(raw?: string): raw is string {
  if (!raw || typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "api.github.com" &&
      parsed.pathname.startsWith("/repos/") &&
      parsed.pathname.endsWith("/languages")
    );
  } catch {
    return false;
  }
}

function unconfiguredSnapshot(reason: string): GitHubSnapshot {
  return {
    configured: false,
    username: null,
    profileUrl: null,
    publicRepos: 0,
    followers: 0,
    totalStars: 0,
    topLanguages: [],
    recentRepos: [],
    fetchedAt: new Date().toISOString(),
    reason,
  };
}

/**
 * Fetches public GitHub engineering metrics & top languages with ISR revalidation,
 * memory caching, and strict non-throwing fallback behavior.
 */
export async function fetchGitHubSnapshot(params?: {
  profileGithubUrl?: string | null;
  bypassCache?: boolean;
}): Promise<GitHubSnapshot> {
  const username = resolveConfiguredGitHubUsername(params?.profileGithubUrl);
  if (!username) {
    return unconfiguredSnapshot("github_username_unconfigured");
  }

  const cacheKey = username.toLowerCase();
  const now = Date.now();
  if (!params?.bypassCache) {
    const cached = snapshotCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.payload;
    }
  }

  const token = (process.env.GITHUB_TOKEN || "").trim();
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "lou-portfolio-app",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const [userRes, reposRes] = await Promise.all([
      fetch(`${GITHUB_API_BASE}/users/${encodeURIComponent(username)}`, {
        headers,
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(6000),
      }),
      fetch(
        `${GITHUB_API_BASE}/users/${encodeURIComponent(username)}/repos?type=owner&sort=pushed&per_page=100`,
        {
          headers,
          next: { revalidate: 3600 },
          signal: AbortSignal.timeout(6000),
        }
      ),
    ]);

    if (!userRes.ok) {
      return {
        ...unconfiguredSnapshot(`github_upstream_http_${userRes.status}`),
        username,
        profileUrl: `https://github.com/${username}`,
      };
    }

    const userJson = (await userRes.json()) as RawGitHubUser;
    const rawRepos = reposRes.ok
      ? ((await reposRes.json()) as RawGitHubRepo[])
      : [];

    const ownPublicRepos = Array.isArray(rawRepos)
      ? rawRepos.filter((r) => !r.private && !r.fork)
      : [];

    let totalStars = 0;
    const langCounts = new Map<string, number>();

    for (const repo of ownPublicRepos) {
      totalStars += Number(repo.stargazers_count || 0);
      const lang = (repo.language || "").trim();
      if (lang) {
        langCounts.set(lang, (langCounts.get(lang) || 0) + 1);
      }
    }

    // Aggregate per-repo language byte breakdowns from GitHub Linguist when available
    // so secondary languages (CSS, JS, HTML, SQL, etc.) appear weighted by real code volume.
    const langBytes = new Map<string, number>();
    const reposWithLangUrls = ownPublicRepos
      .filter((repo) => isSafeGitHubLanguagesUrl(repo.languages_url))
      .slice(0, MAX_LANGUAGE_BREAKDOWN_REPOS);

    if (reposWithLangUrls.length > 0) {
      const langResults = await Promise.allSettled(
        reposWithLangUrls.map(async (repo) => {
          const res = await fetch(repo.languages_url as string, {
            headers,
            next: { revalidate: 3600 },
            signal: AbortSignal.timeout(4000),
          });
          if (!res.ok) return null;
          return (await res.json()) as Record<string, unknown>;
        })
      );

      for (const result of langResults) {
        if (result.status !== "fulfilled" || !result.value || typeof result.value !== "object") {
          continue;
        }
        for (const [langName, rawBytes] of Object.entries(result.value)) {
          const bytes = Number(rawBytes);
          const cleanName = langName.trim();
          if (cleanName && Number.isFinite(bytes) && bytes > 0) {
            langBytes.set(cleanName, (langBytes.get(cleanName) || 0) + bytes);
          }
        }
      }
    }

    const totalBytes = Array.from(langBytes.values()).reduce(
      (sum, b) => sum + b,
      0
    );

    let topLanguages: GitHubLanguageShare[];
    if (totalBytes > 0) {
      const sortedBytes = Array.from(langBytes.entries()).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
      );
      const significant = sortedBytes
        .map(([name, bytes]) => ({
          name,
          count: bytes,
          pct: Math.round((bytes / totalBytes) * 100),
        }))
        .filter((entry) => entry.pct >= 1);

      topLanguages = (
        significant.length > 0
          ? significant
          : sortedBytes.map(([name, bytes]) => ({
              name,
              count: bytes,
              pct: Math.max(1, Math.round((bytes / totalBytes) * 100)),
            }))
      ).slice(0, 5);
    } else {
      const totalTagged = Array.from(langCounts.values()).reduce(
        (sum, c) => sum + c,
        0
      );
      topLanguages = Array.from(langCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 5)
        .map(([name, count]) => ({
          name,
          count,
          pct: totalTagged > 0 ? Math.round((count / totalTagged) * 100) : 0,
        }));
    }

    const recentRepos: GitHubRepoSummary[] = ownPublicRepos
      .slice(0, 4)
      .map((repo) => ({
        name: repo.name || "repository",
        url: repo.html_url || `https://github.com/${username}`,
        language: repo.language || null,
        stars: Number(repo.stargazers_count || 0),
        updatedAt: repo.pushed_at || repo.updated_at || new Date().toISOString(),
      }));

    const snapshot: GitHubSnapshot = {
      configured: true,
      username: userJson.login || username,
      profileUrl: userJson.html_url || `https://github.com/${username}`,
      publicRepos: Number(userJson.public_repos ?? ownPublicRepos.length),
      followers: Number(userJson.followers ?? 0),
      totalStars,
      topLanguages,
      recentRepos,
      fetchedAt: new Date().toISOString(),
    };

    snapshotCache.set(cacheKey, {
      expiresAt: now + MEMORY_CACHE_TTL_MS,
      payload: snapshot,
    });
    return snapshot;
  } catch {
    return {
      ...unconfiguredSnapshot("github_network_unavailable"),
      username,
      profileUrl: `https://github.com/${username}`,
    };
  }
}
