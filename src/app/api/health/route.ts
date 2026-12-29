import { NextResponse } from "next/server";
import { getModelId } from "@/core/ai/bedrock";

export async function GET() {
  return NextResponse.json({
    ok: true,
    app: "selfstack-os",
    region: process.env.BEDROCK_REGION ?? process.env.AWS_REGION ?? "eu-north-1",
    models: {
      fast: getModelId("fast"),
      reasoning: getModelId("reasoning"),
      editorial: getModelId("editorial"),
      embedding: getModelId("embedding"),
    },
  });
}
