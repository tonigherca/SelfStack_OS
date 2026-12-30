import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const BlueskyPublishSchema = z.object({
  handle: z.string().min(3).max(120),
  appPassword: z.string().min(4).max(120),
  text: z.string().min(1).max(6000),
});

/**
 * Splits long founder posts cleanly into <= 290 char Bluesky thread chunks
 * along paragraph / sentence boundaries.
 */
function splitIntoBlueskyThread(raw: string): string[] {
  const cleaned = raw.trim();
  if (cleaned.length <= 295) return [cleaned];

  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (para.length > 280) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      const sentences = para.split(/(?<=[.!?])\s+/);
      for (const s of sentences) {
        const candidate = current ? `${current} ${s}` : s;
        if (candidate.length <= 280) {
          current = candidate;
        } else {
          if (current) chunks.push(current);
          current = s.slice(0, 280);
        }
      }
    } else {
      const candidate = current ? `${current}\n\n${para}` : para;
      if (candidate.length <= 280) {
        current = candidate;
      } else {
        if (current) chunks.push(current);
        current = para;
      }
    }
  }
  if (current) chunks.push(current);

  // Add subtle thread numbering if multiple posts
  if (chunks.length > 1) {
    return chunks.slice(0, 8).map((c, i, arr) => `${c} (${i + 1}/${arr.length})`);
  }
  return chunks;
}

/**
 * Stateless Official ATProto Direct Publisher for Bluesky.
 * Uses the founder's Bluesky Handle + App Password (never stored on the server).
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = BlueskyPublishSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide a valid Bluesky handle, App Password, and post text." },
        { status: 400 },
      );
    }

    const identifier = parsed.data.handle.trim().replace(/^@/, "");
    const password = parsed.data.appPassword.trim();
    const chunks = splitIntoBlueskyThread(parsed.data.text);

    // 1. Create ATProto session
    const sessionRes = await fetch(
      "https://bsky.social/xrpc/com.atproto.server.createSession",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      },
    );

    if (!sessionRes.ok) {
      const errBody = await sessionRes.text().catch(() => "");
      return NextResponse.json(
        {
          error:
            sessionRes.status === 401
              ? "Bluesky authentication failed. Check your handle (e.g. name.bsky.social) and App Password."
              : `Bluesky login failed (${sessionRes.status}): ${errBody.slice(0, 120)}`,
        },
        { status: 401 },
      );
    }

    const session = (await sessionRes.json()) as {
      accessJwt: string;
      did: string;
      handle: string;
    };

    // 2. Publish root post + optional thread replies
    let rootRef: { uri: string; cid: string } | null = null;
    let parentRef: { uri: string; cid: string } | null = null;

    for (const chunk of chunks) {
      const record: Record<string, unknown> = {
        $type: "app.bsky.feed.post",
        text: chunk,
        createdAt: new Date().toISOString(),
      };
      if (rootRef && parentRef) {
        record.reply = { root: rootRef, parent: parentRef };
      }

      const postRes = await fetch(
        "https://bsky.social/xrpc/com.atproto.repo.createRecord",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.accessJwt}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            repo: session.did,
            collection: "app.bsky.feed.post",
            record,
          }),
        },
      );

      if (!postRes.ok) {
        const errText = await postRes.text().catch(() => "");
        return NextResponse.json(
          { error: `Bluesky publish failed: ${errText.slice(0, 140)}` },
          { status: 502 },
        );
      }

      const created = (await postRes.json()) as { uri: string; cid: string };
      if (!rootRef) rootRef = created;
      parentRef = created;
    }

    const rkey = rootRef?.uri.split("/").pop() ?? "";
    const postUrl = rkey
      ? `https://bsky.app/profile/${session.handle}/post/${rkey}`
      : `https://bsky.app/profile/${session.handle}`;

    return NextResponse.json({
      ok: true,
      postUrl,
      postCount: chunks.length,
      handle: session.handle,
    });
  } catch (err) {
    console.error("[/api/publish/bluesky] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Bluesky publishing failed.",
      },
      { status: 500 },
    );
  }
}
