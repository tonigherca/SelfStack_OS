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
  extractYouTubeVideoId,
  fetchYouTubeVideoSignal,
} from "@/core/extraction/media";
import {
  enforceBedrockGuard,
  guardHeaders,
  recordServerBedrockSpend,
} from "@/lib/server-guard";

const TriageSchema = z.object({
  rawText: z.string().max(12000).optional().default(""),
  sourceUrl: z.string().max(500).optional(),
  imageDataUrl: z.string().max(5_500_000).optional(),
  mode: z.enum(["auto", "story", "work"]).default("auto"),
  buckets: z
    .array(
      z.object({
        slug: z.string(),
        name: z.string(),
        intent: z.string(),
        webhookUrl: z.string().optional(),
      }),
    )
    .default([]),
  foundationContext: z.record(z.string(), z.unknown()).default({}),
});

function parseBase64Image(
  dataUrl: string,
): { bytes: Uint8Array; mediaType: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i);
  if (!match) return null;
  const mediaType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const bytes = Uint8Array.from(Buffer.from(match[2], "base64"));
  if (bytes.byteLength === 0 || bytes.byteLength > 4_000_000) return null;
  return { bytes, mediaType };
}

function isSafeWebhookUrl(raw?: string): string | null {
  if (!raw?.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:") return null;
    const h = parsed.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h.startsWith("127.") ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      h.startsWith("169.254.")
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "light");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = TriageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid seed payload." },
        { status: 400 },
      );
    }

    const { rawText, sourceUrl, imageDataUrl, mode, buckets, foundationContext } =
      parsed.data;

    const imageParsed = imageDataUrl ? parseBase64Image(imageDataUrl) : null;

    // Auto-extract YouTube video title + captions transcript if URL or rawText contains a YouTube link
    const candidateVideoUrl =
      (sourceUrl && extractYouTubeVideoId(sourceUrl) ? sourceUrl : null) ??
      (extractYouTubeVideoId(rawText) ? rawText.trim() : null);

    const videoSignal = candidateVideoUrl
      ? await fetchYouTubeVideoSignal(candidateVideoUrl)
      : null;

    const effectiveText = rawText.trim();
    if (!imageParsed && !videoSignal && effectiveText.length < 8) {
      return NextResponse.json(
        {
          error:
            "Provide at least 8 characters of text, paste/upload an image, or drop a YouTube video URL.",
        },
        { status: 400 },
      );
    }

    // Use Nova Pro natively for multimodal image vision; Nova 2 Lite for text/video transcript triage
    const tier = imageParsed ? "reasoning" : "fast";
    const modelId = getModelId(tier);
    const model = getLanguageModel(tier);

    const system = `You are SelfStack's Multimodal Seedfeed Triage Router.
Every incoming seed (text note, screenshot/diagram/carousel image, or YouTube video transcript) splits into one of two stacks:
1. "story" (StoryStack): Outward content potential — an opinion, tradeoff, contrarian angle, visual proof, or lesson worth turning into a public post.
2. "work" (WorkStack): Inward skill, workflow, tool, design pattern, or client-offering R&D — meant to be routed to one of the founder's Work Buckets for their off-SelfStack workspace/agents.

${mode !== "auto" ? `THE FOUNDER EXPLICITLY CHOSE: "${mode}". Honor "${mode}" as the destination.` : `Decide cleanly between "story" and "work" based on whether this is an outward narrative angle or an inward workflow/tool/skill reference.`}

${imageParsed ? "AN IMAGE IS ATTACHED: Read all visible text (OCR), interpret charts/UI/diagrams/slides, and summarize the concrete substance in `extractedMediaNotes`." : ""}
${videoSignal ? "A VIDEO TRANSCRIPT/METADATA IS ATTACHED: Distill the speaker's core insight and concrete techniques into `extractedMediaNotes`." : ""}

FOUNDER FOUNDATION CONTEXT:
${JSON.stringify(foundationContext).slice(0, 1500)}

EXISTING WORK BUCKETS:
${JSON.stringify(buckets.map((b) => ({ slug: b.slug, name: b.name, intent: b.intent })))}

Return ONLY valid JSON:
{
  "destination": "story" | "work",
  "title": "<crisp 5-10 word title>",
  "pillar": "<2-4 word StoryStack pillar if story, else empty string>",
  "summary": "<1-2 sentence synthesis if story>",
  "bucketSlug": "<matching existing bucket slug if work, OR a new kebab-case slug if no bucket fits>",
  "suggestedNewBucket": null | { "slug": "<kebab-case>", "name": "<2-4 words>", "intent": "<1 sentence intent>" },
  "takeaway": "<1 crisp sentence capturing the core actionable insight>",
  "whyItMatters": "<1 crisp sentence explaining why this matters for the chosen bucket or narrative>",
  "extractedMediaNotes": "<2-4 crisp sentences summarizing what was read from the attached image or video; empty string if plain text only>"
}`;

    const textPromptParts = [
      `SOURCE URL: ${sourceUrl || videoSignal?.url || "None"}`,
      videoSignal
        ? `VIDEO METADATA: "${videoSignal.title}" by ${videoSignal.author} (${videoSignal.hasTranscript ? "Captions extracted" : "Description extracted"})\nVIDEO CONTENT:\n${videoSignal.transcript.slice(0, 5500)}`
        : "",
      effectiveText ? `FOUNDER NOTE / RAW SEED:\n${effectiveText}` : "",
      "Return ONLY the JSON object.",
    ]
      .filter(Boolean)
      .join("\n\n");

    const { text, usage } = imageParsed
      ? await generateText({
          model,
          system,
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "image",
                  image: imageParsed.bytes,
                  mediaType: imageParsed.mediaType,
                },
                {
                  type: "text",
                  text: textPromptParts,
                },
              ],
            },
          ],
          temperature: 0.2,
          maxOutputTokens: 850,
        })
      : await generateText({
          model,
          system,
          prompt: textPromptParts,
          temperature: 0.2,
          maxOutputTokens: 750,
        });

    const result = extractJsonObject<{
      destination: "story" | "work";
      title: string;
      pillar?: string;
      summary?: string;
      bucketSlug?: string;
      suggestedNewBucket?: { slug: string; name: string; intent: string } | null;
      takeaway: string;
      whyItMatters: string;
      extractedMediaNotes?: string;
    }>(text);

    const destination = mode === "auto" ? result.destination : mode;

    // Optional fire-and-forget webhook push if routed to a Work Bucket with an HTTPS webhook
    if (destination === "work" && result.bucketSlug) {
      const targetBucket = buckets.find((b) => b.slug === result.bucketSlug);
      const safeHook = isSafeWebhookUrl(targetBucket?.webhookUrl);
      if (safeHook) {
        void fetch(safeHook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: "selfstack.work_seed.created",
            bucket: result.bucketSlug,
            title: result.title,
            sourceUrl: sourceUrl ?? videoSignal?.url ?? "",
            takeaway: result.takeaway,
            whyItMatters: result.whyItMatters,
            extractedMediaNotes: result.extractedMediaNotes ?? "",
            createdAt: new Date().toISOString(),
          }),
        }).catch(() => {});
      }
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
        triage: {
          ...result,
          destination,
          mediaKind: imageParsed
            ? "image"
            : videoSignal
              ? "youtube_video"
              : "text",
          videoMeta: videoSignal
            ? {
                title: videoSignal.title,
                author: videoSignal.author,
                hasTranscript: videoSignal.hasTranscript,
              }
            : undefined,
        },
        usage: {
          modelId,
          tier,
          operation: imageParsed
            ? `seed_triage_vision_${destination}`
            : videoSignal
              ? `seed_triage_video_${destination}`
              : `seed_triage_${destination}`,
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/seeds/triage] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Seed triage failed. Try again.",
      },
      { status: 500 },
    );
  }
}
