import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { z } from "zod";
import {
  estimateBedrockCostUsd,
  extractJsonObject,
  getLanguageModel,
  getModelId,
} from "@/core/ai/bedrock";
import { collectPublicSignals } from "@/core/extraction/github";
import {
  fetchBlueskySignal,
  fetchDevToSignal,
  fetchHackerNewsSignal,
  fetchMastodonSignal,
  fetchRedditSignal,
  fetchSubstackOrRssSignal,
} from "@/core/extraction/social";
import {
  extractYouTubeVideoId,
  fetchYouTubeVideoSignal,
} from "@/core/extraction/media";
import {
  fetchLinkedInSignalViaGateway,
  fetchXSignalViaGateway,
  resolveGatewayCredentials,
} from "@/core/gateways/social-gateway";
import { DRAFT_IDENTITY_EXTRACTION_SYSTEM_PROMPT } from "@/core/extraction/prompt";
import type { ObservedIdentity } from "@/core/domain/types";
import {
  enforceBedrockGuard,
  guardHeaders,
  recordServerBedrockSpend,
} from "@/lib/server-guard";

const ExtractRequestSchema = z.object({
  singleInput: z.string().max(8000).optional(),
  githubUsername: z.string().max(100).optional(),
  websiteUrl: z.string().max(300).optional(),
  pastedWriting: z.string().max(8000).optional(),
  engine: z.enum(["nova", "claude"]).optional(),
});

/**
 * Auto-classifies a single frictionless founder input into GitHub handle, URL, or pasted writing.
 */
function parseSmartInput(raw?: string): {
  githubUsername?: string;
  websiteUrl?: string;
  pastedWriting?: string;
  blueskyHandle?: string;
  redditUsername?: string;
  hnUsername?: string;
  linkedinHandle?: string;
  xHandle?: string;
  rssOrSubstackUrl?: string;
  devtoHandle?: string;
  mastodonHandle?: string;
  youtubeUrl?: string;
  detectedType?:
    | "github"
    | "bluesky"
    | "reddit"
    | "hn"
    | "linkedin"
    | "x"
    | "substack_rss"
    | "devto"
    | "mastodon"
    | "youtube"
    | "url"
    | "writing";
} {
  const s = raw?.trim();
  if (!s) return {};

  // LinkedIn profile URL or in/handle
  if (
    /^https?:\/\/(?:www\.)?linkedin\.com\/in\//i.test(s) ||
    /^in\/[a-zA-Z0-9_-]+$/i.test(s)
  ) {
    return { linkedinHandle: s, detectedType: "linkedin" };
  }

  // X / Twitter profile URL
  if (/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/[a-zA-Z0-9_]+/i.test(s)) {
    return { xHandle: s, detectedType: "x" };
  }

  // YouTube video URL
  if (extractYouTubeVideoId(s)) {
    return { youtubeUrl: s, detectedType: "youtube" };
  }

  // Dev.to URL or devto:username
  if (
    /^https?:\/\/(?:www\.)?dev\.to\/[a-zA-Z0-9_-]+/i.test(s) ||
    /^devto:[a-zA-Z0-9_-]+$/i.test(s)
  ) {
    return { devtoHandle: s, detectedType: "devto" };
  }

  // Mastodon URL (https://instance/@user) or @user@instance
  if (
    /^https?:\/\/[a-z0-9.-]+\/@[a-zA-Z0-9_]+/i.test(s) ||
    /^@?[a-zA-Z0-9_]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(s)
  ) {
    return { mastodonHandle: s, detectedType: "mastodon" };
  }

  // Substack or explicit RSS/Atom feed URL
  if (
    /substack\.com/i.test(s) ||
    /\/(?:feed|rss|atom)(?:\.xml)?\/?$/i.test(s)
  ) {
    return { rssOrSubstackUrl: s, detectedType: "substack_rss" };
  }

  // Bluesky URL or .bsky.social handle
  if (
    /^https?:\/\/bsky\.app\/profile\//i.test(s) ||
    /^@?[a-z0-9.-]+\.bsky\.social$/i.test(s)
  ) {
    return { blueskyHandle: s, detectedType: "bluesky" };
  }

  // Reddit URL or u/username
  if (
    /^https?:\/\/(?:www\.|old\.)?reddit\.com\/u(?:ser)?\//i.test(s) ||
    /^u\/[a-zA-Z0-9_-]+$/i.test(s)
  ) {
    return { redditUsername: s, detectedType: "reddit" };
  }

  // Hacker News URL or hn:username
  if (
    /^https?:\/\/news\.ycombinator\.com\/user\?id=/i.test(s) ||
    /^hn:[a-zA-Z0-9_-]+$/i.test(s)
  ) {
    return { hnUsername: s, detectedType: "hn" };
  }

  // Explicit GitHub URL
  const ghUrl = s.match(
    /^https?:\/\/(?:www\.)?github\.com\/([a-zA-Z0-9-]+)(?:\/.*)?$/i,
  );
  if (ghUrl) {
    return { githubUsername: ghUrl[1], detectedType: "github" };
  }

  // Generic URL (personal site, blog, article, Substack, etc.)
  if (
    /^https?:\/\/\S+$/i.test(s) ||
    (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(s) && !s.includes(" "))
  ) {
    return { websiteUrl: s, detectedType: "url" };
  }

  // Single token handle (e.g. "dhh" or "@dhh") -> GitHub
  if (/^@?[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(s)) {
    return { githubUsername: s.replace(/^@/, ""), detectedType: "github" };
  }

  // Otherwise treat as pasted writing / X or LinkedIn bio / posts
  return { pastedWriting: s, detectedType: "writing" };
}

export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "heavy");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = ExtractRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid extraction inputs." },
        { status: 400 },
      );
    }

    const smart = parseSmartInput(parsed.data.singleInput);
    const githubUsername = parsed.data.githubUsername || smart.githubUsername;
    const websiteUrl = parsed.data.websiteUrl || smart.websiteUrl;
    const pastedWriting = parsed.data.pastedWriting || smart.pastedWriting;
    const engine = parsed.data.engine;

    if (
      !githubUsername?.trim() &&
      !websiteUrl?.trim() &&
      !smart.blueskyHandle &&
      !smart.redditUsername &&
      !smart.hnUsername &&
      !smart.linkedinHandle &&
      !smart.xHandle &&
      !smart.rssOrSubstackUrl &&
      !smart.devtoHandle &&
      !smart.mastodonHandle &&
      !smart.youtubeUrl &&
      (!pastedWriting?.trim() || pastedWriting.trim().length < 25)
    ) {
      return NextResponse.json(
        {
          error:
            "Drop a LinkedIn, X, GitHub, Bluesky, Substack/RSS, Dev.to, Mastodon, YouTube, Reddit, Hacker News, or site URL — or paste your writing.",
        },
        { status: 400 },
      );
    }

    const gatewayCreds = resolveGatewayCredentials(request.headers);

    const [bundle, socialRes] = await Promise.all([
      collectPublicSignals({
        githubUsername,
        websiteUrl,
        pastedWriting,
      }),
      smart.linkedinHandle
        ? fetchLinkedInSignalViaGateway(smart.linkedinHandle, gatewayCreds)
        : smart.xHandle
          ? fetchXSignalViaGateway(smart.xHandle, gatewayCreds)
          : smart.rssOrSubstackUrl
            ? fetchSubstackOrRssSignal(smart.rssOrSubstackUrl)
            : smart.devtoHandle
              ? fetchDevToSignal(smart.devtoHandle)
              : smart.mastodonHandle
                ? fetchMastodonSignal(smart.mastodonHandle)
                : smart.youtubeUrl
                  ? fetchYouTubeVideoSignal(smart.youtubeUrl).then((v) =>
                      v
                        ? {
                            sourceLabel: `YouTube (${v.author})`,
                            rawText: `### SOURCE: YOUTUBE (${v.url})\nTitle: ${v.title}\nCreator: ${v.author}\n${v.hasTranscript ? "Transcript" : "Description"}:\n${v.transcript}`,
                          }
                        : null,
                    )
                  : smart.blueskyHandle
                    ? fetchBlueskySignal(smart.blueskyHandle)
                    : smart.redditUsername
                      ? fetchRedditSignal(smart.redditUsername)
                      : smart.hnUsername
                        ? fetchHackerNewsSignal(smart.hnUsername)
                        : Promise.resolve(null),
    ]);

    if (socialRes) {
      bundle.sourcesAvailable.unshift(socialRes.sourceLabel);
      bundle.rawTextSummary = [socialRes.rawText, bundle.rawTextSummary]
        .filter(Boolean)
        .join("\n\n---\n\n");
    }

    if (!bundle.rawTextSummary) {
      return NextResponse.json(
        {
          error:
            "We couldn't read that profile directly (some sites like X or LinkedIn block automated readers). Try Bluesky, GitHub, Reddit, Hacker News, or paste your bio + 2 recent posts.",
          sourcesMissing: bundle.sourcesMissing,
        },
        { status: 422 },
      );
    }

    const tier = engine === "claude" ? "editorial" : "reasoning";
    const modelId = getModelId(tier);
    const model = getLanguageModel(tier, engine);

    const prompt = [
      `Available sources: ${bundle.sourcesAvailable.join(", ")}`,
      `Missing sources: ${bundle.sourcesMissing.join(", ") || "None"}`,
      "",
      "OBSERVABLE RAW DATA:",
      bundle.rawTextSummary,
      "",
      "Return ONLY the ObservedIdentity JSON object.",
    ].join("\n");

    // Run Observed Identity extraction + intimate anti-horoscope First Impression mirror in parallel
    const [extractRes, mirrorRes] = await Promise.all([
      generateText({
        model,
        system: DRAFT_IDENTITY_EXTRACTION_SYSTEM_PROMPT,
        prompt,
        temperature: 0.2,
        maxOutputTokens: 2200,
      }),
      generateText({
        model,
        system: `You are an extraordinarily perceptive founder-narrative listener sitting across from a builder.
They just handed you ONE trace of their work. Your job is to reflect back what you genuinely infer about their story — aiming for the quiet moment of "finally, somebody sees me."

CRITICAL ANTI-HOROSCOPE RULES:
- Never sound like astrology, poetic fluff, or generic praise ("meticulously craft visual experiences", "aesthetics of data", "passionate innovator").
- Synthesize across their FULL profile (headline, about, career arc) AND multiple posts/repos — never fixate on just a single recent post or decorative tagline.
- Anchor your reflection in concrete themes, roles, or projects visible across their body of work.
- Name the quiet tension or unspoken stance underneath what they build — calmly, directly, in second person ("You...").
- Keep it to 2-3 crisp, plain-spoken sentences. Grounded, honest, slightly startling.

Return ONLY valid JSON:
{
  "reflection": "<2-3 calm, grounded, second-person sentences citing real patterns across their work>",
  "anchors": ["<specific profile/career/repo detail #1>", "<specific recurring post/project detail #2>"]
}`,
        prompt: `RAW TRACE PROVIDED BY THE FOUNDER:\n${bundle.rawTextSummary.slice(0, 6500)}\n\nReturn ONLY the JSON object.`,
        temperature: 0.3,
        maxOutputTokens: 500,
      }),
    ]);

    const observedIdentity = extractJsonObject<ObservedIdentity>(
      extractRes.text,
    );

    // Normalize 0..1 confidence floats into 0..100 integers
    const norm = (c: number) =>
      c > 0 && c <= 1 ? Math.round(c * 100) : Math.round(c);
    const oi = observedIdentity.observed_identity;
    if (oi) {
      if (oi.behavioral_positioning)
        oi.behavioral_positioning.confidence = norm(
          oi.behavioral_positioning.confidence,
        );
      if (oi.audience) oi.audience.confidence = norm(oi.audience.confidence);
      if (oi.value_signals)
        oi.value_signals.confidence = norm(oi.value_signals.confidence);
      if (oi.expertise_map)
        oi.expertise_map.confidence = norm(oi.expertise_map.confidence);
      if (oi.narrative_pattern)
        oi.narrative_pattern.confidence = norm(oi.narrative_pattern.confidence);
      if (oi.voice_profile)
        oi.voice_profile.confidence = norm(oi.voice_profile.confidence);
      oi.differentiation_signals?.forEach((d) => {
        d.confidence = norm(d.confidence);
      });
      oi.point_of_view?.forEach((p) => {
        p.confidence = norm(p.confidence);
      });
      oi.pattern_tensions?.forEach((t) => {
        t.confidence = norm(t.confidence);
      });
    }

    let firstImpression = {
      reflection: oi?.behavioral_positioning?.text ?? "",
      anchors: oi?.behavioral_positioning?.evidence?.slice(0, 2) ?? [],
    };
    try {
      const parsedMirror = extractJsonObject<{
        reflection: string;
        anchors?: string[];
      }>(mirrorRes.text);
      if (parsedMirror?.reflection) {
        firstImpression = {
          reflection: parsedMirror.reflection,
          anchors: parsedMirror.anchors ?? [],
        };
      }
    } catch {
      // Fallback to behavioral positioning
    }

    const inputTokens =
      (extractRes.usage?.inputTokens ?? 0) +
      (mirrorRes.usage?.inputTokens ?? 0);
    const outputTokens =
      (extractRes.usage?.outputTokens ?? 0) +
      (mirrorRes.usage?.outputTokens ?? 0);

    const estimatedCostUsd = estimateBedrockCostUsd(
      modelId,
      inputTokens,
      outputTokens,
    );
    recordServerBedrockSpend({
      rateKey: guard.rateKey,
      ownerId: guard.user?.id,
      routeKind: "heavy",
      modelId,
      inputTokens,
      outputTokens,
      estimatedCostUsd,
    });

    return NextResponse.json(
      {
        observedIdentity,
        firstImpression,
        detectedType: smart.detectedType ?? "github",
        githubStats: bundle.githubStats ?? null,
        usage: {
          modelId,
          tier,
          operation: "signal_extraction_mirror",
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/extract] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Signal extraction failed. Please try again.",
      },
      { status: 500 },
    );
  }
}
