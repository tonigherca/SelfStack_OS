"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Plug,
  Sparkles,
} from "lucide-react";
import type { WorkBucket, WorkSeed } from "@/core/domain/types";
import {
  buildExternalAgentSkill,
  exportWorkBucketDigest,
} from "@/core/export/markdown";
import { getAuthHeaders } from "@/lib/backend-client";

interface WorkStackSurfaceProps {
  bucket: WorkBucket;
  seeds: WorkSeed[];
  displayName: string;
  isDemo: boolean;
  onUpdateSeedStatus: (seedId: string, status: WorkSeed["status"]) => void;
  onGraduateToStory: (seed: WorkSeed) => void;
  onUpdateBucket: (bucketSlug: string, patch: Partial<WorkBucket>) => void;
}

export function WorkStackSurface({
  bucket,
  seeds,
  displayName,
  isDemo,
  onUpdateSeedStatus,
  onGraduateToStory,
  onUpdateBucket,
}: WorkStackSurfaceProps) {
  const [filter, setFilter] = useState<"unread" | "all">("unread");
  const [agentDrawerOpen, setAgentDrawerOpen] = useState(false);
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [copiedSkill, setCopiedSkill] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [livePreviewJson, setLivePreviewJson] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://selfstack.pro";

  const visibleSeeds = seeds.filter((s) =>
    filter === "unread" ? s.status === "unread" : true,
  );
  const unreadCount = seeds.filter((s) => s.status === "unread").length;

  function handleExportDigest() {
    const md = exportWorkBucketDigest(bucket, seeds, displayName);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `workstack-${bucket.slug}-digest.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleGenerateToken() {
    setTokenError(null);
    setTokenBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/handoff/token", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ label: `Agent (${bucket.name})` }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTokenError(
          json.error ||
            "Sign in first to generate a personal Handoff Token (or test the live ?demo=1 feed below).",
        );
        return;
      }
      setGeneratedToken(json.token);
    } catch (err) {
      setTokenError(
        err instanceof Error ? err.message : "Could not generate token.",
      );
    } finally {
      setTokenBusy(false);
    }
  }

  async function handleTestPullApi() {
    setPreviewBusy(true);
    try {
      const url = generatedToken
        ? `/api/handoff/work?bucket=${encodeURIComponent(bucket.slug)}&status=unread`
        : `/api/handoff/work?demo=1&bucket=${encodeURIComponent(bucket.slug)}&status=unread`;
      const res = await fetch(url, {
        headers: generatedToken
          ? { Authorization: `Bearer ${generatedToken}` }
          : undefined,
      });
      const json = await res.json();
      setLivePreviewJson(JSON.stringify(json, null, 2));
    } finally {
      setPreviewBusy(false);
    }
  }

  const skillText = buildExternalAgentSkill(
    origin,
    bucket.slug,
    generatedToken ?? "YOUR_SELFSTACK_HANDOFF_TOKEN",
  );
  const curlSnippet = generatedToken
    ? `curl -s "${origin}/api/handoff/work?bucket=${bucket.slug}&status=unread" -H "Authorization: Bearer ${generatedToken}"`
    : `curl -s "${origin}/api/handoff/work?demo=1&bucket=${bucket.slug}&status=unread"`;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Header */}
      <div className="space-y-3 border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] uppercase tracking-[0.2em] text-accent">
            WorkStack Bucket · {unreadCount} unread
          </span>
          <div className="flex items-center gap-2 text-[10px]">
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={
                filter === "unread"
                  ? "text-foreground underline underline-offset-4"
                  : "text-muted hover:text-foreground"
              }
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={
                filter === "all"
                  ? "text-foreground underline underline-offset-4"
                  : "text-muted hover:text-foreground"
              }
            >
              All ({seeds.length})
            </button>
          </div>
        </div>

        <h1 className="font-editorial text-2xl font-light sm:text-3xl">
          {bucket.name}
        </h1>

        <input
          type="text"
          value={bucket.intent}
          onChange={(e) =>
            onUpdateBucket(bucket.slug, { intent: e.target.value })
          }
          placeholder="1-line intent: what skill, workflow, or offering is this bucket evolving?"
          className="w-full bg-transparent text-xs text-muted focus:text-foreground focus:outline-none"
        />

        {/* Primary Action Row — Zero-Jargon Default + Progressive Agent Handoff */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            onClick={handleExportDigest}
            className="inline-flex items-center gap-1.5 border border-foreground bg-foreground px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] text-background hover:bg-transparent hover:text-foreground"
          >
            <Download className="h-3.5 w-3.5" />
            Export Agent Brief (.md)
          </button>

          <button
            type="button"
            onClick={() => setAgentDrawerOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 border px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] transition-colors ${
              agentDrawerOpen
                ? "border-accent bg-accent/15 text-accent"
                : "border-border-strong text-foreground hover:border-accent"
            }`}
          >
            <Plug className="h-3.5 w-3.5" />
            Connect External Agent
          </button>
        </div>
      </div>

      {/* Progressive Disclosure: External Agent Handoff Panel */}
      {agentDrawerOpen && (
        <div className="space-y-4 border border-accent/40 bg-surface p-5">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-accent">
              Downstream Agent Handoff Protocol
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Let your off-SelfStack agent (Antigravity, Claude Code, Cursor, or
              cron) pull unread seeds from this bucket, brief you inside your
              own workspace, and mark them acknowledged — without sharing your
              private files with SelfStack.
            </p>
          </div>

          {/* Step 1: Handoff Token */}
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] uppercase tracking-[0.16em] text-foreground">
                1 · Personal Handoff Token
              </span>
              <button
                type="button"
                disabled={tokenBusy}
                onClick={handleGenerateToken}
                className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] hover:border-accent disabled:opacity-50"
              >
                {tokenBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <KeyRound className="h-3 w-3 text-accent" />
                )}
                {generatedToken ? "Rotate Token" : "Generate Token"}
              </button>
            </div>
            {generatedToken && (
              <p className="break-all border border-accent/50 bg-background px-3 py-2 text-[11px] text-accent">
                {generatedToken}
              </p>
            )}
            {tokenError && (
              <p className="text-[11px] text-muted">{tokenError}</p>
            )}
            {isDemo && !generatedToken && (
              <p className="text-[11px] text-muted">
                Sample Mode active — you can test the live Pull API immediately
                with <code className="text-foreground">?demo=1</code> below.
              </p>
            )}
          </div>

          {/* Step 2: Copyable Agent Skill */}
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.16em] text-foreground">
                2 · Copyable Agent Skill (SKILL.md)
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(skillText);
                  setCopiedSkill(true);
                  setTimeout(() => setCopiedSkill(false), 1800);
                }}
                className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] text-accent hover:underline"
              >
                {copiedSkill ? (
                  <>
                    <Check className="h-3 w-3" /> Copied Skill
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy Skill
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-36 overflow-auto border border-border bg-background p-3 text-[10px] leading-relaxed text-muted">
              {skillText}
            </pre>
          </div>

          {/* Step 3: Live Pull API Test + Optional Webhook */}
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] uppercase tracking-[0.16em] text-foreground">
                3 · Live Pull Endpoint
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(curlSnippet);
                    setCopiedCurl(true);
                    setTimeout(() => setCopiedCurl(false), 1800);
                  }}
                  className="text-[10px] text-muted hover:text-foreground"
                >
                  {copiedCurl ? "Copied curl" : "Copy curl"}
                </button>
                <button
                  type="button"
                  disabled={previewBusy}
                  onClick={handleTestPullApi}
                  className="inline-flex items-center gap-1 border border-border-strong px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-accent hover:border-accent"
                >
                  {previewBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  Test Live Pull
                </button>
              </div>
            </div>
            {livePreviewJson && (
              <pre className="max-h-40 overflow-auto border border-border bg-background p-3 text-[10px] leading-relaxed text-emerald-300/90">
                {livePreviewJson}
              </pre>
            )}
          </div>

          {/* Optional Push Webhook */}
          <div className="space-y-1.5 border-t border-border pt-3">
            <label className="block text-[10px] uppercase tracking-[0.16em] text-muted">
              Optional HTTPS Push Webhook (n8n / Zapier / local tunnel)
            </label>
            <input
              type="url"
              value={bucket.webhookUrl ?? ""}
              onChange={(e) =>
                onUpdateBucket(bucket.slug, { webhookUrl: e.target.value })
              }
              placeholder="https://hooks.example.com/selfstack-work"
              className="w-full border border-border-strong bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Work Seeds List */}
      {visibleSeeds.length === 0 ? (
        <div className="border border-border bg-surface/40 p-6 text-xs text-muted">
          No {filter === "unread" ? "unread " : ""}seeds in this bucket yet.
          Drop a bookmark or note from the Seedfeed on the left.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleSeeds.map((seed) => (
            <article
              key={seed.id}
              className="border border-border bg-surface/70 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-sm font-medium text-foreground leading-snug">
                  {seed.title}
                </h2>
                <span className="shrink-0 text-[10px] uppercase tracking-[0.14em] text-muted">
                  {seed.status}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-foreground/90">
                {seed.takeaway}
              </p>

              {seed.whyItMatters && (
                <p className="border-l border-accent/60 pl-3 text-[11px] text-muted">
                  {seed.whyItMatters}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-[11px]">
                {seed.sourceUrl ? (
                  <a
                    href={seed.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-muted hover:text-foreground"
                  >
                    Source <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="text-muted/60">Manual seed</span>
                )}

                <div className="flex items-center gap-3">
                  {seed.status === "unread" && (
                    <button
                      type="button"
                      onClick={() => onUpdateSeedStatus(seed.id, "briefed")}
                      className="inline-flex items-center gap-1 text-muted hover:text-foreground"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Mark briefed
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onGraduateToStory(seed)}
                    className="inline-flex items-center gap-1 text-accent hover:underline"
                    title="Promote this Work insight back into your public StoryStack"
                  >
                    Graduate to StoryStack
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
