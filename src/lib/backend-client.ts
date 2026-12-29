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
  if (!hasBackendConfig()) return {};
  try {
    const client = getBackendClient();
    const { data } = await client.auth.getSession();
    const token =
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (data as any)?.session?.token ?? (data as any)?.token ?? undefined;
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // Fall back to cookie auth or unauthenticated
  }
  return {};
}
