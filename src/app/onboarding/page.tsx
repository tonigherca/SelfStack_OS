"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Paperclip,
  Sparkles,
  X,
} from "lucide-react";
import {
  CHARACTER_TRIGGERS,
  VALUE_COHORTS,
  WIZARD_OBJECTIVES,
} from "@/core/values/values-bank";
import type {
  BrandSkeleton,
  ObservedIdentity,
  RichnessLevel,
} from "@/core/domain/types";
import { BrandSkeletonPanel } from "@/components/onboarding/BrandSkeletonPanel";
import { ThemeToggle } from "@/components/ThemeToggle";
import { FounderIdentityCard } from "@/components/visuals/FounderIdentityCard";
import { getAuthHeaders } from "@/lib/backend-client";
import {
  createDemoWorkspace,
  createEmptyWorkspace,
  deriveSignalsFromProfile,
  loadLocalWorkspace,
  logUsageToCloud,
  saveLocalWorkspace,
  syncWorkspaceToCloud,
  type UsageEntry,
  type WorkspaceState,
} from "@/lib/workspace-store";

type BeatId =
  | "trace"
  | "mirror"
  | "direction"
  | "audience"
  | "character"
  | "rejected"
  | "values"
  | "contrarian"
  | "reference"
  | "proof"
  | "reveal"
  | "visual";

const BEATS: Array<{ id: BeatId; label: string; skeletonLayer: number }> = [
  { id: "trace", label: "One trace", skeletonLayer: 0 },
  { id: "mirror", label: "First mirror", skeletonLayer: 0 },
  { id: "direction", label: "Direction", skeletonLayer: 1 },
  { id: "audience", label: "Audience", skeletonLayer: 1 },
  { id: "character", label: "Character", skeletonLayer: 2 },
  { id: "rejected", label: "Polarity", skeletonLayer: 2 },
  { id: "values", label: "Values", skeletonLayer: 2 },
  { id: "contrarian", label: "Edge", skeletonLayer: 2 },
  { id: "reference", label: "Context", skeletonLayer: 3 },
  { id: "proof", label: "Proof", skeletonLayer: 4 },
  { id: "reveal", label: "Voice Draft", skeletonLayer: 5 },
  { id: "visual", label: "Visual Identity", skeletonLayer: 5 },
];

type MirrorVerdict = "yes" | "partly" | "no" | null;

function computeRichness(filled: number, total: number): RichnessLevel {
  if (filled <= 0) return "empty";
  const ratio = filled / total;
  if (ratio < 0.4) return "faint";
  if (ratio < 0.8) return "emerging";
  return "anchored";
}

export default function OnboardingPage() {
  const router = useRouter();
  const [beatIndex, setBeatIndex] = useState(0);
  const [skeletonOpen, setSkeletonOpen] = useState(false);

  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    createEmptyWorkspace(),
  );
  const [hydrated, setHydrated] = useState(false);

  // Beat 0 & 1 — Smart single trace + anti-horoscope mirror
  const [singleInput, setSingleInput] = useState("");
  const [firstImpression, setFirstImpression] = useState<{
    reflection: string;
    anchors: string[];
  } | null>(null);
  const [mirrorVerdict, setMirrorVerdict] = useState<MirrorVerdict>(null);
  const [mirrorCorrection, setMirrorCorrection] = useState("");
  const [extraProfileInput, setExtraProfileInput] = useState("");

  // Shaping micro-state
  const [triggerAnswer, setTriggerAnswer] = useState("");
  const [characterAnswer, setCharacterAnswer] = useState("");
  const [selectedValueLabels, setSelectedValueLabels] = useState<string[]>([]);
  const [valueDefinitionOptions, setValueDefinitionOptions] = useState<
    Record<string, string[]>
  >({});
  const [contrarianProvocations, setContrarianProvocations] = useState<
    string[]
  >([]);
  const [strengthInput, setStrengthInput] = useState("");
  const [bioAlternatives, setBioAlternatives] = useState<{
    coreSkill: string[];
    differentiator: string[];
    impact: string[];
  }>({ coreSkill: [], differentiator: [], impact: [] });

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentBeat = BEATS[beatIndex];

  useEffect(() => {
    const saved = loadLocalWorkspace();
    if (saved) {
      setWorkspace(saved);
      setSelectedValueLabels(saved.skeleton.identity.values.map((v) => v.label));
      if (saved.githubUsername) {
        setSingleInput(saved.githubUsername);
      } else if (saved.websiteUrl) {
        setSingleInput(saved.websiteUrl);
      }
      if (saved.observedIdentity) {
        setFirstImpression({
          reflection:
            saved.observedIdentity.observed_identity.behavioral_positioning.text,
          anchors:
            saved.observedIdentity.observed_identity.behavioral_positioning
              .evidence ?? [],
        });
      }
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) {
      saveLocalWorkspace(workspace);
    }
  }, [workspace, hydrated]);

  const totalCostUsd = useMemo(
    () => workspace.usageLogs.reduce((acc, u) => acc + u.estimatedCostUsd, 0),
    [workspace.usageLogs],
  );
  const lastModelUsed = workspace.usageLogs[0]?.modelId;

  function goToBeat(id: BeatId) {
    const idx = BEATS.findIndex((b) => b.id === id);
    if (idx !== -1) {
      setError(null);
      setBeatIndex(idx);
    }
  }

  function nextBeat() {
    if (beatIndex < BEATS.length - 1) {
      const next = BEATS[beatIndex + 1];
      setError(null);
      setBeatIndex(beatIndex + 1);
      if (
        next.id === "reveal" &&
        !workspace.skeleton.voiceDraft.positioningDraft
      ) {
        void handleGenerateVoiceDraft();
      }
    }
  }

  function prevBeat() {
    if (beatIndex > 0) {
      setError(null);
      setBeatIndex(beatIndex - 1);
    }
  }

  function recordUsage(usage?: {
    modelId: string;
    tier: string;
    operation: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  }) {
    if (!usage) return;
    const entry: UsageEntry = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...usage,
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      usageLogs: [entry, ...prev.usageLogs].slice(0, 60),
    }));
    void logUsageToCloud(entry);
  }

  function updateSkeleton(updater: (sk: BrandSkeleton) => BrandSkeleton) {
    setWorkspace((prev) => {
      const nextSk = updater(prev.skeleton);

      const dirScore =
        (nextSk.direction.objectives.length > 0 ? 1 : 0) +
        (nextSk.direction.twelveMonthSuccess.trim().length > 10 ? 1 : 0) +
        (nextSk.direction.audiences.some((a) => a.painPoint.trim().length > 5)
          ? 1
          : 0);
      nextSk.direction.richness = computeRichness(dirScore, 3);

      const idScore =
        (nextSk.identity.characterSentence.trim().length > 10 ? 1 : 0) +
        (nextSk.identity.rejectedIdentity.trim().length > 10 ? 1 : 0) +
        (nextSk.identity.values.length >= 3 ? 1 : 0) +
        (nextSk.identity.contrarianBelief.trim().length > 10 ? 1 : 0);
      nextSk.identity.richness = computeRichness(idScore, 4);

      const refScore =
        (nextSk.reference.admiredVoices.some((v) => v.name.trim().length > 1)
          ? 1
          : 0) +
        (nextSk.reference.culturalSignals.earlyObsession.trim().length > 5
          ? 1
          : 0) +
        (nextSk.reference.culturalSignals.originWorld.trim().length > 5 ? 1 : 0);
      nextSk.reference.richness = computeRichness(refScore, 3);

      const proofScore =
        (nextSk.proof.strengths.length > 0 ? 1 : 0) +
        (nextSk.proof.moments.some((m) => m.situation.trim().length > 5)
          ? 1
          : 0) +
        (nextSk.proof.capabilitySignature.trim().length > 10 ? 1 : 0);
      nextSk.proof.richness = computeRichness(proofScore, 3);

      const voiceScore =
        (nextSk.voiceDraft.positioningDraft.trim().length > 15 ? 1 : 0) +
        (nextSk.voiceDraft.povStatement.trim().length > 10 ? 1 : 0) +
        (nextSk.voiceDraft.bioBackbone.coreSkill.trim().length > 1 ? 1 : 0);
      nextSk.voiceDraft.richness = computeRichness(voiceScore, 3);

      return { ...prev, skeleton: nextSk };
    });
  }

  async function handleReadSingleTrace(inputOverride?: string) {
    const raw = (inputOverride ?? singleInput).trim();
    if (!raw) {
      setError(
        "Share a GitHub handle, a link to your site or an article, or a short paragraph you wrote.",
      );
      return;
    }
    setError(null);
    setBusyAction("extract");
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          singleInput: raw,
          engine: workspace.preferredEngine,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not read that trace.");
        return;
      }

      const obs: ObservedIdentity = json.observedIdentity;
      recordUsage(json.usage);

      setFirstImpression(
        json.firstImpression ?? {
          reflection: obs.observed_identity.behavioral_positioning.text,
          anchors: obs.observed_identity.behavioral_positioning.evidence ?? [],
        },
      );
      setMirrorVerdict(null);
      setMirrorCorrection("");

      setWorkspace((prev) => {
        const nextSk = { ...prev.skeleton };
        if (
          !nextSk.direction.audiences[0]?.role &&
          obs.observed_identity.audience?.primary
        ) {
          nextSk.direction.audiences = [
            {
              domain: obs.observed_identity.expertise_map.core[0] ?? "",
              role: obs.observed_identity.audience.primary,
              painPoint: "",
            },
          ];
        }
        return {
          ...prev,
          mode: "live",
          displayName:
            prev.displayName || json.githubStats?.name || raw.slice(0, 40),
          githubUsername:
            json.detectedType === "github"
              ? raw.replace(/^@/, "")
              : prev.githubUsername,
          websiteUrl:
            json.detectedType === "url" ? raw : prev.websiteUrl,
          pastedWriting:
            json.detectedType === "writing" ? raw : prev.pastedWriting,
          observedIdentity: obs,
          skeleton: nextSk,
          signals: deriveSignalsFromProfile(obs, nextSk),
        };
      });

      goToBeat("mirror");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setBusyAction(null);
    }
  }

  function handleLoadSampleFounder() {
    const demo = createDemoWorkspace();
    setWorkspace(demo);
    setSelectedValueLabels(demo.skeleton.identity.values.map((v) => v.label));
    setFirstImpression({
      reflection:
        "You build tools that strip away comfortable abstractions so engineers can see what the machine is actually doing. Your GitHub repos and post-mortems carry deep authority, yet you've kept your own founder story almost entirely invisible behind the terminal.",
      anchors: [
        "14 repos around pg_stat_activity & lock-tree diagnostics ('No daemon. No account. One binary.')",
        "4,200 stars across repos, yet zero positioning statement explaining why the product exists",
      ],
    });
    setMirrorVerdict(null);
    saveLocalWorkspace(demo);
    goToBeat("mirror");
  }

  async function callReflect(
    action: string,
    payload: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null> {
    setError(null);
    setBusyAction(action);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/wizard/reflect", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          action,
          payload,
          engine: workspace.preferredEngine,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Reflection failed.");
        return null;
      }
      recordUsage(json.usage);
      return json.data as Record<string, unknown>;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
      return null;
    } finally {
      setBusyAction(null);
    }
  }

  async function handleGenerateVoiceDraft() {
    const data = await callReflect("voice_draft", {
      displayName: workspace.displayName || "This founder",
      observedIdentity: workspace.observedIdentity?.observed_identity ?? null,
      skeleton: workspace.skeleton,
      mirrorCorrection: mirrorCorrection || undefined,
    });
    if (!data) return;
    const bb = (data.bioBackbone ?? {}) as {
      coreSkill?: string;
      differentiator?: string;
      impact?: string;
      alternatives?: {
        coreSkill?: string[];
        differentiator?: string[];
        impact?: string[];
      };
    };
    setBioAlternatives({
      coreSkill: bb.alternatives?.coreSkill ?? [],
      differentiator: bb.alternatives?.differentiator ?? [],
      impact: bb.alternatives?.impact ?? [],
    });
    updateSkeleton((sk) => ({
      ...sk,
      voiceDraft: {
        ...sk.voiceDraft,
        capabilitySignature: String(
          data.capabilitySignature ?? sk.proof.capabilitySignature ?? "",
        ),
        positioningDraft: String(data.positioningDraft ?? ""),
        povStatement: String(data.povStatement ?? ""),
        bioBackbone: {
          coreSkill: bb.coreSkill ?? "",
          differentiator: bb.differentiator ?? "",
          impact: bb.impact ?? "",
        },
      },
    }));
  }

  async function handleFinishAndEnterStudio() {
    setBusyAction("enter_studio");
    try {
      const signals = deriveSignalsFromProfile(
        workspace.observedIdentity,
        workspace.skeleton,
      );
      let drafts = [...workspace.drafts];

      if (!drafts.some((d) => d.kind === "signature_pov")) {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/drafts/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({
            kind: "signature_pov",
            foundationContext: {
              displayName: workspace.displayName,
              observedIdentity:
                workspace.observedIdentity?.observed_identity ?? null,
              skeleton: workspace.skeleton,
            },
            engine: workspace.preferredEngine,
          }),
        });
        if (res.ok) {
          const json = await res.json();
          recordUsage(json.usage);
          drafts = [
            {
              id: `draft-pov-${Date.now()}`,
              title: json.artifact?.title || "Signature POV Post",
              kind: "signature_pov",
              content: json.artifact?.content || "",
              status: "in_progress",
              updatedAt: new Date().toISOString(),
            },
            ...drafts,
          ];
        }
      }

      const finalState: WorkspaceState = {
        ...workspace,
        signals: signals.length ? signals : workspace.signals,
        drafts,
        onboardingCompleted: true,
      };
      setWorkspace(finalState);
      saveLocalWorkspace(finalState);
      await syncWorkspaceToCloud(finalState);
      router.push("/studio");
    } finally {
      setBusyAction(null);
    }
  }

  function toggleObjective(obj: string) {
    updateSkeleton((sk) => {
      const exists = sk.direction.objectives.includes(obj);
      const next = exists
        ? sk.direction.objectives.filter((o) => o !== obj)
        : sk.direction.objectives.length < 3
          ? [...sk.direction.objectives, obj]
          : sk.direction.objectives;
      return { ...sk, direction: { ...sk.direction, objectives: next } };
    });
  }

  function toggleValue(label: string) {
    setSelectedValueLabels((prev) => {
      if (prev.includes(label)) {
        const next = prev.filter((v) => v !== label);
        updateSkeleton((sk) => ({
          ...sk,
          identity: {
            ...sk.identity,
            values: sk.identity.values.filter((v) => v.label !== label),
          },
        }));
        return next;
      }
      if (prev.length >= 5) return prev;
      return [...prev, label];
    });
  }

  const skeletonLayersLit = [
    workspace.skeleton.direction.richness,
    workspace.skeleton.identity.richness,
    workspace.skeleton.reference.richness,
    workspace.skeleton.proof.richness,
    workspace.skeleton.voiceDraft.richness,
  ];

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-background text-foreground selection:bg-accent/25">
      {/* Whisper-quiet Top Edge Bar (fades back until approached) */}
      <header className="group flex items-center justify-between px-6 py-5 opacity-30 transition-opacity duration-300 hover:opacity-100 focus-within:opacity-100 sm:px-10">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
          <span className="text-[11px] uppercase tracking-[0.22em]">
            SelfStack
          </span>
        </Link>

        <div className="flex items-center gap-4 text-[11px] text-muted">
          <span className="hidden sm:inline tracking-[0.14em]">
            {String(beatIndex + 1).padStart(2, "0")} /{" "}
            {String(BEATS.length).padStart(2, "0")} · {currentBeat.label}
          </span>
          <ThemeToggle compact />
          <button
            type="button"
            onClick={() => setSkeletonOpen(true)}
            className="text-muted hover:text-foreground"
          >
            Skeleton
          </button>
          <Link href="/studio?demo=1" className="text-muted hover:text-foreground">
            Studio →
          </Link>
        </div>
      </header>

      {/* Whisper-quiet Right Edge Skeleton Handle */}
      <button
        type="button"
        onClick={() => setSkeletonOpen(true)}
        aria-label="Open Living Brand Skeleton"
        title="View Living Brand Skeleton"
        className="fixed right-0 top-1/2 z-20 -translate-y-1/2 flex flex-col items-center gap-1.5 border-y border-l border-border bg-surface/70 px-2 py-4 opacity-30 backdrop-blur transition-opacity duration-300 hover:opacity-100"
      >
        {skeletonLayersLit.map((r, i) => (
          <span
            key={i}
            className={`block h-1.5 w-1.5 rounded-full transition-colors ${
              r === "anchored"
                ? "bg-accent"
                : r === "emerging"
                  ? "bg-accent/60"
                  : r === "faint"
                    ? "bg-muted"
                    : "bg-border-strong"
            }`}
          />
        ))}
      </button>

      {/* Slide-over Living Brand Skeleton Drawer (only visible when requested) */}
      {skeletonOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-background/70 backdrop-blur-xs">
          <div className="relative h-full w-full max-w-md overflow-y-auto border-l border-border bg-background shadow-2xl">
            <button
              type="button"
              onClick={() => setSkeletonOpen(false)}
              className="absolute right-4 top-4 z-10 p-2 text-muted hover:text-foreground"
              aria-label="Close skeleton"
            >
              <X className="h-4 w-4" />
            </button>
            <BrandSkeletonPanel
              activeStep={currentBeat.skeletonLayer}
              observedIdentity={workspace.observedIdentity}
              skeleton={workspace.skeleton}
              totalCostUsd={totalCostUsd}
              lastModelUsed={lastModelUsed}
            />
          </div>
        </div>
      )}

      {/* CENTER CHAIR — One Focused Beat at a Time */}
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 py-10 sm:px-8">
        {error && (
          <div className="mb-8 border-l-2 border-red-400/70 bg-red-950/20 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}

        {/* BEAT 0: ONE TRACE (LEAST-FRICTION ENTRY) */}
        {currentBeat.id === "trace" && (
          <section className="space-y-10">
            <div className="space-y-4">
              <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                Before we begin
              </p>
              <h1 className="font-editorial text-3xl font-light leading-[1.18] text-foreground sm:text-5xl">
                Hand me one trace of your work.
              </h1>
              <p className="text-xs leading-relaxed text-muted sm:text-sm">
                A GitHub, Bluesky, Reddit, or Hacker News profile, your personal
                site, or a couple of posts you&apos;ve written on X / LinkedIn.
                Just one trace — and I&apos;ll tell you what I see underneath it.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleReadSingleTrace();
              }}
              className="space-y-5"
            >
              <textarea
                rows={3}
                value={singleInput}
                onChange={(e) => setSingleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !singleInput.includes("\n") &&
                    singleInput.trim().length > 0 &&
                    singleInput.trim().length < 120
                  ) {
                    e.preventDefault();
                    void handleReadSingleTrace();
                  }
                }}
                placeholder="e.g. dhh · @jay.bsky.social · u/username · hn:pg · https://yoursite.dev · or paste X/LinkedIn posts"
                className="w-full resize-none border-b border-border-strong bg-transparent py-3 text-sm leading-relaxed text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <button
                  type="submit"
                  disabled={busyAction === "extract"}
                  className="inline-flex items-center gap-2.5 border border-foreground bg-foreground px-6 py-3 text-xs uppercase tracking-[0.18em] text-background transition-colors hover:bg-transparent hover:text-foreground disabled:opacity-50"
                >
                  {busyAction === "extract" ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Reading quietly…
                    </>
                  ) : (
                    <>
                      Read this
                      <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>

                <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted">
                  <label className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground">
                    <Paperclip className="h-3 w-3 text-accent" />
                    <span>Attach .md</span>
                    <input
                      type="file"
                      accept=".md,.txt,.markdown"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          setSingleInput(String(reader.result ?? "").slice(0, 7500));
                        };
                        reader.readAsText(file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleLoadSampleFounder}
                    className="hover:text-foreground underline-offset-4 hover:underline"
                  >
                    Try a sample founder
                  </button>
                  <button
                    type="button"
                    onClick={() => goToBeat("direction")}
                    className="hover:text-foreground"
                  >
                    Start blank →
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        {/* BEAT 1: THE MIRROR ("DOES THIS FEEL TRUE?") */}
        {currentBeat.id === "mirror" && firstImpression && (
          <section className="space-y-10">
            <div className="space-y-6">
              <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                From just that single trace
              </p>

              <blockquote className="font-editorial text-2xl font-light leading-[1.35] text-foreground sm:text-3xl">
                “{firstImpression.reflection}”
              </blockquote>

              {firstImpression.anchors.length > 0 && (
                <div className="space-y-1.5 border-l border-border-strong pl-4 text-[11px] leading-relaxed text-muted">
                  <p className="uppercase tracking-[0.18em] text-[9px] text-muted/80">
                    Grounded in what you actually put out
                  </p>
                  {firstImpression.anchors.slice(0, 2).map((a, i) => (
                    <p key={i}>— {a}</p>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4 border-t border-border pt-8">
              <p className="text-sm text-foreground">Does this feel true?</p>

              <div className="grid gap-2.5 sm:grid-cols-3">
                {(
                  [
                    ["yes", "Yes — close"],
                    ["partly", "Partly — missing pieces"],
                    ["no", "No — you misread me"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMirrorVerdict(val)}
                    className={`border px-4 py-3 text-left text-xs transition-colors ${
                      mirrorVerdict === val
                        ? "border-accent bg-accent/10 text-foreground"
                        : "border-border bg-surface/40 text-muted hover:border-border-strong hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {mirrorVerdict && (
                <div className="space-y-5 pt-3">
                  <p className="text-xs leading-relaxed text-muted">
                    {mirrorVerdict === "yes" &&
                      "Good. That means the signal is already there — it just hasn't been given a deliberate voice yet."}
                    {mirrorVerdict === "partly" &&
                      "That's normal from a single trace. Tell me in one line what the surface missed, and we'll go deeper."}
                    {mirrorVerdict === "no" &&
                      "Fair — public traces often flatten who we really are. Tell me what I got wrong, and we'll build from your actual stance."}
                  </p>

                  {mirrorVerdict !== "yes" && (
                    <input
                      type="text"
                      value={mirrorCorrection}
                      onChange={(e) => setMirrorCorrection(e.target.value)}
                      placeholder="Optional: what did the surface miss?"
                      className="w-full border-b border-border-strong bg-transparent py-2.5 text-xs text-foreground placeholder:text-muted/50 focus:border-accent focus:outline-none"
                    />
                  )}

                  {/* Optional second trace / profile enrichment */}
                  <div className="space-y-2 pt-2">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-muted">
                      Optional — add another profile or site to deepen extraction
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={extraProfileInput}
                        onChange={(e) => setExtraProfileInput(e.target.value)}
                        placeholder="Another link, blog, or GitHub handle"
                        className="flex-1 border-b border-border bg-transparent py-2 text-xs text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
                      />
                      {extraProfileInput.trim() && (
                        <button
                          type="button"
                          disabled={busyAction === "extract"}
                          onClick={() => {
                            const val = extraProfileInput;
                            setExtraProfileInput("");
                            void handleReadSingleTrace(val);
                          }}
                          className="text-[11px] uppercase tracking-[0.14em] text-accent hover:underline"
                        >
                          Read too
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={nextBeat}
                      className="inline-flex items-center gap-2.5 border border-foreground bg-foreground px-6 py-3 text-xs uppercase tracking-[0.18em] text-background transition-colors hover:bg-transparent hover:text-foreground"
                    >
                      Go deeper
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* BEAT 2: DIRECTION */}
        {currentBeat.id === "direction" && (
          <section className="space-y-8">
            <div className="space-y-3">
              <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                Direction
              </p>
              <h1 className="font-editorial text-3xl font-light leading-tight sm:text-4xl">
                Why does being visible matter to you right now?
              </h1>
              <p className="text-xs text-muted">
                Choose up to three. We&apos;ll anchor everything else to this.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {WIZARD_OBJECTIVES.map((obj) => {
                const active =
                  workspace.skeleton.direction.objectives.includes(obj);
                return (
                  <button
                    key={obj}
                    type="button"
                    onClick={() => toggleObjective(obj)}
                    className={`flex items-center justify-between border px-3.5 py-3 text-left text-xs transition-colors ${
                      active
                        ? "border-accent bg-accent/10 text-foreground"
                        : "border-border bg-surface/30 text-muted hover:border-border-strong hover:text-foreground"
                    }`}
                  >
                    <span>{obj}</span>
                    {active && <Check className="h-3.5 w-3.5 text-accent" />}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-2">
              <label className="block text-xs text-foreground">
                If this works, what is visibly different 12 months from now?
              </label>
              <input
                type="text"
                value={workspace.skeleton.direction.twelveMonthSuccess}
                onChange={(e) =>
                  updateSkeleton((sk) => ({
                    ...sk,
                    direction: {
                      ...sk.direction,
                      twelveMonthSuccess: e.target.value,
                    },
                  }))
                }
                placeholder="One honest sentence."
                className="w-full border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />
            </div>
          </section>
        )}

        {/* BEAT 3: AUDIENCE */}
        {currentBeat.id === "audience" && (
          <section className="space-y-8">
            <div className="space-y-3">
              <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                Who you&apos;re speaking to
              </p>
              <h1 className="font-editorial text-3xl font-light leading-tight sm:text-4xl">
                Picture one person who needs to hear your real point of view.
              </h1>
            </div>

            <div className="space-y-5">
              <div>
                <label className="text-[10px] uppercase tracking-[0.18em] text-muted">
                  The world they live in
                </label>
                <input
                  type="text"
                  value={workspace.skeleton.direction.audiences[0]?.domain ?? ""}
                  onChange={(e) =>
                    updateSkeleton((sk) => ({
                      ...sk,
                      direction: {
                        ...sk.direction,
                        audiences: [
                          {
                            ...(sk.direction.audiences[0] ?? {
                              domain: "",
                              role: "",
                              painPoint: "",
                            }),
                            domain: e.target.value,
                          },
                        ],
                      },
                    }))
                  }
                  placeholder="e.g. Early-stage B2B dev tools, fintech backends"
                  className="mt-1.5 w-full border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase tracking-[0.18em] text-muted">
                  Who they are
                </label>
                <input
                  type="text"
                  value={workspace.skeleton.direction.audiences[0]?.role ?? ""}
                  onChange={(e) =>
                    updateSkeleton((sk) => ({
                      ...sk,
                      direction: {
                        ...sk.direction,
                        audiences: [
                          {
                            ...(sk.direction.audiences[0] ?? {
                              domain: "",
                              role: "",
                              painPoint: "",
                            }),
                            role: e.target.value,
                          },
                        ],
                      },
                    }))
                  }
                  placeholder="e.g. Solo technical founders & staff engineers"
                  className="mt-1.5 w-full border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase tracking-[0.18em] text-accent">
                  What they are genuinely stuck on
                </label>
                <input
                  type="text"
                  value={
                    workspace.skeleton.direction.audiences[0]?.painPoint ?? ""
                  }
                  onChange={(e) =>
                    updateSkeleton((sk) => ({
                      ...sk,
                      direction: {
                        ...sk.direction,
                        audiences: [
                          {
                            ...(sk.direction.audiences[0] ?? {
                              domain: "",
                              role: "",
                              painPoint: "",
                            }),
                            painPoint: e.target.value,
                          },
                        ],
                      },
                    }))
                  }
                  placeholder="The actual friction — not a buzzword"
                  className="mt-1.5 w-full border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          </section>
        )}

        {/* BEAT 4: CHARACTER MIRROR */}
        {currentBeat.id === "character" && (
          <section className="space-y-8">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                  Identity · Character
                </p>
                <div className="flex gap-1.5 text-[10px]">
                  {(["function", "presence", "crisis"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        updateSkeleton((sk) => ({
                          ...sk,
                          identity: { ...sk.identity, characterTrigger: t },
                        }))
                      }
                      className={`px-2 py-0.5 uppercase tracking-[0.14em] transition-colors ${
                        workspace.skeleton.identity.characterTrigger === t
                          ? "text-accent underline underline-offset-4"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {CHARACTER_TRIGGERS[t].label}
                    </button>
                  ))}
                </div>
              </div>

              <h1 className="font-editorial text-2xl font-light leading-snug sm:text-4xl">
                {
                  CHARACTER_TRIGGERS[
                    workspace.skeleton.identity.characterTrigger
                  ].prompt
                }
              </h1>
            </div>

            <div className="space-y-5">
              <textarea
                rows={3}
                value={triggerAnswer}
                onChange={(e) => setTriggerAnswer(e.target.value)}
                placeholder="Answer instinctively…"
                className="w-full resize-none border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />

              <input
                type="text"
                value={characterAnswer}
                onChange={(e) => setCharacterAnswer(e.target.value)}
                placeholder="Optional: a character from film, books, or history who moves through the world like you"
                className="w-full border-b border-border bg-transparent py-2.5 text-xs text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />

              <button
                type="button"
                disabled={busyAction === "character_mirror"}
                onClick={async () => {
                  const data = await callReflect("character_mirror", {
                    trigger: workspace.skeleton.identity.characterTrigger,
                    triggerAnswer,
                    characterAnswer,
                  });
                  if (data?.mirror) {
                    updateSkeleton((sk) => ({
                      ...sk,
                      identity: {
                        ...sk.identity,
                        characterSentence: String(data.mirror),
                      },
                    }));
                  }
                }}
                className="inline-flex items-center gap-2 border border-border-strong px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-foreground hover:border-accent disabled:opacity-50"
              >
                {busyAction === "character_mirror" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                )}
                Hold up the mirror
              </button>

              {workspace.skeleton.identity.characterSentence && (
                <textarea
                  rows={2}
                  value={workspace.skeleton.identity.characterSentence}
                  onChange={(e) =>
                    updateSkeleton((sk) => ({
                      ...sk,
                      identity: {
                        ...sk.identity,
                        characterSentence: e.target.value,
                      },
                    }))
                  }
                  className="font-editorial w-full resize-none border-l-2 border-accent bg-surface/40 px-4 py-3 text-lg font-light text-foreground focus:outline-none"
                />
              )}
            </div>
          </section>
        )}

        {/* BEAT 5: REJECTED IDENTITY */}
        {currentBeat.id === "rejected" && (
          <section className="space-y-8">
            <div className="space-y-3">
              <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                Identity · Polarity
              </p>
              <h1 className="font-editorial text-3xl font-light leading-tight sm:text-4xl">
                Who in your space makes you think: <em>I never want to sound like that?</em>
              </h1>
              <p className="text-xs text-muted">
                You don&apos;t have to name names. Describe the presence or tone
                that puts you off.
              </p>
            </div>

            <textarea
              rows={4}
              value={workspace.skeleton.identity.rejectedIdentity}
              onChange={(e) =>
                updateSkeleton((sk) => ({
                  ...sk,
                  identity: {
                    ...sk.identity,
                    rejectedIdentity: e.target.value,
                  },
                }))
              }
              placeholder="Two or three honest sentences…"
              className="w-full resize-none border-b border-border-strong bg-transparent py-3 text-sm leading-relaxed text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
            />
          </section>
        )}

        {/* BEAT 6: VALUES */}
        {currentBeat.id === "values" && (
          <section className="space-y-7">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                  Identity · Values
                </p>
                <span className="text-xs text-muted">
                  {selectedValueLabels.length} / 5
                </span>
              </div>
              <h1 className="font-editorial text-3xl font-light sm:text-4xl">
                Choose the five words that quietly govern your decisions.
              </h1>
            </div>

            <div className="max-h-72 space-y-5 overflow-y-auto pr-2">
              {VALUE_COHORTS.map((cohort) => (
                <div key={cohort.id}>
                  <p className="text-[11px] text-muted">{cohort.title}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {cohort.values.map((v) => {
                      const selected = selectedValueLabels.includes(v.label);
                      return (
                        <button
                          key={v.id}
                          type="button"
                          title={v.descriptor}
                          onClick={() => toggleValue(v.label)}
                          className={`border px-2.5 py-1.5 text-xs transition-colors ${
                            selected
                              ? "border-accent bg-accent/15 text-foreground"
                              : "border-border bg-surface/30 text-muted hover:border-border-strong hover:text-foreground"
                          }`}
                        >
                          {v.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {selectedValueLabels.length > 0 && (
              <div className="space-y-3 border-t border-border pt-4">
                <button
                  type="button"
                  disabled={busyAction === "value_definitions"}
                  onClick={async () => {
                    const data = await callReflect("value_definitions", {
                      values: selectedValueLabels,
                      context: {
                        character: workspace.skeleton.identity.characterSentence,
                      },
                    });
                    if (data?.definitions) {
                      setValueDefinitionOptions(
                        data.definitions as Record<string, string[]>,
                      );
                    }
                  }}
                  className="inline-flex items-center gap-2 border border-border-strong px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent disabled:opacity-50"
                >
                  {busyAction === "value_definitions" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                  )}
                  Put these in my words
                </button>

                <div className="max-h-56 space-y-3 overflow-y-auto pr-1">
                  {Object.entries(valueDefinitionOptions).map(
                    ([label, options]) => (
                      <div key={label} className="space-y-1.5">
                        <p className="text-[10px] uppercase tracking-[0.16em] text-accent">
                          {label}
                        </p>
                        {options.map((opt) => {
                          const picked =
                            workspace.skeleton.identity.values.some(
                              (v) =>
                                v.label === label &&
                                v.personalDefinition === opt,
                            );
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                updateSkeleton((sk) => ({
                                  ...sk,
                                  identity: {
                                    ...sk.identity,
                                    values: [
                                      ...sk.identity.values.filter(
                                        (v) => v.label !== label,
                                      ),
                                      { label, personalDefinition: opt },
                                    ],
                                  },
                                }))
                              }
                              className={`block w-full border px-3 py-2 text-left text-xs ${
                                picked
                                  ? "border-accent bg-accent/10 text-foreground"
                                  : "border-border text-muted hover:text-foreground"
                              }`}
                            >
                              “{opt}”
                            </button>
                          );
                        })}
                      </div>
                    ),
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* BEAT 7: CONTRARIAN BELIEF */}
        {currentBeat.id === "contrarian" && (
          <section className="space-y-8">
            <div className="space-y-3">
              <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                Identity · The Edge
              </p>
              <h1 className="font-editorial text-3xl font-light leading-tight sm:text-4xl">
                What does your field keep getting wrong — that you&apos;ve
                stopped pretending to agree with?
              </h1>
              <p className="text-xs text-muted">
                One slightly uncomfortable truth is enough.
              </p>
            </div>

            <textarea
              rows={3}
              value={workspace.skeleton.identity.contrarianBelief}
              onChange={(e) =>
                updateSkeleton((sk) => ({
                  ...sk,
                  identity: {
                    ...sk.identity,
                    contrarianBelief: e.target.value,
                  },
                }))
              }
              placeholder="Say the real thing…"
              className="w-full resize-none border-b border-border-strong bg-transparent py-3 text-sm leading-relaxed text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
            />

            <button
              type="button"
              disabled={busyAction === "contrarian_sharpen"}
              onClick={async () => {
                const data = await callReflect("contrarian_sharpen", {
                  belief: workspace.skeleton.identity.contrarianBelief,
                  context:
                    workspace.observedIdentity?.observed_identity
                      .expertise_map ?? {},
                });
                if (
                  data?.sharpened &&
                  workspace.skeleton.identity.contrarianBelief.trim()
                ) {
                  updateSkeleton((sk) => ({
                    ...sk,
                    identity: {
                      ...sk.identity,
                      contrarianBelief: String(data.sharpened),
                    },
                  }));
                }
                if (Array.isArray(data?.provocations)) {
                  setContrarianProvocations(data.provocations.map(String));
                }
              }}
              className="inline-flex items-center gap-2 border border-border-strong px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent disabled:opacity-50"
            >
              {busyAction === "contrarian_sharpen" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-accent" />
              )}
              {workspace.skeleton.identity.contrarianBelief.trim()
                ? "Sharpen this position"
                : "Stuck? Give me 3 entry points"}
            </button>

            {contrarianProvocations.length > 0 && (
              <div className="space-y-2 border-l border-border-strong pl-4 text-xs text-muted">
                {contrarianProvocations.map((p) => (
                  <p key={p}>— {p}</p>
                ))}
              </div>
            )}
          </section>
        )}

        {/* BEAT 8: REFERENCE & CULTURAL SIGNALS */}
        {currentBeat.id === "reference" && (
          <section className="space-y-8">
            <div className="space-y-3">
              <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                Context · Taste
              </p>
              <h1 className="font-editorial text-3xl font-light leading-tight sm:text-4xl">
                What world shaped how you see problems?
              </h1>
            </div>

            <div className="space-y-5">
              <input
                type="text"
                value={workspace.skeleton.reference.admiredVoices[0]?.name ?? ""}
                onChange={(e) =>
                  updateSkeleton((sk) => {
                    const next = [...sk.reference.admiredVoices];
                    next[0] = {
                      ...(next[0] ?? {
                        name: "",
                        distance: "outside",
                        methodology: "",
                        communication: "",
                        translationBridge: "",
                      }),
                      name: e.target.value,
                    };
                    return {
                      ...sk,
                      reference: { ...sk.reference, admiredVoices: next },
                    };
                  })
                }
                placeholder="Someone outside or adjacent to your field whose presence you genuinely respect"
                className="w-full border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />

              <input
                type="text"
                value={
                  workspace.skeleton.reference.culturalSignals.earlyObsession
                }
                onChange={(e) =>
                  updateSkeleton((sk) => ({
                    ...sk,
                    reference: {
                      ...sk.reference,
                      culturalSignals: {
                        ...sk.reference.culturalSignals,
                        earlyObsession: e.target.value,
                      },
                    },
                  }))
                }
                placeholder="Something you obsessively did before it was relevant to your career"
                className="w-full border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />

              <input
                type="text"
                value={workspace.skeleton.reference.culturalSignals.originWorld}
                onChange={(e) =>
                  updateSkeleton((sk) => ({
                    ...sk,
                    reference: {
                      ...sk.reference,
                      culturalSignals: {
                        ...sk.reference.culturalSignals,
                        originWorld: e.target.value,
                      },
                    },
                  }))
                }
                placeholder="A world you grew up around that most peers didn't"
                className="w-full border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />

              <button
                type="button"
                disabled={busyAction === "cultural_provocation"}
                onClick={async () => {
                  const data = await callReflect("cultural_provocation", {
                    ...workspace.skeleton.reference.culturalSignals,
                    domain:
                      workspace.skeleton.direction.audiences[0]?.domain ??
                      "technology",
                  });
                  if (data?.provocation) {
                    updateSkeleton((sk) => ({
                      ...sk,
                      reference: {
                        ...sk.reference,
                        culturalSignals: {
                          ...sk.reference.culturalSignals,
                          provocation: String(data.provocation),
                        },
                      },
                    }));
                  }
                }}
                className="inline-flex items-center gap-2 border border-border-strong px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent disabled:opacity-50"
              >
                {busyAction === "cultural_provocation" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                )}
                Find the unexpected connection
              </button>

              {workspace.skeleton.reference.culturalSignals.provocation && (
                <p className="font-editorial border-l-2 border-accent pl-4 text-lg font-light text-foreground">
                  {workspace.skeleton.reference.culturalSignals.provocation}
                </p>
              )}
            </div>
          </section>
        )}

        {/* BEAT 9: PROOF */}
        {currentBeat.id === "proof" && (
          <section className="space-y-8">
            <div className="space-y-3">
              <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                Evidence · Proof
              </p>
              <h1 className="font-editorial text-3xl font-light leading-tight sm:text-4xl">
                Tell me one real moment where what you did changed the outcome.
              </h1>
              <p className="text-xs text-muted">
                Doesn&apos;t have to be famous. Three crisp sentences.
              </p>
            </div>

            <div className="space-y-4">
              <input
                type="text"
                value={workspace.skeleton.proof.moments[0]?.situation ?? ""}
                onChange={(e) =>
                  updateSkeleton((sk) => {
                    const next = [...sk.proof.moments];
                    next[0] = {
                      ...(next[0] ?? { situation: "", action: "", outcome: "" }),
                      situation: e.target.value,
                    };
                    return { ...sk, proof: { ...sk.proof, moments: next } };
                  })
                }
                placeholder="1. What was the situation?"
                className="w-full border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />
              <input
                type="text"
                value={workspace.skeleton.proof.moments[0]?.action ?? ""}
                onChange={(e) =>
                  updateSkeleton((sk) => {
                    const next = [...sk.proof.moments];
                    next[0] = {
                      ...(next[0] ?? { situation: "", action: "", outcome: "" }),
                      action: e.target.value,
                    };
                    return { ...sk, proof: { ...sk.proof, moments: next } };
                  })
                }
                placeholder="2. What did you specifically do?"
                className="w-full border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />
              <input
                type="text"
                value={workspace.skeleton.proof.moments[0]?.outcome ?? ""}
                onChange={(e) =>
                  updateSkeleton((sk) => {
                    const next = [...sk.proof.moments];
                    next[0] = {
                      ...(next[0] ?? { situation: "", action: "", outcome: "" }),
                      outcome: e.target.value,
                    };
                    return { ...sk, proof: { ...sk.proof, moments: next } };
                  })
                }
                placeholder="3. What changed because of it?"
                className="w-full border-b border-border-strong bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
              />

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="text"
                  value={strengthInput}
                  onChange={(e) => setStrengthInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && strengthInput.trim()) {
                      e.preventDefault();
                      updateSkeleton((sk) => ({
                        ...sk,
                        proof: {
                          ...sk.proof,
                          strengths: [
                            ...sk.proof.strengths,
                            strengthInput.trim(),
                          ],
                        },
                      }));
                      setStrengthInput("");
                    }
                  }}
                  placeholder="Optional: something that feels embarrassingly easy to you (press Enter)"
                  className="flex-1 border-b border-border bg-transparent py-2 text-xs text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
                />
              </div>

              {workspace.skeleton.proof.strengths.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {workspace.skeleton.proof.strengths.map((s) => (
                    <span
                      key={s}
                      className="border border-border-strong px-2.5 py-1 text-[11px] text-foreground"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={busyAction === "capability_signature"}
                onClick={async () => {
                  const data = await callReflect("capability_signature", {
                    moments: workspace.skeleton.proof.moments,
                    strengths: workspace.skeleton.proof.strengths,
                  });
                  if (data?.capabilitySignature) {
                    updateSkeleton((sk) => ({
                      ...sk,
                      proof: {
                        ...sk.proof,
                        capabilitySignature: String(data.capabilitySignature),
                      },
                    }));
                  }
                }}
                className="inline-flex items-center gap-2 border border-border-strong px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent disabled:opacity-50"
              >
                {busyAction === "capability_signature" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                )}
                Distill Capability Signature
              </button>

              {workspace.skeleton.proof.capabilitySignature && (
                <p className="font-editorial border-l-2 border-accent pl-4 text-lg font-light text-foreground">
                  {workspace.skeleton.proof.capabilitySignature}
                </p>
              )}
            </div>
          </section>
        )}

        {/* BEAT 10: VOICE DRAFT REVEAL */}
        {currentBeat.id === "reveal" && (
          <section className="space-y-7">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-2">
                <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                  Voice Draft · The Reveal
                </p>
                <h1 className="font-editorial text-3xl font-light sm:text-4xl">
                  It was already there. We just made it visible.
                </h1>
              </div>
              <button
                type="button"
                disabled={busyAction === "voice_draft"}
                onClick={handleGenerateVoiceDraft}
                className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-muted hover:border-accent hover:text-foreground"
              >
                {busyAction === "voice_draft" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3 text-accent" />
                )}
                Refresh
              </button>
            </div>

            <div className="space-y-5">
              <div>
                <span className="text-[10px] uppercase tracking-[0.18em] text-accent">
                  Point of View
                </span>
                <textarea
                  rows={2}
                  value={workspace.skeleton.voiceDraft.povStatement}
                  onChange={(e) =>
                    updateSkeleton((sk) => ({
                      ...sk,
                      voiceDraft: {
                        ...sk.voiceDraft,
                        povStatement: e.target.value,
                      },
                    }))
                  }
                  className="font-editorial mt-1.5 w-full resize-none border-l-2 border-accent bg-surface/40 px-4 py-3 text-xl font-light text-foreground focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[10px] uppercase tracking-[0.18em] text-muted">
                  Plain-Spoken Positioning
                </span>
                <textarea
                  rows={4}
                  value={workspace.skeleton.voiceDraft.positioningDraft}
                  onChange={(e) =>
                    updateSkeleton((sk) => ({
                      ...sk,
                      voiceDraft: {
                        ...sk.voiceDraft,
                        positioningDraft: e.target.value,
                      },
                    }))
                  }
                  className="mt-1.5 w-full resize-none border border-border bg-surface/40 p-3.5 text-xs leading-relaxed text-foreground focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[10px] uppercase tracking-[0.18em] text-muted">
                  3-Word Bio Backbone
                </span>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      ["coreSkill", "Core Skill"],
                      ["differentiator", "Differentiator"],
                      ["impact", "Impact"],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key} className="space-y-1">
                      <input
                        type="text"
                        value={workspace.skeleton.voiceDraft.bioBackbone[key]}
                        onChange={(e) =>
                          updateSkeleton((sk) => ({
                            ...sk,
                            voiceDraft: {
                              ...sk.voiceDraft,
                              bioBackbone: {
                                ...sk.voiceDraft.bioBackbone,
                                [key]: e.target.value,
                              },
                            },
                          }))
                        }
                        placeholder={label}
                        className="w-full border-b border-border-strong bg-transparent py-2 text-xs text-foreground focus:border-accent focus:outline-none"
                      />
                      {bioAlternatives[key].length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {bioAlternatives[key].map((alt) => (
                            <button
                              key={alt}
                              type="button"
                              onClick={() =>
                                updateSkeleton((sk) => ({
                                  ...sk,
                                  voiceDraft: {
                                    ...sk.voiceDraft,
                                    bioBackbone: {
                                      ...sk.voiceDraft.bioBackbone,
                                      [key]: alt,
                                    },
                                  },
                                }))
                              }
                              className="text-[10px] text-muted hover:text-accent"
                            >
                              {alt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-4">
              <button
                type="button"
                onClick={nextBeat}
                className="inline-flex items-center gap-2.5 border border-foreground bg-foreground px-6 py-3.5 text-xs uppercase tracking-[0.18em] text-background transition-colors hover:bg-transparent hover:text-foreground"
              >
                Give it a Visual Face
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={busyAction === "enter_studio"}
                onClick={handleFinishAndEnterStudio}
                className="border border-border-strong px-4 py-3.5 text-xs uppercase tracking-[0.14em] text-muted transition-colors hover:border-foreground hover:text-foreground disabled:opacity-50"
              >
                {busyAction === "enter_studio"
                  ? "Preparing Studio…"
                  : "Skip straight to Studio →"}
              </button>
            </div>
          </section>
        )}

        {/* BEAT 11: VISUAL IDENTITY BIRTH MOMENT */}
        {currentBeat.id === "visual" && (
          <section className="space-y-6">
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-[0.26em] text-accent/90">
                Visual Identity · Making It Real
              </p>
              <h1 className="font-editorial text-3xl font-light sm:text-4xl">
                Once it has a name and a face, it becomes a thing.
              </h1>
              <p className="text-xs text-muted">
                Upload a photo or keep your monogram, pick your visual mood, and
                download your Founder Identity Card. This palette also styles
                every post visual you create in Studio.
              </p>
            </div>

            <FounderIdentityCard
              displayName={workspace.displayName || "Your Name"}
              povStatement={workspace.skeleton.voiceDraft.povStatement}
              bioBackbone={workspace.skeleton.voiceDraft.bioBackbone}
              visualIdentity={
                workspace.visualIdentity ?? {
                  mood: "warm_paper",
                  portraitStyle: "monogram",
                  handle: workspace.githubUsername
                    ? `@${workspace.githubUsername}`
                    : "",
                }
              }
              onChange={(nextVisual) =>
                setWorkspace((prev) => ({
                  ...prev,
                  visualIdentity: nextVisual,
                }))
              }
            />

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                disabled={busyAction === "enter_studio"}
                onClick={handleFinishAndEnterStudio}
                className="inline-flex items-center gap-2.5 border border-foreground bg-foreground px-6 py-3.5 text-xs uppercase tracking-[0.18em] text-background transition-colors hover:bg-transparent hover:text-foreground disabled:opacity-50"
              >
                {busyAction === "enter_studio" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Preparing your Studio…
                  </>
                ) : (
                  <>
                    Enter Studio &amp; Draft Signature POV Post
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
              <Link
                href="/auth"
                className="border border-border-strong px-4 py-3.5 text-xs uppercase tracking-[0.14em] text-muted transition-colors hover:border-accent hover:text-foreground"
              >
                Save to Cloud Account →
              </Link>
            </div>
          </section>
        )}
      </main>

      {/* Quiet Bottom Navigation (only shown during shaping beats) */}
      <footer className="flex items-center justify-between px-6 py-6 sm:px-10">
        {beatIndex > 0 ? (
          <button
            type="button"
            onClick={prevBeat}
            className="inline-flex items-center gap-1.5 text-xs text-muted transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
        ) : (
          <span />
        )}

        {beatIndex >= 2 && beatIndex < BEATS.length - 1 ? (
          <button
            type="button"
            onClick={nextBeat}
            className="inline-flex items-center gap-2 border border-border-strong px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-foreground transition-colors hover:border-foreground"
          >
            Continue
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span />
        )}
      </footer>
    </div>
  );
}
