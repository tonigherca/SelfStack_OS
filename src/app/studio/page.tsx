"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  ShieldAlert,
  CheckCircle2,
  Plus,
  Loader2,
  Trash2,
  Wand2,
  FileText,
  Radio,
  Compass,
  BookOpen,
  Copy,
  Check,
  History,
  Download,
  Settings,
  X,
  FolderKanban,
  Inbox,
  Image as ImageIcon,
  CalendarClock,
  Radar,
  Paperclip,
  Archive,
  Shuffle,
} from "lucide-react";
import { exportFoundationMarkdown } from "@/core/export/markdown";
import {
  computeNextReleaseSlot,
  createDefaultPresenceRhythm,
  getCurrentIsoWeekKey,
} from "@/core/cadence/platforms";
import { WorkStackSurface } from "@/components/studio/WorkStackSurface";
import { ReleaseQueueSurface } from "@/components/studio/ReleaseQueueSurface";
import { EngagementRadarSurface } from "@/components/studio/EngagementRadarSurface";
import { ThemeToggle } from "@/components/ThemeToggle";
import { FounderIdentityCard } from "@/components/visuals/FounderIdentityCard";
import { PostVisualStudio } from "@/components/visuals/PostVisualStudio";
import type {
  PostVisualSpec,
  Recognition,
  RichnessLevel,
  StudioDraft,
  VoiceDriftResult,
  WorkBucket,
  WorkSeed,
} from "@/core/domain/types";
import type { SignalCluster } from "@/core/demo/sample-founder";
import { getAuthHeaders, getBackendClient, hasBackendConfig } from "@/lib/backend-client";
import {
  createDemoWorkspace,
  createEmptyWorkspace,
  discardRecognitionInCloud,
  insertRecognitionInCloud,
  insertWorkSeedInCloud,
  loadLocalWorkspace,
  loadWorkspaceFromCloud,
  logUsageToCloud,
  saveLocalWorkspace,
  syncWorkspaceToCloud,
  updateWorkSeedStatusInCloud,
  upsertDraftInCloud,
  upsertWorkBucketInCloud,
  type UsageEntry,
  type WorkspaceState,
} from "@/lib/workspace-store";

type ActiveSurface =
  | { type: "signal"; id: string }
  | { type: "draft"; id: string }
  | { type: "foundation" }
  | { type: "workstack"; slug: string }
  | { type: "queue" }
  | { type: "radar" };

interface ConductorMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: string;
  recognitionId?: string;
  recognition?: { area: "trajectory" | "identity" | "capability"; statement: string };
  suggestedDraftUpdate?: { note: string; updatedContent: string };
}

function RichnessLabel({ level }: { level: RichnessLevel }) {
  const map: Record<RichnessLevel, { label: string; cls: string }> = {
    empty: { label: "unformed", cls: "text-muted/60" },
    faint: { label: "faint", cls: "text-muted" },
    emerging: { label: "emerging", cls: "text-accent/85" },
    anchored: { label: "anchored", cls: "text-foreground" },
  };
  return (
    <span className={`text-[10px] uppercase tracking-[0.16em] ${map[level].cls}`}>
      {map[level].label}
    </span>
  );
}

function StudioInner() {
  const searchParams = useSearchParams();
  const isDemoQuery = searchParams.get("demo") === "1";

  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    isDemoQuery ? createDemoWorkspace() : createEmptyWorkspace(),
  );
  const [hydrated, setHydrated] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [mobilePane, setMobilePane] = useState<"nav" | "workspace" | "conductor">("workspace");
  const [activeSurface, setActiveSurface] = useState<ActiveSurface>({
    type: "foundation",
  });

  useEffect(() => {
    setMobilePane("workspace");
  }, [activeSurface]);

  // Draft editing, selection, history, copy & telemetry popover
  const [selectedPassage, setSelectedPassage] = useState<string>("");
  const [driftBusy, setDriftBusy] = useState(false);
  const [draftGenBusy, setDraftGenBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [visualBusy, setVisualBusy] = useState(false);
  const [activeVisualSpec, setActiveVisualSpec] =
    useState<PostVisualSpec | null>(null);
  const [attachedMdName, setAttachedMdName] = useState<string | null>(null);
  const [attachedMdText, setAttachedMdText] = useState<string>("");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveInput, setArchiveInput] = useState("");
  const [archiveBusy, setArchiveBusy] = useState(false);

  // Seedfeed Drop & New Work Bucket state
  const [seedDropOpen, setSeedDropOpen] = useState(false);
  const [seedTab, setSeedTab] = useState<"single" | "batch">("single");
  const [seedText, setSeedText] = useState("");
  const [seedUrl, setSeedUrl] = useState("");
  const [seedImageDataUrl, setSeedImageDataUrl] = useState<string | null>(null);
  const [seedImageName, setSeedImageName] = useState<string | null>(null);
  const [batchText, setBatchText] = useState("");
  const [seedMode, setSeedMode] = useState<"auto" | "story" | "work">("auto");
  const [seedBusy, setSeedBusy] = useState(false);
  const [newBucketOpen, setNewBucketOpen] = useState(false);
  const [newBucketName, setNewBucketName] = useState("");
  const [newBucketIntent, setNewBucketIntent] = useState("");

  // Bookmarklet query param capture (?seedUrl=...&seedText=...)
  useEffect(() => {
    const qUrl = searchParams.get("seedUrl");
    const qText = searchParams.get("seedText");
    if (qUrl || qText) {
      if (qUrl) setSeedUrl(qUrl);
      if (qText) setSeedText(qText);
      setSeedTab("single");
      setSeedDropOpen(true);
    }
  }, [searchParams]);
  const [driftMeta, setDriftMeta] = useState<{
    embeddingModel?: string;
    summary?: string;
  }>({});

  // Conductor chat state
  const [messages, setMessages] = useState<ConductorMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [conductorBusy, setConductorBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, [activeSurface]);

  // Hydrate workspace (demo query -> demo; else cloud if signed in -> else localStorage -> else demo fallback)
  useEffect(() => {
    let active = true;
    async function init() {
      if (isDemoQuery) {
        const demo = createDemoWorkspace();
        if (!active) return;
        setWorkspace(demo);
        setActiveSurface({ type: "draft", id: demo.drafts[0].id });
        setHydrated(true);
        return;
      }

      if (hasBackendConfig()) {
        try {
          const { data } = await getBackendClient().auth.getSession();
          if (active && data?.session?.user?.email) {
            setSignedInEmail(data.session.user.email);
            const cloud = await loadWorkspaceFromCloud();
            if (active && cloud) {
              const merged = { ...createEmptyWorkspace(), ...cloud };
              setWorkspace(merged);
              if (merged.drafts[0]) {
                setActiveSurface({ type: "draft", id: merged.drafts[0].id });
              }
              setHydrated(true);
              return;
            }
          }
        } catch {
          // Fall back to local
        }
      }

      const local = loadLocalWorkspace();
      if (active) {
        if (local && (local.onboardingCompleted || local.observedIdentity || local.drafts.length > 0)) {
          setWorkspace(local);
          if (local.drafts[0]) {
            setActiveSurface({ type: "draft", id: local.drafts[0].id });
          } else {
            setActiveSurface({ type: "foundation" });
          }
        } else {
          // Friendly fallback so /studio is never a broken blank screen
          const demo = createDemoWorkspace();
          setWorkspace(demo);
          setActiveSurface({ type: "draft", id: demo.drafts[0].id });
        }
        setHydrated(true);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [isDemoQuery]);

  // Persist local changes
  useEffect(() => {
    if (hydrated && workspace.mode === "live") {
      saveLocalWorkspace(workspace);
    }
  }, [workspace, hydrated]);

  // Opening orientation brief from the Conductor (never a blank slate)
  useEffect(() => {
    if (!hydrated || messages.length > 0) return;
    const stalledCount = workspace.drafts.filter(
      (d) => d.status === "stalled",
    ).length;
    const liveCount = workspace.drafts.filter(
      (d) => d.status === "published",
    ).length;
    const signalCount = workspace.signals.length;
    const founderLabel = workspace.displayName || "Builder";

    const brief =
      workspace.mode === "demo"
        ? `Orientation for ${founderLabel} (Sample Founder): ${workspace.drafts.length} drafts in Studio (${stalledCount} stalled and ready for a Voice Drift check), ${signalCount} high-signal clusters waiting in Now. Open any draft or signal on the left — I'm already oriented to what's in front of you.`
        : `Here's where things stand: ${liveCount} live, ${workspace.drafts.length - liveCount} sitting in Studio, and ${signalCount} signal clusters ready to turn into posts. Open anything on the left — or tell me what's blocking you from hitting publish.`;

    setMessages([
      {
        id: "brief-0",
        role: "assistant",
        content: brief,
        mode: "reflection",
      },
    ]);
  }, [hydrated, messages.length, workspace]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const activeDraft: StudioDraft | undefined =
    activeSurface.type === "draft"
      ? workspace.drafts.find((d) => d.id === activeSurface.id)
      : undefined;

  const activeSignal: SignalCluster | undefined =
    activeSurface.type === "signal"
      ? workspace.signals.find((s) => s.id === activeSurface.id)
      : undefined;

  const activeWorkBucket: WorkBucket | undefined =
    activeSurface.type === "workstack"
      ? (workspace.workBuckets ?? []).find((b) => b.slug === activeSurface.slug)
      : undefined;

  const conductorMode =
    activeSurface.type === "signal"
      ? "Discovery"
      : activeSurface.type === "draft"
        ? "Articulation"
        : activeSurface.type === "workstack"
          ? "WorkStack"
          : activeSurface.type === "queue"
            ? "Cadence"
            : activeSurface.type === "radar"
              ? "Radar"
              : "Reflection";

  const totalCostUsd = useMemo(
    () => workspace.usageLogs.reduce((sum, u) => sum + u.estimatedCostUsd, 0),
    [workspace.usageLogs],
  );

  // Ambient portrait resolution (1-4 rings lit based on Foundation richness)
  const anchoredLayers = useMemo(() => {
    const sk = workspace.skeleton;
    return [
      sk.direction.richness,
      sk.identity.richness,
      sk.reference.richness,
      sk.proof.richness,
      sk.voiceDraft.richness,
    ].filter((r) => r === "anchored" || r === "emerging").length;
  }, [workspace.skeleton]);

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

  function updateDraft(
    id: string,
    patch: Partial<StudioDraft>,
    snapshotNote?: string,
  ) {
    setWorkspace((prev) => {
      let updatedTarget: StudioDraft | undefined;
      const drafts = prev.drafts.map((d) => {
        if (d.id !== id) return d;
        const versionHistory =
          snapshotNote && patch.content && patch.content !== d.content
            ? [
                {
                  timestamp: new Date().toISOString(),
                  note: snapshotNote,
                  content: d.content,
                },
                ...(d.versionHistory ?? []),
              ].slice(0, 12)
            : d.versionHistory;
        updatedTarget = {
          ...d,
          ...patch,
          versionHistory,
          updatedAt: new Date().toISOString(),
        };
        return updatedTarget;
      });
      if (updatedTarget && prev.mode === "live") {
        void upsertDraftInCloud(updatedTarget, prev.mode).then((cloudId) => {
          if (cloudId && updatedTarget && !updatedTarget.cloudId) {
            setWorkspace((curr) => ({
              ...curr,
              drafts: curr.drafts.map((item) =>
                item.id === id ? { ...item, cloudId } : item,
              ),
            }));
          }
        });
      }
      return { ...prev, drafts };
    });
  }

  function discardRecognition(recId: string) {
    setWorkspace((prev) => {
      const target = prev.recognitions.find((r) => r.id === recId);
      if (target?.cloudId) {
        void discardRecognitionInCloud(target.cloudId, prev.mode);
      }
      return {
        ...prev,
        recognitions: prev.recognitions.map((r) =>
          r.id === recId ? { ...r, status: "discarded" } : r,
        ),
      };
    });
  }

  function handleCopyDraft() {
    if (!activeDraft || typeof navigator === "undefined") return;
    void navigator.clipboard.writeText(activeDraft.content);
    setCopiedId(activeDraft.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  function handleExportFoundationMd() {
    const md = exportFoundationMarkdown(workspace);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(workspace.displayName || "selfstack").toLowerCase().replace(/\s+/g, "-")}-foundation.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleCreateBucket(e: React.FormEvent) {
    e.preventDefault();
    const name = newBucketName.trim();
    if (!name) return;
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const bucket: WorkBucket = {
      id: `wb-${Date.now()}`,
      slug: slug || `bucket-${Date.now()}`,
      name,
      intent: newBucketIntent.trim(),
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => {
      const exists = (prev.workBuckets ?? []).some((b) => b.slug === bucket.slug);
      if (exists) return prev;
      void upsertWorkBucketInCloud(bucket, prev.mode);
      return {
        ...prev,
        workBuckets: [...(prev.workBuckets ?? []), bucket],
      };
    });
    setNewBucketName("");
    setNewBucketIntent("");
    setNewBucketOpen(false);
    setActiveSurface({ type: "workstack", slug: bucket.slug });
  }

  function handleUpdateBucket(slug: string, patch: Partial<WorkBucket>) {
    setWorkspace((prev) => {
      let updated: WorkBucket | undefined;
      const workBuckets = (prev.workBuckets ?? []).map((b) => {
        if (b.slug !== slug) return b;
        updated = { ...b, ...patch };
        return updated;
      });
      if (updated) {
        void upsertWorkBucketInCloud(updated, prev.mode);
      }
      return { ...prev, workBuckets };
    });
  }

  function handleUpdateWorkSeedStatus(
    seedId: string,
    status: WorkSeed["status"],
  ) {
    setWorkspace((prev) => {
      const target = (prev.workSeeds ?? []).find((s) => s.id === seedId);
      if (target?.cloudId) {
        void updateWorkSeedStatusInCloud(target.cloudId, status, prev.mode);
      }
      return {
        ...prev,
        workSeeds: (prev.workSeeds ?? []).map((s) =>
          s.id === seedId ? { ...s, status } : s,
        ),
      };
    });
  }

  function handleGraduateWorkSeedToStory(seed: WorkSeed) {
    const newCluster: SignalCluster = {
      id: `sig-grad-${Date.now()}`,
      title: seed.title,
      pillar: `From WorkStack · ${seed.bucketSlug}`,
      relevance: "high",
      summary: `${seed.takeaway} ${seed.whyItMatters}`.trim(),
      rawItems: [
        {
          source: seed.sourceUrl || `WorkStack (${seed.bucketSlug})`,
          excerpt: seed.rawText || seed.takeaway,
        },
      ],
    };
    setWorkspace((prev) => {
      if (seed.cloudId) {
        void updateWorkSeedStatusInCloud(seed.cloudId, "graduated", prev.mode);
      }
      return {
        ...prev,
        signals: [newCluster, ...prev.signals],
        workSeeds: (prev.workSeeds ?? []).map((s) =>
          s.id === seed.id ? { ...s, status: "graduated" } : s,
        ),
      };
    });
    setActiveSurface({ type: "signal", id: newCluster.id });
  }

  async function handleSeedImageFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setError("Please choose a PNG, JPEG, or WebP image.");
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read image."));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("Invalid image file."));
          img.onload = () => {
            const maxDim = 1400;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext("2d");
            if (!ctx) return reject(new Error("Canvas unavailable."));
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", 0.85));
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });
      setSeedImageDataUrl(dataUrl);
      setSeedImageName(file.name || "pasted-screenshot.jpg");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process image.");
    }
  }

  async function handleSeedTranscriptFile(file: File) {
    const raw = await file.text();
    // Strip SRT/VTT sequence numbers and timestamps if it's a subtitle file
    const cleaned = raw
      .replace(/^WEBVTT.*$/gm, "")
      .replace(/^\d+\s*$/gm, "")
      .replace(/\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[.,]\d{3}.*$/gm, "")
      .replace(/\n{2,}/g, "\n")
      .trim()
      .slice(0, 10000);
    setSeedText((prev) => (prev ? `${prev}\n\n${cleaned}` : cleaned));
  }

  const isYouTubeSeedUrl = /(?:youtube\.com\/watch\?[^#\s]*v=|youtu\.be\/|youtube\.com\/shorts\/)/i.test(
    `${seedUrl} ${seedText}`,
  );

  async function handleSubmitSeed(e: React.FormEvent) {
    e.preventDefault();
    if ((!seedText.trim() && !seedImageDataUrl && !isYouTubeSeedUrl) || seedBusy) {
      return;
    }
    setError(null);
    setSeedBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/seeds/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          rawText: seedText.trim(),
          sourceUrl: seedUrl.trim() || undefined,
          imageDataUrl: seedImageDataUrl || undefined,
          mode: seedMode,
          buckets: (workspace.workBuckets ?? []).map((b) => ({
            slug: b.slug,
            name: b.name,
            intent: b.intent,
            webhookUrl: b.webhookUrl,
          })),
          foundationContext: {
            povStatement: workspace.skeleton.voiceDraft.povStatement,
            contrarianBelief: workspace.skeleton.identity.contrarianBelief,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Seed triage failed.");
        return;
      }
      recordUsage(json.usage);
      const t = json.triage;
      const combinedRaw = [
        seedText.trim(),
        t.extractedMediaNotes ? `[Extracted from ${t.mediaKind === "image" ? "Image" : "Video"}]: ${t.extractedMediaNotes}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      if (t.destination === "story") {
        const newSig: SignalCluster = {
          id: `sig-${Date.now()}`,
          title: t.title || seedText.slice(0, 60) || "Visual / Video Signal",
          pillar: t.pillar || "StoryStack Signal",
          relevance: "high",
          summary: t.summary || t.takeaway || "",
          rawItems: [
            {
              source:
                seedUrl.trim() ||
                (seedImageName ? `Image: ${seedImageName}` : "Seedfeed Drop"),
              excerpt: combinedRaw || t.takeaway || "",
            },
          ],
        };
        setWorkspace((prev) => ({
          ...prev,
          signals: [newSig, ...prev.signals],
        }));
        setActiveSurface({ type: "signal", id: newSig.id });
      } else {
        const targetSlug =
          t.bucketSlug ||
          (workspace.workBuckets?.[0]?.slug ?? "skills-and-offerings");
        const newSeed: WorkSeed = {
          id: `ws-${Date.now()}`,
          bucketSlug: targetSlug,
          title: t.title || seedText.slice(0, 60) || "Visual / Video Seed",
          sourceUrl: seedUrl.trim() || undefined,
          rawText: combinedRaw || t.takeaway || "",
          takeaway: t.takeaway || combinedRaw,
          whyItMatters: t.whyItMatters || "",
          status: "unread",
          createdAt: new Date().toISOString(),
        };

        setWorkspace((prev) => {
          let nextBuckets = prev.workBuckets ?? [];
          if (
            !nextBuckets.some((b) => b.slug === targetSlug) &&
            t.suggestedNewBucket
          ) {
            const nb: WorkBucket = {
              id: `wb-${Date.now()}`,
              slug: targetSlug,
              name: t.suggestedNewBucket.name || targetSlug,
              intent: t.suggestedNewBucket.intent || "",
              createdAt: new Date().toISOString(),
            };
            nextBuckets = [...nextBuckets, nb];
            void upsertWorkBucketInCloud(nb, prev.mode);
          }
          if (prev.mode === "live") {
            void insertWorkSeedInCloud(newSeed, prev.mode).then((cloudId) => {
              if (cloudId) {
                setWorkspace((curr) => ({
                  ...curr,
                  workSeeds: (curr.workSeeds ?? []).map((s) =>
                    s.id === newSeed.id ? { ...s, cloudId } : s,
                  ),
                }));
              }
            });
          }
          return {
            ...prev,
            workBuckets: nextBuckets,
            workSeeds: [newSeed, ...(prev.workSeeds ?? [])],
          };
        });
        setActiveSurface({ type: "workstack", slug: targetSlug });
      }

      setSeedText("");
      setSeedUrl("");
      setSeedImageDataUrl(null);
      setSeedImageName(null);
      setSeedDropOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not triage seed.");
    } finally {
      setSeedBusy(false);
    }
  }

  async function handleGeneratePostVisual() {
    if (!activeDraft || visualBusy) return;
    setError(null);
    setVisualBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/visuals/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          title: activeDraft.title,
          content: activeDraft.content,
          povStatement: workspace.skeleton.voiceDraft.povStatement,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not generate post visual.");
        return;
      }
      recordUsage(json.usage);
      setActiveVisualSpec(json.spec);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate post visual.",
      );
    } finally {
      setVisualBusy(false);
    }
  }

  async function handleRunVoiceDrift() {
    if (!activeDraft) return;
    setError(null);
    setDriftBusy(true);
    try {
      const voiceAnchor = [
        workspace.archiveVoiceBaseline?.voiceBaselineSummary,
        workspace.skeleton.voiceDraft.povStatement,
        workspace.skeleton.voiceDraft.positioningDraft,
        workspace.observedIdentity?.observed_identity.voice_profile.tone,
        workspace.skeleton.identity.contrarianBelief,
      ]
        .filter(Boolean)
        .join("\n");

      const headers = await getAuthHeaders();
      const res = await fetch("/api/voice-drift", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          draftContent: activeDraft.content,
          voiceAnchor:
            voiceAnchor ||
            "Direct, unsentimental, evidence-first technical founder voice.",
          rejectedIdentity: workspace.skeleton.identity.rejectedIdentity,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Voice drift check failed.");
        return;
      }
      recordUsage(json.usage);
      const driftResult: VoiceDriftResult = {
        authenticityScore: json.authenticityScore,
        flaggedPassages: json.flaggedPassages ?? [],
      };
      setDriftMeta({
        embeddingModel: json.embeddingModel,
        summary: json.summary,
      });
      updateDraft(activeDraft.id, { voiceDrift: driftResult });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voice drift check failed.");
    } finally {
      setDriftBusy(false);
    }
  }

  async function handleGenerateDraft(
    kind: "signature_pov" | "post" | "linkedin_about",
    topic?: string,
  ) {
    setError(null);
    setDraftGenBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/drafts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          kind,
          topic,
          foundationContext: {
            displayName: workspace.displayName,
            observedIdentity:
              workspace.observedIdentity?.observed_identity ?? null,
            skeleton: workspace.skeleton,
            recognitions: workspace.recognitions.filter(
              (r) => r.status !== "discarded",
            ),
          },
          engine: workspace.preferredEngine,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Draft generation failed.");
        return;
      }
      recordUsage(json.usage);
      const newDraft: StudioDraft = {
        id: `draft-${Date.now()}`,
        title: json.artifact?.title || "Untitled Draft",
        kind,
        content: json.artifact?.content || "",
        status: "in_progress",
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((prev) => {
        const next = {
          ...prev,
          drafts: [newDraft, ...prev.drafts],
        };
        if (prev.mode === "live") {
          void upsertDraftInCloud(newDraft, prev.mode).then((cloudId) => {
            if (cloudId) {
              setWorkspace((curr) => ({
                ...curr,
                drafts: curr.drafts.map((d) =>
                  d.id === newDraft.id ? { ...d, cloudId } : d,
                ),
              }));
            }
          });
        }
        return next;
      });
      setActiveSurface({ type: "draft", id: newDraft.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate draft.");
    } finally {
      setDraftGenBusy(false);
    }
  }

  async function handleSubmitBatchSeeds(e: React.FormEvent) {
    e.preventDefault();
    if (!batchText.trim() || seedBusy) return;
    setError(null);
    setSeedBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/seeds/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          rawBatch: batchText.trim(),
          buckets: (workspace.workBuckets ?? []).map((b) => ({
            slug: b.slug,
            name: b.name,
            intent: b.intent,
          })),
          foundationContext: {
            povStatement: workspace.skeleton.voiceDraft.povStatement,
            contrarianBelief: workspace.skeleton.identity.contrarianBelief,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Batch triage failed.");
        return;
      }
      recordUsage(json.usage);

      const newSignals: SignalCluster[] = [];
      const newWorkSeeds: WorkSeed[] = [];
      const newBuckets: WorkBucket[] = [];
      const existingSlugs = new Set(
        (workspace.workBuckets ?? []).map((b) => b.slug),
      );

      for (const item of json.items ?? []) {
        if (item.destination === "story") {
          newSignals.push({
            id: `sig-b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: item.title,
            pillar: item.pillar || "StoryStack Signal",
            relevance: "high",
            summary: `${item.takeaway} ${item.whyItMatters}`.trim(),
            rawItems: [
              {
                source: item.sourceUrl || "Batch Seedfeed",
                excerpt: item.rawText || item.takeaway,
              },
            ],
          });
        } else {
          const slug =
            item.bucketSlug ||
            workspace.workBuckets?.[0]?.slug ||
            "skills-and-offerings";
          if (!existingSlugs.has(slug)) {
            existingSlugs.add(slug);
            const nb: WorkBucket = {
              id: `wb-${Date.now()}-${slug}`,
              slug,
              name: slug
                .split("-")
                .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
                .join(" "),
              intent: item.whyItMatters || "",
              createdAt: new Date().toISOString(),
            };
            newBuckets.push(nb);
            void upsertWorkBucketInCloud(nb, workspace.mode);
          }
          const ws: WorkSeed = {
            id: `ws-b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            bucketSlug: slug,
            title: item.title,
            sourceUrl: item.sourceUrl || undefined,
            rawText: item.rawText || item.takeaway,
            takeaway: item.takeaway,
            whyItMatters: item.whyItMatters || "",
            status: "unread",
            createdAt: new Date().toISOString(),
          };
          newWorkSeeds.push(ws);
          if (workspace.mode === "live") {
            void insertWorkSeedInCloud(ws, workspace.mode);
          }
        }
      }

      setWorkspace((prev) => ({
        ...prev,
        signals: [...newSignals, ...prev.signals],
        workBuckets: [...(prev.workBuckets ?? []), ...newBuckets],
        workSeeds: [...newWorkSeeds, ...(prev.workSeeds ?? [])],
      }));

      if (newWorkSeeds[0]) {
        setActiveSurface({
          type: "workstack",
          slug: newWorkSeeds[0].bucketSlug,
        });
      } else if (newSignals[0]) {
        setActiveSurface({ type: "signal", id: newSignals[0].id });
      }

      setBatchText("");
      setSeedDropOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch triage failed.");
    } finally {
      setSeedBusy(false);
    }
  }

  async function handleImportArchive(e: React.FormEvent) {
    e.preventDefault();
    if (!archiveInput.trim() || archiveBusy) return;
    setError(null);
    setArchiveBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/archive/import", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ rawArchive: archiveInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Archive import failed.");
        return;
      }
      recordUsage(json.usage);
      const a = json.archive;
      const newRec: Recognition = {
        id: `rec-arch-${Date.now()}`,
        area: "identity",
        statement: a.recognitionStatement || a.voiceBaselineSummary,
        status: "provisional",
        createdAt: new Date().toISOString(),
      };
      setWorkspace((prev) => {
        const next: WorkspaceState = {
          ...prev,
          archiveVoiceBaseline: {
            postCountEstimate: a.postCountEstimate ?? 0,
            voiceBaselineSummary: a.voiceBaselineSummary ?? "",
            signaturePatterns: a.signaturePatterns ?? [],
            recurringThemes: a.recurringThemes ?? [],
            strongestProofSnippet: a.strongestProofSnippet ?? "",
          },
          recognitions: [newRec, ...prev.recognitions],
        };
        void syncWorkspaceToCloud(next);
        return next;
      });
      setArchiveInput("");
      setArchiveOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Archive import failed.");
    } finally {
      setArchiveBusy(false);
    }
  }

  function handleCycleThread() {
    const candidates: ActiveSurface[] = [
      ...studioDrafts.map((d) => ({ type: "draft" as const, id: d.id })),
      ...workspace.signals.map((s) => ({ type: "signal" as const, id: s.id })),
    ];
    if (candidates.length <= 1) return;
    const currentIdx = candidates.findIndex(
      (c) =>
        c.type === activeSurface.type &&
        "id" in c &&
        "id" in activeSurface &&
        c.id === activeSurface.id,
    );
    const next = candidates[(currentIdx + 1) % candidates.length];
    setActiveSurface(next);
  }

  function incrementWeeklyPresence(field: "comments" | "connections") {
    const currentWeek = getCurrentIsoWeekKey();
    const r = activeRhythm;
    const isSameWeek = r.weeklyLog.weekKey === currentWeek;
    setWorkspace((prev) => {
      const updated = {
        ...prev,
        presenceRhythm: {
          ...r,
          weeklyLog: {
            weekKey: currentWeek,
            comments:
              (isSameWeek ? r.weeklyLog.comments : 0) +
              (field === "comments" ? 1 : 0),
            connections:
              (isSameWeek ? r.weeklyLog.connections : 0) +
              (field === "connections" ? 1 : 0),
          },
        },
      };
      void syncWorkspaceToCloud(updated);
      return updated;
    });
  }

  async function handleSendConductor(
    customPrompt?: string,
    intent: "normal" | "unblock" = "normal",
  ) {
    const raw = (customPrompt ?? chatInput).trim();
    const text = attachedMdText
      ? `${raw || `Review the attached document (${attachedMdName}).`}\n\n[ATTACHED MARKDOWN: ${attachedMdName}]\n${attachedMdText.slice(0, 3200)}`
      : raw;
    if (!text || conductorBusy) return;
    setError(null);
    if (!customPrompt) setChatInput("");
    setAttachedMdName(null);
    setAttachedMdText("");

    const userMsg: ConductorMessage = {
      id: `m-${Date.now()}`,
      role: "user",
      content: text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setConductorBusy(true);

    try {
      const surfacePayload =
        activeSurface.type === "draft" && activeDraft
          ? {
              draftTitle: activeDraft.title,
              draftKind: activeDraft.kind,
              draftContent: activeDraft.content,
              voiceDrift: activeDraft.voiceDrift ?? null,
            }
          : activeSurface.type === "signal" && activeSignal
            ? { signal: activeSignal }
            : {
                foundation: workspace.skeleton,
                activeRecognitions: workspace.recognitions.filter(
                  (r) => r.status !== "discarded",
                ),
              };

      const headers = await getAuthHeaders();
      const res = await fetch("/api/conductor", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          message: text,
          history: messages.slice(-10).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          activeSurface:
            activeSurface.type === "workstack" ||
            activeSurface.type === "queue" ||
            activeSurface.type === "radar"
              ? "foundation"
              : activeSurface.type,
          surfacePayload:
            activeSurface.type === "workstack" && activeWorkBucket
              ? {
                  workBucket: activeWorkBucket,
                  seeds: (workspace.workSeeds ?? []).filter(
                    (s) => s.bucketSlug === activeWorkBucket.slug,
                  ),
                }
              : surfacePayload,
          selectedPassage: selectedPassage || undefined,
          foundationContext: {
            displayName: workspace.displayName,
            povStatement: workspace.skeleton.voiceDraft.povStatement,
            contrarianBelief: workspace.skeleton.identity.contrarianBelief,
            rejectedIdentity: workspace.skeleton.identity.rejectedIdentity,
            voiceTone:
              workspace.observedIdentity?.observed_identity.voice_profile.tone,
          },
          intent,
          engine: workspace.preferredEngine,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Conductor error.");
        return;
      }
      recordUsage(json.usage);

      let recognitionId: string | undefined;
      if (json.recognition?.statement) {
        recognitionId = `rec-${Date.now()}`;
        const newRec: Recognition = {
          id: recognitionId,
          area: json.recognition.area ?? "identity",
          statement: json.recognition.statement,
          status: "provisional",
          createdAt: new Date().toISOString(),
        };
        setWorkspace((prev) => {
          const next = {
            ...prev,
            recognitions: [newRec, ...prev.recognitions],
          };
          void syncWorkspaceToCloud(next);
          if (prev.mode === "live") {
            void insertRecognitionInCloud(newRec, prev.mode).then((cloudId) => {
              if (cloudId) {
                setWorkspace((curr) => ({
                  ...curr,
                  recognitions: curr.recognitions.map((r) =>
                    r.id === newRec.id ? { ...r, cloudId } : r,
                  ),
                }));
              }
            });
          }
          return next;
        });
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: json.reply || "",
          mode: json.mode,
          recognitionId,
          recognition: json.recognition ?? undefined,
          suggestedDraftUpdate: json.suggestedDraftUpdate ?? undefined,
        },
      ]);
      setSelectedPassage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Conductor unreachable.");
    } finally {
      setConductorBusy(false);
    }
  }

  function applyFlaggedSuggestion(excerpt: string, suggestion: string) {
    if (!activeDraft) return;
    const isCut = suggestion.toLowerCase().startsWith("cut");
    const nextContent = activeDraft.content.includes(excerpt)
      ? activeDraft.content
          .replace(excerpt, isCut ? "" : suggestion)
          .replace(/\n{3,}/g, "\n\n")
          .trim()
      : activeDraft.content;
    updateDraft(
      activeDraft.id,
      {
        content: nextContent,
        voiceDrift: activeDraft.voiceDrift
          ? {
              ...activeDraft.voiceDrift,
              flaggedPassages: activeDraft.voiceDrift.flaggedPassages.filter(
                (p) => p.excerpt !== excerpt,
              ),
            }
          : undefined,
      },
      `Before Voice Drift fix`,
    );
  }

  const studioDrafts = workspace.drafts.filter(
    (d) => d.status === "in_progress" || d.status === "stalled",
  );
  const queuedDrafts = workspace.drafts.filter((d) => d.status === "queued");
  const publishedDrafts = workspace.drafts.filter(
    (d) => d.status === "published",
  );
  const activeRhythm =
    workspace.presenceRhythm ?? createDefaultPresenceRhythm("linkedin");
  const runwayWeeks =
    activeRhythm.postsPerWeek > 0
      ? Number((queuedDrafts.length / activeRhythm.postsPerWeek).toFixed(1))
      : 0;
  const activeRecognitions = workspace.recognitions.filter(
    (r) => r.status !== "discarded",
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      {/* Top Studio Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setLeftCollapsed((c) => !c)}
            className="hidden p-1 text-muted hover:text-foreground lg:inline-flex"
            title={leftCollapsed ? "Expand navigation" : "Collapse navigation"}
          >
            {leftCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-accent" />
            <span className="text-[11px] uppercase tracking-[0.22em]">
              SelfStack
            </span>
          </Link>
          {workspace.mode === "demo" && (
            <span className="hidden truncate border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-accent md:inline-block">
              Sample Founder · Marcus Lind
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 text-[11px] sm:gap-3">
          <ThemeToggle compact />
          {/* Nova Pro vs Claude 5.5 Live Switcher */}
          <div className="hidden items-center border border-border sm:flex">
            <button
              type="button"
              onClick={() =>
                setWorkspace((p) => ({ ...p, preferredEngine: "nova" }))
              }
              className={`px-2 py-1 text-[10px] uppercase tracking-[0.12em] ${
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
              className={`px-2 py-1 text-[10px] uppercase tracking-[0.12em] ${
                workspace.preferredEngine === "claude"
                  ? "bg-accent text-background"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Claude 5.5
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTelemetryOpen((o) => !o)}
            className="hidden text-muted hover:text-foreground md:inline-flex md:items-center md:gap-1"
            title="Inspect live Amazon Bedrock model & cost breakdown"
          >
            Bedrock: <span className="text-foreground">${totalCostUsd.toFixed(5)}</span>
          </button>

          <Link
            href="/onboarding"
            className="hidden text-muted hover:text-foreground lg:inline"
          >
            Shaping Wizard
          </Link>
          <Link
            href="/settings"
            className="p-1 text-muted hover:text-foreground"
            title="Account & Workspace Settings"
          >
            <Settings className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/auth"
            className="whitespace-nowrap border border-border-strong px-2.5 py-1 text-foreground hover:border-foreground"
          >
            {signedInEmail ? signedInEmail.split("@")[0] : "Sign in"}
          </Link>
        </div>
      </header>

      {/* Mobile Pane Switcher (< lg) */}
      <div className="grid shrink-0 grid-cols-3 border-b border-border bg-surface text-[11px] uppercase tracking-[0.14em] lg:hidden">
        {(
          [
            ["nav", "Queue"],
            ["workspace", "Workspace"],
            ["conductor", "Conductor"],
          ] as const
        ).map(([pane, label]) => (
          <button
            key={pane}
            type="button"
            onClick={() => setMobilePane(pane)}
            className={`py-2.5 text-center transition-colors ${
              mobilePane === pane
                ? "border-b-2 border-accent text-foreground font-medium"
                : "text-muted hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Three-Panel Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT PANEL — Prioritized Work Queue */}
        <aside
          className={`${
            mobilePane === "nav" ? "flex w-full" : "hidden"
          } shrink-0 flex-col justify-between border-r border-border bg-surface/70 transition-all duration-200 lg:flex ${
            leftCollapsed ? "lg:w-14" : "lg:w-64"
          }`}
        >
          <div className="overflow-y-auto p-3 space-y-6">
            {/* NOW (STORYSTACK SIGNALS) */}
            <div>
              {!leftCollapsed && (
                <div className="flex items-center justify-between px-2">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-accent">
                    Now · StoryStack
                  </p>
                  <button
                    type="button"
                    onClick={() => setSeedDropOpen(true)}
                    className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline"
                    title="Drop a bookmark, URL, or note into the Seedfeed"
                  >
                    <Inbox className="h-3 w-3" /> + Seed
                  </button>
                </div>
              )}
              <div className="mt-2 space-y-1">
                {workspace.signals.map((sig) => {
                  const isActive =
                    activeSurface.type === "signal" &&
                    activeSurface.id === sig.id;
                  return (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() =>
                        setActiveSurface({ type: "signal", id: sig.id })
                      }
                      className={`flex w-full items-start gap-2.5 px-2 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? "bg-surface-elevated text-foreground border-l-2 border-accent"
                          : "text-muted hover:bg-surface-elevated/50 hover:text-foreground"
                      }`}
                    >
                      <Radio className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent/80" />
                      {!leftCollapsed && (
                        <span className="line-clamp-2 leading-snug">
                          {sig.title}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STUDIO */}
            <div>
              {!leftCollapsed && (
                <div className="flex items-center justify-between px-2">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted">
                    Studio
                  </p>
                  <button
                    type="button"
                    disabled={draftGenBusy}
                    onClick={() => handleGenerateDraft("post")}
                    title="Generate new post draft"
                    className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline disabled:opacity-50"
                  >
                    <Plus className="h-3 w-3" /> Post
                  </button>
                </div>
              )}
              <div className="mt-2 space-y-1">
                {studioDrafts.map((d) => {
                  const isActive =
                    activeSurface.type === "draft" && activeSurface.id === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        setActiveSurface({ type: "draft", id: d.id })
                      }
                      className={`flex w-full items-start gap-2.5 px-2 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? "bg-surface-elevated text-foreground border-l-2 border-accent"
                          : "text-muted hover:bg-surface-elevated/50 hover:text-foreground"
                      }`}
                    >
                      <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {!leftCollapsed && (
                        <div className="min-w-0 flex-1">
                          <p className="truncate">{d.title}</p>
                          <p className="text-[10px] text-muted/80">
                            {d.status === "stalled"
                              ? "needs voice check"
                              : d.kind.replace("_", " ")}
                          </p>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* FOUNDATION */}
            <div>
              {!leftCollapsed && (
                <p className="px-2 text-[10px] uppercase tracking-[0.2em] text-muted">
                  Foundation
                </p>
              )}
              <button
                type="button"
                onClick={() => setActiveSurface({ type: "foundation" })}
                className={`mt-2 flex w-full items-center gap-2.5 px-2 py-2 text-left text-xs transition-colors ${
                  activeSurface.type === "foundation"
                    ? "bg-surface-elevated text-foreground border-l-2 border-accent"
                    : "text-muted hover:bg-surface-elevated/50 hover:text-foreground"
                }`}
              >
                <Compass className="h-3.5 w-3.5 shrink-0" />
                {!leftCollapsed && (
                  <span>
                    Brand Foundation ({activeRecognitions.length})
                  </span>
                )}
              </button>
            </div>

            {/* WORKSTACK BUCKETS (DOWNSTREAM HANDOFF) */}
            <div>
              {!leftCollapsed && (
                <div className="flex items-center justify-between px-2">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted">
                    WorkStack
                  </p>
                  <button
                    type="button"
                    onClick={() => setNewBucketOpen((o) => !o)}
                    className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline"
                  >
                    <Plus className="h-3 w-3" /> Bucket
                  </button>
                </div>
              )}

              {!leftCollapsed && newBucketOpen && (
                <form
                  onSubmit={handleCreateBucket}
                  className="mt-2 space-y-1.5 border border-border bg-background/80 p-2.5"
                >
                  <input
                    type="text"
                    required
                    value={newBucketName}
                    onChange={(e) => setNewBucketName(e.target.value)}
                    placeholder="Bucket name (e.g. AI Video)"
                    className="w-full border border-border-strong bg-background px-2 py-1 text-[11px] focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newBucketIntent}
                    onChange={(e) => setNewBucketIntent(e.target.value)}
                    placeholder="1-line intent..."
                    className="w-full border border-border bg-background px-2 py-1 text-[11px] focus:border-accent focus:outline-none"
                  />
                  <div className="flex justify-end gap-2 pt-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setNewBucketOpen(false)}
                      className="text-muted hover:text-foreground"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="text-accent hover:underline"
                    >
                      Create
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-2 space-y-1">
                {(workspace.workBuckets ?? []).map((bucket) => {
                  const unread = (workspace.workSeeds ?? []).filter(
                    (s) =>
                      s.bucketSlug === bucket.slug && s.status === "unread",
                  ).length;
                  const isActive =
                    activeSurface.type === "workstack" &&
                    activeSurface.slug === bucket.slug;
                  return (
                    <button
                      key={bucket.id}
                      type="button"
                      onClick={() =>
                        setActiveSurface({
                          type: "workstack",
                          slug: bucket.slug,
                        })
                      }
                      className={`flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? "bg-surface-elevated text-foreground border-l-2 border-accent"
                          : "text-muted hover:bg-surface-elevated/50 hover:text-foreground"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                        {!leftCollapsed && (
                          <span className="truncate">{bucket.name}</span>
                        )}
                      </span>
                      {!leftCollapsed && unread > 0 && (
                        <span className="shrink-0 text-[10px] text-accent">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RELEASE QUEUE & CADENCE */}
            <div>
              {!leftCollapsed && (
                <p className="px-2 text-[10px] uppercase tracking-[0.2em] text-muted">
                  Cadence
                </p>
              )}
              <button
                type="button"
                onClick={() => setActiveSurface({ type: "queue" })}
                className={`mt-2 flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-xs transition-colors ${
                  activeSurface.type === "queue"
                    ? "bg-surface-elevated text-foreground border-l-2 border-accent"
                    : "text-muted hover:bg-surface-elevated/50 hover:text-foreground"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                  {!leftCollapsed && <span>Release Queue</span>}
                </span>
                {!leftCollapsed && (
                  <span className="shrink-0 text-[10px] text-accent">
                    {runwayWeeks}w
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveSurface({ type: "radar" })}
                className={`mt-1 flex w-full items-center gap-2.5 px-2 py-2 text-left text-xs transition-colors ${
                  activeSurface.type === "radar"
                    ? "bg-surface-elevated text-foreground border-l-2 border-accent"
                    : "text-muted hover:bg-surface-elevated/50 hover:text-foreground"
                }`}
              >
                <Radar className="h-3.5 w-3.5 shrink-0" />
                {!leftCollapsed && <span>Engagement Radar</span>}
              </button>
            </div>

            {/* PUBLISHED */}
            {publishedDrafts.length > 0 && (
              <div>
                {!leftCollapsed && (
                  <p className="px-2 text-[10px] uppercase tracking-[0.2em] text-muted">
                    Published
                  </p>
                )}
                <div className="mt-2 space-y-1">
                  {publishedDrafts.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        setActiveSurface({ type: "draft", id: d.id })
                      }
                      className="flex w-full items-center gap-2.5 px-2 py-1.5 text-left text-xs text-muted hover:text-foreground"
                    >
                      <BookOpen className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
                      {!leftCollapsed && (
                        <span className="truncate">{d.title}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Ambient Brand Portrait (bottom of Left Panel) */}
          <button
            type="button"
            onClick={() => setActiveSurface({ type: "foundation" })}
            className="flex items-center gap-3 border-t border-border p-3 text-left hover:bg-surface-elevated/50"
            title="View Foundation"
          >
            <svg
              viewBox="0 0 36 36"
              className="h-8 w-8 shrink-0"
              aria-hidden="true"
            >
              {[15, 11, 7, 3].map((r, i) => (
                <circle
                  key={r}
                  cx="18"
                  cy="18"
                  r={r}
                  fill="none"
                  stroke={i < anchoredLayers ? "#d4a373" : "rgba(244,240,232,0.16)"}
                  strokeWidth={i < anchoredLayers ? "1.3" : "0.8"}
                  strokeDasharray={i < anchoredLayers ? undefined : "2 2"}
                />
              ))}
            </svg>
            {!leftCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs text-foreground">
                  {workspace.displayName || "Your Foundation"}
                </p>
                <p className="text-[10px] text-muted">
                  {anchoredLayers}/5 layers anchored
                </p>
              </div>
            )}
          </button>
        </aside>

        {/* CENTER PANEL — Context-Dependent Workspace (~60%) */}
        <main
          ref={mainScrollRef}
          className={`${
            mobilePane === "workspace" ? "block" : "hidden"
          } min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:block lg:px-10`}
        >
          {error && (
            <div className="mb-5 border border-red-500/40 bg-red-950/30 px-4 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}

          {/* SURFACE 1: SIGNAL CLUSTER */}
          {activeSurface.type === "signal" && activeSignal && (
            <div className="mx-auto max-w-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.2em] text-accent">
                    Signal Surface · {activeSignal.pillar}
                  </span>
                  <h1 className="font-editorial mt-2 text-2xl font-light sm:text-3xl">
                    {activeSignal.title}
                  </h1>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-muted">
                {activeSignal.summary}
              </p>

              <div className="space-y-3">
                <p className="text-[10px] uppercase tracking-[0.18em] text-muted">
                  Raw Observed Signal
                </p>
                {activeSignal.rawItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="border border-border bg-surface p-4 space-y-1.5"
                  >
                    <span className="text-[10px] uppercase tracking-[0.14em] text-accent">
                      {item.source}
                    </span>
                    <p className="text-xs leading-relaxed text-foreground/90">
                      “{item.excerpt}”
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 pt-4">
                <button
                  type="button"
                  disabled={draftGenBusy}
                  onClick={() =>
                    handleGenerateDraft(
                      "post",
                      `${activeSignal.title} — ${activeSignal.summary}`,
                    )
                  }
                  className="inline-flex items-center gap-2 border border-foreground bg-foreground px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground disabled:opacity-50"
                >
                  {draftGenBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  Draft Post from Signal
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSendConductor(
                      `What's the sharpest non-obvious angle inside this signal cluster?`,
                    )
                  }
                  className="border border-border-strong px-4 py-2.5 text-xs text-foreground hover:border-foreground"
                >
                  Interrogate in Conductor →
                </button>
              </div>
            </div>
          )}

          {/* SURFACE 2: DRAFT SURFACE (POST DRAFTING + VOICE DRIFT) */}
          {activeSurface.type === "draft" && activeDraft && (
            <div className="mx-auto max-w-2xl space-y-6">
              <div className="space-y-3 border-b border-border pb-4">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.2em] text-accent">
                    Draft Surface · {activeDraft.kind.replace("_", " ")}
                  </span>
                  <textarea
                    rows={2}
                    value={activeDraft.title}
                    onChange={(e) =>
                      updateDraft(activeDraft.id, { title: e.target.value })
                    }
                    className="font-editorial mt-1.5 w-full resize-none bg-transparent text-2xl font-light leading-snug text-foreground focus:outline-none sm:text-3xl"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={driftBusy}
                    onClick={handleRunVoiceDrift}
                    className="inline-flex items-center gap-1.5 border border-accent/60 bg-accent/10 px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] text-accent hover:bg-accent hover:text-background disabled:opacity-50"
                  >
                    {driftBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    Check Voice Drift
                  </button>
                  <button
                    type="button"
                    disabled={visualBusy}
                    onClick={handleGeneratePostVisual}
                    className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent disabled:opacity-50"
                    title="Generate a Figma-free editorial infographic from this draft"
                  >
                    {visualBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImageIcon className="h-3.5 w-3.5 text-accent" />
                    )}
                    Post Visual
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-muted hover:border-foreground hover:text-foreground"
                  >
                    {copiedId === activeDraft.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen((o) => !o)}
                    className="inline-flex items-center gap-1.5 border border-border px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-muted hover:border-border-strong hover:text-foreground"
                  >
                    <History className="h-3.5 w-3.5" />
                    History ({activeDraft.versionHistory?.length ?? 0})
                  </button>
                  {activeDraft.status !== "queued" &&
                    activeDraft.status !== "published" && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextSlot = computeNextReleaseSlot(
                            queuedDrafts,
                            activeRhythm.postsPerWeek,
                          );
                          updateDraft(activeDraft.id, {
                            status: "queued",
                            scheduledFor: nextSlot,
                          });
                          setActiveSurface({ type: "queue" });
                        }}
                        className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent"
                        title="Add finished draft to your Release Queue"
                      >
                        <CalendarClock className="h-3.5 w-3.5 text-accent" />
                        Queue
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft(activeDraft.id, {
                        status:
                          activeDraft.status === "published"
                            ? "in_progress"
                            : "published",
                      })
                    }
                    className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-foreground"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {activeDraft.status === "published"
                      ? "Published"
                      : "Publish"}
                  </button>
                  {activeDraft.status !== "published" && (
                    <button
                      type="button"
                      disabled={conductorBusy}
                      onClick={() =>
                        void handleSendConductor(
                          "I haven't published this draft yet. Help me see honestly whether there's a real craft gap here or a visibility brake holding me back.",
                          "unblock",
                        )
                      }
                      className="inline-flex items-center gap-1.5 border border-border px-3 py-2 text-[11px] text-muted hover:border-accent hover:text-accent disabled:opacity-50"
                      title="Irina's CBT/EBT-informed check separating craft gaps from visibility brakes"
                    >
                      Why haven&apos;t I posted this?
                    </button>
                  )}
                </div>

                {historyOpen && (
                  <div className="border border-border bg-surface p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.16em] text-muted">
                      <span>Version Snapshots</span>
                      <button
                        type="button"
                        onClick={() => setHistoryOpen(false)}
                        className="hover:text-foreground"
                      >
                        Close
                      </button>
                    </div>
                    {!activeDraft.versionHistory?.length ? (
                      <p className="text-xs text-muted">
                        Snapshots appear automatically whenever the Conductor or
                        Voice Drift modifies this draft.
                      </p>
                    ) : (
                      activeDraft.versionHistory.map((snap, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-3 border border-border bg-background/60 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-foreground">
                              {snap.note}
                            </p>
                            <p className="text-[10px] text-muted">
                              {new Date(snap.timestamp).toLocaleTimeString()}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              updateDraft(
                                activeDraft.id,
                                { content: snap.content },
                                "Before restoring snapshot",
                              );
                              setHistoryOpen(false);
                            }}
                            className="shrink-0 text-[10px] uppercase tracking-[0.14em] text-accent hover:underline"
                          >
                            Restore
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Clean Editorial Writing Canvas */}
              <textarea
                rows={15}
                value={activeDraft.content}
                onChange={(e) =>
                  updateDraft(activeDraft.id, { content: e.target.value })
                }
                onSelect={(e) => {
                  const target = e.currentTarget;
                  const sel = target.value
                    .slice(target.selectionStart, target.selectionEnd)
                    .trim();
                  if (sel.length > 8) {
                    setSelectedPassage(sel);
                  }
                }}
                placeholder="Write without performing. Highlight any sentence to work on it with the Conductor..."
                className="w-full resize-y border border-border bg-surface/60 p-5 text-sm leading-relaxed text-foreground/95 placeholder:text-muted/50 focus:border-border-strong focus:outline-none"
              />

              {selectedPassage && (
                <div className="flex items-center justify-between gap-3 border border-accent/40 bg-surface-elevated px-4 py-2.5 text-xs">
                  <span className="truncate text-muted">
                    Selected:{" "}
                    <span className="text-foreground">“{selectedPassage}”</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleSendConductor(
                        `Sharpen this specific passage so it sounds unmistakably like me and removes any performative tone.`,
                      )
                    }
                    className="shrink-0 text-[11px] uppercase tracking-[0.14em] text-accent hover:underline"
                  >
                    Ask Conductor →
                  </button>
                </div>
              )}

              {/* Figma-Free Post Visual Studio */}
              {activeVisualSpec && (
                <PostVisualStudio
                  spec={activeVisualSpec}
                  displayName={workspace.displayName}
                  draftTitle={activeDraft?.title}
                  draftContent={activeDraft?.content}
                  povStatement={workspace.skeleton.voiceDraft.povStatement}
                  onRecordUsage={(u) => {
                    if (u) recordUsage(u);
                  }}
                  visualIdentity={
                    workspace.visualIdentity ?? {
                      mood: "warm_paper",
                      portraitStyle: "monogram",
                      handle: workspace.githubUsername
                        ? `@${workspace.githubUsername}`
                        : "@founder",
                    }
                  }
                  onClose={() => setActiveVisualSpec(null)}
                />
              )}

              {/* Voice Drift Detector Results (Titan Embeddings V2 + Nova 2 Lite) */}
              {activeDraft.voiceDrift && (
                <div className="space-y-4 border border-border-strong bg-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-accent">
                        Voice Drift Analysis ·{" "}
                        {driftMeta.embeddingModel || "Titan Embeddings V2"}
                      </p>
                      {driftMeta.summary && (
                        <p className="mt-1 text-xs text-muted">
                          {driftMeta.summary}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <span
                        className={`font-editorial text-2xl font-light ${
                          activeDraft.voiceDrift.authenticityScore >= 80
                            ? "text-emerald-400"
                            : activeDraft.voiceDrift.authenticityScore >= 55
                              ? "text-accent"
                              : "text-red-400"
                        }`}
                      >
                        {activeDraft.voiceDrift.authenticityScore}
                      </span>
                      <span className="text-xs text-muted"> / 100</span>
                    </div>
                  </div>

                  {activeDraft.voiceDrift.flaggedPassages.length === 0 ? (
                    <p className="text-xs text-emerald-300/90">
                      No LinkedIn slop or voice drift detected. This reads like
                      your real voice.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activeDraft.voiceDrift.flaggedPassages.map((flag, i) => (
                        <div
                          key={i}
                          className="border border-red-500/30 bg-background/70 p-3.5 space-y-2"
                        >
                          <p className="text-xs text-red-300 line-through decoration-red-400/60">
                            “{flag.excerpt}”
                          </p>
                          <p className="text-[11px] text-muted">
                            Why: {flag.reason}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <p className="text-xs text-foreground">
                              → {flag.suggestion}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                applyFlaggedSuggestion(
                                  flag.excerpt,
                                  flag.suggestion,
                                )
                              }
                              className="shrink-0 border border-accent px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-accent hover:bg-accent hover:text-background"
                            >
                              Apply Fix
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SURFACE 6: ENGAGEMENT RADAR */}
          {activeSurface.type === "radar" && (
            <EngagementRadarSurface
              defaultTopics={
                workspace.observedIdentity?.observed_identity.expertise_map
                  .core ?? ["postgres", "developer tools"]
              }
              povStatement={workspace.skeleton.voiceDraft.povStatement}
              audience={
                workspace.skeleton.direction.audiences[0]?.role ||
                "Solo technical founders"
              }
              watchlist={workspace.peerWatchlist ?? []}
              onLogComment={() => incrementWeeklyPresence("comments")}
              onLogConnection={() => incrementWeeklyPresence("connections")}
              onAddWatchlist={(peer) =>
                setWorkspace((prev) => ({
                  ...prev,
                  peerWatchlist: [
                    { ...peer, id: `pw-${Date.now()}` },
                    ...(prev.peerWatchlist ?? []),
                  ],
                }))
              }
              onRemoveWatchlist={(id) =>
                setWorkspace((prev) => ({
                  ...prev,
                  peerWatchlist: (prev.peerWatchlist ?? []).filter(
                    (w) => w.id !== id,
                  ),
                }))
              }
              onRecordUsage={recordUsage}
            />
          )}

          {/* SURFACE 5: RELEASE QUEUE & PRESENCE RHYTHM */}
          {activeSurface.type === "queue" && (
            <ReleaseQueueSurface
              rhythm={activeRhythm}
              queuedDrafts={queuedDrafts}
              publishedDrafts={publishedDrafts}
              onChangeRhythm={(next) =>
                setWorkspace((prev) => {
                  const updated = { ...prev, presenceRhythm: next };
                  void syncWorkspaceToCloud(updated);
                  return updated;
                })
              }
              onUpdateDraft={updateDraft}
              onOpenDraft={(id) => setActiveSurface({ type: "draft", id })}
              onLogResonanceToConductor={(draft, note) =>
                void handleSendConductor(
                  `I published "${draft.title}" and here's what actually resonated: "${note}". What should we recognize in my Foundation or lean into next?`,
                )
              }
            />
          )}

          {/* SURFACE 4: WORKSTACK BUCKET & AGENT HANDOFF */}
          {activeSurface.type === "workstack" && activeWorkBucket && (
            <WorkStackSurface
              bucket={activeWorkBucket}
              seeds={(workspace.workSeeds ?? []).filter(
                (s) => s.bucketSlug === activeWorkBucket.slug,
              )}
              displayName={workspace.displayName}
              isDemo={workspace.mode === "demo"}
              onUpdateSeedStatus={handleUpdateWorkSeedStatus}
              onGraduateToStory={handleGraduateWorkSeedToStory}
              onUpdateBucket={handleUpdateBucket}
            />
          )}

          {/* SURFACE 3: READ-ONLY FOUNDATION DOCUMENT */}
          {activeSurface.type === "foundation" && (
            <div className="mx-auto max-w-2xl space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.2em] text-accent">
                    Brand Foundation · Read-Only
                  </span>
                  <h1 className="font-editorial mt-2 text-2xl font-light sm:text-3xl">
                    {workspace.displayName || "Founder Narrative"}
                  </h1>
                  <p className="mt-1 text-xs text-muted">
                    Grows through dialogue with the Conductor — never edited by
                    hand.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setArchiveOpen((o) => !o)}
                    className="inline-flex items-center gap-1.5 border border-border px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-muted hover:border-accent hover:text-foreground"
                  >
                    <Archive className="h-3.5 w-3.5 text-accent" />
                    Import Past Posts
                  </button>
                  <button
                    type="button"
                    onClick={handleExportFoundationMd}
                    className="inline-flex items-center gap-1.5 border border-border px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-muted hover:border-border-strong hover:text-foreground"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export .md
                  </button>
                  <button
                    type="button"
                    disabled={draftGenBusy}
                    onClick={() => handleGenerateDraft("linkedin_about")}
                    className="border border-border-strong px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent disabled:opacity-50"
                  >
                    Generate LinkedIn About
                  </button>
                </div>
              </div>

              {/* Pre-SelfStack Archive Importer */}
              {archiveOpen && (
                <form
                  onSubmit={handleImportArchive}
                  className="space-y-3 border border-accent/40 bg-surface p-5"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-accent">
                      Import Pre-SelfStack Published Archive
                    </p>
                    <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] uppercase tracking-[0.14em] text-muted hover:text-foreground">
                      <Paperclip className="h-3 w-3 text-accent" />
                      Upload .md / .txt
                      <input
                        type="file"
                        accept=".md,.txt,.csv"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const r = new FileReader();
                          r.onload = () =>
                            setArchiveInput(String(r.result ?? "").slice(0, 20000));
                          r.readAsText(f);
                        }}
                      />
                    </label>
                  </div>
                  <p className="text-xs text-muted">
                    Paste or upload 5–40 posts you already published before
                    SelfStack. We&apos;ll extract your true Voice Baseline so
                    Voice Drift and the Conductor anchor to your real history.
                  </p>
                  <textarea
                    rows={5}
                    required
                    value={archiveInput}
                    onChange={(e) => setArchiveInput(e.target.value)}
                    placeholder="Paste past LinkedIn posts, essays, or threads separated by blank lines..."
                    className="w-full border border-border-strong bg-background p-3 text-xs leading-relaxed focus:border-accent focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setArchiveOpen(false)}
                      className="px-3 py-1.5 text-xs text-muted hover:text-foreground"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={archiveBusy}
                      className="inline-flex items-center gap-1.5 border border-foreground bg-foreground px-4 py-1.5 text-[11px] uppercase tracking-[0.14em] text-background hover:bg-transparent hover:text-foreground disabled:opacity-50"
                    >
                      {archiveBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      Analyze Archive
                    </button>
                  </div>
                </form>
              )}

              {workspace.archiveVoiceBaseline && (
                <section className="space-y-2 border border-accent/40 bg-surface-elevated p-5">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-accent">
                    Imported Voice Baseline (
                    {workspace.archiveVoiceBaseline.postCountEstimate || "Archive"}{" "}
                    posts)
                  </span>
                  <p className="text-xs leading-relaxed text-foreground">
                    {workspace.archiveVoiceBaseline.voiceBaselineSummary}
                  </p>
                  {workspace.archiveVoiceBaseline.recurringThemes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {workspace.archiveVoiceBaseline.recurringThemes.map((t) => (
                        <span
                          key={t}
                          className="border border-border px-2 py-0.5 text-[10px] text-muted"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Trajectory */}
              <section className="space-y-2 border border-border bg-surface/60 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[11px] uppercase tracking-[0.18em] text-foreground">
                    Trajectory
                  </h2>
                  <RichnessLabel level={workspace.skeleton.direction.richness} />
                </div>
                <p className="text-xs leading-relaxed text-foreground/90">
                  {workspace.skeleton.direction.twelveMonthSuccess ||
                    "Not yet articulated — talk to the Conductor to sharpen your 12-month direction."}
                </p>
              </section>

              {/* Identity */}
              <section className="space-y-3 border border-border bg-surface/60 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[11px] uppercase tracking-[0.18em] text-foreground">
                    Identity &amp; Spine
                  </h2>
                  <RichnessLabel level={workspace.skeleton.identity.richness} />
                </div>
                {workspace.skeleton.voiceDraft.povStatement && (
                  <p className="font-editorial text-lg font-light text-foreground">
                    “{workspace.skeleton.voiceDraft.povStatement}”
                  </p>
                )}
                {workspace.skeleton.voiceDraft.positioningDraft && (
                  <p className="text-xs leading-relaxed text-muted">
                    {workspace.skeleton.voiceDraft.positioningDraft}
                  </p>
                )}
                {workspace.skeleton.voiceDraft.bioBackbone.coreSkill && (
                  <p className="pt-1 text-xs text-accent">
                    {workspace.skeleton.voiceDraft.bioBackbone.coreSkill} —{" "}
                    {workspace.skeleton.voiceDraft.bioBackbone.differentiator} —{" "}
                    {workspace.skeleton.voiceDraft.bioBackbone.impact}
                  </p>
                )}
              </section>

              {/* Capability */}
              <section className="space-y-2 border border-border bg-surface/60 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[11px] uppercase tracking-[0.18em] text-foreground">
                    Capability
                  </h2>
                  <RichnessLabel level={workspace.skeleton.proof.richness} />
                </div>
                <p className="text-xs leading-relaxed text-foreground/90">
                  {workspace.skeleton.proof.capabilitySignature ||
                    "Capture proof moments in the Shaping Wizard or through the Conductor."}
                </p>
              </section>

              {/* Visual Identity Card (Brand Birth & Mood) */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[11px] uppercase tracking-[0.18em] text-accent">
                    Visual Identity Card
                  </h2>
                  <span className="text-[10px] text-muted">
                    Styles all Studio post visuals
                  </span>
                </div>
                <FounderIdentityCard
                  displayName={workspace.displayName || "Founder"}
                  povStatement={workspace.skeleton.voiceDraft.povStatement}
                  bioBackbone={workspace.skeleton.voiceDraft.bioBackbone}
                  visualIdentity={
                    workspace.visualIdentity ?? {
                      mood: "warm_paper",
                      portraitStyle: "monogram",
                      handle: workspace.githubUsername
                        ? `@${workspace.githubUsername}`
                        : "@founder",
                    }
                  }
                  onChange={(nextVisual) =>
                    setWorkspace((prev) => ({
                      ...prev,
                      visualIdentity: nextVisual,
                    }))
                  }
                />
              </section>

              {/* Conductor Recognitions (Discard-over-Confirm) */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[11px] uppercase tracking-[0.18em] text-accent">
                    Conductor Recognitions (Discard over Confirm)
                  </h2>
                  <span className="text-[10px] text-muted">
                    Silence = provisional acceptance
                  </span>
                </div>
                {activeRecognitions.length === 0 ? (
                  <p className="text-xs text-muted">
                    No recognitions yet. Talk to the Conductor on the right.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activeRecognitions.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex items-start justify-between gap-4 border border-border bg-surface p-4"
                      >
                        <div>
                          <span className="text-[10px] uppercase tracking-[0.16em] text-muted">
                            {rec.area}
                          </span>
                          <p className="mt-1 text-xs leading-relaxed text-foreground/90">
                            {rec.statement}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => discardRecognition(rec.id)}
                          title="Discard recognition"
                          className="shrink-0 inline-flex items-center gap-1 border border-border px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-muted hover:border-red-400/60 hover:text-red-300"
                        >
                          <Trash2 className="h-3 w-3" />
                          Discard
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </main>

        {/* RIGHT PANEL — THE CONDUCTOR (~40%) */}
        <aside
          className={`${
            mobilePane === "conductor" ? "flex w-full" : "hidden"
          } shrink-0 flex-col border-l border-border bg-surface/80 lg:flex lg:w-[370px] xl:w-[420px]`}
        >
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-accent">
                The Conductor
              </p>
              <p className="text-[11px] text-muted">
                Oriented to {activeSurface.type} · {conductorMode} mode
              </p>
            </div>
            <Sparkles className="h-4 w-4 text-accent/80" />
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={
                  m.role === "user"
                    ? "ml-6 border border-border-strong bg-background p-3.5 text-xs leading-relaxed text-foreground"
                    : "space-y-2.5 text-xs leading-relaxed text-foreground/90"
                }
              >
                <p className="whitespace-pre-wrap">{m.content}</p>

                {/* Inline Recognition Card (Discard-over-Confirm) */}
                {m.recognition && (
                  <div className="border border-accent/40 bg-background/80 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.16em]">
                      <span className="text-accent">
                        Added to Foundation · {m.recognition.area}
                      </span>
                      {m.recognitionId && (
                        <button
                          type="button"
                          onClick={() => discardRecognition(m.recognitionId!)}
                          className="text-muted hover:text-red-300"
                        >
                          Discard
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-foreground/85">
                      {m.recognition.statement}
                    </p>
                  </div>
                )}

                {/* Inline Suggested Draft Revision */}
                {m.suggestedDraftUpdate && activeDraft && (
                  <div className="border border-border-strong bg-background/80 p-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted">
                      Revision ready: {m.suggestedDraftUpdate.note}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft(
                          activeDraft.id,
                          { content: m.suggestedDraftUpdate!.updatedContent },
                          `Before Conductor: ${m.suggestedDraftUpdate!.note}`,
                        )
                      }
                      className="shrink-0 border border-foreground bg-foreground px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-background hover:bg-transparent hover:text-foreground"
                    >
                      Apply to Draft
                    </button>
                  </div>
                )}
              </div>
            ))}
            {conductorBusy && (
              <div className="flex items-center gap-2 text-xs text-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                Conductor is thinking…
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Context Prompts + "Not Feeling This Thread" Escape Hatch */}
          <div className="flex flex-wrap gap-1.5 border-t border-border px-4 pt-3">
            <button
              type="button"
              onClick={handleCycleThread}
              className="inline-flex items-center gap-1 border border-accent/50 bg-accent/10 px-2.5 py-1 text-[10px] text-accent hover:bg-accent hover:text-background"
              title="Not feeling this thread today? Switch to the next draft or signal"
            >
              <Shuffle className="h-2.5 w-2.5" />
              Not this thread →
            </button>
            {(activeSurface.type === "draft"
              ? [
                  "Cut anything that sounds performative",
                  "Sharpen the opening two lines",
                  "What am I holding back here?",
                ]
              : activeSurface.type === "signal"
                ? [
                    "Find the contrarian hook",
                    "Why would a solo founder care?",
                  ]
                : [
                    "Where is my Foundation thinnest?",
                    "Challenge my positioning",
                  ]
            ).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSendConductor(q)}
                className="border border-border bg-background/60 px-2.5 py-1 text-[10px] text-muted hover:border-border-strong hover:text-foreground"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Attached .md chip */}
          {attachedMdName && (
            <div className="mx-4 mt-2 flex items-center justify-between border border-accent/40 bg-background px-2.5 py-1 text-[10px] text-accent">
              <span className="truncate">Attached: {attachedMdName}</span>
              <button
                type="button"
                onClick={() => {
                  setAttachedMdName(null);
                  setAttachedMdText("");
                }}
                className="text-muted hover:text-foreground"
              >
                ×
              </button>
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendConductor();
            }}
            className="flex items-center gap-2 p-4"
          >
            <label
              title="Attach a .md or .txt note"
              className="cursor-pointer border border-border-strong p-2.5 text-muted hover:border-accent hover:text-foreground"
            >
              <Paperclip className="h-3.5 w-3.5" />
              <input
                type="file"
                accept=".md,.txt,.markdown"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    setAttachedMdName(file.name);
                    setAttachedMdText(String(reader.result ?? ""));
                  };
                  reader.readAsText(file);
                }}
              />
            </label>
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={`Work on this ${activeSurface.type}…`}
              className="flex-1 border border-border-strong bg-background px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted/50 focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={conductorBusy || (!chatInput.trim() && !attachedMdText)}
              className="border border-foreground bg-foreground p-2.5 text-background hover:bg-transparent hover:text-foreground disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </aside>
      </div>
      {/* Seedfeed Drop Modal (StoryStack vs WorkStack Triage + Batch + Bookmarklet) */}
      {seedDropOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg border border-border-strong bg-surface p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-accent">
                  Seedfeed Triage
                </p>
                <div className="mt-1.5 flex gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => setSeedTab("single")}
                    className={
                      seedTab === "single"
                        ? "text-foreground underline underline-offset-4"
                        : "text-muted hover:text-foreground"
                    }
                  >
                    Single Seed
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeedTab("batch")}
                    className={
                      seedTab === "batch"
                        ? "text-foreground underline underline-offset-4"
                        : "text-muted hover:text-foreground"
                    }
                  >
                    Batch Paste (5–15 bookmarks)
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSeedDropOpen(false)}
                className="p-1 text-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {seedTab === "single" ? (
              <form
                onSubmit={handleSubmitSeed}
                onPaste={(e) => {
                  const items = Array.from(e.clipboardData?.items ?? []);
                  const imgItem = items.find((i) => i.type.startsWith("image/"));
                  if (imgItem) {
                    const file = imgItem.getAsFile();
                    if (file) {
                      e.preventDefault();
                      void handleSeedImageFile(file);
                    }
                  }
                }}
                className="space-y-4"
              >
                <div>
                  <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
                    Bookmark / Note / Screenshot Paste (Cmd+V)
                  </label>
                  <textarea
                    rows={3}
                    value={seedText}
                    onChange={(e) => setSeedText(e.target.value)}
                    placeholder="Paste text, Cmd+V a screenshot/diagram, or leave blank if dropping a YouTube URL or image below..."
                    className="mt-1.5 w-full border border-border-strong bg-background p-3 text-xs leading-relaxed text-foreground placeholder:text-muted/50 focus:border-accent focus:outline-none"
                  />
                </div>

                {/* Multimodal Attachment Bar: Image Vision + Transcript Upload */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-[10px]">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 border border-border-strong bg-background px-2.5 py-1.5 uppercase tracking-[0.12em] text-foreground hover:border-accent">
                      <Paperclip className="h-3 w-3 text-accent" />
                      <span>Upload Screenshot / Image</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleSeedImageFile(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 border border-border bg-background px-2.5 py-1.5 uppercase tracking-[0.12em] text-muted hover:border-accent hover:text-foreground">
                      <span>+ .srt / .vtt / .md Transcript</span>
                      <input
                        type="file"
                        accept=".srt,.vtt,.txt,.md"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleSeedTranscriptFile(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>

                  {seedImageDataUrl && (
                    <div className="flex items-center justify-between gap-3 border border-accent/40 bg-background/70 p-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={seedImageDataUrl}
                          alt="Seed attachment preview"
                          className="h-12 w-16 shrink-0 object-cover border border-border"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs text-foreground">
                            {seedImageName || "Attached image"}
                          </p>
                          <p className="text-[10px] text-accent">
                            Amazon Nova Pro Vision will OCR &amp; extract signal
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSeedImageDataUrl(null);
                          setSeedImageName(null);
                        }}
                        className="p-1 text-muted hover:text-red-400"
                        title="Remove image"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
                    Source URL or YouTube Video Link (optional)
                  </label>
                  <input
                    type="text"
                    value={seedUrl}
                    onChange={(e) => setSeedUrl(e.target.value)}
                    placeholder="https://youtube.com/watch?v=... or https://x.com/..."
                    className="mt-1.5 w-full border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted/45 focus:border-accent focus:outline-none"
                  />
                  {isYouTubeSeedUrl && (
                    <p className="mt-1 text-[10px] text-accent">
                      YouTube video detected — captions &amp; metadata will be extracted automatically.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex border border-border text-[10px]">
                    {(
                      [
                        ["auto", "Auto-split"],
                        ["story", "StoryStack"],
                        ["work", "WorkStack"],
                      ] as const
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSeedMode(m)}
                        className={`px-2.5 py-1.5 uppercase tracking-[0.12em] ${
                          seedMode === m
                            ? "bg-accent text-background"
                            : "text-muted hover:text-foreground"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={
                      seedBusy ||
                      (!seedText.trim() && !seedImageDataUrl && !isYouTubeSeedUrl)
                    }
                    className="inline-flex items-center gap-2 border border-foreground bg-foreground px-4 py-2 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground disabled:opacity-50"
                  >
                    {seedBusy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Reading &amp; Routing…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Route Seed
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSubmitBatchSeeds} className="space-y-4">
                <div>
                  <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
                    Paste 5–15 bookmarks or notes (separated by a blank line)
                  </label>
                  <textarea
                    rows={7}
                    required
                    value={batchText}
                    onChange={(e) => setBatchText(e.target.value)}
                    placeholder={`Bookmark 1: Veo 3 + Remotion workflow for crisp client launch videos...\n\nBookmark 2: Why most B2B SaaS onboarding fails in the first 30 seconds...`}
                    className="mt-1.5 w-full border border-border-strong bg-background p-3 text-xs leading-relaxed text-foreground placeholder:text-muted/50 focus:border-accent focus:outline-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={seedBusy || !batchText.trim()}
                    className="inline-flex items-center gap-2 border border-foreground bg-foreground px-4 py-2 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground disabled:opacity-50"
                  >
                    {seedBusy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Splitting batch…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Auto-Split Batch (Nova 2 Lite)
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* 1-Click Browser Bookmarklet (set via DOM ref so React 19 allows javascript: href) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[11px] text-muted">
              <span>1-click capture from X, blogs, or GitHub:</span>
              <a
                href="#selfstack-bookmarklet"
                ref={(el) => {
                  if (!el || typeof window === "undefined") return;
                  const code = `javascript:(function(){var u=encodeURIComponent(location.href);var t=encodeURIComponent((window.getSelection&&window.getSelection().toString())||document.title);window.open('${window.location.origin}/studio?seedUrl='+u+'&seedText='+t,'_blank');})();`;
                  el.setAttribute("href", code);
                }}
                onClick={(e) => e.preventDefault()}
                draggable
                title="Drag this button to your browser bookmarks bar"
                className="cursor-grab border border-border-strong bg-background px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-accent hover:border-accent"
              >
                + SelfStack Seed (drag to bookmarks)
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Bedrock Telemetry Popover */}
      {telemetryOpen && (
        <div className="fixed right-4 top-14 z-50 w-96 max-w-[calc(100vw-2rem)] border border-border-strong bg-surface p-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-accent">
                Amazon Bedrock Telemetry
              </p>
              <p className="text-[11px] text-muted">
                Total session cost: ${totalCostUsd.toFixed(5)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTelemetryOpen(false)}
              className="p-1 text-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-3 max-h-60 space-y-2 overflow-y-auto text-[11px]">
            {workspace.usageLogs.length === 0 ? (
              <p className="text-muted">
                No Bedrock invocations in this session yet. Run Voice Drift or
                ask the Conductor to see real per-call costs.
              </p>
            ) : (
              workspace.usageLogs.map((u) => (
                <div
                  key={u.id}
                  className="flex items-start justify-between gap-2 border border-border bg-background/60 p-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-foreground">{u.operation}</p>
                    <p className="truncate text-[10px] text-muted">
                      {u.modelId} · {u.inputTokens}in/{u.outputTokens}out
                    </p>
                  </div>
                  <span className="shrink-0 text-accent">
                    ${u.estimatedCostUsd.toFixed(5)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-background text-xs text-muted">
          Opening Studio…
        </div>
      }
    >
      <StudioInner />
    </Suspense>
  );
}
