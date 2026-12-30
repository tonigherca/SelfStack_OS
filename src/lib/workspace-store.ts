"use client";

import type {
  BrandSkeleton,
  ObservedIdentity,
  PresenceRhythm,
  Recognition,
  StudioDraft,
  VisualIdentity,
  WorkBucket,
  WorkSeed,
} from "@/core/domain/types";
import { createDefaultPresenceRhythm } from "@/core/cadence/platforms";
import { SAMPLE_FOUNDER, type SignalCluster } from "@/core/demo/sample-founder";
import { getBackendClient, hasBackendConfig } from "@/lib/backend-client";

export interface UsageEntry {
  id: string;
  modelId: string;
  tier: string;
  operation: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  createdAt: string;
}

export interface WorkspaceState {
  mode: "live" | "demo";
  displayName: string;
  githubUsername: string;
  websiteUrl: string;
  pastedWriting: string;
  observedIdentity: ObservedIdentity | null;
  skeleton: BrandSkeleton;
  recognitions: Recognition[];
  signals: SignalCluster[];
  drafts: StudioDraft[];
  workBuckets: WorkBucket[];
  workSeeds: WorkSeed[];
  visualIdentity: VisualIdentity;
  presenceRhythm: PresenceRhythm;
  peerWatchlist?: Array<{
    id: string;
    name: string;
    handle: string;
    platform: string;
    url: string;
    note?: string;
  }>;
  archiveVoiceBaseline?: {
    postCountEstimate: number;
    voiceBaselineSummary: string;
    signaturePatterns: string[];
    recurringThemes: string[];
    strongestProofSnippet: string;
  };
  usageLogs: UsageEntry[];
  onboardingCompleted: boolean;
  preferredEngine: "nova" | "claude";
}

const STORAGE_KEY = "selfstack_os_workspace_v1";

export function createEmptySkeleton(): BrandSkeleton {
  return {
    direction: {
      objectives: [],
      twelveMonthSuccess: "",
      audiences: [{ domain: "", role: "", painPoint: "" }],
      richness: "empty",
    },
    identity: {
      characterTrigger: "function",
      characterSentence: "",
      rejectedIdentity: "",
      values: [],
      contrarianBelief: "",
      richness: "empty",
    },
    reference: {
      admiredVoices: [
        {
          name: "",
          distance: "outside",
          methodology: "",
          communication: "",
          translationBridge: "",
        },
      ],
      culturalSignals: {
        earlyObsession: "",
        originWorld: "",
        surprisingInputs: "",
      },
      richness: "empty",
    },
    proof: {
      strengths: [],
      moments: [{ situation: "", action: "", outcome: "" }],
      capabilitySignature: "",
      richness: "empty",
    },
    voiceDraft: {
      capabilitySignature: "",
      positioningDraft: "",
      povStatement: "",
      bioBackbone: {
        coreSkill: "",
        differentiator: "",
        impact: "",
      },
      richness: "empty",
    },
  };
}

export function createEmptyWorkspace(): WorkspaceState {
  return {
    mode: "live",
    displayName: "",
    githubUsername: "",
    websiteUrl: "",
    pastedWriting: "",
    observedIdentity: null,
    skeleton: createEmptySkeleton(),
    recognitions: [],
    signals: [],
    drafts: [],
    workBuckets: [
      {
        id: "wb-default-skills",
        slug: "skills-and-offerings",
        name: "Skills & Offerings",
        intent:
          "Tools, workflows, and references for evolving my craft and client offerings.",
        createdAt: new Date().toISOString(),
      },
    ],
    workSeeds: [],
    visualIdentity: {
      mood: "warm_paper",
      portraitStyle: "monogram",
      handle: "",
    },
    presenceRhythm: createDefaultPresenceRhythm("linkedin"),
    peerWatchlist: [],
    usageLogs: [],
    onboardingCompleted: false,
    preferredEngine: "nova",
  };
}

export function createDemoWorkspace(): WorkspaceState {
  return {
    mode: "demo",
    displayName: SAMPLE_FOUNDER.displayName,
    githubUsername: SAMPLE_FOUNDER.githubUsername,
    websiteUrl: SAMPLE_FOUNDER.websiteUrl,
    pastedWriting: "",
    observedIdentity: SAMPLE_FOUNDER.observedIdentity,
    skeleton: SAMPLE_FOUNDER.skeleton,
    recognitions: SAMPLE_FOUNDER.recognitions,
    signals: SAMPLE_FOUNDER.signals,
    drafts: SAMPLE_FOUNDER.drafts,
    workBuckets: SAMPLE_FOUNDER.workBuckets,
    workSeeds: SAMPLE_FOUNDER.workSeeds,
    visualIdentity: {
      mood: "warm_paper",
      portraitStyle: "monogram",
      handle: "@mlind_pg",
    },
    presenceRhythm: createDefaultPresenceRhythm("linkedin"),
    peerWatchlist: [
      {
        id: "pw-1",
        name: "Julia Evans",
        handle: "@b0rk.jvns.ca",
        platform: "Bluesky",
        url: "https://bsky.app/profile/b0rk.jvns.ca",
        note: "Clear systems internals explanations",
      },
    ],
    usageLogs: [],
    onboardingCompleted: true,
    preferredEngine: "nova",
  };
}

export function deriveSignalsFromProfile(
  observed: ObservedIdentity | null,
  skeleton: BrandSkeleton,
): SignalCluster[] {
  const clusters: SignalCluster[] = [];
  if (observed?.observed_identity.differentiation_signals?.length) {
    observed.observed_identity.differentiation_signals.forEach((sig, i) => {
      clusters.push({
        id: `sig-diff-${i}`,
        title: sig.stance,
        pillar: sig.dimension,
        relevance: sig.confidence >= 75 ? "high" : "medium",
        summary: `Contrast against: ${sig.contrast_relative_to}`,
        rawItems: sig.evidence.map((e) => ({
          source: "Observed Signal",
          excerpt: e,
        })),
      });
    });
  }
  if (skeleton.identity.contrarianBelief) {
    clusters.push({
      id: "sig-contrarian",
      title: skeleton.identity.contrarianBelief,
      pillar: "Contrarian POV",
      relevance: "high",
      summary:
        "Core tension from your Shaping Wizard — high-signal material for a Signature POV post.",
      rawItems: [
        {
          source: "Shaping Wizard · Module 2D",
          excerpt: skeleton.identity.contrarianBelief,
        },
        ...(skeleton.reference.culturalSignals.provocation
          ? [
              {
                source: "Cultural Signal",
                excerpt: skeleton.reference.culturalSignals.provocation,
              },
            ]
          : []),
      ],
    });
  }
  return clusters;
}

export function loadLocalWorkspace(): WorkspaceState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WorkspaceState;
  } catch {
    return null;
  }
}

export function saveLocalWorkspace(state: WorkspaceState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function clearLocalWorkspace(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Syncs the current workspace profile to Amplify Gen 3 Postgres when signed in.
 */
export async function syncWorkspaceToCloud(
  state: WorkspaceState,
): Promise<boolean> {
  if (!hasBackendConfig() || state.mode === "demo") return false;
  try {
    const client = getBackendClient();
    const { data: sessionData } = await client.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return false;

    const { error } = await client.from("founder_profiles").upsert(
      {
        owner_id: userId,
        display_name: state.displayName,
        github_username: state.githubUsername,
        website_url: state.websiteUrl,
        pasted_writing: state.pastedWriting,
        observed_identity: state.observedIdentity,
        skeleton: state.skeleton,
        presence_rhythm: state.presenceRhythm,
        onboarding_completed: state.onboardingCompleted,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "owner_id" },
    );
    return !error;
  } catch {
    return false;
  }
}

export async function upsertDraftInCloud(
  draft: StudioDraft,
  mode: "live" | "demo",
): Promise<number | null> {
  if (!hasBackendConfig() || mode === "demo") return null;
  try {
    const client = getBackendClient();
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session?.user?.id) return null;

    if (draft.cloudId) {
      await client
        .from("studio_drafts")
        .update({
          title: draft.title,
          kind: draft.kind,
          content: draft.content,
          status: draft.status,
          scheduled_for: draft.scheduledFor ?? null,
          published_url: draft.publishedUrl ?? "",
          resonance_note: draft.resonanceNote ?? "",
          voice_drift: draft.voiceDrift ?? null,
          version_history: draft.versionHistory ?? [],
          updated_at: new Date().toISOString(),
        })
        .eq("id", draft.cloudId);
      return draft.cloudId;
    }

    const { data } = await client
      .from("studio_drafts")
      .insert({
        title: draft.title,
        kind: draft.kind,
        content: draft.content,
        status: draft.status,
        scheduled_for: draft.scheduledFor ?? null,
        published_url: draft.publishedUrl ?? "",
        resonance_note: draft.resonanceNote ?? "",
        voice_drift: draft.voiceDrift ?? null,
        version_history: draft.versionHistory ?? [],
      })
      .select("id")
      .single();

    return data?.id ? Number(data.id) : null;
  } catch {
    return null;
  }
}

export async function insertRecognitionInCloud(
  rec: Recognition,
  mode: "live" | "demo",
): Promise<number | null> {
  if (!hasBackendConfig() || mode === "demo") return null;
  try {
    const client = getBackendClient();
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session?.user?.id) return null;

    const { data } = await client
      .from("recognitions")
      .insert({
        area: rec.area,
        statement: rec.statement,
        status: rec.status,
      })
      .select("id")
      .single();

    return data?.id ? Number(data.id) : null;
  } catch {
    return null;
  }
}

export async function discardRecognitionInCloud(
  cloudId: number | undefined,
  mode: "live" | "demo",
): Promise<void> {
  if (!hasBackendConfig() || mode === "demo" || !cloudId) return;
  try {
    const client = getBackendClient();
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session?.user?.id) return;
    await client
      .from("recognitions")
      .update({ status: "discarded" })
      .eq("id", cloudId);
  } catch {
    // Non-blocking
  }
}

export async function upsertWorkBucketInCloud(
  bucket: WorkBucket,
  mode: "live" | "demo",
): Promise<number | null> {
  if (!hasBackendConfig() || mode === "demo") return null;
  try {
    const client = getBackendClient();
    const { data: sessionData } = await client.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return null;

    const { data } = await client
      .from("work_buckets")
      .upsert(
        {
          owner_id: userId,
          slug: bucket.slug,
          name: bucket.name,
          intent: bucket.intent,
          webhook_url: bucket.webhookUrl ?? "",
        },
        { onConflict: "owner_id,slug" },
      )
      .select("id")
      .single();
    return data?.id ? Number(data.id) : null;
  } catch {
    return null;
  }
}

export async function insertWorkSeedInCloud(
  seed: WorkSeed,
  mode: "live" | "demo",
): Promise<number | null> {
  if (!hasBackendConfig() || mode === "demo") return null;
  try {
    const client = getBackendClient();
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session?.user?.id) return null;

    const { data } = await client
      .from("work_seeds")
      .insert({
        bucket_slug: seed.bucketSlug,
        title: seed.title,
        source_url: seed.sourceUrl ?? "",
        raw_text: seed.rawText,
        takeaway: seed.takeaway,
        why_it_matters: seed.whyItMatters,
        status: seed.status,
      })
      .select("id")
      .single();
    return data?.id ? Number(data.id) : null;
  } catch {
    return null;
  }
}

export async function updateWorkSeedStatusInCloud(
  cloudId: number | undefined,
  status: WorkSeed["status"],
  mode: "live" | "demo",
): Promise<void> {
  if (!hasBackendConfig() || mode === "demo" || !cloudId) return;
  try {
    const client = getBackendClient();
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session?.user?.id) return;
    await client
      .from("work_seeds")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", cloudId);
  } catch {
    // Non-blocking
  }
}

/**
 * Full migration of a local workspace up to Amplify Gen 3 Postgres right after sign-in/sign-up.
 */
export async function syncFullWorkspaceToCloud(
  state: WorkspaceState,
): Promise<boolean> {
  if (!hasBackendConfig() || state.mode === "demo") return false;
  const ok = await syncWorkspaceToCloud(state);
  if (!ok) return false;
  await Promise.all([
    ...state.drafts.map((d) => upsertDraftInCloud(d, "live")),
    ...state.recognitions
      .filter((r) => !r.cloudId)
      .map((r) => insertRecognitionInCloud(r, "live")),
    ...(state.workBuckets ?? []).map((b) => upsertWorkBucketInCloud(b, "live")),
    ...(state.workSeeds ?? [])
      .filter((s) => !s.cloudId)
      .map((s) => insertWorkSeedInCloud(s, "live")),
  ]);
  return true;
}

export async function logUsageToCloud(entry: UsageEntry): Promise<void> {
  if (!hasBackendConfig()) return;
  try {
    const client = getBackendClient();
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session?.user?.id) return;
    await client.from("ai_usage_logs").insert({
      model_id: entry.modelId,
      tier: entry.tier,
      operation: entry.operation,
      input_tokens: entry.inputTokens,
      output_tokens: entry.outputTokens,
      estimated_cost_usd: entry.estimatedCostUsd,
    });
  } catch {
    // Non-blocking telemetry
  }
}

export async function loadWorkspaceFromCloud(): Promise<Partial<WorkspaceState> | null> {
  if (!hasBackendConfig()) return null;
  try {
    const client = getBackendClient();
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session?.user?.id) return null;

    const [profileRes, recsRes, draftsRes, logsRes, bucketsRes, seedsRes] =
      await Promise.all([
        client.from("founder_profiles").select("*").maybeSingle(),
        client
          .from("recognitions")
          .select("*")
          .order("created_at", { ascending: false }),
        client
          .from("studio_drafts")
          .select("*")
          .order("updated_at", { ascending: false }),
        client
          .from("ai_usage_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50),
        client
          .from("work_buckets")
          .select("*")
          .order("created_at", { ascending: true }),
        client
          .from("work_seeds")
          .select("*")
          .order("created_at", { ascending: false }),
      ]);

    if (!profileRes.data) return null;

    const p = profileRes.data;
    const skeleton: BrandSkeleton = p.skeleton ?? createEmptySkeleton();
    const observedIdentity: ObservedIdentity | null = p.observed_identity ?? null;

    return {
      mode: "live",
      displayName: p.display_name ?? "",
      githubUsername: p.github_username ?? "",
      websiteUrl: p.website_url ?? "",
      pastedWriting: p.pasted_writing ?? "",
      observedIdentity,
      skeleton,
      presenceRhythm: p.presence_rhythm ?? createDefaultPresenceRhythm("linkedin"),
      onboardingCompleted: Boolean(p.onboarding_completed),
      signals: deriveSignalsFromProfile(observedIdentity, skeleton),
      recognitions: (recsRes.data ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (r: any) => ({
          id: `cloud-rec-${r.id}`,
          cloudId: Number(r.id),
          area: r.area,
          statement: r.statement,
          status: r.status,
          createdAt: r.created_at,
        }),
      ),
      drafts: (draftsRes.data ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (d: any) => ({
          id: `cloud-draft-${d.id}`,
          cloudId: Number(d.id),
          title: d.title,
          kind: d.kind,
          content: d.content,
          status: d.status,
          scheduledFor: d.scheduled_for ?? undefined,
          publishedUrl: d.published_url ?? undefined,
          resonanceNote: d.resonance_note ?? undefined,
          voiceDrift: d.voice_drift ?? undefined,
          versionHistory: Array.isArray(d.version_history)
            ? d.version_history
            : [],
          updatedAt: d.updated_at,
        }),
      ),
      usageLogs: (logsRes.data ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (u: any) => ({
          id: String(u.id),
          modelId: u.model_id,
          tier: u.tier,
          operation: u.operation,
          inputTokens: Number(u.input_tokens ?? 0),
          outputTokens: Number(u.output_tokens ?? 0),
          estimatedCostUsd: Number(u.estimated_cost_usd ?? 0),
          createdAt: u.created_at,
        }),
      ),
      workBuckets: (bucketsRes.data ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (b: any) => ({
          id: `cloud-wb-${b.id}`,
          cloudId: Number(b.id),
          slug: b.slug,
          name: b.name,
          intent: b.intent ?? "",
          webhookUrl: b.webhook_url ?? "",
          createdAt: b.created_at,
        }),
      ),
      workSeeds: (seedsRes.data ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (s: any) => ({
          id: `cloud-ws-${s.id}`,
          cloudId: Number(s.id),
          bucketSlug: s.bucket_slug,
          title: s.title,
          sourceUrl: s.source_url ?? "",
          rawText: s.raw_text ?? "",
          takeaway: s.takeaway ?? "",
          whyItMatters: s.why_it_matters ?? "",
          status: s.status,
          createdAt: s.created_at,
        }),
      ),
    };
  } catch {
    return null;
  }
}
