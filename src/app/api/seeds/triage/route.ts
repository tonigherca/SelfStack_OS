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

const TriageSchema = z.object({
  rawText: z.string().min(8).max(5000),
  sourceUrl: z.string().max(500).optional(),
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
        { error: "Provide at least 8 characters of seed text or a bookmark note." },
        { status: 400 },
      );
    }

    const { rawText, sourceUrl, mode, buckets, foundationContext } = parsed.data;
    const modelId = getModelId("fast");
    const model = getLanguageModel("fast");

    const system = `You are SelfStack's Seedfeed Triage Router.
Every incoming seed (bookmark, article, observation, note) splits into one of two stacks:
1. "story" (StoryStack): Outward content potential — an opinion, tradeoff, contrarian angle, or proof worth turning into a public post.
2. "work" (WorkStack): Inward skill, workflow, tool, or client-offering R&D — meant to be routed to one of the founder's Work Buckets for their off-SelfStack workspace/agents.

${mode !== "auto" ? `THE FOUNDER EXPLICITLY CHOSE: "${mode}". Honor "${mode}" as the destination.` : `Decide cleanly between "story" and "work" based on whether this is an outward narrative angle or an inward workflow/tool/skill reference.`}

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
  "whyItMatters": "<1 crisp sentence explaining why this matters for the chosen bucket or narrative>"
}`;

    const { text, usage } = await generateText({
      model,
      system,
      prompt: `SOURCE URL: ${sourceUrl || "None"}\nRAW SEED:\n${rawText}\n\nReturn ONLY the JSON object.`,
      temperature: 0.2,
      maxOutputTokens: 600,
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
            sourceUrl: sourceUrl ?? "",
            takeaway: result.takeaway,
            whyItMatters: result.whyItMatters,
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
        },
        usage: {
          modelId,
          tier: "fast",
          operation: `seed_triage_${destination}`,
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
