export interface ValueItem {
  id: string;
  label: string;
  descriptor: string;
  builderSpecific?: boolean;
}

export interface ValueCohort {
  id: string;
  title: string;
  subtitle: string;
  values: ValueItem[];
}

export const VALUE_COHORTS: ValueCohort[] = [
  {
    id: "mind",
    title: "The way my mind works",
    subtitle: "How you think, process, and approach problems",
    values: [
      {
        id: "curiosity",
        label: "Curiosity",
        descriptor:
          "The need to understand things properly, not just well enough",
      },
      {
        id: "precision",
        label: "Precision",
        descriptor:
          "How much accuracy matters to you before you'll call something true",
      },
      {
        id: "originality",
        label: "Originality",
        descriptor:
          "How much you need the idea to be genuinely new before it feels worth pursuing",
      },
      {
        id: "synthesis",
        label: "Synthesis",
        descriptor:
          "Your instinct to connect things that other people keep in separate boxes",
      },
      {
        id: "depth",
        label: "Depth",
        descriptor:
          "How far you go into a problem before you feel like you actually understand it",
      },
      {
        id: "skepticism",
        label: "Skepticism",
        descriptor:
          "Your relationship with received wisdom and things everyone agrees on",
      },
      {
        id: "contrarianism",
        label: "Contrarianism",
        descriptor:
          "How you respond when the consensus feels wrong but nobody's saying it",
        builderSpecific: true,
      },
      {
        id: "rigor",
        label: "Rigor",
        descriptor:
          "How seriously you take the difference between something that seems true and something that holds up",
        builderSpecific: true,
      },
    ],
  },
  {
    id: "make",
    title: "The way I make things",
    subtitle: "Your relationship with work, process, and execution",
    values: [
      {
        id: "craft",
        label: "Craft",
        descriptor:
          "How much the quality of the thing itself matters, independent of whether anyone notices",
      },
      {
        id: "autonomy",
        label: "Autonomy",
        descriptor:
          "How much you need to own the process — not just the outcome",
      },
      {
        id: "momentum",
        label: "Momentum",
        descriptor:
          "Your relationship with speed — whether shipping fast feels like integrity or compromise",
      },
      {
        id: "simplicity",
        label: "Simplicity",
        descriptor:
          "How you feel about unnecessary complexity when a simpler version would do",
      },
      {
        id: "completeness",
        label: "Completeness",
        descriptor:
          "Your relationship with finishing things versus leaving them good enough",
      },
      {
        id: "distinctiveness",
        label: "Distinctiveness",
        descriptor:
          "How much you need your approach to be your own — not a better version of someone else's",
        builderSpecific: true,
      },
      {
        id: "pragmatism",
        label: "Pragmatism",
        descriptor:
          "How you navigate the gap between the ideal solution and the one that actually ships",
        builderSpecific: true,
      },
      {
        id: "iteration",
        label: "Iteration",
        descriptor:
          "How you relate to imperfection as a feature of the process, not a failure of execution",
        builderSpecific: true,
      },
    ],
  },
  {
    id: "people",
    title: "The way I show up for people",
    subtitle: "What you bring to relationships, teams, and conversations",
    values: [
      {
        id: "honesty",
        label: "Honesty",
        descriptor:
          "How you handle truth in moments when it would be easier not to",
      },
      {
        id: "directness",
        label: "Directness",
        descriptor:
          "How much of what you actually think makes it into what you actually say",
      },
      {
        id: "loyalty",
        label: "Loyalty",
        descriptor: "How you behave toward people when things get difficult",
      },
      {
        id: "generosity",
        label: "Generosity",
        descriptor: "What you give without keeping score",
      },
      {
        id: "empathy",
        label: "Empathy",
        descriptor:
          "How much you hold other people's experience while you're forming your own view",
      },
      {
        id: "reliability",
        label: "Reliability",
        descriptor:
          "What people can count on from you without having to ask twice",
      },
      {
        id: "candor",
        label: "Candor",
        descriptor:
          "Your willingness to say the thing in the room that everyone is thinking but nobody is saying",
        builderSpecific: true,
      },
    ],
  },
  {
    id: "fighting-for",
    title: "What I'm actually fighting for",
    subtitle:
      "The beliefs and convictions that make effort feel worthwhile",
    values: [
      {
        id: "freedom",
        label: "Freedom",
        descriptor:
          "What you believe people deserve more of — and what gets in the way",
      },
      {
        id: "fairness",
        label: "Fairness",
        descriptor:
          "Where you draw the line on what's acceptable, regardless of what's normal",
      },
      {
        id: "impact",
        label: "Impact",
        descriptor:
          "What makes something worth doing — and what makes it feel hollow",
      },
      {
        id: "courage",
        label: "Courage",
        descriptor:
          "What you're willing to risk, lose, or look foolish for when it matters",
      },
      {
        id: "legacy",
        label: "Legacy",
        descriptor:
          "What you want to still be true after you're no longer in the room",
      },
      {
        id: "progress",
        label: "Progress",
        descriptor:
          "Your belief in the distance between what is and what's possible",
      },
      {
        id: "accountability",
        label: "Accountability",
        descriptor:
          "Your conviction about who should own outcomes — and who tends to avoid it",
        builderSpecific: true,
      },
      {
        id: "transparency",
        label: "Transparency",
        descriptor:
          "What you believe about openness — in systems, decisions, and organizations",
        builderSpecific: true,
      },
    ],
  },
  {
    id: "risk",
    title: "How I relate to risk and change",
    subtitle: "Your relationship with uncertainty, pressure, and the unknown",
    values: [
      {
        id: "resilience",
        label: "Resilience",
        descriptor:
          "How you respond when something you built or believed in breaks",
      },
      {
        id: "boldness",
        label: "Boldness",
        descriptor:
          "How much uncertainty you can move into before you need to know more",
      },
      {
        id: "conviction",
        label: "Conviction",
        descriptor:
          "How long you'll hold a position when the pressure to abandon it builds",
      },
      {
        id: "patience",
        label: "Patience",
        descriptor:
          "Your relationship with time — and with things that take longer than they should",
      },
      {
        id: "adaptability",
        label: "Adaptability",
        descriptor:
          "How you relate to plans that stop working and maps that run out",
      },
      {
        id: "restlessness",
        label: "Restlessness",
        descriptor:
          "Your relationship with the status quo — and how long you can tolerate things staying as they are",
        builderSpecific: true,
      },
      {
        id: "experimentation",
        label: "Experimentation",
        descriptor:
          "How you treat the unknown — as a risk to manage or a space to move through",
        builderSpecific: true,
      },
    ],
  },
];

export const WIZARD_OBJECTIVES = [
  "Get consulting or advisory clients",
  "Land a senior / executive role",
  "Build an audience around my ideas",
  "Launch or grow a product / startup",
  "Establish credibility in a new domain",
  "Attract investors or co-founders",
  "Build a speaking or writing career",
  "Open doors I can't currently see",
] as const;

export const CHARACTER_TRIGGERS = {
  function: {
    id: "function" as const,
    label: "Function",
    hint: "For builders, technical founders, systems thinkers",
    prompt:
      "What do people call you for that they don't call anyone else for? Not your job title. The actual thing.",
  },
  presence: {
    id: "presence" as const,
    label: "Presence",
    hint: "For socially fluent thinkers",
    prompt:
      "Think about a moment you walked into a room — a meeting, a call, a chaotic situation — and something shifted. What did you bring that changed it?",
  },
  crisis: {
    id: "crisis" as const,
    label: "Crisis",
    hint: "For people who reveal themselves under pressure",
    prompt:
      "When something goes sideways — a project, a team, a decision — what role do you naturally end up playing? Not the one you're supposed to play. The one that actually happens.",
  },
};
