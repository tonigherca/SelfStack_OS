/**
 * Server-side public signal collector for Stage 1 Extraction.
 * Pulls real behavioral data from public GitHub API (blending flagship starred repos
 * + recently active repos, and auto-following the user's GitHub blog URL if present)
 * + optional personal website URL + pasted writing.
 */

export interface CollectedSignalBundle {
  sourcesAvailable: string[];
  sourcesMissing: string[];
  rawTextSummary: string;
  githubStats?: {
    username: string;
    name: string | null;
    bio: string | null;
    publicRepos: number;
    followers: number;
    topLanguages: string[];
    topRepos: Array<{
      name: string;
      description: string | null;
      language: string | null;
      stars: number;
      topics: string[];
    }>;
  };
}

async function fetchWithTimeout(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 7000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: {
        "User-Agent": "SelfStack-Signal-Extractor/1.0",
        ...headers,
      },
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

function isSafeExternalUrl(raw: string): URL | null {
  try {
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol !== "https:" &&
      parsed.protocol !== "http:"
    ) {
      return null;
    }
    if (
      host === "localhost" ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      host.endsWith(".local")
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function scrapePublicUrlText(url: URL): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(url.toString(), {}, 6000);
    if (!res.ok) return null;
    const html = await res.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 3500);
    return text.length > 80 ? text : null;
  } catch {
    return null;
  }
}

export async function collectPublicSignals(input: {
  githubUsername?: string;
  websiteUrl?: string;
  pastedWriting?: string;
}): Promise<CollectedSignalBundle> {
  const sourcesAvailable: string[] = [];
  const sourcesMissing: string[] = [];
  const sections: string[] = [];
  let githubStats: CollectedSignalBundle["githubStats"];
  let discoveredBlogUrl: string | undefined;

  const cleanGithub = input.githubUsername
    ?.trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/^@/, "")
    .split("/")[0];

  if (cleanGithub) {
    try {
      const ghHeaders = { Accept: "application/vnd.github+json" };
      const [userRes, reposRes] = await Promise.all([
        fetchWithTimeout(
          `https://api.github.com/users/${encodeURIComponent(cleanGithub)}`,
          ghHeaders,
        ),
        fetchWithTimeout(
          `https://api.github.com/users/${encodeURIComponent(cleanGithub)}/repos?sort=pushed&per_page=30`,
          ghHeaders,
        ),
      ]);

      if (userRes.ok) {
        const user = await userRes.json();
        const repos = reposRes.ok
          ? ((await reposRes.json()) as Array<Record<string, unknown>>)
          : [];
        const ownRepos = repos.filter((r) => !r.fork);

        // Blend top-starred flagship repos (5) + most recently active repos (3) without duplicates
        const byStars = [...ownRepos].sort(
          (a, b) =>
            Number(b.stargazers_count ?? 0) - Number(a.stargazers_count ?? 0),
        );
        const flagship = byStars.slice(0, 5);
        const flagshipNames = new Set(flagship.map((r) => String(r.name)));
        const recent = ownRepos
          .filter((r) => !flagshipNames.has(String(r.name)))
          .slice(0, 3);
        const selectedRepos = [...flagship, ...recent];

        const langCounts = new Map<string, number>();
        for (const r of ownRepos.slice(0, 15)) {
          if (typeof r.language === "string" && r.language) {
            langCounts.set(r.language, (langCounts.get(r.language) ?? 0) + 1);
          }
        }
        const topLanguages = [...langCounts.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([lang]) => lang)
          .slice(0, 5);

        const topRepos = selectedRepos.map((r) => ({
          name: String(r.name ?? ""),
          description: r.description ? String(r.description) : null,
          language: r.language ? String(r.language) : null,
          stars: Number(r.stargazers_count ?? 0),
          topics: Array.isArray(r.topics) ? r.topics.map(String) : [],
        }));

        if (user.blog && typeof user.blog === "string" && user.blog.trim()) {
          discoveredBlogUrl = user.blog.trim();
        }

        githubStats = {
          username: cleanGithub,
          name: user.name ? String(user.name) : null,
          bio: user.bio ? String(user.bio) : null,
          publicRepos: Number(user.public_repos ?? 0),
          followers: Number(user.followers ?? 0),
          topLanguages,
          topRepos,
        };

        // Fetch flagship (highest-starred) repo README rather than random recent theme repo
        let readmeExcerpt = "";
        const flagshipRepo = flagship[0];
        if (flagshipRepo?.name) {
          try {
            const readmeRes = await fetchWithTimeout(
              `https://api.github.com/repos/${encodeURIComponent(cleanGithub)}/${encodeURIComponent(String(flagshipRepo.name))}/readme`,
              { Accept: "application/vnd.github.raw+json" },
              4000,
            );
            if (readmeRes.ok) {
              readmeExcerpt = (await readmeRes.text()).slice(0, 1600);
            }
          } catch {
            // Optional README
          }
        }

        sourcesAvailable.push(`GitHub (@${cleanGithub})`);
        sections.push(
          [
            `### SOURCE: GITHUB (@${cleanGithub})`,
            `Name: ${user.name ?? "N/A"} | Company: ${user.company ?? "N/A"} | Location: ${user.location ?? "N/A"}`,
            `Bio: ${user.bio ?? "None"}`,
            `Blog/URL: ${user.blog ?? "None"} | Public Repos: ${user.public_repos} | Followers: ${user.followers}`,
            `Primary Languages: ${topLanguages.join(", ") || "Unknown"}`,
            `Flagship & Recently Active Original Repositories:`,
            ...topRepos.map(
              (r) =>
                `- ${r.name} (${r.language ?? "N/A"}, ${r.stars}★): ${r.description ?? "No description"} ${r.topics.length ? `[topics: ${r.topics.join(", ")}]` : ""}`,
            ),
            readmeExcerpt
              ? `Flagship Repo README Excerpt (${String(flagshipRepo.name)}):\n${readmeExcerpt}`
              : "",
          ]
            .filter(Boolean)
            .join("\n"),
        );
      } else {
        sourcesMissing.push(
          `GitHub (@${cleanGithub} — not found or rate limited)`,
        );
      }
    } catch {
      sourcesMissing.push(`GitHub (@${cleanGithub} — unreachable)`);
    }
  } else {
    sourcesMissing.push("GitHub");
  }

  // Use explicit websiteUrl, or auto-follow discovered GitHub blog URL
  const targetUrlRaw = input.websiteUrl?.trim() || discoveredBlogUrl;
  if (targetUrlRaw) {
    const parsedUrl = isSafeExternalUrl(targetUrlRaw);
    if (!parsedUrl) {
      sourcesMissing.push("Personal Website (invalid host)");
    } else {
      const text = await scrapePublicUrlText(parsedUrl);
      if (text) {
        sourcesAvailable.push(`Website (${parsedUrl.hostname})`);
        sections.push(
          `### SOURCE: PERSONAL WEBSITE (${parsedUrl.toString()})\n${text}`,
        );
      } else {
        sourcesMissing.push(`Website (${parsedUrl.hostname} — unreadable)`);
      }
    }
  } else {
    sourcesMissing.push("Personal Website / Blog");
  }

  const cleanWriting = input.pastedWriting?.trim();
  if (cleanWriting && cleanWriting.length >= 25) {
    sourcesAvailable.push("Pasted Writing / LinkedIn / Notes");
    sections.push(
      `### SOURCE: USER-PROVIDED WRITING / LINKEDIN / NOTES\n${cleanWriting.slice(0, 5000)}`,
    );
  } else {
    sourcesMissing.push("LinkedIn / Long-form Writing");
  }

  return {
    sourcesAvailable,
    sourcesMissing,
    rawTextSummary: sections.join("\n\n---\n\n"),
    githubStats,
  };
}
