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

const ArchiveImportSchema = z.object({
  rawArchive: z.string().min(60).max(25000),
});

/**
 * Pre-SelfStack Archive Importer:
 * Analyzes a founder's previously published posts (pasted or uploaded .md/.txt/.csv)
 * to extract their true historical Voice Baseline, recurring themes, and proof points
 * so SelfStack doesn't start from zero.
 */
export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "heavy");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = ArchiveImportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Paste or upload at least a few past posts (60+ characters) to build your voice baseline.",
        },
        { status: 400 },
      );
    }

    const modelId = getModelId("reasoning");
    const model = getLanguageModel("reasoning");

    const { text, usage } = await generateText({
      model,
      system: `You are SelfStack's Historical Voice & Archive Analyst.
Analyze this founder's previously published posts (written BEFORE SelfStack) and distill their true Voice Baseline and proven themes.

Return ONLY valid JSON:
{
  "postCountEstimate": 0,
  "voiceBaselineSummary": "<2 crisp sentences describing how they actually write when they're at their best>",
  "signaturePatterns": ["<rhetorical habit #1>", "<rhetorical habit #2>", "<rhetorical habit #3>"],
  "recurringThemes": ["<proven theme #1>", "<proven theme #2>", "<proven theme #3>"],
  "strongestProofSnippet": "<one concrete proof/story from their archive worth reusing>",
  "recognitionStatement": "<one crisp identity recognition for their Brand Foundation>"
}`,
      prompt: `FOUNDER'S PAST PUBLISHED ARCHIVE:\n${parsed.data.rawArchive.slice(0, 18000)}\n\nReturn ONLY the JSON object.`,
      temperature: 0.25,
      maxOutputTokens: 1000,
    });

    const archive = extractJsonObject<{
      postCountEstimate: number;
      voiceBaselineSummary: string;
      signaturePatterns: string[];
      recurringThemes: string[];
      strongestProofSnippet: string;
      recognitionStatement: string;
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
        archive,
        usage: {
          modelId,
          tier: "reasoning",
          operation: "archive_voice_import",
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/archive/import] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Archive analysis failed. Please try again.",
      },
      { status: 500 },
    );
  }
}
