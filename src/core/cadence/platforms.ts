import type { PlatformId, PresenceRhythm, StudioDraft } from "@/core/domain/types";

export interface PlatformCadenceGuide {
  id: PlatformId;
  label: string;
  recommendedPostsPerWeek: number;
  recommendedCommentsPerWeek: number;
  recommendedConnectionsPerWeek: number;
  shelfLife: string;
  guidance: string;
  commentTip: string;
}

export const PLATFORM_GUIDES: Record<PlatformId, PlatformCadenceGuide> = {
  linkedin: {
    id: "linkedin",
    label: "LinkedIn",
    recommendedPostsPerWeek: 2,
    recommendedCommentsPerWeek: 4,
    recommendedConnectionsPerWeek: 3,
    shelfLife: "24–72 hours",
    guidance:
      "LinkedIn rewards depth over daily volume. 1–2 grounded posts a week plus 4 sharp comments on peers' threads outperforms daily generic posting.",
    commentTip:
      "One concrete counter-example or architectural detail on a peer's post builds more trust than ten 'Great post!' replies.",
  },
  x_bluesky: {
    id: "x_bluesky",
    label: "X / Bluesky",
    recommendedPostsPerWeek: 3,
    recommendedCommentsPerWeek: 5,
    recommendedConnectionsPerWeek: 3,
    shelfLife: "2–6 hours",
    guidance:
      "Fast feeds favor short 3–5 line field notes over long essays. Aim for 3 tight notes a week and 5 thoughtful replies in your niche.",
    commentTip:
      "Replies are the real discovery engine here — treat sharp replies as mini-posts.",
  },
  substack_blog: {
    id: "substack_blog",
    label: "Substack / Blog",
    recommendedPostsPerWeek: 1,
    recommendedCommentsPerWeek: 2,
    recommendedConnectionsPerWeek: 2,
    shelfLife: "Months (evergreen)",
    guidance:
      "One honest essay every 1–2 weeks compounds for years. Don't force weekly filler — ship when you have real proof.",
    commentTip:
      "Engage with 2 other technical writers whose work genuinely sharpens your thinking.",
  },
  github_hn: {
    id: "github_hn",
    label: "GitHub / HN",
    recommendedPostsPerWeek: 1,
    recommendedCommentsPerWeek: 3,
    recommendedConnectionsPerWeek: 2,
    shelfLife: "Milestone-driven",
    guidance:
      "Ship-driven presence: 1 release note, teardown, or Show HN per meaningful milestone, supported by 3 helpful technical comments a week.",
    commentTip:
      "Answer real questions in issues and HN threads with concrete benchmarks — never pitch.",
  },
};

export function getCurrentIsoWeekKey(): string {
  const now = new Date();
  const jan1 = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const days = Math.floor((now.getTime() - jan1.getTime()) / 86_400_000);
  const week = Math.ceil((days + jan1.getUTCDay() + 1) / 7);
  return `${now.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function createDefaultPresenceRhythm(
  platform: PlatformId = "linkedin",
): PresenceRhythm {
  const g = PLATFORM_GUIDES[platform];
  return {
    primaryPlatform: platform,
    postsPerWeek: g.recommendedPostsPerWeek,
    commentsPerWeek: g.recommendedCommentsPerWeek,
    connectionsPerWeek: g.recommendedConnectionsPerWeek,
    weeklyLog: {
      weekKey: getCurrentIsoWeekKey(),
      comments: 0,
      connections: 0,
    },
  };
}

/**
 * Computes the next clean target release date based on existing queued drafts
 * and the founder's declared postsPerWeek rhythm.
 */
export function computeNextReleaseSlot(
  existingQueued: StudioDraft[],
  postsPerWeek: number,
): string {
  const spacingDays = Math.max(2, Math.round(7 / Math.max(1, postsPerWeek)));
  const latestExisting = existingQueued
    .map((d) => (d.scheduledFor ? new Date(d.scheduledFor).getTime() : 0))
    .reduce((max, t) => Math.max(max, t), 0);

  const base =
    latestExisting > Date.now()
      ? new Date(latestExisting)
      : new Date();
  const next = new Date(base.getTime() + spacingDays * 86_400_000);
  next.setHours(10, 0, 0, 0);
  return next.toISOString();
}

/**
 * Generates an .ics calendar reminder file for all queued posts so a founder
 * who batch-drafted on Monday gets quiet release prompts without logging in 4 times.
 */
export function buildReleaseQueueIcs(
  queuedDrafts: StudioDraft[],
  platformLabel: string,
): string {
  const fmt = (iso: string) =>
    new Date(iso)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");

  const events = queuedDrafts.map((d, idx) => {
    const start = d.scheduledFor || new Date(Date.now() + (idx + 1) * 86_400_000).toISOString();
    const end = new Date(new Date(start).getTime() + 15 * 60_000).toISOString();
    const desc = d.content.replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").slice(0, 900);
    return [
      "BEGIN:VEVENT",
      `UID:selfstack-${d.id}@selfstack.pro`,
      `DTSTAMP:${fmt(new Date().toISOString())}`,
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:Publish on ${platformLabel}: ${d.title.replace(/,/g, "\\,")}`,
      `DESCRIPTION:${desc}`,
      "END:VEVENT",
    ].join("\r\n");
  });

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SelfStack//Release Queue//EN",
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");
}
