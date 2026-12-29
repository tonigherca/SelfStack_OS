"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, ArrowRight, ArrowLeft, Check, Loader2 } from "lucide-react";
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

type WizardStep = 0 | 1 | 2 | 3 | 4 | 5;

function computeRichness(filledFields: number, totalFields: number): RichnessLevel {
  if (filledFields <= 0) return "empty";
  const ratio = filledFields / totalFields;
  if (ratio < 0.4) return "faint";
  if (ratio < 0.8) return "emerging";
  return "anchored";
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<WizardStep>(0);
  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    createEmptyWorkspace(),
  );
  const [hydrated, setHydrated] = useState(false);

  // Module 2 local helper inputs
  const [triggerAnswer, setTriggerAnswer] = useState("");
  const [characterAnswer, setCharacterAnswer] = useState("");
  const [selectedValueLabels, setSelectedValueLabels] = useState<string[]>([]);
  const [valueDefinitionOptions, setValueDefinitionOptions] = useState<
    Record<string, string[]>
  >({});
  const [contrarianProvocations, setContrarianProvocations] = useState<string[]>(
    [],
  );
  const [admiredSynthesis, setAdmiredSynthesis] = useState("");
  const [strengthInput, setStrengthInput] = useState("");
  const [bioAlternatives, setBioAlternatives] = useState<{
    coreSkill: string[];
    differentiator: string[];
    impact: string[];
  }>({ coreSkill: [], differentiator: [], impact: [] });

  // Async loading & error state
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = loadLocalWorkspace();
    if (saved) {
      setWorkspace(saved);
      setSelectedValueLabels(saved.skeleton.identity.values.map((v) => v.label));
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) {
      saveLocalWorkspace(workspace);
    }
  }, [workspace, hydrated]);

  const totalCostUsd = useMemo(
    () =>
      workspace.usageLogs.reduce((acc, u) => acc + u.estimatedCostUsd, 0),
    [workspace.usageLogs],
  );
  const lastModelUsed = workspace.usageLogs[0]?.modelId;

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
      // Recompute qualitative richness across layers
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
        (nextSk.proof.moments.some((m) => m.situation.trim().length > 5) ? 1 : 0) +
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

  // Stage 0: Run live extraction
  async function handleRunExtraction() {
    setError(null);
    setBusyAction("extract");
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          githubUsername: workspace.githubUsername,
          websiteUrl: workspace.websiteUrl,
          pastedWriting: workspace.pastedWriting,
          engine: workspace.preferredEngine,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Extraction failed.");
        return;
      }
      const obs: ObservedIdentity = json.observedIdentity;
      recordUsage(json.usage);
      setWorkspace((prev) => {
        const nextSk = { ...prev.skeleton };
        // Quietly seed first audience sketch if empty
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
            prev.displayName || json.githubStats?.name || prev.githubUsername,
          observedIdentity: obs,
          skeleton: nextSk,
          signals: deriveSignalsFromProfile(obs, nextSk),
        };
      });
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
    saveLocalWorkspace(demo);
    setStep(1);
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
        setError(json.error || "AI reflection failed.");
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

      // Auto-generate their Signature POV Post if they don't have one yet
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

  const navSteps: Array<{ id: WizardStep; label: string }> = [
    { id: 0, label: "00 · Signal" },
    { id: 1, label: "01 · Direction" },
    { id: 2, label: "02 · Identity" },
    { id: 3, label: "03 · Reference" },
    { id: 4, label: "04 · Proof" },
    { id: 5, label: "05 · Voice Draft" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-4 lg:px-10">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-block h-2 w-2 rounded-full bg-accent" />
            <span className="text-xs uppercase tracking-[0.22em]">SelfStack</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {navSteps.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`px-2.5 py-1 text-[11px] transition-colors ${
                  step === s.id
                    ? "border border-border-strong bg-surface-elevated text-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-4 text-xs">
          {/* Model Engine Toggle (Nova vs Claude) */}
          <div className="flex items-center border border-border text-[10px]">
            <button
              type="button"
              onClick={() =>
                setWorkspace((p) => ({ ...p, preferredEngine: "nova" }))
              }
              className={`px-2.5 py-1 uppercase tracking-[0.14em] ${
                workspace.preferredEngine === "nova"
                  ? "bg-accent text-background"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Nova Pro
            </button>
            <button
              type="button"
              onClick={() =>
                setWorkspace((p) => ({ ...p, preferredEngine: "claude" }))
              }
              className={`px-2.5 py-1 uppercase tracking-[0.14em] ${
                workspace.preferredEngine === "claude"
                  ? "bg-accent text-background"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Claude 5.5
            </button>
          </div>
          <Link
            href="/studio?demo=1"
            className="text-muted hover:text-foreground"
          >
            Studio →
          </Link>
        </div>
      </header>

      {/* Main Split-Screen Layout */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Left/Center Conversational Prompt Canvas (60%) */}
        <main className="lg:col-span-7 xl:col-span-8 px-6 py-10 sm:px-12 lg:px-16 overflow-y-auto">
          <div className="mx-auto max-w-2xl">
            {error && (
              <div className="mb-6 border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200">
                {error}
              </div>
            )}

            {/* STEP 0: INSTANT VALUE SEED (SIGNAL EXTRACTION) */}
            {step === 0 && (
              <section className="space-y-8">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
                    Stage 1 · Observed Signal Extraction
                  </p>
                  <h1 className="font-editorial mt-3 text-3xl font-light leading-tight sm:text-5xl">
                    Give us one trace of your real work.
                  </h1>
                  <p className="mt-4 text-xs leading-relaxed text-muted sm:text-sm">
                    Before asking you a single strategy question, SelfStack reads
                    what you&apos;ve actually built or written and reflects back your
                    observed behavioral patterns.
                  </p>
                </div>

                <div className="space-y-4 border border-border bg-surface p-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] uppercase tracking-[0.16em] text-muted">
                        GitHub username
                      </label>
                      <input
                        type="text"
                        value={workspace.githubUsername}
                        onChange={(e) =>
                          setWorkspace((p) => ({
                            ...p,
                            githubUsername: e.target.value,
                          }))
                        }
                        placeholder="e.g. torvalds or your handle"
                        className="mt-1.5 w-full border border-border-strong bg-background px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted/50 focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase tracking-[0.16em] text-muted">
                        Personal site / blog (optional)
                      </label>
                      <input
                        type="text"
                        value={workspace.websiteUrl}
                        onChange={(e) =>
                          setWorkspace((p) => ({
                            ...p,
                            websiteUrl: e.target.value,
                          }))
                        }
                        placeholder="https://yourdomain.dev"
                        className="mt-1.5 w-full border border-border-strong bg-background px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted/50 focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-muted">
                      Paste LinkedIn About, a README, or an essay excerpt (optional)
                    </label>
                    <textarea
                      rows={4}
                      value={workspace.pastedWriting}
                      onChange={(e) =>
                        setWorkspace((p) => ({
                          ...p,
                          pastedWriting: e.target.value,
                        }))
                      }
                      placeholder="Paste anything you actually wrote — rough notes, a README, or your current LinkedIn bio..."
                      className="mt-1.5 w-full border border-border-strong bg-background px-3.5 py-2.5 text-xs leading-relaxed text-foreground placeholder:text-muted/50 focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      disabled={busyAction === "extract"}
                      onClick={handleRunExtraction}
                      className="inline-flex items-center gap-2 border border-foreground bg-foreground px-5 py-3 text-xs uppercase tracking-[0.16em] text-background transition-colors hover:bg-transparent hover:text-foreground disabled:opacity-50"
                    >
                      {busyAction === "extract" ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Extracting signal via Bedrock…
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          Extract Observed Identity
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleLoadSampleFounder}
                      className="border border-border-strong px-4 py-3 text-xs uppercase tracking-[0.14em] text-foreground hover:border-foreground"
                    >
                      Load Sample Founder
                    </button>

                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="px-3 py-3 text-xs text-muted hover:text-foreground"
                    >
                      Skip (Beginner Mode) →
                    </button>
                  </div>
                </div>

                {/* Observed Identity Snapshot Reveal */}
                {workspace.observedIdentity && (
                  <div className="space-y-5 border border-accent/40 bg-surface-elevated p-6">
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <span className="text-[11px] uppercase tracking-[0.2em] text-accent">
                        Observed Identity Snapshot
                      </span>
                      <span className="text-[11px] text-muted">
                        Confidence:{" "}
                        {
                          workspace.observedIdentity.observed_identity
                            .behavioral_positioning.confidence
                        }
                        %
                      </span>
                    </div>

                    <p className="font-editorial text-lg font-light leading-relaxed text-foreground">
                      {
                        workspace.observedIdentity.observed_identity
                          .behavioral_positioning.text
                      }
                    </p>

                    <div className="grid gap-4 sm:grid-cols-2 text-xs">
                      <div className="border border-border bg-background/60 p-3.5">
                        <p className="text-[10px] uppercase tracking-[0.18em] text-muted">
                          Observed Voice
                        </p>
                        <p className="mt-1.5 leading-relaxed text-foreground/85">
                          {
                            workspace.observedIdentity.observed_identity
                              .voice_profile.tone
                          }
                        </p>
                      </div>
                      <div className="border border-border bg-background/60 p-3.5">
                        <p className="text-[10px] uppercase tracking-[0.18em] text-muted">
                          Pattern Tension
                        </p>
                        <p className="mt-1.5 leading-relaxed text-foreground/85">
                          {workspace.observedIdentity.observed_identity
                            .pattern_tensions[0]?.tension ??
                            "Clean signal — no major contradictions detected yet."}
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex items-center gap-2 border border-foreground bg-foreground px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground"
                      >
                        Shape my narrative (Module 1)
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* MODULE 1: DIRECTION */}
            {step === 1 && (
              <section className="space-y-8">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
                    Module 01 · Direction
                  </p>
                  <h1 className="font-editorial mt-3 text-3xl font-light sm:text-4xl">
                    Why are you here, and who needs to hear you?
                  </h1>
                </div>

                <div>
                  <p className="text-xs text-muted">
                    Pick up to 3 objectives ({workspace.skeleton.direction.objectives.length}/3):
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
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
                              : "border-border bg-surface text-muted hover:border-border-strong hover:text-foreground"
                          }`}
                        >
                          <span>{obj}</span>
                          {active && <Check className="h-3.5 w-3.5 text-accent" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-foreground">
                    What does success look like in 12 months if this works?
                  </label>
                  <p className="mt-1 text-[11px] text-muted">
                    One honest sentence maximum.
                  </p>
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
                    placeholder="e.g. 500 backend teams trust my perspective enough to try my tool when Postgres stalls."
                    className="mt-2 w-full border border-border-strong bg-surface px-3.5 py-3 text-xs text-foreground placeholder:text-muted/50 focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="space-y-3 border border-border bg-surface p-5">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-accent">
                    Primary Audience Sketch
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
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
                      placeholder="Domain / world they live in"
                      className="border border-border-strong bg-background px-3 py-2.5 text-xs focus:border-accent focus:outline-none"
                    />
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
                      placeholder="Role (e.g. Early-stage technical founders)"
                      className="border border-border-strong bg-background px-3 py-2.5 text-xs focus:border-accent focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={workspace.skeleton.direction.audiences[0]?.painPoint ?? ""}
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
                    placeholder="What are they genuinely stuck on? (most important field)"
                    className="w-full border border-border-strong bg-background px-3 py-2.5 text-xs focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between pt-4">
                  <button
                    type="button"
                    onClick={() => setStep(0)}
                    className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-foreground"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back to Signal
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 border border-foreground bg-foreground px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground"
                  >
                    Module 2: Identity <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </section>
            )}

            {/* MODULE 2: IDENTITY (THE SPINE) */}
            {step === 2 && (
              <section className="space-y-10">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
                    Module 02 · Identity (The Spine)
                  </p>
                  <h1 className="font-editorial mt-3 text-3xl font-light sm:text-4xl">
                    Who you are, who you refuse to become, and what you won&apos;t pretend to agree with.
                  </h1>
                </div>

                {/* 2A — Character Identification */}
                <div className="space-y-4 border border-border bg-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-[0.18em] text-accent">
                      2A · Character Mirror
                    </span>
                    <div className="flex gap-1 text-[10px]">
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
                          className={`border px-2 py-1 uppercase tracking-[0.14em] ${
                            workspace.skeleton.identity.characterTrigger === t
                              ? "border-accent text-foreground"
                              : "border-border text-muted"
                          }`}
                        >
                          {CHARACTER_TRIGGERS[t].label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-foreground/90">
                    {
                      CHARACTER_TRIGGERS[
                        workspace.skeleton.identity.characterTrigger
                      ].prompt
                    }
                  </p>
                  <textarea
                    rows={2}
                    value={triggerAnswer}
                    onChange={(e) => setTriggerAnswer(e.target.value)}
                    placeholder="Answer instinctively — not your job title..."
                    className="w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    value={characterAnswer}
                    onChange={(e) => setCharacterAnswer(e.target.value)}
                    placeholder="Optional: a character from film, books, or history who moves through the world like you"
                    className="w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
                  />
                  <div className="flex items-center gap-3">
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
                      className="inline-flex items-center gap-1.5 border border-border-strong px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent disabled:opacity-50"
                    >
                      {busyAction === "character_mirror" ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3 text-accent" />
                      )}
                      Reflect my character
                    </button>
                  </div>
                  {workspace.skeleton.identity.characterSentence && (
                    <input
                      type="text"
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
                      className="w-full border border-accent/50 bg-background px-3.5 py-2.5 text-xs text-foreground focus:outline-none"
                    />
                  )}
                </div>

                {/* 2B — Rejected Identities */}
                <div className="space-y-3 border border-border bg-surface p-5">
                  <span className="text-[11px] uppercase tracking-[0.18em] text-accent">
                    2B · Rejected Identities
                  </span>
                  <p className="text-xs text-foreground/90">
                    Think of a style of founder or voice in your space where you
                    thought: <em>I never want to come across like that.</em> What
                    puts you off?
                  </p>
                  <textarea
                    rows={2}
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
                    placeholder="e.g. Loud 'build in public' hustle threads and generic AI-generated LinkedIn carousels..."
                    className="w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
                  />
                </div>

                {/* 2C — Values (38 values across 5 cohorts) */}
                <div className="space-y-4 border border-border bg-surface p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-[0.18em] text-accent">
                      2C · Values Bank (Pick up to 5)
                    </span>
                    <span className="text-xs text-muted">
                      {selectedValueLabels.length}/5 selected
                    </span>
                  </div>

                  <div className="space-y-5 max-h-72 overflow-y-auto pr-1">
                    {VALUE_COHORTS.map((cohort) => (
                      <div key={cohort.id}>
                        <p className="text-[11px] font-medium text-foreground">
                          {cohort.title}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {cohort.values.map((v) => {
                            const selected = selectedValueLabels.includes(
                              v.label,
                            );
                            return (
                              <button
                                key={v.id}
                                type="button"
                                title={v.descriptor}
                                onClick={() => toggleValue(v.label)}
                                className={`border px-2.5 py-1.5 text-[11px] transition-colors ${
                                  selected
                                    ? "border-accent bg-accent/15 text-foreground"
                                    : "border-border bg-background/60 text-muted hover:border-border-strong hover:text-foreground"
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
                    <div className="pt-2 space-y-3 border-t border-border">
                      <button
                        type="button"
                        disabled={busyAction === "value_definitions"}
                        onClick={async () => {
                          const data = await callReflect("value_definitions", {
                            values: selectedValueLabels,
                            context: {
                              character:
                                workspace.skeleton.identity.characterSentence,
                              domain:
                                workspace.skeleton.direction.audiences[0]?.domain,
                            },
                          });
                          if (data?.definitions) {
                            setValueDefinitionOptions(
                              data.definitions as Record<string, string[]>,
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1.5 border border-border-strong px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent disabled:opacity-50"
                      >
                        {busyAction === "value_definitions" ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="h-3 w-3 text-accent" />
                        )}
                        Generate personal definitions (Nova 2 Lite)
                      </button>

                      {Object.entries(valueDefinitionOptions).map(
                        ([label, options]) => (
                          <div
                            key={label}
                            className="border border-border bg-background/70 p-3 space-y-2"
                          >
                            <p className="text-[11px] uppercase tracking-[0.14em] text-accent">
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
                  )}
                </div>

                {/* 2D — Contrarian Beliefs */}
                <div className="space-y-3 border border-border bg-surface p-5">
                  <span className="text-[11px] uppercase tracking-[0.18em] text-accent">
                    2D · Contrarian Belief
                  </span>
                  <p className="text-xs text-foreground/90">
                    What&apos;s something most people in your field keep getting
                    wrong — and you&apos;ve stopped pretending you agree with?
                  </p>
                  <textarea
                    rows={2}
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
                    placeholder="One specific, slightly uncomfortable belief is worth more than five vague ones."
                    className="w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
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
                      if (data?.sharpened && workspace.skeleton.identity.contrarianBelief.trim()) {
                        updateSkeleton((sk) => ({
                          ...sk,
                          identity: {
                            ...sk.identity,
                            contrarianBelief: String(data.sharpened),
                          },
                        }));
                      }
                      if (Array.isArray(data?.provocations)) {
                        setContrarianProvocations(
                          data.provocations.map(String),
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 border border-border-strong px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent disabled:opacity-50"
                  >
                    {busyAction === "contrarian_sharpen" ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3 text-accent" />
                    )}
                    {workspace.skeleton.identity.contrarianBelief.trim()
                      ? "Sharpen this edge"
                      : "Stuck? Give me 3 provocations"}
                  </button>

                  {contrarianProvocations.length > 0 && (
                    <div className="space-y-1.5 pt-2">
                      {contrarianProvocations.map((p) => (
                        <p key={p} className="text-xs text-muted">
                          — {p}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-foreground"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Module 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 border border-foreground bg-foreground px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground"
                  >
                    Module 3: Reference <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </section>
            )}

            {/* MODULE 3: REFERENCE */}
            {step === 3 && (
              <section className="space-y-8">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
                    Module 03 · Reference (Context)
                  </p>
                  <h1 className="font-editorial mt-3 text-3xl font-light sm:text-4xl">
                    What you point at, and the world that shaped your taste.
                  </h1>
                </div>

                {/* 3A Admired Voices */}
                <div className="space-y-4 border border-border bg-surface p-5">
                  <span className="text-[11px] uppercase tracking-[0.18em] text-accent">
                    3A · Admired Voices (Outside · Adjacent · Inside)
                  </span>
                  <p className="text-xs text-muted">
                    Out-of-industry examples often carry the strongest
                    methodological signal.
                  </p>
                  {workspace.skeleton.reference.admiredVoices.map((v, idx) => (
                    <div
                      key={idx}
                      className="space-y-2 border border-border bg-background/60 p-3.5"
                    >
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={v.name}
                          onChange={(e) =>
                            updateSkeleton((sk) => {
                              const next = [...sk.reference.admiredVoices];
                              next[idx] = { ...next[idx], name: e.target.value };
                              return {
                                ...sk,
                                reference: { ...sk.reference, admiredVoices: next },
                              };
                            })
                          }
                          placeholder="Name (e.g. Dieter Rams, Julia Evans)"
                          className="flex-1 border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
                        />
                        <select
                          value={v.distance}
                          onChange={(e) =>
                            updateSkeleton((sk) => {
                              const next = [...sk.reference.admiredVoices];
                              next[idx] = {
                                ...next[idx],
                                distance: e.target.value as
                                  | "outside"
                                  | "adjacent"
                                  | "inside",
                              };
                              return {
                                ...sk,
                                reference: { ...sk.reference, admiredVoices: next },
                              };
                            })
                          }
                          className="border border-border-strong bg-background px-2.5 py-2 text-xs text-muted focus:outline-none"
                        >
                          <option value="outside">Outside industry</option>
                          <option value="adjacent">Adjacent</option>
                          <option value="inside">Inside industry</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={v.methodology}
                        onChange={(e) =>
                          updateSkeleton((sk) => {
                            const next = [...sk.reference.admiredVoices];
                            next[idx] = {
                              ...next[idx],
                              methodology: e.target.value,
                            };
                            return {
                              ...sk,
                              reference: { ...sk.reference, admiredVoices: next },
                            };
                          })
                        }
                        placeholder="How do they think or approach problems that resonates?"
                        className="w-full border border-border bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
                      />
                      <input
                        type="text"
                        value={v.translationBridge}
                        onChange={(e) =>
                          updateSkeleton((sk) => {
                            const next = [...sk.reference.admiredVoices];
                            next[idx] = {
                              ...next[idx],
                              translationBridge: e.target.value,
                            };
                            return {
                              ...sk,
                              reference: { ...sk.reference, admiredVoices: next },
                            };
                          })
                        }
                        placeholder="What do they do that you ALREADY do, but haven't made visible yet?"
                        className="w-full border border-border bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
                      />
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-3">
                    {workspace.skeleton.reference.admiredVoices.length < 3 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSkeleton((sk) => ({
                            ...sk,
                            reference: {
                              ...sk.reference,
                              admiredVoices: [
                                ...sk.reference.admiredVoices,
                                {
                                  name: "",
                                  distance: "adjacent",
                                  methodology: "",
                                  communication: "",
                                  translationBridge: "",
                                },
                              ],
                            },
                          }))
                        }
                        className="text-xs text-muted hover:text-foreground"
                      >
                        + Add another voice
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction === "admired_synthesis"}
                      onClick={async () => {
                        const data = await callReflect("admired_synthesis", {
                          voices: workspace.skeleton.reference.admiredVoices,
                        });
                        if (data?.synthesis) {
                          setAdmiredSynthesis(String(data.synthesis));
                        }
                      }}
                      className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent"
                    >
                      <Sparkles className="h-3 w-3 text-accent" />
                      Synthesize pattern
                    </button>
                  </div>
                  {admiredSynthesis && (
                    <p className="border-l-2 border-accent pl-3 text-xs leading-relaxed text-foreground/90">
                      {admiredSynthesis}
                    </p>
                  )}
                </div>

                {/* 3B Cultural Signals */}
                <div className="space-y-3 border border-border bg-surface p-5">
                  <span className="text-[11px] uppercase tracking-[0.18em] text-accent">
                    3B · Cultural Signals
                  </span>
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
                    placeholder="What did you obsessively do before it was relevant to your career?"
                    className="w-full border border-border-strong bg-background px-3 py-2.5 text-xs focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    value={
                      workspace.skeleton.reference.culturalSignals.originWorld
                    }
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
                    placeholder="What world did you grow up around that most peers didn't?"
                    className="w-full border border-border-strong bg-background px-3 py-2.5 text-xs focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    value={
                      workspace.skeleton.reference.culturalSignals.surprisingInputs
                    }
                    onChange={(e) =>
                      updateSkeleton((sk) => ({
                        ...sk,
                        reference: {
                          ...sk.reference,
                          culturalSignals: {
                            ...sk.reference.culturalSignals,
                            surprisingInputs: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder="What do you read, watch, or follow that would surprise professional peers?"
                    className="w-full border border-border-strong bg-background px-3 py-2.5 text-xs focus:border-accent focus:outline-none"
                  />

                  <button
                    type="button"
                    disabled={busyAction === "cultural_provocation"}
                    onClick={async () => {
                      const data = await callReflect("cultural_provocation", {
                        ...workspace.skeleton.reference.culturalSignals,
                        domain:
                          workspace.skeleton.direction.audiences[0]?.domain ??
                          "software",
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
                    className="inline-flex items-center gap-1.5 border border-border-strong px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent"
                  >
                    <Sparkles className="h-3 w-3 text-accent" />
                    Surface unexpected connection
                  </button>

                  {workspace.skeleton.reference.culturalSignals.provocation && (
                    <p className="border-l-2 border-accent pl-3 text-xs leading-relaxed text-foreground/90">
                      {workspace.skeleton.reference.culturalSignals.provocation}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-foreground"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Module 2
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className="inline-flex items-center gap-2 border border-foreground bg-foreground px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground"
                  >
                    Module 4: Proof <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </section>
            )}

            {/* MODULE 4: PROOF */}
            {step === 4 && (
              <section className="space-y-8">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
                    Module 04 · Proof (Evidence)
                  </p>
                  <h1 className="font-editorial mt-3 text-3xl font-light sm:text-4xl">
                    You&apos;ve told us how you think. Now let&apos;s look at what
                    you&apos;ve actually done.
                  </h1>
                </div>

                {/* 4A Strengths */}
                <div className="space-y-3 border border-border bg-surface p-5">
                  <span className="text-[11px] uppercase tracking-[0.18em] text-accent">
                    4A · Unfair Fluency
                  </span>
                  <p className="text-xs text-muted">
                    What feels almost embarrassingly easy to you, but other people
                    find genuinely hard?
                  </p>
                  <div className="flex gap-2">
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
                      placeholder="Type a strength and press Enter"
                      className="flex-1 border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!strengthInput.trim()) return;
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
                      }}
                      className="border border-border-strong px-3 py-2 text-xs hover:border-foreground"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {workspace.skeleton.proof.strengths.map((s) => (
                      <span
                        key={s}
                        className="inline-flex items-center gap-2 border border-border-strong bg-background px-2.5 py-1 text-xs"
                      >
                        {s}
                        <button
                          type="button"
                          onClick={() =>
                            updateSkeleton((sk) => ({
                              ...sk,
                              proof: {
                                ...sk.proof,
                                strengths: sk.proof.strengths.filter(
                                  (x) => x !== s,
                                ),
                              },
                            }))
                          }
                          className="text-muted hover:text-foreground"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* 4B Proof Inventory */}
                <div className="space-y-4 border border-border bg-surface p-5">
                  <span className="text-[11px] uppercase tracking-[0.18em] text-accent">
                    4B · Proof Moments (3 crisp sentences each)
                  </span>
                  <p className="text-xs text-muted">
                    Doesn&apos;t have to be famous. Doesn&apos;t have to be
                    finished. Just real.
                  </p>
                  {workspace.skeleton.proof.moments.map((m, idx) => (
                    <div
                      key={idx}
                      className="space-y-2 border border-border bg-background/60 p-3.5"
                    >
                      <p className="text-[10px] uppercase tracking-[0.16em] text-muted">
                        Moment 0{idx + 1}
                      </p>
                      <input
                        type="text"
                        value={m.situation}
                        onChange={(e) =>
                          updateSkeleton((sk) => {
                            const next = [...sk.proof.moments];
                            next[idx] = { ...next[idx], situation: e.target.value };
                            return { ...sk, proof: { ...sk.proof, moments: next } };
                          })
                        }
                        placeholder="What was the situation? (1 sentence)"
                        className="w-full border border-border bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
                      />
                      <input
                        type="text"
                        value={m.action}
                        onChange={(e) =>
                          updateSkeleton((sk) => {
                            const next = [...sk.proof.moments];
                            next[idx] = { ...next[idx], action: e.target.value };
                            return { ...sk, proof: { ...sk.proof, moments: next } };
                          })
                        }
                        placeholder="What did you specifically do? (1 sentence)"
                        className="w-full border border-border bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
                      />
                      <input
                        type="text"
                        value={m.outcome}
                        onChange={(e) =>
                          updateSkeleton((sk) => {
                            const next = [...sk.proof.moments];
                            next[idx] = { ...next[idx], outcome: e.target.value };
                            return { ...sk, proof: { ...sk.proof, moments: next } };
                          })
                        }
                        placeholder="What changed because of it? (1 sentence)"
                        className="w-full border border-border bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
                      />
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-3">
                    {workspace.skeleton.proof.moments.length < 3 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSkeleton((sk) => ({
                            ...sk,
                            proof: {
                              ...sk.proof,
                              moments: [
                                ...sk.proof.moments,
                                { situation: "", action: "", outcome: "" },
                              ],
                            },
                          }))
                        }
                        className="text-xs text-muted hover:text-foreground"
                      >
                        + Add another moment
                      </button>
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
                              capabilitySignature: String(
                                data.capabilitySignature,
                              ),
                            },
                          }));
                        }
                      }}
                      className="inline-flex items-center gap-1.5 border border-border-strong px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent"
                    >
                      <Sparkles className="h-3 w-3 text-accent" />
                      Extract Capability Signature
                    </button>
                  </div>
                  {workspace.skeleton.proof.capabilitySignature && (
                    <p className="border-l-2 border-accent pl-3 text-xs leading-relaxed text-foreground">
                      {workspace.skeleton.proof.capabilitySignature}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-foreground"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Module 3
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep(5);
                      if (!workspace.skeleton.voiceDraft.positioningDraft) {
                        void handleGenerateVoiceDraft();
                      }
                    }}
                    className="inline-flex items-center gap-2 border border-foreground bg-foreground px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground"
                  >
                    Module 5: Reveal Voice Draft{" "}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </section>
            )}

            {/* MODULE 5: VOICE DRAFT (THE REVEAL) */}
            {step === 5 && (
              <section className="space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
                      Module 05 · Voice Draft Reveal
                    </p>
                    <h1 className="font-editorial mt-3 text-3xl font-light sm:text-4xl">
                      This is what you&apos;re working with.
                    </h1>
                    <p className="mt-2 text-xs text-muted">
                      It was already there. We just made it visible. Edit any
                      line until it sounds unmistakably like you.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction === "voice_draft"}
                    onClick={handleGenerateVoiceDraft}
                    className="inline-flex items-center gap-1.5 border border-border-strong px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent disabled:opacity-50"
                  >
                    {busyAction === "voice_draft" ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3 text-accent" />
                    )}
                    Synthesize / Refresh Reveal
                  </button>
                </div>

                {/* 5A Capability Signature */}
                <div className="border border-border bg-surface p-5 space-y-2">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-muted">
                    5A · Capability Signature
                  </span>
                  <textarea
                    rows={2}
                    value={workspace.skeleton.voiceDraft.capabilitySignature}
                    onChange={(e) =>
                      updateSkeleton((sk) => ({
                        ...sk,
                        voiceDraft: {
                          ...sk.voiceDraft,
                          capabilitySignature: e.target.value,
                        },
                      }))
                    }
                    className="w-full border border-border bg-background px-3 py-2 text-xs leading-relaxed text-foreground focus:border-accent focus:outline-none"
                  />
                </div>

                {/* 5B Positioning Draft */}
                <div className="border border-border bg-surface p-5 space-y-2">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-muted">
                    5B · Positioning Draft (Plain Spoken Language)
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
                    className="w-full border border-border bg-background px-3 py-2.5 text-xs leading-relaxed text-foreground focus:border-accent focus:outline-none"
                  />
                </div>

                {/* 5C POV Statement */}
                <div className="border border-accent/40 bg-surface-elevated p-5 space-y-2">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-accent">
                    5C · Point of View Statement (The Spine)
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
                    className="font-editorial w-full border border-border bg-background px-3.5 py-3 text-base font-light text-foreground focus:border-accent focus:outline-none"
                  />
                </div>

                {/* 5D 3-Word Bio Backbone */}
                <div className="border border-border bg-surface p-5 space-y-4">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-muted">
                    5D · The 3-Word Bio Backbone
                  </span>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {(
                      [
                        ["coreSkill", "Core Skill"],
                        ["differentiator", "Differentiator"],
                        ["impact", "Impact"],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key} className="space-y-1.5">
                        <label className="text-[10px] uppercase tracking-[0.14em] text-muted">
                          {label}
                        </label>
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
                          className="w-full border border-border-strong bg-background px-3 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
                        />
                        {bioAlternatives[key].length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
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
                                className="border border-border px-1.5 py-0.5 text-[10px] text-muted hover:border-accent hover:text-foreground"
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

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-foreground"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Module 4
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === "enter_studio"}
                    onClick={handleFinishAndEnterStudio}
                    className="inline-flex items-center gap-2 border border-foreground bg-foreground px-6 py-3 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground disabled:opacity-50"
                  >
                    {busyAction === "enter_studio" ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Drafting Signature POV Post…
                      </>
                    ) : (
                      <>
                        Enter 3-Panel Studio &amp; Draft POV Post
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </section>
            )}
          </div>
        </main>

        {/* Right Living Brand Skeleton Panel (40%) */}
        <div className="lg:col-span-5 xl:col-span-4">
          <BrandSkeletonPanel
            activeStep={step}
            observedIdentity={workspace.observedIdentity}
            skeleton={workspace.skeleton}
            totalCostUsd={totalCostUsd}
            lastModelUsed={lastModelUsed}
          />
        </div>
      </div>
    </div>
  );
}
