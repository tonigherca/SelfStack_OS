"use client";

import { useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Loader2,
  MessageSquarePlus,
  Send,
  UserPlus,
  Sparkles,
} from "lucide-react";
import type {
  PlatformId,
  PresenceRhythm,
  StudioDraft,
} from "@/core/domain/types";
import {
  buildReleaseQueueIcs,
  getCurrentIsoWeekKey,
  PLATFORM_GUIDES,
} from "@/core/cadence/platforms";

interface ReleaseQueueSurfaceProps {
  rhythm: PresenceRhythm;
  queuedDrafts: StudioDraft[];
  publishedDrafts: StudioDraft[];
  onChangeRhythm: (next: PresenceRhythm) => void;
  onUpdateDraft: (id: string, patch: Partial<StudioDraft>) => void;
  onOpenDraft: (id: string) => void;
  onLogResonanceToConductor: (draft: StudioDraft, note: string) => void;
}

export function ReleaseQueueSurface({
  rhythm,
  queuedDrafts,
  publishedDrafts,
  onChangeRhythm,
  onUpdateDraft,
  onOpenDraft,
  onLogResonanceToConductor,
}: ReleaseQueueSurfaceProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [publishStatus, setPublishStatus] = useState<Record<string, string>>({});
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [bskyOpen, setBskyOpen] = useState(false);
  const [bskyHandle, setBskyHandle] = useState(() =>
    typeof window !== "undefined"
      ? window.localStorage.getItem("selfstack_bsky_handle") ?? ""
      : "",
  );
  const [bskyAppPassword, setBskyAppPassword] = useState(() =>
    typeof window !== "undefined"
      ? window.localStorage.getItem("selfstack_bsky_app_pw") ?? ""
      : "",
  );
  const [resonanceInputs, setResonanceInputs] = useState<Record<string, string>>(
    {},
  );

  function saveBskyCreds(handle: string, pw: string) {
    setBskyHandle(handle);
    setBskyAppPassword(pw);
    if (typeof window !== "undefined") {
      if (handle.trim()) window.localStorage.setItem("selfstack_bsky_handle", handle.trim());
      else window.localStorage.removeItem("selfstack_bsky_handle");
      if (pw.trim()) window.localStorage.setItem("selfstack_bsky_app_pw", pw.trim());
      else window.localStorage.removeItem("selfstack_bsky_app_pw");
    }
  }

  async function handlePublishBluesky(draft: StudioDraft) {
    if (!bskyHandle.trim() || !bskyAppPassword.trim()) {
      setBskyOpen(true);
      setPublishStatus((p) => ({
        ...p,
        [draft.id]: "Add your Bluesky handle & App Password below first (stored locally in your browser).",
      }));
      return;
    }
    setPublishingId(draft.id);
    setPublishStatus((p) => ({ ...p, [draft.id]: "Publishing to Bluesky…" }));
    try {
      const res = await fetch("/api/publish/bluesky", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handle: bskyHandle.trim(),
          appPassword: bskyAppPassword.trim(),
          text: draft.content,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPublishStatus((p) => ({
          ...p,
          [draft.id]: json.error || "Bluesky publish failed.",
        }));
        return;
      }
      onUpdateDraft(draft.id, {
        status: "published",
        publishedUrl: json.postUrl,
      });
      setPublishStatus((p) => ({
        ...p,
        [draft.id]: `Published ${json.postCount > 1 ? `${json.postCount}-post thread` : "live"} on Bluesky!`,
      }));
    } catch (err) {
      setPublishStatus((p) => ({
        ...p,
        [draft.id]: err instanceof Error ? err.message : "Network error.",
      }));
    } finally {
      setPublishingId(null);
    }
  }

  function handleOpenLinkedInComposer(draft: StudioDraft) {
    void navigator.clipboard.writeText(draft.content);
    setCopiedId(draft.id);
    setTimeout(() => setCopiedId(null), 1800);
    const url = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(draft.content.slice(0, 2800))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function handleOpenXComposer(draft: StudioDraft) {
    void navigator.clipboard.writeText(draft.content);
    setCopiedId(draft.id);
    setTimeout(() => setCopiedId(null), 1800);
    const snippet =
      draft.content.length <= 275
        ? draft.content
        : `${draft.content.slice(0, 272)}…`;
    const url = `https://x.com/intent/post?text=${encodeURIComponent(snippet)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const guide =
    PLATFORM_GUIDES[rhythm.primaryPlatform] ?? PLATFORM_GUIDES.linkedin;
  const currentWeek = getCurrentIsoWeekKey();
  const weekComments =
    rhythm.weeklyLog.weekKey === currentWeek ? rhythm.weeklyLog.comments : 0;
  const weekConnections =
    rhythm.weeklyLog.weekKey === currentWeek ? rhythm.weeklyLog.connections : 0;

  const runwayWeeks =
    rhythm.postsPerWeek > 0
      ? Number((queuedDrafts.length / rhythm.postsPerWeek).toFixed(1))
      : 0;

  function selectPlatform(platform: PlatformId) {
    const g = PLATFORM_GUIDES[platform];
    onChangeRhythm({
      ...rhythm,
      primaryPlatform: platform,
      postsPerWeek: g.recommendedPostsPerWeek,
      commentsPerWeek: g.recommendedCommentsPerWeek,
      connectionsPerWeek: g.recommendedConnectionsPerWeek,
    });
  }

  function incrementWeekly(field: "comments" | "connections") {
    const isSameWeek = rhythm.weeklyLog.weekKey === currentWeek;
    onChangeRhythm({
      ...rhythm,
      weeklyLog: {
        weekKey: currentWeek,
        comments:
          (isSameWeek ? rhythm.weeklyLog.comments : 0) +
          (field === "comments" ? 1 : 0),
        connections:
          (isSameWeek ? rhythm.weeklyLog.connections : 0) +
          (field === "connections" ? 1 : 0),
      },
    });
  }

  function handleDownloadIcs() {
    if (queuedDrafts.length === 0) return;
    const ics = buildReleaseQueueIcs(queuedDrafts, guide.label);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `selfstack-release-queue.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handlePushWebhook(draft: StudioDraft) {
    const hook = rhythm.releaseWebhookUrl?.trim();
    if (!hook || !hook.startsWith("https://")) {
      setWebhookStatus("Add a valid https:// webhook URL below first.");
      return;
    }
    setWebhookStatus("Pushing to webhook…");
    try {
      const res = await fetch(hook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "selfstack.release_queue.push",
          platform: rhythm.primaryPlatform,
          title: draft.title,
          content: draft.content,
          scheduledFor: draft.scheduledFor ?? null,
        }),
      });
      setWebhookStatus(
        res.ok
          ? `Pushed "${draft.title}" cleanly.`
          : `Webhook returned HTTP ${res.status}.`,
      );
    } catch {
      setWebhookStatus(
        "Browser blocked direct webhook (CORS) — use n8n/Zapier CORS headers or export .ics.",
      );
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      {/* Header */}
      <div className="border-b border-border pb-4">
        <span className="text-[10px] uppercase tracking-[0.22em] text-accent">
          Release Queue &amp; Presence Rhythm
        </span>
        <h1 className="font-editorial mt-1.5 text-2xl font-light sm:text-3xl">
          Runway, not streaks.
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          Batch-draft when you have energy, queue finished posts onto your
          outbound shelf, and stay visibly present through low-friction comments
          and real peer connections — zero empty-calendar guilt.
        </p>
      </div>

      {/* Platform Selector + Honest Cadence Guidance */}
      <section className="space-y-4 border border-border bg-surface/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] uppercase tracking-[0.18em] text-accent">
            1 · Primary Platform &amp; Starter Guidance
          </p>
          <span className="text-[10px] text-muted">
            Post shelf life: {guide.shelfLife}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(PLATFORM_GUIDES) as PlatformId[]).map((pid) => {
            const p = PLATFORM_GUIDES[pid];
            const active = rhythm.primaryPlatform === pid;
            return (
              <button
                key={pid}
                type="button"
                onClick={() => selectPlatform(pid)}
                className={`border px-3 py-1.5 text-xs transition-colors ${
                  active
                    ? "border-accent bg-accent text-background"
                    : "border-border bg-background/60 text-muted hover:text-foreground"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs leading-relaxed text-foreground/90">
          {guide.guidance}
        </p>
        <p className="border-l-2 border-accent/60 pl-3 text-[11px] text-muted">
          {guide.commentTip}
        </p>

        {/* Adjustable Weekly Rhythm (3 Actions) */}
        <div className="grid gap-3 pt-2 sm:grid-cols-3 text-xs">
          <div className="border border-border bg-background/70 p-3">
            <span className="text-[10px] uppercase tracking-[0.14em] text-muted">
              Publish / wk
            </span>
            <div className="mt-1.5 flex items-center justify-between">
              <span className="font-editorial text-xl font-light text-foreground">
                {rhythm.postsPerWeek}
              </span>
              <div className="flex gap-1">
                {[1, 2, 3, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() =>
                      onChangeRhythm({ ...rhythm, postsPerWeek: n })
                    }
                    className={`border px-1.5 py-0.5 text-[10px] ${
                      rhythm.postsPerWeek === n
                        ? "border-accent text-accent"
                        : "border-border text-muted"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border border-border bg-background/70 p-3">
            <span className="text-[10px] uppercase tracking-[0.14em] text-muted">
              Comments / wk
            </span>
            <div className="mt-1.5 flex items-center justify-between">
              <span className="font-editorial text-xl font-light text-foreground">
                {weekComments} / {rhythm.commentsPerWeek}
              </span>
              <button
                type="button"
                onClick={() => incrementWeekly("comments")}
                className="inline-flex items-center gap-1 border border-border-strong px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-accent hover:border-accent"
              >
                <MessageSquarePlus className="h-3 w-3" /> +1
              </button>
            </div>
          </div>

          <div className="border border-border bg-background/70 p-3">
            <span className="text-[10px] uppercase tracking-[0.14em] text-muted">
              Connections / wk
            </span>
            <div className="mt-1.5 flex items-center justify-between">
              <span className="font-editorial text-xl font-light text-foreground">
                {weekConnections} / {rhythm.connectionsPerWeek}
              </span>
              <button
                type="button"
                onClick={() => incrementWeekly("connections")}
                className="inline-flex items-center gap-1 border border-border-strong px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-accent hover:border-accent"
              >
                <UserPlus className="h-3 w-3" /> +1
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Outbound Release Shelf */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[11px] uppercase tracking-[0.18em] text-accent">
              2 · Outbound Release Queue ({queuedDrafts.length} queued ·{" "}
              {runwayWeeks} wks runway)
            </h2>
          </div>
          {queuedDrafts.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-foreground hover:border-accent"
            >
              <Calendar className="h-3.5 w-3.5 text-accent" />
              Export Calendar (.ics)
            </button>
          )}
        </div>

        {queuedDrafts.length === 0 ? (
          <div className="border border-border bg-surface/40 p-5 text-xs text-muted">
            Your outbound shelf is clear. Finish a draft in Studio and click{" "}
            <strong className="text-foreground">Queue</strong> to schedule it
            into your {guide.label} rhythm without having to log back in later.
          </div>
        ) : (
          <div className="space-y-3">
            {queuedDrafts.map((d) => (
              <div
                key={d.id}
                className="border border-border bg-surface/70 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenDraft(d.id)}
                    className="text-left font-editorial text-lg font-light text-foreground hover:underline"
                  >
                    {d.title}
                  </button>
                  <input
                    type="date"
                    value={
                      d.scheduledFor
                        ? new Date(d.scheduledFor).toISOString().slice(0, 10)
                        : ""
                    }
                    onChange={(e) =>
                      onUpdateDraft(d.id, {
                        scheduledFor: e.target.value
                          ? new Date(`${e.target.value}T10:00:00Z`).toISOString()
                          : undefined,
                      })
                    }
                    className="border border-border-strong bg-background px-2 py-1 text-[11px] text-foreground focus:border-accent focus:outline-none"
                  />
                </div>

                <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                  {d.content}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(d.content);
                      setCopiedId(d.id);
                      setTimeout(() => setCopiedId(null), 1600);
                    }}
                    className="inline-flex items-center gap-1 border border-border px-2.5 py-1 text-muted hover:text-foreground"
                  >
                    {copiedId === d.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-500" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenLinkedInComposer(d)}
                    className="inline-flex items-center gap-1 border border-border px-2.5 py-1 text-muted hover:border-accent hover:text-accent"
                    title="Copies text and opens LinkedIn composer"
                  >
                    LinkedIn <ExternalLink className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenXComposer(d)}
                    className="inline-flex items-center gap-1 border border-border px-2.5 py-1 text-muted hover:border-accent hover:text-accent"
                    title="Copies text and opens X composer"
                  >
                    X <ExternalLink className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={publishingId === d.id}
                    onClick={() => void handlePublishBluesky(d)}
                    className="inline-flex items-center gap-1 border border-border-strong px-2.5 py-1 text-foreground hover:border-accent hover:text-accent disabled:opacity-50"
                    title="Direct ATProto publish (auto-threads long posts)"
                  >
                    {publishingId === d.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Send className="h-3 w-3 text-accent" />
                    )}
                    Bluesky
                  </button>
                  {rhythm.releaseWebhookUrl && (
                    <button
                      type="button"
                      onClick={() => void handlePushWebhook(d)}
                      className="inline-flex items-center gap-1 border border-border px-2.5 py-1 text-muted hover:border-accent hover:text-accent"
                    >
                      <Send className="h-3 w-3" /> Webhook
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDraft(d.id, { status: "published" })
                    }
                    className="inline-flex items-center gap-1 border border-foreground bg-foreground px-2.5 py-1 text-background hover:bg-transparent hover:text-foreground"
                  >
                    <CheckCircle2 className="h-3 w-3" /> Mark Published
                  </button>
                </div>
                {publishStatus[d.id] && (
                  <p className="text-[11px] text-accent">
                    {publishStatus[d.id]}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Direct Bluesky ATProto Publishing (Local BYOK App Password) */}
        <div className="space-y-2 border-t border-border pt-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-[0.16em] text-muted">
              Direct Bluesky Publishing (ATProto App Password · Local Only)
            </span>
            <button
              type="button"
              onClick={() => setBskyOpen((o) => !o)}
              className="text-[10px] uppercase tracking-[0.14em] text-accent hover:underline"
            >
              {bskyOpen
                ? "Hide"
                : bskyHandle
                  ? `Connected: @${bskyHandle.replace(/^@/, "")}`
                  : "Connect Bluesky"}
            </button>
          </div>
          {bskyOpen && (
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={bskyHandle}
                onChange={(e) => saveBskyCreds(e.target.value, bskyAppPassword)}
                placeholder="handle.bsky.social"
                className="border border-border-strong bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />
              <input
                type="password"
                value={bskyAppPassword}
                onChange={(e) => saveBskyCreds(bskyHandle, e.target.value)}
                placeholder="xxxx-xxxx-xxxx-xxxx (App Password)"
                className="border border-border-strong bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Optional Outbound Webhook (n8n / Zapier / Buffer / Postiz) */}
        <div className="space-y-1.5 border-t border-border pt-3">
          <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
            Optional Release Webhook (n8n / Zapier / Buffer / Bluesky poster)
          </label>
          <input
            type="url"
            value={rhythm.releaseWebhookUrl ?? ""}
            onChange={(e) =>
              onChangeRhythm({ ...rhythm, releaseWebhookUrl: e.target.value })
            }
            placeholder="https://hooks.example.com/selfstack-publish"
            className="w-full border border-border-strong bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
          />
          {webhookStatus && (
            <p className="text-[11px] text-accent">{webhookStatus}</p>
          )}
        </div>
      </section>

      {/* Published & Post-Publish Resonance Check */}
      {publishedDrafts.length > 0 && (
        <section className="space-y-3 border-t border-border pt-6">
          <h2 className="text-[11px] uppercase tracking-[0.18em] text-muted">
            3 · Published &amp; Resonance Check
          </h2>
          {publishedDrafts.map((d) => (
            <div
              key={d.id}
              className="border border-border bg-surface/50 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-editorial text-base font-light text-foreground">
                  {d.title}
                </p>
                {d.publishedUrl && (
                  <a
                    href={d.publishedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] text-accent hover:underline"
                  >
                    Live Post <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={resonanceInputs[d.id] ?? d.resonanceNote ?? ""}
                  onChange={(e) =>
                    setResonanceInputs((prev) => ({
                      ...prev,
                      [d.id]: e.target.value,
                    }))
                  }
                  placeholder="What actually landed? Who replied or DMed you?"
                  className="flex-1 border-b border-border-strong bg-transparent py-1.5 text-xs text-foreground placeholder:text-muted/50 focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const note = (
                      resonanceInputs[d.id] ??
                      d.resonanceNote ??
                      ""
                    ).trim();
                    if (!note) return;
                    onUpdateDraft(d.id, { resonanceNote: note });
                    onLogResonanceToConductor(d, note);
                  }}
                  className="inline-flex items-center gap-1 border border-border-strong px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-accent hover:border-accent"
                >
                  <Sparkles className="h-3 w-3" /> Feed Foundation
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
