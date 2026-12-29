import { NextRequest, NextResponse } from "next/server";
import { SAMPLE_FOUNDER } from "@/core/demo/sample-founder";
import {
  getServerAdminClient,
  resolveHandoffTokenOwner,
} from "@/lib/server-admin";

/**
 * Downstream Agent Handoff Pull API:
 * GET /api/handoff/work?bucket=<slug>&status=unread&format=json|markdown
 *
 * Authenticates via `Authorization: Bearer ss_live_...` (scoped strictly to the token owner),
 * OR `?demo=1` to return Marcus Lind's sample WorkStack feed for instant testing.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const bucketFilter = searchParams.get("bucket")?.trim() || null;
  const statusFilter = searchParams.get("status")?.trim() || "unread";
  const format = searchParams.get("format")?.trim() || "json";
  const isDemo = searchParams.get("demo") === "1";

  if (isDemo) {
    const buckets = bucketFilter
      ? SAMPLE_FOUNDER.workBuckets.filter((b) => b.slug === bucketFilter)
      : SAMPLE_FOUNDER.workBuckets;
    const seeds = SAMPLE_FOUNDER.workSeeds.filter((s) => {
      const bucketOk = !bucketFilter || s.bucketSlug === bucketFilter;
      const statusOk = statusFilter === "all" || s.status === statusFilter;
      return bucketOk && statusOk;
    });

    if (format === "markdown") {
      const md = [
        `# SelfStack WorkStack Feed (Sample Founder · Marcus Lind)`,
        ``,
        ...seeds.map(
          (s, i) =>
            `## ${i + 1}. [${s.bucketSlug}] ${s.title}\n- Takeaway: ${s.takeaway}\n- Why it matters: ${s.whyItMatters}\n- Source: ${s.sourceUrl ?? "—"}`,
        ),
      ].join("\n\n");
      return new NextResponse(md, {
        headers: { "Content-Type": "text/markdown; charset=utf-8" },
      });
    }

    return NextResponse.json({
      mode: "demo",
      buckets,
      seeds,
      count: seeds.length,
    });
  }

  const ownerId = await resolveHandoffTokenOwner(
    request.headers.get("authorization"),
  );
  if (!ownerId) {
    return NextResponse.json(
      {
        error:
          "Missing or invalid Bearer handoff token. Generate one in Studio → WorkStack → Connect External Agent, or append ?demo=1 to preview.",
      },
      { status: 401 },
    );
  }

  try {
    const admin = getServerAdminClient();
    let bucketQuery = admin
      .from("work_buckets")
      .select("id, slug, name, intent, created_at")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: true });
    if (bucketFilter) {
      bucketQuery = bucketQuery.eq("slug", bucketFilter);
    }

    let seedQuery = admin
      .from("work_seeds")
      .select(
        "id, bucket_slug, title, source_url, raw_text, takeaway, why_it_matters, status, created_at",
      )
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });
    if (bucketFilter) {
      seedQuery = seedQuery.eq("bucket_slug", bucketFilter);
    }
    if (statusFilter !== "all") {
      seedQuery = seedQuery.eq("status", statusFilter);
    }

    const [bucketsRes, seedsRes] = await Promise.all([bucketQuery, seedQuery]);
    const buckets = bucketsRes.data ?? [];
    const seeds = seedsRes.data ?? [];

    if (format === "markdown") {
      const md = [
        `# SelfStack WorkStack Feed`,
        `Count: ${seeds.length} (${statusFilter})`,
        ``,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ...seeds.map((s: any, i: number) =>
          [
            `## ${i + 1}. [${s.bucket_slug}] ${s.title} (id: ${s.id})`,
            `- **Takeaway:** ${s.takeaway}`,
            `- **Why it matters:** ${s.why_it_matters}`,
            s.source_url ? `- **Source:** ${s.source_url}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        ),
      ].join("\n\n");
      return new NextResponse(md, {
        headers: { "Content-Type": "text/markdown; charset=utf-8" },
      });
    }

    return NextResponse.json({
      mode: "live",
      buckets,
      seeds,
      count: seeds.length,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load work handoff feed.",
      },
      { status: 500 },
    );
  }
}
