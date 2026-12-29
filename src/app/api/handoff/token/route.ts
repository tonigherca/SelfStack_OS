import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/server-auth";
import {
  generateHandoffToken,
  getServerAdminClient,
} from "@/lib/server-admin";

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    const admin = getServerAdminClient();
    const { data, error } = await admin
      .from("handoff_tokens")
      .select("id, token_prefix, label, last_used_at, created_at")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ tokens: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list tokens." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to generate a personal Agent Handoff Token." },
      { status: 401 },
    );
  }
  try {
    const body = await request.json().catch(() => ({}));
    const label =
      typeof body?.label === "string" && body.label.trim()
        ? body.label.trim().slice(0, 60)
        : "External Agent";

    const { plaintext, hash, prefix } = generateHandoffToken();
    const admin = getServerAdminClient();
    const { data, error } = await admin
      .from("handoff_tokens")
      .insert({
        owner_id: user.id,
        token_hash: hash,
        token_prefix: prefix,
        label,
      })
      .select("id, token_prefix, label, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      token: plaintext,
      meta: data,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create handoff token.",
      },
      { status: 500 },
    );
  }
}
