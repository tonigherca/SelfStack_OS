import type {
  BrandSkeleton,
  ObservedIdentity,
  Recognition,
  StudioDraft,
  WorkBucket,
  WorkSeed,
} from "@/core/domain/types";

export interface SignalCluster {
  id: string;
  title: string;
  pillar: string;
  relevance: "high" | "medium";
  summary: string;
  rawItems: Array<{ source: string; excerpt: string }>;
}

export const SAMPLE_FOUNDER = {
  displayName: "Marcus Lind",
  githubUsername: "mlind-pg",
  websiteUrl: "https://marcuslind.dev",
  observedIdentity: {
    source_coverage: {
      available: [
        "GitHub (@mlind-pg)",
        "Website (marcuslind.dev)",
        "Pasted Writing / Technical RFCs",
      ],
      missing: ["LinkedIn Posts", "Talk Transcripts"],
      async_pending: [],
    },
    observed_identity: {
      behavioral_positioning: {
        text: "This person appears to focus on PostgreSQL internals, lock contention diagnostics, and zero-overhead observability for backend engineers through open-source CLI tooling and terse post-mortems, with emphasis on removing abstraction layers rather than adding dashboards.",
        confidence: 88,
        evidence: [
          "14 original repos centered on pg_stat_activity, WAL parsing, and lock-tree visualization",
          "marcuslind.dev essays dissect production outages without vendor pitches",
        ],
      },
      audience: {
        primary:
          "Staff backend engineers and solo technical founders running production Postgres without a dedicated DBA",
        secondary:
          "Database reliability engineers evaluating lightweight diagnostic tooling",
        confidence: 82,
        evidence: [
          "README issues and discussions come from Series A–B engineering leads debugging lock queues",
        ],
      },
      value_signals: {
        functional: [
          "Turns opaque Postgres lock waits into 5-second terminal diagnostics",
          "Exposes hidden ORM query patterns before they trigger downtime",
        ],
        emotional: [
          "Calm competence under production fire",
          "Relief from bloated enterprise APM tooling",
        ],
        confidence: 84,
        evidence: [
          "Users repeatedly comment 'this saved our Friday deploy' in GitHub issues",
        ],
      },
      expertise_map: {
        core: [
          "PostgreSQL lock & MVCC internals",
          "Systems CLI ergonomics (Rust / Go)",
          "Production incident triage",
        ],
        adjacent: [
          "Developer tool distribution",
          "Technical writing & architecture RFCs",
        ],
        weak: ["Enterprise sales narratives", "Short-form social cadence"],
        confidence: 90,
      },
      differentiation_signals: [
        {
          dimension: "Observability philosophy",
          stance:
            "Inspect the database directly in the terminal instead of shipping telemetry to a $2k/mo SaaS dashboard",
          contrast_relative_to:
            "Dominant APM vendors pushing heavy agents and AI-summarized alert fatigue",
          evidence: [
            "pg-locktrace README: 'No daemon. No account. One binary.'",
          ],
          confidence: 87,
        },
        {
          dimension: "Communication register",
          stance:
            "Writes like an incident report — evidence first, zero hype adjectives",
          contrast_relative_to:
            "Developer-marketing threads built around launch hype and growth milestones",
          evidence: [
            "6 long-form essays averaging 1,400 words with raw EXPLAIN ANALYZE output",
          ],
          confidence: 85,
        },
      ],
      point_of_view: [
        {
          statement:
            "Most teams don't have a scaling problem — they have an unexamined lock queue hidden behind an ORM.",
          strength: "explicit",
          confidence: 91,
          evidence: ["Essay: 'Your ORM Is Holding a Lock You Forgot About'"],
        },
        {
          statement:
            "Dashboards create the illusion of understanding while distancing engineers from the actual system.",
          strength: "implicit",
          confidence: 78,
          evidence: ["Repeated design choice to output plain ASCII trees"],
        },
      ],
      narrative_pattern: {
        past: "8 years as a principal backend engineer owning high-throughput fintech ledgers",
        present:
          "Solo founder building pg-locktrace and lightweight Postgres diagnostics",
        directional_signals:
          "Transitioning from open-source maintainer to independent product founder",
        confidence: 83,
      },
      voice_profile: {
        tone: "Dry, precise, surgical, unsentimental; short declarative sentences mixed with concrete SQL evidence",
        language_patterns: [
          "Opens with a specific failure mode rather than a broad thesis",
          "Avoids exclamation marks and superlatives",
          "Uses contrast pairs ('not X — Y')",
        ],
        traits: ["Evidence-first", "Anti-hype", "Systems-literate", "Direct"],
        confidence: 86,
      },
      pattern_tensions: [
        {
          tension:
            "Deep technical authority in GitHub READMEs and essays, but near-zero visible founder presence explaining why the paid product exists",
          evidence: [
            "4,200 GitHub stars across repos, yet personal site has no clear positioning statement or founder narrative",
          ],
          confidence: 89,
        },
      ],
      signal_quality_summary: {
        strong: [
          "Expertise map",
          "Behavioral positioning",
          "Voice profile",
          "Differentiation signals",
        ],
        moderate: ["Audience definition", "Narrative pattern"],
        weak: ["Public short-form cadence"],
      },
    },
  } satisfies ObservedIdentity,
  skeleton: {
    direction: {
      objectives: [
        "Launch or grow a product / startup",
        "Build an audience around my ideas",
      ],
      twelveMonthSuccess:
        "500 engineering teams trust my voice enough to try pg-locktrace the first time Postgres stalls at 2am.",
      audiences: [
        {
          domain: "B2B SaaS / Fintech backends",
          role: "Staff Engineers & Technical Founders",
          painPoint:
            "Production Postgres locks up under load and their APM dashboard only shows a red spike, not the root query.",
        },
      ],
      richness: "anchored",
    },
    identity: {
      characterTrigger: "crisis",
      characterSentence:
        "You're the calm systems surgeon people pull into the war room when the dashboards lie and someone has to read the raw state.",
      rejectedIdentity:
        "Loud 'build in public' indie hackers posting MRR screenshots and generic AI-generated LinkedIn carousels about hustle.",
      values: [
        {
          label: "Precision",
          personalDefinition:
            "I'd rather say one verifiable thing than ten impressive-sounding guesses.",
        },
        {
          label: "Simplicity",
          personalDefinition:
            "Every extra layer between an engineer and the truth is a future outage.",
        },
        {
          label: "Candor",
          personalDefinition:
            "I say what is actually broken in the architecture instead of softening it for slides.",
        },
        {
          label: "Craft",
          personalDefinition:
            "A CLI that responds in 12ms respects the person using it.",
        },
        {
          label: "Autonomy",
          personalDefinition:
            "I build tools that don't trap teams in another vendor lock-in contract.",
        },
      ],
      contrarianBelief:
        "Modern observability tools make engineers worse at understanding their own databases.",
      richness: "anchored",
    },
    reference: {
      admiredVoices: [
        {
          name: "Julia Evans",
          distance: "adjacent",
          methodology: "Turns intimidating systems internals into crisp mental models",
          communication: "Curious, concrete, zero condescension",
          translationBridge:
            "I already explain lock queues clearly in incident Slack threads — I just never publish them.",
        },
        {
          name: "Dieter Rams",
          distance: "outside",
          methodology: "Removes everything that doesn't serve the core function",
          communication: "Quiet conviction through the artifact itself",
          translationBridge:
            "My refusal to bloat pg-locktrace with dashboards is a design philosophy, not a missing feature.",
        },
      ],
      culturalSignals: {
        earlyObsession:
          "Taking apart broken mechanical watches and putting them back together without manuals",
        originWorld:
          "Grew up in a family of industrial machinists where tolerances mattered more than brochures",
        surprisingInputs:
          "Aviation accident investigation reports (NTSB) and minimalist typography",
        provocation:
          "Someone who grew up around machinist tolerances and reads NTSB reports doesn't see software outages as 'bugs' — they see failed visibility into a physical system.",
      },
      richness: "emerging",
    },
    proof: {
      strengths: [
        "Diagnosing invisible Postgres lock cascades in minutes",
        "Designing single-binary tools that need zero setup",
        "Writing calm, evidence-backed post-mortems",
      ],
      moments: [
        {
          situation:
            "A fintech checkout ledger froze for 18 minutes during peak Friday traffic while Datadog showed normal CPU.",
          action:
            "Bypassed the dashboards, queried pg_locks directly, and traced an unindexed foreign-key migration blocking 400 workers.",
          outcome:
            "Restored checkout in 4 minutes and turned the ad-hoc SQL script into pg-locktrace (now 4,200 stars).",
        },
        {
          situation:
            "A Series B team was about to spend 3 months sharding Postgres to fix mystery latency.",
          action:
            "Ran a 20-minute lock & vacuum audit that exposed a single background job holding open transactions.",
          outcome:
            "Saved the team 3 months of engineering and $18k/month in unnecessary infra.",
        },
      ],
      capabilitySignature:
        "In each of these moments, you were the person who stripped away noisy abstractions when production froze — and turned opaque system failures into 5-minute clarity.",
      richness: "anchored",
    },
    voiceDraft: {
      capabilitySignature:
        "In each of these moments, you were the person who stripped away noisy abstractions when production froze — and turned opaque system failures into 5-minute clarity.",
      positioningDraft:
        "Marcus works with backend teams and technical founders who run production Postgres without a dedicated DBA. Where most observability vendors add heavier agents and shinier dashboards, Marcus strips the layer back to the raw lock state in one terminal command. The result is outages diagnosed in minutes instead of three-month re-architectures.",
      povStatement:
        "Dashboards don't give you observability — they give you a comfortable distance from the system you're supposed to understand.",
      bioBackbone: {
        coreSkill: "Postgres Internals",
        differentiator: "Zero-Dashboard Diagnostics",
        impact: "5-Minute Outage Clarity",
      },
      richness: "anchored",
    },
  } satisfies BrandSkeleton,
  recognitions: [
    {
      id: "rec-1",
      area: "identity",
      statement:
        "Your distrust of heavy observability dashboards isn't just a product preference — it comes from valuing direct contact with ground truth.",
      status: "provisional",
      createdAt: "2026-12-28T18:00:00Z",
    },
    {
      id: "rec-2",
      area: "capability",
      statement:
        "Your strongest proof isn't lines of code shipped — it's the three-month re-architectures you prevented with a 20-minute diagnosis.",
      status: "provisional",
      createdAt: "2026-12-28T18:15:00Z",
    },
    {
      id: "rec-3",
      area: "trajectory",
      statement:
        "You're shifting from being the engineer people DM in an emergency to being the voice they read before the emergency happens.",
      status: "provisional",
      createdAt: "2026-12-28T18:30:00Z",
    },
  ] satisfies Recognition[],
  signals: [
    {
      id: "sig-1",
      title: "Why ORMs hide lock queues until Friday at 5pm",
      pillar: "Postgres Ground Truth",
      relevance: "high",
      summary:
        "Clustered from your pg-locktrace README, 3 GitHub issues this month, and your contrarian belief on observability.",
      rawItems: [
        {
          source: "GitHub Issue #142",
          excerpt:
            "User thought Postgres CPU was fine, turned out ALTER TABLE was queued behind a 40-minute analytics transaction.",
        },
        {
          source: "marcuslind.dev",
          excerpt:
            "Most teams don't have a scaling problem — they have an unexamined lock queue hidden behind an ORM.",
        },
      ],
    },
    {
      id: "sig-2",
      title: "One binary vs. $2,000/month APM fatigue",
      pillar: "Anti-Bloat Tooling",
      relevance: "high",
      summary:
        "Connects your Dieter Rams reference, your 'No daemon. No account.' stance, and your machinist tolerance background.",
      rawItems: [
        {
          source: "pg-locktrace README",
          excerpt: "No daemon. No account. No YAML. One binary.",
        },
        {
          source: "Wizard · Cultural Signal",
          excerpt:
            "Grew up around industrial machinists where tolerances mattered more than brochures.",
        },
      ],
    },
  ] satisfies SignalCluster[],
  drafts: [
    {
      id: "draft-pov",
      title: "Signature POV — Why I Stopped Trusting Red Dashboards",
      kind: "signature_pov",
      status: "in_progress",
      content: `A few years ago, our checkout ledger froze for eighteen minutes on a Friday afternoon.

Every dashboard in the room looked calm. CPU was at 22%. Memory was flat. Our expensive APM tool drew a polite red line and offered zero explanation.

We fixed it in four minutes the moment we closed the browser tabs, opened psql, and read pg_locks directly. An unindexed foreign-key migration was waiting on a long-running read, quietly queueing four hundred checkout workers behind it.

That afternoon changed how I think about software tooling.

Modern observability tools don't make engineers closer to their systems — they build a comfortable, expensive layer of glass between you and what the machine is actually doing. When everything is green, the glass feels reassuring. When things break, you realize you forgot how to read the metal underneath.

I built pg-locktrace because I wanted the opposite: one binary, no daemon, no account, straight to the lock tree in twelve milliseconds.

You probably don't have a scaling problem. You have an unexamined queue hidden behind a clean abstraction.`,
      updatedAt: "2026-12-28T20:00:00Z",
    },
    {
      id: "draft-post-slop",
      title: "Post Draft — 3 Lessons From Scaling Postgres (Test Voice Drift!)",
      kind: "post",
      status: "stalled",
      content: `I'm thrilled to share 3 game-changing lessons I learned from building developer tools in public! 🚀

First, most teams think they need to shard Postgres when latency spikes. In reality, nine times out of ten, a single long-running transaction is blocking an ALTER TABLE lock queue.

Second, always remember to stay humble, keep hustling, and deliver massive value to your community every single day! What are your thoughts? Drop a comment below! 👇

Third, before you spend $2,000 a month on another observability agent, run a five-line query against pg_stat_activity. Ground truth beats a pretty chart every time.`,
      updatedAt: "2026-12-28T21:10:00Z",
    },
  ] satisfies StudioDraft[],
  workBuckets: [
    {
      id: "wb-video",
      slug: "ai-video-motion",
      name: "AI Video & Motion",
      intent:
        "Tools, workflows, and references for building an AI-assisted video & motion offering for clients.",
      createdAt: "2026-12-28T16:00:00Z",
    },
    {
      id: "wb-pg-rd",
      slug: "postgres-internals-rd",
      name: "Postgres Internals R&D",
      intent:
        "Kernel-level IO, WAL compression, and lock-tree visualization techniques for future pg-locktrace releases.",
      createdAt: "2026-12-28T16:05:00Z",
    },
  ] satisfies WorkBucket[],
  workSeeds: [
    {
      id: "ws-1",
      bucketSlug: "ai-video-motion",
      title: "Consistent character keyframes with Veo + Remotion hybrid pipeline",
      sourceUrl: "https://x.com/example/status/189001234",
      rawText:
        "Bookmark: Combining generative B-roll clips with deterministic Remotion typography overlays cuts client video turnaround from 4 days to 3 hours while keeping brand fonts crisp.",
      takeaway:
        "Use generative video only for atmospheric motion plates, and render all brand typography/UI callouts deterministically in Remotion.",
      whyItMatters:
        "Directly solves the biggest client objection to AI video marketing (garbled text & off-brand motion).",
      status: "unread",
      createdAt: "2026-12-28T19:10:00Z",
    },
    {
      id: "ws-2",
      bucketSlug: "ai-video-motion",
      title: "Audio-first pacing beats visual prompt engineering in short product demos",
      sourceUrl: "https://x.com/example/status/189009876",
      rawText:
        "Bookmark: Lock the 45-second voiceover rhythm and silence beats first before generating a single visual frame.",
      takeaway:
        "Script and time-lock the spoken narrative first; generate visuals to match beat markers instead of stitching random clips.",
      whyItMatters:
        "Gives a repeatable SOP for pitching fixed-scope product launch videos to technical founders.",
      status: "unread",
      createdAt: "2026-12-28T20:20:00Z",
    },
    {
      id: "ws-3",
      bucketSlug: "postgres-internals-rd",
      title: "Postgres 18 async I/O (io_uring) benchmarks on NVMe",
      sourceUrl: "https://pganalyze.com/blog/postgres-18-aio",
      rawText:
        "Notes on how pg_stat_io exposes read-ahead stalls differently under io_uring.",
      takeaway:
        "pg_stat_io gains new async read wait events that pg-locktrace can surface alongside lock trees.",
      whyItMatters:
        "Could power a v2.0 diagnostic panel for teams upgrading to Postgres 18.",
      status: "unread",
      createdAt: "2026-12-28T20:45:00Z",
    },
  ] satisfies WorkSeed[],
};
