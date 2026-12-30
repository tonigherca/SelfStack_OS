"use client";

import { useState } from "react";
import {
  ExternalLink,
  Loader2,
  MessageSquarePlus,
  Radar,
  Trash2,
  UserPlus,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/backend-client";

export interface PeerWatchItem {
  id: string;
  name: string;
  handle: string;
  platform: string;
  url: string;
  note?: string;
}

interface RadarDiscussion {
  platform: string;
  title: string;
  url: string;
  author: string;
  meta: string;
  whyRelevant: string;
  suggestedAngle: string;
}

interface RadarPeer {
  platform: string;
  name: string;
  handle: string;
  url: string;
  bio: string;
  whyConnect: string;
}

interface LinkedInSmartLink {
  topic: string;
  postsPastWeekUrl: string;
  peopleUrl: string;
}

interface EngagementRadarSurfaceProps {
  defaultTopics: string[];
  povStatement: string;
  audience: string;
  watchlist: PeerWatchItem[];
  onLogComment: () => void;
  onLogConnection: () => void;
  onAddWatchlist: (peer: Omit<PeerWatchItem, "id">) => void;
  onRemoveWatchlist: (id: string) => void;
  onRecordUsage: (usage?: {
    modelId: string;
    tier: string;
    operation: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  }) => void;
}

export function EngagementRadarSurface({
  defaultTopics,
  povStatement,
  audience,
  watchlist,
  onLogComment,
  onLogConnection,
  onAddWatchlist,
  onRemoveWatchlist,
  onRecordUsage,
}: EngagementRadarSurfaceProps) {
  const [topicsInput, setTopicsInput] = useState(
    defaultTopics.slice(0, 3).join(", ") || "postgres, developer tools",
  );
  const [tab, setTab] = useState<"replies" | "peers" | "linkedin">("replies");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discussions, setDiscussions] = useState<RadarDiscussion[]>([]);
  const [peers, setPeers] = useState<RadarPeer[]>([]);
  const [gatewayProvider, setGatewayProvider] = useState<string | null>(null);
  const [linkedinLinks, setLinkedinLinks] = useState<LinkedInSmartLink[]>(() =>
    (defaultTopics.length ? defaultTopics.slice(0, 3) : ["postgres", "developer tools"]).map(
      (topic) => ({
        topic,
        postsPastWeekUrl: `https://www.linkedin.com/search/results/content/?datePosted=%22past-week%22&keywords=${encodeURIComponent(topic)}&sortBy=%22date_posted%22`,
        peopleUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(topic)}`,
      }),
    ),
  );
  const [newWatchName, setNewWatchName] = useState("");
  const [newWatchUrl, setNewWatchUrl] = useState("");

  async function handleScan() {
    const topics = topicsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);
    if (topics.length === 0) return;

    setError(null);
    setBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/radar/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          topics,
          povStatement,
          audience,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Radar scan failed.");
        return;
      }
      onRecordUsage(json.usage);
      setDiscussions(json.discussionsToReply ?? []);
      setPeers(json.peersToConnect ?? []);
      setGatewayProvider(json.gatewayProviderUsed ?? null);
      if (Array.isArray(json.linkedinSmartLinks)) {
        setLinkedinLinks(json.linkedinSmartLinks);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="border-b border-border pb-4">
        <span className="text-[10px] uppercase tracking-[0.22em] text-accent">
          Engagement Radar · Zero-Doomscroll Presence
          {gatewayProvider ? ` · LinkedIn live via ${gatewayProvider}` : ""}
        </span>
        <h1 className="font-editorial mt-1.5 text-2xl font-light sm:text-3xl">
          Conversations worth your voice today.
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          Scans live public discussions on Hacker News, Bluesky, and GitHub
          against your Foundation — plus precision LinkedIn Smart Radar links
          and your Peer Watchlist.
        </p>
      </div>

      {/* Topic Controls */}
      <div className="flex flex-wrap items-center gap-2 border border-border bg-surface/60 p-4">
        <input
          type="text"
          value={topicsInput}
          onChange={(e) => setTopicsInput(e.target.value)}
          placeholder="Topics separated by commas (e.g. postgres, developer tools)"
          className="min-w-0 flex-1 border border-border-strong bg-background px-3 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
        />
        <button
          type="button"
          disabled={busy}
          onClick={handleScan}
          className="inline-flex items-center gap-2 border border-foreground bg-foreground px-4 py-2 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground disabled:opacity-50"
        >
          {busy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Scanning…
            </>
          ) : (
            <>
              <Radar className="h-3.5 w-3.5" />
              Scan Live Radar
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="border border-red-500/40 bg-red-950/20 px-4 py-2.5 text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-5 border-b border-border pb-2 text-xs">
        {(
          [
            ["replies", `Posts to Reply (${discussions.length})`],
            ["peers", `Builders to Connect (${peers.length})`],
            ["linkedin", `LinkedIn Radar & Watchlist (${watchlist.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={
              tab === k
                ? "text-foreground underline underline-offset-8"
                : "text-muted hover:text-foreground"
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: LIVE DISCUSSIONS TO REPLY TO */}
      {tab === "replies" && (
        <div className="space-y-3">
          {discussions.length === 0 ? (
            <p className="border border-border bg-surface/40 p-5 text-xs text-muted">
              Click <strong className="text-foreground">Scan Live Radar</strong>{" "}
              above to pull fresh Hacker News and Bluesky discussions scored
              against your Foundation with sharp reply angles.
            </p>
          ) : (
            discussions.map((d, i) => (
              <article
                key={i}
                className="border border-border bg-surface/70 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.14em]">
                  <span className="text-accent">{d.platform}</span>
                  <span className="text-muted">
                    {d.author} · {d.meta}
                  </span>
                </div>
                <h2 className="text-sm font-medium text-foreground leading-snug">
                  {d.title}
                </h2>
                <p className="text-[11px] text-muted">{d.whyRelevant}</p>
                <p className="border-l-2 border-accent pl-3 text-xs text-foreground/90">
                  Angle: {d.suggestedAngle}
                </p>
                <div className="flex items-center justify-end pt-1">
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={onLogComment}
                    className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-foreground hover:border-accent hover:text-accent"
                  >
                    <MessageSquarePlus className="h-3 w-3" />
                    Open &amp; Log +1 Comment
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* TAB 2: LIVE BUILDERS TO CONNECT WITH */}
      {tab === "peers" && (
        <div className="space-y-3">
          {peers.length === 0 ? (
            <p className="border border-border bg-surface/40 p-5 text-xs text-muted">
              Click <strong className="text-foreground">Scan Live Radar</strong>{" "}
              to discover real builders on Bluesky and GitHub working in your
              exact domain.
            </p>
          ) : (
            peers.map((p, i) => (
              <article
                key={i}
                className="border border-border bg-surface/70 p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em]">
                  <span className="text-accent">{p.platform}</span>
                  <span className="text-muted">{p.handle}</span>
                </div>
                <h2 className="text-sm font-medium text-foreground">
                  {p.name}
                </h2>
                {p.bio && <p className="text-xs text-muted">{p.bio}</p>}
                <p className="border-l-2 border-accent pl-3 text-xs text-foreground/90">
                  {p.whyConnect}
                </p>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onAddWatchlist({
                        name: p.name,
                        handle: p.handle,
                        platform: p.platform,
                        url: p.url,
                        note: p.whyConnect,
                      })
                    }
                    className="border border-border px-2.5 py-1.5 text-[10px] uppercase tracking-[0.14em] text-muted hover:text-foreground"
                  >
                    + Watchlist
                  </button>
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={onLogConnection}
                    className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-foreground hover:border-accent hover:text-accent"
                  >
                    <UserPlus className="h-3 w-3" />
                    Open &amp; Log +1 Connection
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* TAB 3: LINKEDIN SMART RADAR & PEER WATCHLIST */}
      {tab === "linkedin" && (
        <div className="space-y-6">
          <div className="space-y-2.5">
            <p className="text-[10px] uppercase tracking-[0.18em] text-accent">
              LinkedIn Smart Radar (Skips Home Feed Doomscrolling)
            </p>
            {linkedinLinks.map((link) => (
              <div
                key={link.topic}
                className="flex flex-wrap items-center justify-between gap-2 border border-border bg-surface/60 px-4 py-3 text-xs"
              >
                <span className="font-medium text-foreground">
                  {link.topic}
                </span>
                <div className="flex items-center gap-3 text-[11px]">
                  <a
                    href={link.postsPastWeekUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={onLogComment}
                    className="inline-flex items-center gap-1 text-accent hover:underline"
                  >
                    Past-Week Posts <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={link.peopleUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={onLogConnection}
                    className="inline-flex items-center gap-1 text-muted hover:text-foreground"
                  >
                    ICP Peers <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3 border-t border-border pt-5">
            <p className="text-[10px] uppercase tracking-[0.18em] text-muted">
              Peer Watchlist (People You Respect &amp; Stay in Dialogue With)
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newWatchName.trim() || !newWatchUrl.trim()) return;
                onAddWatchlist({
                  name: newWatchName.trim(),
                  handle: newWatchName.trim(),
                  platform: newWatchUrl.includes("linkedin")
                    ? "LinkedIn"
                    : newWatchUrl.includes("bsky")
                      ? "Bluesky"
                      : "Web",
                  url: newWatchUrl.trim(),
                });
                setNewWatchName("");
                setNewWatchUrl("");
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="text"
                value={newWatchName}
                onChange={(e) => setNewWatchName(e.target.value)}
                placeholder="Name (e.g. Julia Evans)"
                className="w-40 border border-border-strong bg-background px-2.5 py-1.5 text-xs focus:border-accent focus:outline-none"
              />
              <input
                type="url"
                value={newWatchUrl}
                onChange={(e) => setNewWatchUrl(e.target.value)}
                placeholder="https://linkedin.com/in/... or bsky.app/..."
                className="min-w-0 flex-1 border border-border-strong bg-background px-2.5 py-1.5 text-xs focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                className="border border-border-strong px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] hover:border-accent"
              >
                Add
              </button>
            </form>

            {watchlist.length === 0 ? (
              <p className="text-xs text-muted">
                Add 5–15 builders you genuinely respect to check their latest
                posts in 2 minutes without touching the algorithm.
              </p>
            ) : (
              <div className="space-y-2">
                {watchlist.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-2 border border-border bg-surface/50 px-3.5 py-2.5 text-xs"
                  >
                    <a
                      href={w.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-foreground hover:text-accent"
                    >
                      <span>{w.name}</span>
                      <span className="text-[10px] text-muted">
                        ({w.platform})
                      </span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onRemoveWatchlist(w.id)}
                      className="text-muted hover:text-red-400"
                      aria-label="Remove peer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
