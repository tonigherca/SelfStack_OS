import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerAdminClient } from "@/lib/server-admin";
import {
  checkRateLimit,
  getRequestUser,
  type AuthenticatedUser,
} from "@/lib/server-auth";

export type AiRouteKind = "light" | "heavy";

const DEFAULT_DAILY_BUDGET_USD = 3.0;
const ANON_LIMIT_LIGHT_PER_HOUR = 10;
const ANON_LIMIT_HEAVY_PER_HOUR = 6;
const AUTH_LIMIT_PER_HOUR = 60;

// Short 20s cache for global daily spend so we don't sum rows on every burst
let cachedDailySpend: { usd: number; fetchedAt: number } | null = null;

export function getDailyBudgetUsd(): number {
  const parsed = Number(process.env.DAILY_BEDROCK_BUDGET_USD);
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : DEFAULT_DAILY_BUDGET_USD;
}

function hashIp(ip: string): string {
  return crypto
    .createHash("sha256")
    .update(`selfstack-ip:${ip}`)
    .digest("hex")
    .slice(0, 20);
}

function getHashedRateKey(
  request: NextRequest,
  user: AuthenticatedUser | null,
): string {
  if (user) return `user:${user.id}`;
  const forwarded = request.headers.get("x-forwarded-for") ?? "unknown";
  const ip = forwarded.split(",")[0].trim() || "unknown";
  return `ip:${hashIp(ip)}`;
}

export async function getTodayGlobalSpendUsd(): Promise<number> {
  if (!process.env.AMPLIFY_BACKEND_URL) return 0;
  const now = Date.now();
  if (cachedDailySpend && now - cachedDailySpend.fetchedAt < 20_000) {
    return cachedDailySpend.usd;
  }

  try {
    const startOfUtcDay = new Date();
    startOfUtcDay.setUTCHours(0, 0, 0, 0);

    const admin = getServerAdminClient();
    const { data, error } = await admin
      .from("ai_spend_ledger")
      .select("estimated_cost_usd")
      .gte("created_at", startOfUtcDay.toISOString())
      .limit(5000);

    if (error || !Array.isArray(data)) return cachedDailySpend?.usd ?? 0;

    const total = data.reduce(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (sum: number, row: any) => sum + Number(row.estimated_cost_usd ?? 0),
      0,
    );
    cachedDailySpend = { usd: Number(total.toFixed(6)), fetchedAt: now };
    return cachedDailySpend.usd;
  } catch {
    return cachedDailySpend?.usd ?? 0;
  }
}

export interface GuardResult {
  allowed: boolean;
  user: AuthenticatedUser | null;
  rateKey: string;
  remaining: number;
  dailyBudgetRemainingUsd: number;
  response?: NextResponse;
}

/**
 * Enforces:
 * 1. Global daily Bedrock spend circuit-breaker (backed by Postgres `ai_spend_ledger`).
 * 2. Persistent per-IP / per-user hourly rate limit (tighter for unauthenticated callers,
 *    generous for signed-in founders) with in-memory fallback when running offline.
 */
export async function enforceBedrockGuard(
  request: NextRequest,
  routeKind: AiRouteKind,
): Promise<GuardResult> {
  const user = await getRequestUser(request);
  const rateKey = getHashedRateKey(request, user);
  const dailyBudget = getDailyBudgetUsd();
  const spentToday = await getTodayGlobalSpendUsd();
  const dailyBudgetRemainingUsd = Number(
    Math.max(0, dailyBudget - spentToday).toFixed(6),
  );

  // 1. Global daily spend circuit-breaker
  if (spentToday >= dailyBudget) {
    return {
      allowed: false,
      user,
      rateKey,
      remaining: 0,
      dailyBudgetRemainingUsd: 0,
      response: NextResponse.json(
        {
          error:
            "Daily AI safety budget reached for this preview environment. Sample Founder Studio remains fully available.",
        },
        {
          status: 503,
          headers: {
            "X-Daily-Budget-Remaining-Usd": "0",
          },
        },
      ),
    };
  }

  const maxPerHour = user
    ? AUTH_LIMIT_PER_HOUR
    : routeKind === "heavy"
      ? ANON_LIMIT_HEAVY_PER_HOUR
      : ANON_LIMIT_LIGHT_PER_HOUR;

  // 2. Persistent sliding-window hourly rate check in Postgres (falls back to in-memory if offline)
  let recentCount = 0;
  let usedDbCount = false;

  if (process.env.AMPLIFY_BACKEND_URL) {
    try {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const admin = getServerAdminClient();
      const { count, error } = await admin
        .from("ai_spend_ledger")
        .select("id", { count: "exact", head: true })
        .eq("rate_key", rateKey)
        .gte("created_at", oneHourAgo);

      if (!error && typeof count === "number") {
        recentCount = count;
        usedDbCount = true;
      }
    } catch {
      // Fall back to in-memory limiter
    }
  }

  if (usedDbCount) {
    if (recentCount >= maxPerHour) {
      return {
        allowed: false,
        user,
        rateKey,
        remaining: 0,
        dailyBudgetRemainingUsd,
        response: NextResponse.json(
          {
            error: user
              ? "Hourly AI limit reached for your account. Please try again in a few minutes."
              : "Guest preview limit reached for this hour. Sign in for higher limits (60/hr) and cloud persistence.",
          },
          {
            status: 429,
            headers: {
              "X-RateLimit-Remaining": "0",
              "X-Daily-Budget-Remaining-Usd": String(dailyBudgetRemainingUsd),
            },
          },
        ),
      };
    }

    return {
      allowed: true,
      user,
      rateKey,
      remaining: Math.max(0, maxPerHour - recentCount - 1),
      dailyBudgetRemainingUsd,
    };
  }

  // Fallback in-memory check
  const mem = checkRateLimit(rateKey);
  if (!mem.allowed) {
    return {
      allowed: false,
      user,
      rateKey,
      remaining: 0,
      dailyBudgetRemainingUsd,
      response: NextResponse.json(
        { error: "Rate limit reached. Please try again shortly." },
        { status: 429 },
      ),
    };
  }

  return {
    allowed: true,
    user,
    rateKey,
    remaining: Math.min(mem.remaining, maxPerHour - 1),
    dailyBudgetRemainingUsd,
  };
}

/**
 * Records a completed Bedrock call into the server-only spend ledger (non-blocking)
 * and updates the in-memory daily spend cache immediately.
 */
export function recordServerBedrockSpend(params: {
  rateKey: string;
  ownerId?: string | null;
  routeKind: AiRouteKind;
  modelId: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}): void {
  if (cachedDailySpend) {
    cachedDailySpend.usd = Number(
      (cachedDailySpend.usd + params.estimatedCostUsd).toFixed(6),
    );
  }
  if (!process.env.AMPLIFY_BACKEND_URL) return;

  try {
    const admin = getServerAdminClient();
    void admin.from("ai_spend_ledger").insert({
      rate_key: params.rateKey,
      owner_id: params.ownerId ?? null,
      route_kind: params.routeKind,
      model_id: params.modelId,
      input_tokens: params.inputTokens,
      output_tokens: params.outputTokens,
      estimated_cost_usd: params.estimatedCostUsd,
    });
  } catch {
    // Non-blocking ledger write
  }
}

export function guardHeaders(guard: GuardResult): Record<string, string> {
  return {
    "X-RateLimit-Remaining": String(guard.remaining),
    "X-Daily-Budget-Remaining-Usd": String(guard.dailyBudgetRemainingUsd),
  };
}
