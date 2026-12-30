import crypto from "crypto";

/**
 * Unified Social Data Gateway:
 * Primary: treg.to (routed best-of-N providers, 0% markup, X-Treg-Token header)
 * Fallback: looot.ai (POST /v1/runs with fallback:true, Authorization: Bearer header)
 *
 * Reads encrypted Amplify Gen 3 secrets (`TREG_API_TOKEN`, `LOOOT_API_KEY`) on the server,
 * with optional BYOK override from request headers (`x-selfstack-treg-token`, `x-selfstack-looot-key`).
 */

export interface GatewayCredentials {
  tregToken?: string;
  loootKey?: string;
}

export function resolveGatewayCredentials(
  headers?: Headers,
): GatewayCredentials {
  const byokTreg = headers?.get("x-selfstack-treg-token")?.trim();
  const byokLooot = headers?.get("x-selfstack-looot-key")?.trim();
  return {
    tregToken: byokTreg || process.env.TREG_API_TOKEN?.trim() || undefined,
    loootKey: byokLooot || process.env.LOOOT_API_KEY?.trim() || undefined,
  };
}

export function getGatewayStatus() {
  return {
    tregConfigured: Boolean(process.env.TREG_API_TOKEN?.trim()),
    loootConfigured: Boolean(process.env.LOOOT_API_KEY?.trim()),
  };
}

async function callTreg(
  toolId: string,
  body: Record<string, unknown>,
  token: string,
  timeoutMs = 10000,
): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://treg.to/call/${toolId}`, {
      method: "POST",
      headers: {
        "X-Treg-Token": token,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function callLooot(
  endpointId: string,
  input: Record<string, unknown>,
  apiKey: string,
  timeoutMs = 12000,
): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("https://api.looot.ai/v1/runs", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        endpointId,
        input,
        idempotencyKey: crypto.randomUUID(),
        fallback: true,
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function compactJson(data: unknown, maxLen = 3500): string {
  try {
    return JSON.stringify(data).slice(0, maxLen);
  } catch {
    return "";
  }
}

/**
 * Fetches a public LinkedIn profile + recent posts via treg.to with automatic looot.ai failover.
 */
export async function fetchLinkedInSignalViaGateway(
  inputRaw: string,
  creds: GatewayCredentials,
): Promise<{
  sourceLabel: string;
  providerUsed: "treg" | "looot";
  rawText: string;
} | null> {
  const handle = inputRaw
    .trim()
    .replace(/^https?:\/\/(?:www\.)?linkedin\.com\/in\//i, "")
    .replace(/^in\//i, "")
    .split(/[/?#]/)[0];

  if (!handle) return null;
  const profileUrl = `https://www.linkedin.com/in/${handle}`;

  // 1. Primary: treg.to (profile + recent posts in parallel)
  if (creds.tregToken) {
    const [profile, posts] = await Promise.all([
      callTreg(
        "treg.linkedin.user.profile",
        { linkedin_handle: handle },
        creds.tregToken,
      ),
      callTreg(
        "treg.linkedin.user.posts",
        { linkedin_handle: handle },
        creds.tregToken,
      ),
    ]);

    if (profile || posts) {
      const parts = [
        `### SOURCE: LINKEDIN (${profileUrl}) [via treg.to]`,
        profile ? `Profile Data:\n${compactJson(profile, 2200)}` : "",
        posts ? `Recent Posts:\n${compactJson(posts, 2200)}` : "",
      ].filter(Boolean);
      return {
        sourceLabel: `LinkedIn (in/${handle})`,
        providerUsed: "treg",
        rawText: parts.join("\n\n"),
      };
    }
  }

  // 2. Fallback: looot.ai (`job:linkedin.person.profile`)
  if (creds.loootKey) {
    const profile = await callLooot(
      "job:linkedin.person.profile",
      { url: profileUrl },
      creds.loootKey,
    );
    if (profile) {
      return {
        sourceLabel: `LinkedIn (in/${handle})`,
        providerUsed: "looot",
        rawText: `### SOURCE: LINKEDIN (${profileUrl}) [via looot.ai]\n${compactJson(profile, 3500)}`,
      };
    }
  }

  return null;
}

/**
 * Fetches a public X (Twitter) profile via treg.to with automatic looot.ai web-search failover.
 */
export async function fetchXSignalViaGateway(
  inputRaw: string,
  creds: GatewayCredentials,
): Promise<{
  sourceLabel: string;
  providerUsed: "treg" | "looot";
  rawText: string;
} | null> {
  const username = inputRaw
    .trim()
    .replace(/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i, "")
    .replace(/^@/, "")
    .split(/[/?#]/)[0];

  if (!username) return null;

  if (creds.tregToken) {
    const profile = await callTreg(
      "treg.x.user.profile",
      { username },
      creds.tregToken,
    );
    if (profile) {
      return {
        sourceLabel: `X (@${username})`,
        providerUsed: "treg",
        rawText: `### SOURCE: X (@${username}) [via treg.to]\n${compactJson(profile, 3200)}`,
      };
    }
  }

  if (creds.loootKey) {
    const res = await callLooot(
      "job:web.search",
      { query: `site:x.com/${username} OR "@${username}"` },
      creds.loootKey,
    );
    if (res) {
      return {
        sourceLabel: `X (@${username})`,
        providerUsed: "looot",
        rawText: `### SOURCE: X (@${username}) [via looot.ai]\n${compactJson(res, 3200)}`,
      };
    }
  }

  return null;
}

/**
 * Live LinkedIn Engagement Radar via treg.to (`treg.linkedin.search.posts` & `treg.linkedin.search.people`)
 * with automatic failover to looot.ai (`job:web.search` & `job:people.search`).
 */
export async function searchLinkedInRadarViaGateway(
  query: string,
  creds: GatewayCredentials,
): Promise<{
  posts: Array<{
    platform: string;
    title: string;
    url: string;
    author: string;
    meta: string;
  }>;
  peers: Array<{
    platform: string;
    name: string;
    handle: string;
    url: string;
    bio: string;
  }>;
  providerUsed: "treg" | "looot" | null;
}> {
  const posts: Array<{
    platform: string;
    title: string;
    url: string;
    author: string;
    meta: string;
  }> = [];
  const peers: Array<{
    platform: string;
    name: string;
    handle: string;
    url: string;
    bio: string;
  }> = [];

  if (creds.tregToken) {
    const [postsData, peopleData] = await Promise.all([
      callTreg("treg.linkedin.search.posts", { q: query }, creds.tregToken, 10000),
      callTreg("treg.people.search", { q: query }, creds.tregToken, 10000),
    ]);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawPostArr: any[] =
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (postsData as any)?.output?.posts ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (postsData as any)?.posts ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (postsData as any)?.data ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (postsData as any)?.results ??
      (Array.isArray(postsData) ? postsData : []);

    for (const p of rawPostArr.slice(0, 5)) {
      const text = String(p?.text ?? p?.content ?? p?.title ?? "")
        .replace(/\s+/g, " ")
        .trim();
      const url = String(p?.url ?? p?.post_url ?? p?.link ?? "");
      if (!text || !url) continue;
      posts.push({
        platform: "LinkedIn",
        title: text.slice(0, 140),
        url,
        author: String(p?.author?.name ?? p?.author_name ?? "LinkedIn Builder"),
        meta: "via treg.to",
      });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawPeopleArr: any[] =
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (peopleData as any)?.output?.people ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (peopleData as any)?.people ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (peopleData as any)?.data ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (peopleData as any)?.results ??
      (Array.isArray(peopleData) ? peopleData : []);

    for (const u of rawPeopleArr.slice(0, 5)) {
      const name = String(u?.name ?? u?.full_name ?? "").trim();
      const url = String(u?.url ?? u?.linkedin_url ?? u?.profile_url ?? "");
      if (!name || !url) continue;
      peers.push({
        platform: "LinkedIn",
        name,
        handle: String(u?.headline ?? "LinkedIn").slice(0, 48),
        url,
        bio: String(u?.headline ?? u?.summary ?? "").slice(0, 150),
      });
    }

    if (posts.length > 0 || peers.length > 0) {
      return { posts, peers, providerUsed: "treg" };
    }
  }

  // Fallback to looot.ai web.search for indexed LinkedIn posts
  if (creds.loootKey) {
    const webRes = await callLooot(
      "job:web.search",
      { query: `site:linkedin.com/posts ${query}` },
      creds.loootKey,
      10000,
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const items: any[] =
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (webRes as any)?.output?.results ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (webRes as any)?.results ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (webRes as any)?.data ??
      [];

    for (const it of items.slice(0, 5)) {
      const url = String(it?.url ?? it?.link ?? "");
      const title = String(it?.title ?? it?.snippet ?? "").trim();
      if (!url || !title) continue;
      posts.push({
        platform: "LinkedIn",
        title: title.slice(0, 140),
        url,
        author: "LinkedIn",
        meta: "via looot.ai",
      });
    }

    if (posts.length > 0) {
      return { posts, peers, providerUsed: "looot" };
    }
  }

  return { posts, peers, providerUsed: null };
}
