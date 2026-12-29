import crypto from "crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _admin: ReturnType<typeof createClient<any>> | undefined;

/**
 * Server-side Amplify Gen 3 service_role client signed via AWS SigV4 (no static keys).
 * Used strictly on the server for external Agent Handoff token verification
 * where every query is explicitly scoped to the verified `owner_id`.
 */
export function getServerAdminClient() {
  const url = process.env.AMPLIFY_BACKEND_URL;
  if (!url) {
    throw new Error("AMPLIFY_BACKEND_URL is not configured.");
  }
  if (!_admin) {
    _admin = createClient(url, {
      awsCredentialsProvider: fromNodeProviderChain(),
    });
  }
  return _admin;
}

export function hashHandoffToken(plaintext: string): string {
  return crypto.createHash("sha256").update(plaintext.trim()).digest("hex");
}

export function generateHandoffToken(): {
  plaintext: string;
  hash: string;
  prefix: string;
} {
  const raw = crypto.randomBytes(24).toString("hex");
  const plaintext = `ss_live_${raw}`;
  return {
    plaintext,
    hash: hashHandoffToken(plaintext),
    prefix: `${plaintext.slice(0, 14)}…`,
  };
}

/**
 * Resolves a Bearer `ss_live_...` handoff token to its verified `owner_id`.
 * Updates `last_used_at` asynchronously.
 */
export async function resolveHandoffTokenOwner(
  authHeader: string | null,
): Promise<string | null> {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(ss_live_[a-f0-9]+)$/i);
  if (!match) return null;

  const hash = hashHandoffToken(match[1]);
  const admin = getServerAdminClient();
  const { data, error } = await admin
    .from("handoff_tokens")
    .select("id, owner_id")
    .eq("token_hash", hash)
    .maybeSingle();

  if (error || !data?.owner_id) return null;

  // Non-blocking last_used_at update
  void admin
    .from("handoff_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id);

  return String(data.owner_id);
}
