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
import { DRAFT_IDENTITY_EXTRACTION_SYSTEM_PROMPT } from "@/core/extraction/prompt";
import type { ObservedIdentity } from "@/core/domain/types";
import {
  checkRateLimit,
  getClientRateKey,
  getRequestUser,
} from "@/lib/server-auth";

const ExtractRequestSchema = z.object({
  githubUsername: z.string().max(100).optional(),
  websiteUrl: z.string().max(300).optional(),
  pastedWriting: z.string().max(8000).optional(),
  engine: z.enum(["nova", "claude"]).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    const rate = checkRateLimit(getClientRateKey(request, user));
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Rate limit reached. Please try again in an hour." },
        { status: 429 },
      );
    }

    const body = await request.json();
    const parsed = ExtractRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid extraction inputs." },
        { status: 400 },
      );
    }

    const { githubUsername, websiteUrl, pastedWriting, engine } = parsed.data;
    if (
      !githubUsername?.trim() &&
      !websiteUrl?.trim() &&
      (!pastedWriting?.trim() || pastedWriting.trim().length < 40)
    ) {
      return NextResponse.json(
        {
          error:
            "Provide at least a GitHub username, a website URL, or 40+ characters of your writing.",
        },
        { status: 400 },
      );
    }

    const bundle = await collectPublicSignals({
      githubUsername,
      websiteUrl,
      pastedWriting,
    });

    if (!bundle.rawTextSummary) {
      return NextResponse.json(
        {
          error:
            "Could not extract readable signal from those sources. Double-check the GitHub handle or paste a writing excerpt.",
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

    const { text, usage } = await generateText({
      model,
      system: DRAFT_IDENTITY_EXTRACTION_SYSTEM_PROMPT,
      prompt,
      temperature: 0.2,
      maxOutputTokens: 2400,
    });

    const observedIdentity = extractJsonObject<ObservedIdentity>(text);
    // Normalize 0..1 confidence floats into 0..100 integers if a model returns decimals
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
    const inputTokens = usage?.inputTokens ?? 0;
    const outputTokens = usage?.outputTokens ?? 0;

    return NextResponse.json({
      observedIdentity,
      githubStats: bundle.githubStats ?? null,
      usage: {
        modelId,
        tier,
        operation: "signal_extraction",
        inputTokens,
        outputTokens,
        estimatedCostUsd: estimateBedrockCostUsd(
          modelId,
          inputTokens,
          outputTokens,
        ),
      },
    });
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
