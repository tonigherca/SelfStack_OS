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

const ReflectSchema = z.object({
  action: z.enum([
    "character_mirror",
    "rejected_mirror",
    "value_definitions",
    "contrarian_sharpen",
    "admired_synthesis",
    "cultural_provocation",
    "capability_signature",
    "voice_draft",
  ]),
  payload: z.record(z.string(), z.unknown()),
  engine: z.enum(["nova", "claude"]).optional(),
});

const SYSTEM_VOICE = `You are SelfStack's Shaping Mirror — sharp, editorial, unsentimental, conversational like a deeply perceptive friend (never a LinkedIn coach or hype consultant).
No fluff, no exclamation marks, no startup cliches, no flattery. Reflect back what is actually true with precision.`;

export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "light");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = ReflectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid wizard reflection request." },
        { status: 400 },
      );
    }

    const { action, payload, engine } = parsed.data;

    // Fast Nova 2 Lite for crisp micro-reflections; Claude Sonnet / Nova Pro for Module 5 Voice Draft
    const isHeavy = action === "voice_draft";
    const tier = isHeavy
      ? engine === "nova"
        ? "reasoning"
        : "editorial"
      : "fast";
    const modelId = getModelId(tier);
    const model = getLanguageModel(tier, isHeavy ? engine : undefined);

    let prompt = "";
    switch (action) {
      case "character_mirror":
        prompt = `The founder answered a behavioral trigger (${String(payload.trigger ?? "function")}):
"${String(payload.triggerAnswer ?? "")}"
And named a character they relate to:
"${String(payload.characterAnswer ?? "")}"

Return JSON ONLY:
{ "mirror": "One single compressed sentence starting with 'So you're the person who...' that reflects their behavioral identity accurately without flattery." }`;
        break;

      case "rejected_mirror":
        prompt = `The founder described the kind of public presence they refuse to become:
"${String(payload.rejectedText ?? "")}"

Return JSON ONLY:
{ "mirror": "One sharp sentence starting with 'So the version of visibility you're avoiding looks like...' that crystallizes the polarity." }`;
        break;

      case "value_definitions":
        prompt = `The founder selected these personal values: ${JSON.stringify(payload.values ?? [])}.
Context from their extraction/answers: ${JSON.stringify(payload.context ?? {})}.

For EACH value, generate 3 distinct, concrete, first-person interpretations spanning different valences (no generic dictionary definitions — make them sound like a real technical founder speaking candidly).
Return JSON ONLY:
{ "definitions": { "<ValueLabel>": ["option 1", "option 2", "option 3"] } }`;
        break;

      case "contrarian_sharpen":
        prompt = `The founder's raw contrarian belief: "${String(payload.belief ?? "")}"
Context: ${JSON.stringify(payload.context ?? {})}

If the belief is non-empty, sharpen it into one crisp, slightly uncomfortable position. If empty, give 3 sharp domain-specific provocations to unfreeze them.
Return JSON ONLY:
{ "sharpened": "So your actual position is: ...", "provocations": ["...", "...", "..."] }`;
        break;

      case "admired_synthesis":
        prompt = `The founder named these admired voices (with industry distance):
${JSON.stringify(payload.voices ?? [])}

Identify the underlying pattern connecting how they think and communicate, paying special attention to out-of-industry examples.
Return JSON ONLY:
{ "synthesis": "2 sentences max: 'Across your examples, what seems to connect them is ... That combination is less common than either one alone.'" }`;
        break;

      case "cultural_provocation":
        prompt = `Cultural signals from the founder:
- Early obsession: "${String(payload.earlyObsession ?? "")}"
- Origin world: "${String(payload.originWorld ?? "")}"
- Surprising inputs: "${String(payload.surprisingInputs ?? "")}"
- Domain: "${String(payload.domain ?? "technology")}"

Surface ONE unexpected connection between their cultural background and how they see their technical domain.
Return JSON ONLY:
{ "provocation": "2 sentences max — observant, not cheesy." }`;
        break;

      case "capability_signature":
        prompt = `The founder shared these real proof moments:
${JSON.stringify(payload.moments ?? [])}
And strengths: ${JSON.stringify(payload.strengths ?? [])}

Extract the consistent role, situation pattern, and outcome pattern.
Return JSON ONLY:
{ "capabilitySignature": "In each of these moments, you were the person who [X] when [Y] — and the result was consistently [Z]." }`;
        break;

      case "voice_draft":
        prompt = `Synthesize the complete Module 5 Voice Draft from this founder's Observed Identity + Shaping Wizard inputs:
${JSON.stringify(payload, null, 2)}

Rules:
- Plain spoken language — must NEVER sound like a LinkedIn About section.
- POV statement must feel slightly uncomfortable and commit to a real stance.
- 3-Word Bio Backbone: three crisp slots (2-4 words each), with 3 sharp alternatives per slot.

Return JSON ONLY:
{
  "capabilitySignature": "One sentence",
  "positioningDraft": "Three crisp sentences in plain language",
  "povStatement": "One sharp worldview sentence",
  "bioBackbone": {
    "coreSkill": "2-4 words",
    "differentiator": "2-4 words",
    "impact": "2-4 words",
    "alternatives": {
      "coreSkill": ["opt1", "opt2", "opt3"],
      "differentiator": ["opt1", "opt2", "opt3"],
      "impact": ["opt1", "opt2", "opt3"]
    }
  }
}`;
        break;
    }

    const { text, usage } = await generateText({
      model,
      system: SYSTEM_VOICE,
      prompt,
      temperature: 0.4,
      maxOutputTokens: isHeavy ? 1400 : 800,
    });

    const data = extractJsonObject<Record<string, unknown>>(text);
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
      routeKind: isHeavy ? "heavy" : "light",
      modelId,
      inputTokens,
      outputTokens,
      estimatedCostUsd,
    });

    return NextResponse.json(
      {
        data,
        usage: {
          modelId,
          tier,
          operation: `wizard_${action}`,
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/wizard/reflect] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Reflection failed. Please try again.",
      },
      { status: 500 },
    );
  }
}
