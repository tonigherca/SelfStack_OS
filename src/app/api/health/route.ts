import { NextResponse } from "next/server";
import { getModelId } from "@/core/ai/bedrock";
import {
  getDailyBudgetUsd,
  getTodayGlobalSpendUsd,
} from "@/lib/server-guard";

export async function GET() {
  const dailyCapUsd = getDailyBudgetUsd();
  const spentTodayUsd = await getTodayGlobalSpendUsd();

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
    budget: {
      dailyCapUsd,
      spentTodayUsd,
      remainingUsd: Number(Math.max(0, dailyCapUsd - spentTodayUsd).toFixed(6)),
    },
  });
}
