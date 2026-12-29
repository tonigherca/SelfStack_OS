import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";

/**
 * Server-side Amazon Bedrock multi-model router.
 *
 * Uses Amplify Gen 3's passwordless Bedrock integration (`BEDROCK_REGION`)
 * and `fromNodeProviderChain()` for seamless local + deployed IAM auth.
 *
 * Model routing strategy:
 * - `fast`: Amazon Nova 2 Lite — snappy wizard reflections, value definitions, signal classification
 * - `reasoning`: Amazon Nova Pro — deep Observed Identity extraction, synthesis, optional Studio drafting
 * - `editorial`: Claude Sonnet 5.5 — sharp editorial post drafting & Conductor dialogue
 * - `embedding`: Amazon Titan Text Embeddings V2 — Voice Drift & authenticity scoring
 */
export type ModelTier = "fast" | "reasoning" | "editorial";

const DEFAULT_REGION = "eu-north-1";

// EU cross-region inference profile defaults for eu-north-1 (verified live!)
const DEFAULT_MODELS = {
  fast: "eu.amazon.nova-2-lite-v1:0",
  reasoning: "eu.amazon.nova-pro-v1:0",
  editorial: "eu.amazon.nova-pro-v1:0",
  embedding: "amazon.titan-embed-text-v2:0",
} as const;

// Approximate USD per 1M tokens for transparent real-time cost telemetry
const PRICING_PER_1M: Record<string, { input: number; output: number }> = {
  "eu.amazon.nova-2-lite-v1:0": { input: 0.06, output: 0.24 },
  "eu.amazon.nova-lite-v1:0": { input: 0.06, output: 0.24 },
  "eu.amazon.nova-micro-v1:0": { input: 0.035, output: 0.14 },
  "eu.amazon.nova-pro-v1:0": { input: 0.8, output: 3.2 },
  "eu.anthropic.claude-sonnet-5-5": { input: 3.0, output: 15.0 },
  "eu.anthropic.claude-haiku-5-5": { input: 0.8, output: 4.0 },
  "amazon.titan-embed-text-v2:0": { input: 0.02, output: 0.0 },
};

let _bedrock: ReturnType<typeof createAmazonBedrock> | undefined;

export function getBedrockProvider() {
  if (!_bedrock) {
    _bedrock = createAmazonBedrock({
      region:
        process.env.BEDROCK_REGION ?? process.env.AWS_REGION ?? DEFAULT_REGION,
      credentialProvider: fromNodeProviderChain(),
    });
  }
  return _bedrock;
}

export function getModelId(tier: ModelTier | "embedding"): string {
  switch (tier) {
    case "fast":
      return (
        process.env.AI_MODEL_FAST ??
        process.env.BEDROCK_MODEL_ID ??
        DEFAULT_MODELS.fast
      );
    case "reasoning":
      return (
        process.env.AI_MODEL_REASONING ??
        process.env.BEDROCK_MODEL_ID ??
        DEFAULT_MODELS.reasoning
      );
    case "editorial":
      return (
        process.env.AI_MODEL_EDITORIAL ??
        process.env.AI_MODEL_REASONING ??
        DEFAULT_MODELS.editorial
      );
    case "embedding":
      return process.env.AI_MODEL_EMBEDDING ?? DEFAULT_MODELS.embedding;
  }
}

export function getLanguageModel(
  tier: ModelTier = "reasoning",
  overrideEngine?: "nova" | "nova-lite" | "claude",
) {
  const bedrock = getBedrockProvider();
  if (overrideEngine === "nova-lite") {
    return bedrock(getModelId("fast"));
  }
  if (overrideEngine === "nova") {
    return bedrock(
      tier === "fast" ? getModelId("fast") : getModelId("reasoning"),
    );
  }
  if (overrideEngine === "claude") {
    return bedrock(process.env.AI_MODEL_CLAUDE ?? getModelId("reasoning"));
  }
  return bedrock(getModelId(tier));
}

export function getEmbeddingModel() {
  const bedrock = getBedrockProvider();
  return bedrock.embedding(getModelId("embedding"));
}

export function estimateBedrockCostUsd(
  modelId: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const rates = PRICING_PER_1M[modelId] ?? { input: 1.0, output: 4.0 };
  const cost =
    (inputTokens / 1_000_000) * rates.input +
    (outputTokens / 1_000_000) * rates.output;
  return Number(cost.toFixed(6));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * Extracts and parses a JSON object from LLM text output (handles ```json fences).
 */
export function extractJsonObject<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("Model response did not contain a valid JSON object.");
  }
  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
}
