import type { NextRequest } from "next/server";

export interface AuthenticatedUser {
  id: string;
  email?: string;
  name?: string;
}

// Simple per-IP / per-user sliding window rate limiter (protects Bedrock credits)
const RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_REQUESTS_PER_WINDOW = 60;
const requestBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string): {
  allowed: boolean;
  remaining: number;
} {
  const now = Date.now();
  const bucket = requestBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    requestBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { allowed: true, remaining: MAX_REQUESTS_PER_WINDOW - 1 };
  }
  if (bucket.count >= MAX_REQUESTS_PER_WINDOW) {
    return { allowed: false, remaining: 0 };
  }
  bucket.count += 1;
  return { allowed: true, remaining: MAX_REQUESTS_PER_WINDOW - bucket.count };
}

/**
 * Verifies the user's Amplify Gen 3 session from Authorization Bearer token or session cookies.
 * Returns null if unauthenticated.
 */
export async function getRequestUser(
  request: NextRequest,
): Promise<AuthenticatedUser | null> {
  const backendUrl = process.env.AMPLIFY_BACKEND_URL;
  const publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;

  if (!backendUrl || !publishableKey) {
    return null;
  }

  const authHeader = request.headers.get("authorization");
  const cookieHeader = request.headers.get("cookie");

  if (!authHeader && !cookieHeader) {
    return null;
  }

  try {
    const headers: Record<string, string> = {
      apikey: publishableKey,
      origin: new URL(backendUrl).origin,
    };
    if (authHeader) headers["authorization"] = authHeader;
    if (cookieHeader) headers["cookie"] = cookieHeader;

    const res = await fetch(`${backendUrl}/auth/get-session`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const user = data?.user ?? data?.session?.user ?? null;
    if (!user?.id) return null;

    return {
      id: String(user.id),
      email: user.email ? String(user.email) : undefined,
      name: user.name ? String(user.name) : undefined,
    };
  } catch {
    return null;
  }
}

export function getClientRateKey(
  request: NextRequest,
  user: AuthenticatedUser | null,
): string {
  if (user) return `user:${user.id}`;
  const forwarded = request.headers.get("x-forwarded-for") ?? "anonymous";
  return `ip:${forwarded.split(",")[0].trim()}`;
}
