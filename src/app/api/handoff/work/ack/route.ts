import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getServerAdminClient,
  resolveHandoffTokenOwner,
} from "@/lib/server-admin";

const AckSchema = z.object({
  seedIds: z.array(z.union([z.number(), z.string()])).min(1).max(100),
  status: z.enum(["briefed", "archived"]).default("briefed"),
});

/**
 * Downstream Agent Ack API:
 * POST /api/handoff/work/ack
 * Lets the user's external agent mark processed WorkStack seeds as `briefed`.
 */
export async function POST(request: NextRequest) {
  const ownerId = await resolveHandoffTokenOwner(
    request.headers.get("authorization"),
  );
  if (!ownerId) {
    return NextResponse.json(
      { error: "Missing or invalid Bearer handoff token." },
      { status: 401 },
    );
  }

  try {
    const body = await request.json();
    const parsed = AckSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide seedIds array." },
        { status: 400 },
      );
    }

    const numericIds = parsed.data.seedIds
      .map((id) => Number(id))
      .filter((n) => Number.isFinite(n));

    if (numericIds.length === 0) {
      return NextResponse.json({ updated: 0 });
    }

    const admin = getServerAdminClient();
    const { data, error } = await admin
      .from("work_seeds")
      .update({
        status: parsed.data.status,
        updated_at: new Date().toISOString(),
      })
      .eq("owner_id", ownerId)
      .in("id", numericIds)
      .select("id");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      updated: data?.length ?? 0,
      status: parsed.data.status,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Ack failed." },
      { status: 500 },
    );
  }
}
