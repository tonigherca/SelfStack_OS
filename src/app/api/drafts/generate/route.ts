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

const GenerateDraftSchema = z.object({
  kind: z.enum(["signature_pov", "post", "linkedin_about"]),
  topic: z.string().max(1200).optional(),
  foundationContext: z.record(z.string(), z.unknown()),
  engine: z.enum(["nova", "claude"]).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "heavy");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = GenerateDraftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid draft generation payload." },
        { status: 400 },
      );
    }

    const { kind, topic, foundationContext, engine } = parsed.data;
    const tier = engine === "nova" ? "reasoning" : "editorial";
    const modelId = getModelId(tier);
    const model = getLanguageModel(tier, engine);

    const kindInstructions = {
      signature_pov: `Write the founder's SIGNATURE POV POST (Personal Manifesto) — their anchor public artifact.
- 250-380 words.
- Open with a concrete moment or observation from their real proof/signal (never "I'm excited to share" or "In today's fast-paced world").
- Articulate their contrarian belief clearly and show what they're building toward.
- Zero emojis, zero hashtags, zero engagement bait ("What do you think? Comment below!").`,
      post: `Write a sharp, credible founder post grounded in their real proof and contrarian POV.
- 160-260 words.
- Focus on: ${topic || "their strongest signal cluster"}.
- Concrete, evidence-first, written in their exact voice profile. Zero emojis, zero LinkedIn clichés.`,
      linkedin_about: `Write a minimal, high-credibility LinkedIn Headline (1 line) + About section (3 tight paragraphs) in plain spoken language.
- No buzzwords, no "passionate about", no bullet-point soup.`,
    }[kind];

    const { text, usage } = await generateText({
      model,
      system: `You are SelfStack's Artifact Writer. You write specific, high-signal artifacts for solo technical founders that sound unmistakably like them — never like a content marketer or AI assistant.`,
      prompt: `${kindInstructions}

FOUNDER FOUNDATION & OBSERVED IDENTITY:
${JSON.stringify(foundationContext).slice(0, 5000)}

Return ONLY valid JSON:
{
  "title": "Short editorial title",
  "pillar": "Content pillar label (2-4 words)",
  "content": "The full artifact text with clean paragraph breaks (\\n\\n)."
}`,
      temperature: 0.55,
      maxOutputTokens: 1600,
    });

    const artifact = extractJsonObject<{
      title: string;
      pillar: string;
      content: string;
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
      routeKind: "heavy",
      modelId,
      inputTokens,
      outputTokens,
      estimatedCostUsd,
    });

    return NextResponse.json(
      {
        artifact,
        usage: {
          modelId,
          tier,
          operation: `generate_${kind}`,
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/drafts/generate] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Draft generation failed. Please try again.",
      },
      { status: 500 },
    );
  }
}
