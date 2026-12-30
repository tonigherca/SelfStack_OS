/**
 * SelfStack Core Domain Types
 * Framework- and cloud-agnostic contracts shared across Extraction,
 * the 5-Module Shaping Wizard, and the 3-Panel Conductor Studio.
 */

export type SignalQuality = "strong" | "moderate" | "weak";
export type RichnessLevel = "empty" | "faint" | "emerging" | "anchored";

export interface ObservedIdentity {
  source_coverage: {
    available: string[];
    missing: string[];
    async_pending: string[];
  };
  observed_identity: {
    behavioral_positioning: {
      text: string;
      confidence: number;
      evidence: string[];
    };
    audience: {
      primary: string;
      secondary: string;
      confidence: number;
      evidence: string[];
    };
    value_signals: {
      functional: string[];
      emotional: string[];
      confidence: number;
      evidence: string[];
    };
    expertise_map: {
      core: string[];
      adjacent: string[];
      weak: string[];
      confidence: number;
    };
    differentiation_signals: Array<{
      dimension: string;
      stance: string;
      contrast_relative_to: string;
      evidence: string[];
      confidence: number;
    }>;
    point_of_view: Array<{
      statement: string;
      strength: "explicit" | "implicit";
      confidence: number;
      evidence: string[];
    }>;
    narrative_pattern: {
      past: string;
      present: string;
      directional_signals: string | null;
      confidence: number;
    };
    voice_profile: {
      tone: string;
      language_patterns: string[];
      traits: string[];
      confidence: number;
    };
    pattern_tensions: Array<{
      tension: string;
      evidence: string[];
      confidence: number;
    }>;
    signal_quality_summary: {
      strong: string[];
      moderate: string[];
      weak: string[];
    };
  };
}

export interface AudienceSketch {
  domain: string;
  role: string;
  painPoint: string;
}

export interface ProofMoment {
  situation: string;
  action: string;
  outcome: string;
}

export interface BrandSkeleton {
  /** Module 1 — Orientation + Target */
  direction: {
    objectives: string[];
    twelveMonthSuccess: string;
    audiences: AudienceSketch[];
    richness: RichnessLevel;
  };
  /** Module 2 — Spine */
  identity: {
    characterTrigger: "presence" | "function" | "crisis";
    characterSentence: string;
    rejectedIdentity: string;
    values: Array<{ label: string; personalDefinition: string }>;
    contrarianBelief: string;
    richness: RichnessLevel;
  };
  /** Module 3 — Context */
  reference: {
    admiredVoices: Array<{
      name: string;
      distance: "outside" | "adjacent" | "inside";
      methodology: string;
      communication: string;
      translationBridge: string;
    }>;
    culturalSignals: {
      earlyObsession: string;
      originWorld: string;
      surprisingInputs: string;
      provocation?: string;
    };
    richness: RichnessLevel;
  };
  /** Module 4 — Evidence */
  proof: {
    strengths: string[];
    moments: ProofMoment[];
    capabilitySignature: string;
    richness: RichnessLevel;
  };
  /** Module 5 — Voice Draft */
  voiceDraft: {
    capabilitySignature: string;
    positioningDraft: string;
    povStatement: string;
    bioBackbone: {
      coreSkill: string;
      differentiator: string;
      impact: string;
    };
    richness: RichnessLevel;
  };
}

export interface Recognition {
  id: string;
  cloudId?: number;
  area: "trajectory" | "identity" | "capability";
  statement: string;
  status: "provisional" | "discarded";
  createdAt: string;
}

export interface VoiceDriftResult {
  authenticityScore: number; // 0-100
  flaggedPassages: Array<{
    excerpt: string;
    reason: string;
    suggestion: string;
  }>;
}

export interface DraftSnapshot {
  timestamp: string;
  note: string;
  content: string;
}

export type PlatformId =
  | "linkedin"
  | "x_bluesky"
  | "substack_blog"
  | "github_hn";

export interface PresenceRhythm {
  primaryPlatform: PlatformId;
  secondaryPlatform?: PlatformId;
  postsPerWeek: number;
  commentsPerWeek: number;
  connectionsPerWeek: number;
  releaseWebhookUrl?: string;
  weeklyLog: {
    weekKey: string;
    comments: number;
    connections: number;
  };
}

export interface StudioDraft {
  id: string;
  cloudId?: number;
  title: string;
  kind: "signature_pov" | "post" | "linkedin_about";
  content: string;
  status: "in_progress" | "stalled" | "queued" | "published";
  scheduledFor?: string;
  publishedUrl?: string;
  resonanceNote?: string;
  voiceDrift?: VoiceDriftResult;
  versionHistory?: DraftSnapshot[];
  updatedAt: string;
}

export interface WorkBucket {
  id: string;
  cloudId?: number;
  slug: string;
  name: string;
  intent: string;
  webhookUrl?: string;
  createdAt: string;
}

export interface WorkSeed {
  id: string;
  cloudId?: number;
  bucketSlug: string;
  title: string;
  sourceUrl?: string;
  rawText: string;
  takeaway: string;
  whyItMatters: string;
  status: "unread" | "briefed" | "graduated" | "archived";
  createdAt: string;
}

export type VisualMood =
  | "warm_paper"
  | "obsidian_ink"
  | "editorial_sage"
  | "cobalt_blueprint"
  | "swiss_vermilion"
  | "slate_ochre";

export type TypographyPairingId =
  | "editorial_serif"
  | "swiss_grotesk"
  | "technical_mono"
  | "literary_slab";

export type LayoutGrammarId =
  | "hairline_grid"
  | "gallery_quiet"
  | "swiss_accent";

export type RasterStyleId =
  | "editorial_print"
  | "minimalist_architecture"
  | "swiss_risograph"
  | "monochrome_photo";

export type PortraitStyle =
  | "monochrome"
  | "editorial_warm"
  | "clean_studio"
  | "monogram";

export interface VisualIdentity {
  mood: VisualMood;
  portraitStyle: PortraitStyle;
  handle: string;
  photoDataUrl?: string;
  typography?: TypographyPairingId;
  layoutGrammar?: LayoutGrammarId;
  customAccentHex?: string;
  defaultRasterStyle?: RasterStyleId;
}

export interface PostVisualSpec {
  recommendedLayout: "contrast" | "quote" | "flow" | "before_after";
  kicker: string;
  headline: string;
  contrast: {
    leftLabel: string;
    leftPoints: string[];
    rightLabel: string;
    rightPoints: string[];
  };
  quote: {
    text: string;
    subtext: string;
  };
  flow: {
    steps: Array<{ number: string; title: string; detail: string }>;
  };
  beforeAfter: {
    beforeTitle: string;
    beforeBody: string;
    afterTitle: string;
    afterBody: string;
  };
}
