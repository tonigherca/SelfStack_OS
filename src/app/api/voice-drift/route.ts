import { NextRequest, NextResponse } from "next/server";
import { embedMany, generateText } from "ai";
import { z } from "zod";
import {
  cosineSimilarity,
  estimateBedrockCostUsd,
  extractJsonObject,
  getEmbeddingModel,
  getLanguageModel,
  getModelId,
} from "@/core/ai/bedrock";
import {
  enforceBedrockGuard,
  guardHeaders,
  recordServerBedrockSpend,
} from "@/lib/server-guard";

const VoiceDriftSchema = z.object({
  draftContent: z.string().min(20).max(8000),
  voiceAnchor: z.string().min(10).max(4000),
  rejectedIdentity: z.string().max(1000).optional(),
});

/**
 * AWS-native Voice Drift Detector:
 * 1. Embeds the founder's Voice Anchor + each draft paragraph using Amazon Titan Text Embeddings V2.
 * 2. Computes cosine similarity per paragraph to detect semantic/tonal drift.
 * 3. Uses Amazon Nova 2 Lite to pinpoint exact LinkedIn clichés / performative phrasing and propose grounded rewrites.
 */
export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "light");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = VoiceDriftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide at least 20 characters of draft content." },
        { status: 400 },
      );
    }

    const { draftContent, voiceAnchor, rejectedIdentity } = parsed.data;
    const paragraphs = draftContent
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length > 15)
      .slice(0, 12);

    let paragraphScores: Array<{ index: number; similarity: number }> = [];
    let embeddingModelUsed = getModelId("embedding");
    let embedTokens = 0;

    try {
      const { embeddings, usage } = await embedMany({
        model: getEmbeddingModel(),
        values: [voiceAnchor, ...paragraphs],
      });
      embedTokens = usage?.tokens ?? 0;
      const anchorVec = embeddings[0];
      paragraphScores = paragraphs.map((_, idx) => ({
        index: idx,
        similarity: Number(
          cosineSimilarity(anchorVec, embeddings[idx + 1]).toFixed(3),
        ),
      }));
    } catch (embedErr) {
      console.warn(
        "[/api/voice-drift] Titan embeddings fallback:",
        embedErr instanceof Error ? embedErr.message : embedErr,
      );
      embeddingModelUsed = "heuristic-fallback";
    }

    const fastModelId = getModelId("fast");
    const { text, usage: llmUsage } = await generateText({
      model: getLanguageModel("fast"),
      system: `You are SelfStack's Voice Drift Detector (anti-slop stylometric editor).
Compare a founder's draft against their authentic voice anchor and rejected identity.
Identify specific sentences/passages that sound like generic LinkedIn slop, performative hype, engagement bait, or known LLM tells:
- Hollow AI buzzwords ("delve", "tapestry", "game-changer", "unleash", "unlock", "in today's fast-paced world", "leverage")
- Overused formulaic contrast spam ("It's not just X — it's Y", "Not because of A, but because of B" repeated mechanically)
- Engagement-bait closers ("Agree?", "Thoughts?", "Drop a comment below!", "Here's what I learned:")
- Fake humility or inflated corporate-bro cadence
Be surgical and honest. If the draft sounds genuinely like the founder, score it high and flag nothing.`,
      prompt: `FOUNDER VOICE ANCHOR:
${voiceAnchor}

REJECTED IDENTITY (what they refuse to sound like):
${rejectedIdentity ?? "Performative thought leadership, hype, LinkedIn engagement bait."}

EMBEDDING SIMILARITY PER PARAGRAPH (Titan Text Embeddings V2):
${JSON.stringify(paragraphScores)}

DRAFT PARAGRAPHS:
${paragraphs.map((p, i) => `[P${i}] ${p}`).join("\n\n")}

Return ONLY valid JSON:
{
  "authenticityScore": 0-100,
  "summary": "One sharp sentence diagnosing the overall voice alignment.",
  "flaggedPassages": [
    {
      "excerpt": "Exact substring from the draft that drifts off-voice",
      "reason": "Why this drifts (e.g. LinkedIn engagement bait / hype adjective / vague cliché)",
      "suggestion": "Grounded rewrite in the founder's real voice (or 'Cut this line entirely.')"
    }
  ]
}`,
      temperature: 0.2,
      maxOutputTokens: 1000,
    });

    const analysis = extractJsonObject<{
      authenticityScore: number;
      summary?: string;
      flaggedPassages: Array<{
        excerpt: string;
        reason: string;
        suggestion: string;
      }>;
    }>(text);

    const inputTokens = (llmUsage?.inputTokens ?? 0) + embedTokens;
    const outputTokens = llmUsage?.outputTokens ?? 0;
    const totalCost =
      estimateBedrockCostUsd(
        fastModelId,
        llmUsage?.inputTokens ?? 0,
        outputTokens,
      ) + estimateBedrockCostUsd(embeddingModelUsed, embedTokens, 0);

    const estimatedCostUsd = Number(totalCost.toFixed(6));
    recordServerBedrockSpend({
      rateKey: guard.rateKey,
      ownerId: guard.user?.id,
      routeKind: "light",
      modelId: `${embeddingModelUsed} + ${fastModelId}`,
      inputTokens,
      outputTokens,
      estimatedCostUsd,
    });

    return NextResponse.json(
      {
        authenticityScore: Math.max(
          0,
          Math.min(100, Math.round(analysis.authenticityScore)),
        ),
        summary: analysis.summary ?? "",
        flaggedPassages: analysis.flaggedPassages ?? [],
        paragraphScores,
        embeddingModel: embeddingModelUsed,
        usage: {
          modelId: `${embeddingModelUsed} + ${fastModelId}`,
          tier: "fast",
          operation: "voice_drift_check",
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/voice-drift] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Voice drift analysis failed.",
      },
      { status: 500 },
    );
  }
}
