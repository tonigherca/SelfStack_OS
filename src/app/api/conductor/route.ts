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

const ConductorSchema = z.object({
  message: z.string().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      }),
    )
    .max(16)
    .default([]),
  activeSurface: z.enum(["signal", "draft", "foundation"]),
  surfacePayload: z.record(z.string(), z.unknown()).default({}),
  selectedPassage: z.string().max(1500).optional(),
  foundationContext: z.record(z.string(), z.unknown()).default({}),
  intent: z.enum(["normal", "unblock"]).default("normal"),
  engine: z.enum(["nova", "claude"]).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "heavy");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = ConductorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid Conductor request." },
        { status: 400 },
      );
    }

    const {
      message,
      history,
      activeSurface,
      surfacePayload,
      selectedPassage,
      foundationContext,
      intent,
      engine,
    } = parsed.data;

    const modeMap = {
      signal: "discovery",
      draft: "articulation",
      foundation: "reflection",
    } as const;
    const mode = intent === "unblock" ? "unblocking" : modeMap[activeSurface];

    const tier = engine === "nova" ? "reasoning" : "editorial";
    const modelId = getModelId(tier);
    const model = getLanguageModel(tier, engine);

    const unblockAddendum =
      intent === "unblock"
        ? `
SPECIAL CBT/EBT UNBLOCKING PROTOCOL (Irina's Layer):
The founder is hesitating to publish this draft. Do NOT give a cheesy pep talk or generic encouragement.
Instead:
1. Diagnose calmly whether the hesitation is a CRAFT GAP (e.g., an unsupported claim or vague opening that genuinely needs one concrete proof point) OR a VISIBILITY BRAKE (e.g., fear of sounding self-promotional, "who am I to say this?", perfectionism, or worrying that peers will think it's obvious).
2. Name the specific brake or gap plainly in 2-3 calm sentences.
3. Give ONE tiny, concrete next move (either one specific sentence to tighten, or permission to publish as-is to test the fear against reality).
4. Include a crisp "recognition" under area "identity" capturing this visibility pattern for their Foundation.`
        : "";

    const system = `You are the SelfStack Conductor — not a generic copilot sidebar, not a cheerleader. You are a sharp, editorial narrative partner for a solo technical founder.

CURRENT MODE: ${mode.toUpperCase()} (active surface: ${activeSurface})
- In DISCOVERY mode (Signal surface): help the founder notice what's actually sharp in the raw signal and decide what angle deserves a post.
- In ARTICULATION mode (Draft surface): work directly on the draft or selected passage. Strip LinkedIn clichés, sharpen verbs, keep it anchored to their real evidence and contrarian POV.
- In REFLECTION mode (Foundation surface): gently surface psychological brakes (visibility anxiety, underselling, hiding behind jargon) and deepen the read-only Foundation through dialogue.
${unblockAddendum}

FOUNDER FOUNDATION CONTEXT:
${JSON.stringify(foundationContext).slice(0, 3500)}

ACTIVE WORKSPACE SURFACE (${activeSurface}):
${JSON.stringify(surfacePayload).slice(0, 3500)}
${selectedPassage ? `\nUSER SELECTED PASSAGE:\n"${selectedPassage}"` : ""}

Return ONLY a valid JSON object matching this exact schema (no markdown fences, no commentary, do NOT echo instructions):
{
  "reply": "<2-4 concise paragraphs in direct, grounded editorial prose — no emojis, no corporate hype>",
  "mode": "${mode}",
  "recognition": null,
  "suggestedDraftUpdate": null
}

When a genuine new insight about the founder emerges, set "recognition" to:
{ "area": "trajectory" | "identity" | "capability", "statement": "<one crisp insight>" }

ONLY when the user asks to rewrite, cut, or sharpen draft text, set "suggestedDraftUpdate" to:
{ "note": "<short label of change>", "updatedContent": "<full revised draft text>" }`;

    const conversationTranscript = [
      ...history.map((m) => `${m.role.toUpperCase()}: ${m.content}`),
      `USER: ${message}`,
    ].join("\n\n");

    const { text, usage } = await generateText({
      model,
      system,
      prompt: `${conversationTranscript}\n\nRespond with ONLY the JSON object.`,
      temperature: 0.45,
      maxOutputTokens: 1600,
    });

    const result = extractJsonObject<{
      reply: string;
      mode?: string;
      recognition?: {
        area: "trajectory" | "identity" | "capability";
        statement: string;
      } | null;
      suggestedDraftUpdate?: {
        note: string;
        updatedContent: string;
      } | null;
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
        ...result,
        mode: result.mode ?? mode,
        usage: {
          modelId,
          tier,
          operation: `conductor_${mode}`,
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/conductor] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Conductor failed to respond. Please try again.",
      },
      { status: 500 },
    );
  }
}
