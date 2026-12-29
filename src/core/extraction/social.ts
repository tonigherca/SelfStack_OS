/**
 * Live, zero-key public social signal fetchers for solo tech builders:
 * - Bluesky (ATProto public API: profile + original post feed)
 * - Reddit (public JSON feed: submissions + comments)
 * - Hacker News (public Firebase API: bio + recent items)
 */

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 6500,
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "SelfStack-Signal-Extractor/1.0 (+https://selfstack.pro)",
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface SocialSignalResult {
  sourceLabel: string;
  displayName?: string;
  rawText: string;
}

export async function fetchBlueskySignal(
  handleRaw: string,
): Promise<SocialSignalResult | null> {
  const handle = handleRaw
    .trim()
    .replace(/^https?:\/\/bsky\.app\/profile\//i, "")
    .replace(/^@/, "")
    .split("/")[0];
  if (!handle) return null;

  const [profile, feed] = await Promise.all([
    fetchJsonWithTimeout<Record<string, unknown>>(
      `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(handle)}`,
    ),
    fetchJsonWithTimeout<{ feed?: Array<Record<string, unknown>> }>(
      `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(handle)}&limit=18&filter=posts_no_replies`,
    ),
  ]);

  if (!profile && !feed?.feed?.length) return null;

  const posts = (feed?.feed ?? [])
    .map((item) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const post = (item as any)?.post;
      const text = post?.record?.text;
      const isRepost = Boolean(item.reason);
      if (isRepost || typeof text !== "string" || !text.trim()) return null;
      return `- ${text.replace(/\s+/g, " ").trim().slice(0, 280)}`;
    })
    .filter(Boolean)
    .slice(0, 12);

  return {
    sourceLabel: `Bluesky (@${handle})`,
    displayName:
      typeof profile?.displayName === "string" ? profile.displayName : handle,
    rawText: [
      `### SOURCE: BLUESKY (@${handle})`,
      `Display Name: ${String(profile?.displayName ?? handle)}`,
      `Bio: ${String(profile?.description ?? "None")}`,
      `Followers: ${String(profile?.followersCount ?? 0)} | Posts: ${String(profile?.postsCount ?? 0)}`,
      `Recent Original Posts:`,
      ...posts,
    ].join("\n"),
  };
}

export async function fetchRedditSignal(
  usernameRaw: string,
): Promise<SocialSignalResult | null> {
  const username = usernameRaw
    .trim()
    .replace(/^https?:\/\/(?:www\.|old\.)?reddit\.com\/u(?:ser)?\//i, "")
    .replace(/^u\//i, "")
    .split("/")[0];
  if (!username) return null;

  const [submitted, comments] = await Promise.all([
    fetchJsonWithTimeout<{
      data?: { children?: Array<{ data?: Record<string, unknown> }> };
    }>(
      `https://www.reddit.com/user/${encodeURIComponent(username)}/submitted.json?limit=10`,
    ),
    fetchJsonWithTimeout<{
      data?: { children?: Array<{ data?: Record<string, unknown> }> };
    }>(
      `https://www.reddit.com/user/${encodeURIComponent(username)}/comments.json?limit=12`,
    ),
  ]);

  const postLines = (submitted?.data?.children ?? [])
    .map((c) => {
      const d = c.data;
      if (!d?.title) return null;
      const sub = String(d.subreddit_name_prefixed ?? "");
      const body = typeof d.selftext === "string" ? d.selftext.slice(0, 180) : "";
      return `- [${sub}] ${String(d.title)}${body ? ` — ${body.replace(/\s+/g, " ")}` : ""}`;
    })
    .filter(Boolean);

  const commentLines = (comments?.data?.children ?? [])
    .map((c) => {
      const d = c.data;
      if (typeof d?.body !== "string") return null;
      const sub = String(d.subreddit_name_prefixed ?? "");
      return `- [${sub}] ${d.body.replace(/\s+/g, " ").slice(0, 220)}`;
    })
    .filter(Boolean);

  if (postLines.length === 0 && commentLines.length === 0) return null;

  return {
    sourceLabel: `Reddit (u/${username})`,
    displayName: username,
    rawText: [
      `### SOURCE: REDDIT (u/${username})`,
      postLines.length ? `Recent Submissions:\n${postLines.join("\n")}` : "",
      commentLines.length ? `Recent Comments:\n${commentLines.join("\n")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

export async function fetchHackerNewsSignal(
  usernameRaw: string,
): Promise<SocialSignalResult | null> {
  const username = usernameRaw
    .trim()
    .replace(/^https?:\/\/news\.ycombinator\.com\/user\?id=/i, "")
    .replace(/^hn:/i, "")
    .split("&")[0];
  if (!username) return null;

  const user = await fetchJsonWithTimeout<{
    id?: string;
    about?: string;
    karma?: number;
    submitted?: number[];
  }>(
    `https://hacker-news.firebaseio.com/v0/user/${encodeURIComponent(username)}.json`,
  );

  if (!user?.id) return null;

  const itemIds = (user.submitted ?? []).slice(0, 10);
  const items = await Promise.all(
    itemIds.map((id) =>
      fetchJsonWithTimeout<{
        type?: string;
        title?: string;
        text?: string;
      }>(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, 4000),
    ),
  );

  const stripHtml = (s: string) =>
    s
      .replace(/<[^>]+>/g, " ")
      .replace(/&#x27;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();

  const lines = items
    .map((it) => {
      if (!it) return null;
      if (it.title) return `- [story] ${it.title}`;
      if (it.text) return `- [comment] ${stripHtml(it.text).slice(0, 240)}`;
      return null;
    })
    .filter(Boolean);

  return {
    sourceLabel: `Hacker News (${user.id})`,
    displayName: user.id,
    rawText: [
      `### SOURCE: HACKER NEWS (${user.id})`,
      `Karma: ${user.karma ?? 0}`,
      user.about ? `About: ${stripHtml(user.about)}` : "",
      lines.length ? `Recent Activity:\n${lines.join("\n")}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
