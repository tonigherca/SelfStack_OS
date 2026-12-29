import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getServerAdminClient,
  resolveHandoffTokenOwner,
} from "@/lib/server-admin";

const UpstreamIngestSchema = z.object({
  bucketSlug: z.string().min(1).max(80).default("skills-and-offerings"),
  title: z.string().min(3).max(200),
  takeaway: z.string().min(5).max(1500),
  whyItMatters: z.string().max(1000).default(""),
  sourceUrl: z.string().max(500).default(""),
  rawText: z.string().max(4000).default(""),
});

/**
 * Upstream Agent Ingest API:
 * POST /api/seeds/ingest
 * Authenticated by the same Personal Handoff Token (`Authorization: Bearer ss_live_...`),
 * allowing a founder's coding agent (Cursor, Claude Code, Antigravity, Kiro) to push
 * distilled, redacted technical breakthroughs directly into their SelfStack WorkStack.
 */
export async function POST(request: NextRequest) {
  const ownerId = await resolveHandoffTokenOwner(
    request.headers.get("authorization"),
  );
  if (!ownerId) {
    return NextResponse.json(
      {
        error:
          "Missing or invalid Bearer handoff token. Generate one in Studio → WorkStack → Connect External Agent.",
      },
      { status: 401 },
    );
  }

  try {
    const body = await request.json();
    const parsed = UpstreamIngestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide at least title and takeaway." },
        { status: 400 },
      );
    }

    const admin = getServerAdminClient();
    const { data, error } = await admin
      .from("work_seeds")
      .insert({
        owner_id: ownerId,
        bucket_slug: parsed.data.bucketSlug,
        title: parsed.data.title,
        source_url: parsed.data.sourceUrl,
        raw_text: parsed.data.rawText || parsed.data.takeaway,
        takeaway: parsed.data.takeaway,
        why_it_matters: parsed.data.whyItMatters,
        status: "unread",
      })
      .select("id, bucket_slug, title, status, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, seed: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Ingest failed." },
      { status: 500 },
    );
  }
}
