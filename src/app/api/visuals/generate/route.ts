import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { z } from "zod";
import {
  estimateBedrockCostUsd,
  extractJsonObject,
  getLanguageModel,
  getModelId,
} from "@/core/ai/bedrock";
import type { PostVisualSpec } from "@/core/domain/types";
import {
  enforceBedrockGuard,
  guardHeaders,
  recordServerBedrockSpend,
} from "@/lib/server-guard";

const VisualSchema = z.object({
  title: z.string().max(200),
  content: z.string().min(20).max(8000),
  povStatement: z.string().max(500).optional(),
});

/**
 * Figma-Free Post Visual Generator:
 * Uses Amazon Bedrock Nova Pro to distill an open post draft into 4 structured
 * editorial infographic layouts (Contrast, Pull-Quote, 3-Step Flow, Before/After)
 * rendered client-side as pixel-crisp vector SVG -> PNG in the founder's Visual Identity.
 */
export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "light");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = VisualSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide a draft with at least 20 characters." },
        { status: 400 },
      );
    }

    const { title, content, povStatement } = parsed.data;
    const modelId = getModelId("reasoning");
    const model = getLanguageModel("reasoning");

    const { text, usage } = await generateText({
      model,
      system: `You are an editorial art director turning a technical founder's post draft into crisp, high-contrast infographic copy (no emojis, no fluff, ultra-tight copy that fits cleanly inside a visual card).

Return ONLY a valid JSON object matching this exact schema:
{
  "recommendedLayout": "contrast" | "quote" | "flow" | "before_after",
  "kicker": "<2-4 uppercase category words>",
  "headline": "<sharp 5-9 word visual headline>",
  "contrast": {
    "leftLabel": "<e.g. Conventional Approach>",
    "leftPoints": ["<short crisp point <= 45 chars>", "<point 2>", "<point 3>"],
    "rightLabel": "<e.g. Ground Truth>",
    "rightPoints": ["<short crisp point <= 45 chars>", "<point 2>", "<point 3>"]
  },
  "quote": {
    "text": "<the single sharpest 1-2 sentence quote from the post, <= 145 chars>",
    "subtext": "<one short grounding line <= 70 chars>"
  },
  "flow": {
    "steps": [
      { "number": "01", "title": "<2-4 words>", "detail": "<short crisp line <= 55 chars>" },
      { "number": "02", "title": "<2-4 words>", "detail": "<short crisp line <= 55 chars>" },
      { "number": "03", "title": "<2-4 words>", "detail": "<short crisp line <= 55 chars>" }
    ]
  },
  "beforeAfter": {
    "beforeTitle": "<2-4 words>",
    "beforeBody": "<crisp 1-2 sentence before state <= 110 chars>",
    "afterTitle": "<2-4 words>",
    "afterBody": "<crisp 1-2 sentence after state <= 110 chars>"
  }
}`,
      prompt: `POST TITLE: ${title}
FOUNDER POV: ${povStatement || "None"}

POST DRAFT:
${content.slice(0, 4000)}

Return ONLY the JSON object.`,
      temperature: 0.3,
      maxOutputTokens: 1000,
    });

    const rawSpec = extractJsonObject<Partial<PostVisualSpec>>(text);
    const spec: PostVisualSpec = {
      recommendedLayout: rawSpec.recommendedLayout ?? "contrast",
      kicker: rawSpec.kicker || "FOUNDER NOTE",
      headline: rawSpec.headline || title,
      contrast: {
        leftLabel: rawSpec.contrast?.leftLabel || "Conventional Approach",
        leftPoints: rawSpec.contrast?.leftPoints?.length
          ? rawSpec.contrast.leftPoints
          : ["Heavy layers between you and the work"],
        rightLabel: rawSpec.contrast?.rightLabel || "Ground Truth",
        rightPoints: rawSpec.contrast?.rightPoints?.length
          ? rawSpec.contrast.rightPoints
          : ["Direct signal and verifiable proof"],
      },
      quote: {
        text:
          rawSpec.quote?.text ||
          povStatement ||
          content.split(/\n+/)[0]?.slice(0, 140) ||
          title,
        subtext: rawSpec.quote?.subtext || title,
      },
      flow: {
        steps: rawSpec.flow?.steps?.length
          ? rawSpec.flow.steps
          : [
              { number: "01", title: "Observe", detail: "Read the real system state." },
              { number: "02", title: "Strip Noise", detail: "Cut performative layers." },
              { number: "03", title: "Ship Proof", detail: "Let evidence carry the voice." },
            ],
      },
      beforeAfter: {
        beforeTitle: rawSpec.beforeAfter?.beforeTitle || "Before",
        beforeBody:
          rawSpec.beforeAfter?.beforeBody ||
          "Hidden assumptions and noisy abstractions.",
        afterTitle: rawSpec.beforeAfter?.afterTitle || "After",
        afterBody:
          rawSpec.beforeAfter?.afterBody ||
          "Clear ground truth in minutes.",
      },
    };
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
        spec,
        usage: {
          modelId,
          tier: "reasoning",
          operation: "post_visual_generate",
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/visuals/generate] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Visual generation failed. Please try again.",
      },
      { status: 500 },
    );
  }
}
