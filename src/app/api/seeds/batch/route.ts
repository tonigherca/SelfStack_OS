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

const BatchSeedSchema = z.object({
  rawBatch: z.string().min(15).max(15000),
  buckets: z
    .array(
      z.object({
        slug: z.string(),
        name: z.string(),
        intent: z.string(),
      }),
    )
    .default([]),
  foundationContext: z.record(z.string(), z.unknown()).default({}),
});

/**
 * Batch Seedfeed Triage:
 * Paste 5-20 X bookmarks, links, or notes separated by blank lines ->
 * Amazon Nova 2 Lite classifies and routes ALL of them in one pass into
 * StoryStack (Now) vs WorkStack Buckets.
 */
export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "light");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = BatchSeedSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Paste at least a few bookmarks or notes to batch-triage." },
        { status: 400 },
      );
    }

    const { rawBatch, buckets, foundationContext } = parsed.data;
    const rawItems = rawBatch
      .split(/\n{2,}/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 8)
      .slice(0, 15);

    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "Separate each bookmark or note with a blank line." },
        { status: 400 },
      );
    }

    const modelId = getModelId("fast");
    const model = getLanguageModel("fast");

    const { text, usage } = await generateText({
      model,
      system: `You are SelfStack's Batch Seedfeed Router.
Given a numbered list of bookmarks/notes, split each item cleanly into:
- "story" (StoryStack): Outward content potential — opinion, tradeoff, contrarian angle, or proof.
- "work" (WorkStack): Inward skill, workflow, tool, or client-offering R&D routed into an existing Work Bucket (or a crisp new bucket slug).

EXISTING WORK BUCKETS:
${JSON.stringify(buckets)}

FOUNDER CONTEXT:
${JSON.stringify(foundationContext).slice(0, 1000)}

Return ONLY valid JSON:
{
  "items": [
    {
      "index": 0,
      "destination": "story" | "work",
      "title": "<5-9 word title>",
      "pillar": "<StoryStack pillar if story>",
      "bucketSlug": "<matching or new kebab-case bucket slug if work>",
      "sourceUrl": "<extracted URL if present else empty string>",
      "takeaway": "<1 crisp sentence>",
      "whyItMatters": "<1 crisp sentence>"
    }
  ]
}`,
      prompt: rawItems.map((item, i) => `[${i}] ${item}`).join("\n\n"),
      temperature: 0.2,
      maxOutputTokens: 2000,
    });

    const parsedOut = extractJsonObject<{
      items: Array<{
        index: number;
        destination: "story" | "work";
        title: string;
        pillar?: string;
        bucketSlug?: string;
        sourceUrl?: string;
        takeaway: string;
        whyItMatters: string;
      }>;
    }>(text);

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
        items: (parsedOut.items ?? []).map((it) => ({
          ...it,
          rawText: rawItems[it.index] ?? it.takeaway,
        })),
        usage: {
          modelId,
          tier: "fast",
          operation: `seed_batch_${rawItems.length}`,
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/seeds/batch] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Batch triage failed. Try again.",
      },
      { status: 500 },
    );
  }
}
