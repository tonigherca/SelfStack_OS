import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { z } from "zod";
import {
  estimateBedrockCostUsd,
  extractJsonObject,
  getLanguageModel,
  getModelId,
} from "@/core/ai/bedrock";
import {
  enforceBedrockGuard,
  guardHeaders,
  recordServerBedrockSpend,
} from "@/lib/server-guard";
import {
  resolveGatewayCredentials,
  searchLinkedInRadarViaGateway,
} from "@/core/gateways/social-gateway";

const RadarScanSchema = z.object({
  topics: z.array(z.string().min(2).max(60)).min(1).max(5),
  povStatement: z.string().max(600).optional(),
  audience: z.string().max(400).optional(),
});

async function fetchJsonSafe<T>(url: string, timeoutMs = 6000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "SelfStack-Engagement-Radar/1.0 (+https://selfstack.pro)",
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

export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "light");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = RadarScanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide at least 1 topic keyword to scan." },
        { status: 400 },
      );
    }

    const { topics, povStatement, audience } = parsed.data;
    const primaryQuery = topics[0].trim();
    const secondaryQuery = topics[1]?.trim() || primaryQuery;

    const gatewayCreds = resolveGatewayCredentials(request.headers);

    // Live searches across Hacker News, Bluesky, GitHub + LinkedIn via treg.to/looot.ai gateway
    const [hnRes, bskyPostsRes, bskyActorsRes, ghReposRes, liRadar] =
      await Promise.all([
      fetchJsonSafe<{
        hits?: Array<{
          objectID: string;
          title?: string;
          url?: string;
          author?: string;
          points?: number;
          num_comments?: number;
        }>;
      }>(
        `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(primaryQuery)}&tags=story&hitsPerPage=8`,
      ),
      fetchJsonSafe<{
        posts?: Array<{
          uri?: string;
          author?: { handle?: string; displayName?: string };
          record?: { text?: string };
          likeCount?: number;
          replyCount?: number;
        }>;
      }>(
        `https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(primaryQuery)}&limit=8`,
      ),
      fetchJsonSafe<{
        actors?: Array<{
          handle?: string;
          displayName?: string;
          description?: string;
        }>;
      }>(
        `https://public.api.bsky.app/xrpc/app.bsky.actor.searchActors?q=${encodeURIComponent(secondaryQuery)}&limit=6`,
      ),
      fetchJsonSafe<{
        items?: Array<{
          full_name?: string;
          html_url?: string;
          description?: string;
          stargazers_count?: number;
          owner?: { login?: string; html_url?: string };
        }>;
      }>(
        `https://api.github.com/search/repositories?q=${encodeURIComponent(primaryQuery)}&sort=updated&per_page=6`,
      ),
      searchLinkedInRadarViaGateway(primaryQuery, gatewayCreds),
    ]);

    const rawDiscussions: Array<{
      platform: string;
      title: string;
      url: string;
      author: string;
      meta: string;
    }> = [...liRadar.posts];

    for (const hit of hnRes?.hits ?? []) {
      if (!hit.title) continue;
      rawDiscussions.push({
        platform: "Hacker News",
        title: hit.title,
        url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
        author: hit.author ?? "hn-user",
        meta: `${hit.points ?? 0} pts · ${hit.num_comments ?? 0} comments`,
      });
    }

    for (const p of bskyPostsRes?.posts ?? []) {
      const text = p.record?.text?.replace(/\s+/g, " ").trim();
      const handle = p.author?.handle;
      const rkey = p.uri?.split("/").pop();
      if (!text || !handle || !rkey) continue;
      rawDiscussions.push({
        platform: "Bluesky",
        title: text.slice(0, 140),
        url: `https://bsky.app/profile/${handle}/post/${rkey}`,
        author: `@${handle}`,
        meta: `${p.likeCount ?? 0} likes · ${p.replyCount ?? 0} replies`,
      });
    }

    const rawPeers: Array<{
      platform: string;
      name: string;
      handle: string;
      url: string;
      bio: string;
    }> = [...liRadar.peers];

    for (const a of bskyActorsRes?.actors ?? []) {
      if (!a.handle) continue;
      rawPeers.push({
        platform: "Bluesky",
        name: a.displayName || a.handle,
        handle: `@${a.handle}`,
        url: `https://bsky.app/profile/${a.handle}`,
        bio: (a.description || "").replace(/\s+/g, " ").slice(0, 160),
      });
    }

    for (const repo of ghReposRes?.items ?? []) {
      if (!repo.owner?.login) continue;
      rawPeers.push({
        platform: "GitHub",
        name: repo.owner.login,
        handle: `@${repo.owner.login}`,
        url: repo.owner.html_url || `https://github.com/${repo.owner.login}`,
        bio: `${repo.full_name} (${repo.stargazers_count ?? 0}★): ${(repo.description || "Active builder").slice(0, 120)}`,
      });
    }

    // Build precision LinkedIn Smart Radar links (zero scraping, skips algorithmic home feed)
    const linkedinSmartLinks = topics.slice(0, 3).map((topic) => ({
      topic,
      postsPastWeekUrl: `https://www.linkedin.com/search/results/content/?datePosted=%22past-week%22&keywords=${encodeURIComponent(topic)}&sortBy=%22date_posted%22`,
      peopleUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(topic)}`,
    }));

    // Score & add sharp reply angles with Amazon Nova 2 Lite
    const modelId = getModelId("fast");
    const model = getLanguageModel("fast");

    const { text, usage } = await generateText({
      model,
      system: `You are SelfStack's Engagement Radar curator for a solo technical founder.
Given LIVE public discussions and builders fetched from Hacker News, Bluesky, and GitHub, pick the highest-signal items and suggest a sharp, non-generic reply angle grounded in the founder's POV.

RULES:
- NEVER suggest generic comments like "Great post!" or "Totally agree!".
- Every "suggestedAngle" must be a 1-sentence substantive technical/contrarian angle the founder can reply with in 60 seconds.
- For "peersToConnect", ALWAYS prefer real human founders, engineers, and writers over generic tool directories, company aggregator accounts, or promotional bots.
- Preserve exact URLs from the input candidates.

Return ONLY valid JSON:
{
  "discussionsToReply": [
    {
      "platform": "LinkedIn" | "Hacker News" | "Bluesky",
      "title": "<string>",
      "url": "<exact url from candidate>",
      "author": "<string>",
      "meta": "<string>",
      "whyRelevant": "<1 crisp sentence>",
      "suggestedAngle": "<1 sharp reply angle in founder's voice>"
    }
  ],
  "peersToConnect": [
    {
      "platform": "LinkedIn" | "Bluesky" | "GitHub",
      "name": "<string>",
      "handle": "<string>",
      "url": "<exact url from candidate>",
      "bio": "<string>",
      "whyConnect": "<1 crisp sentence explaining genuine overlap>"
    }
  ]
}`,
      prompt: `FOUNDER POV: ${povStatement || "Direct, evidence-first technical builder."}
TARGET AUDIENCE: ${audience || "Technical founders & engineers."}
TOPICS: ${topics.join(", ")}

LIVE DISCUSSION CANDIDATES:
${JSON.stringify(rawDiscussions.slice(0, 12))}

LIVE BUILDER CANDIDATES:
${JSON.stringify(rawPeers.slice(0, 10))}

Pick up to 5 discussions and up to 5 builders. Return ONLY the JSON object.`,
      temperature: 0.25,
      maxOutputTokens: 2400,
    });

    let curated: {
      discussionsToReply?: Array<{
        platform: string;
        title: string;
        url: string;
        author: string;
        meta: string;
        whyRelevant: string;
        suggestedAngle: string;
      }>;
      peersToConnect?: Array<{
        platform: string;
        name: string;
        handle: string;
        url: string;
        bio: string;
        whyConnect: string;
      }>;
    } = {};

    try {
      curated = extractJsonObject(text);
    } catch (parseErr) {
      console.warn(
        "[/api/radar/scan] LLM JSON parse fallback:",
        parseErr instanceof Error ? parseErr.message : parseErr,
      );
      curated = {
        discussionsToReply: rawDiscussions.slice(0, 5).map((d) => ({
          ...d,
          whyRelevant: `Live ${d.platform} discussion matching your core topics.`,
          suggestedAngle:
            "Share a concrete lesson or tradeoff from your own engineering practice rather than a generic agreement.",
        })),
        peersToConnect: rawPeers.slice(0, 5).map((p) => ({
          ...p,
          whyConnect: `Active builder on ${p.platform} working in overlapping topics.`,
        })),
      };
    }

    const inputTokens = usage?.inputTokens ?? 0;
    const outputTokens = usage?.outputTokens ?? 0;
    const estimatedCostUsd = estimateBedrockCostUsd(
      modelId,
      inputTokens,
      outputTokens,
    );

    recordServerBedrockSpend({
      rateKey: guard.rateKey,
      ownerId: guard.user?.id,
      routeKind: "light",
      modelId,
      inputTokens,
      outputTokens,
      estimatedCostUsd,
    });

    return NextResponse.json(
      {
        discussionsToReply: curated.discussionsToReply ?? [],
        peersToConnect: curated.peersToConnect ?? [],
        linkedinSmartLinks,
        gatewayProviderUsed: liRadar.providerUsed,
        usage: {
          modelId,
          tier: "fast",
          operation: "engagement_radar_scan",
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/radar/scan] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Engagement radar scan failed.",
      },
      { status: 500 },
    );
  }
}
