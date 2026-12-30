"use client";

import { createClient } from "@aws-amplifygen3/backend-client-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _client: ReturnType<typeof createClient<any>> | undefined;

export function hasBackendConfig(): boolean {
  return Boolean(
    process.env.AMPLIFY_BACKEND_URL &&
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  );
}

/**
 * Browser-side singleton Amplify Gen 3 Backend client.
 * Call only inside `'use client'` effects or event handlers.
 */
export function getBackendClient() {
  if (!_client) {
    const url = process.env.AMPLIFY_BACKEND_URL!;
    const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!;
    if (!url || !key) {
      throw new Error(
        "Amplify backend environment variables are not configured.",
      );
    }
    _client = createClient(url, key);
  }
  return _client;
}

/**
 * Helper to fetch Authorization header for authenticated server API routes
 * (in token mode on deployed Amplify URLs, the session token lives in the SDK client).
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (typeof window !== "undefined") {
    const byokTreg = window.localStorage.getItem("selfstack_byok_treg")?.trim();
    const byokLooot = window.localStorage.getItem("selfstack_byok_looot")?.trim();
    const byokGemini = window.localStorage.getItem("selfstack_byok_gemini")?.trim();
    const byokOpenai = window.localStorage.getItem("selfstack_byok_openai")?.trim();
    if (byokTreg) headers["x-selfstack-treg-token"] = byokTreg;
    if (byokLooot) headers["x-selfstack-looot-key"] = byokLooot;
    if (byokGemini) headers["x-selfstack-gemini-key"] = byokGemini;
    if (byokOpenai) headers["x-selfstack-openai-key"] = byokOpenai;
  }
  if (!hasBackendConfig()) return headers;
  try {
    const client = getBackendClient();
    const { data } = await client.auth.getSession();
    const token =
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (data as any)?.session?.token ?? (data as any)?.token ?? undefined;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Fall back to cookie auth or unauthenticated
  }
  return headers;
}
