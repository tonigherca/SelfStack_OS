"use client";

import type {
  BrandSkeleton,
  ObservedIdentity,
  RichnessLevel,
} from "@/core/domain/types";

interface BrandSkeletonPanelProps {
  activeStep: number;
  observedIdentity: ObservedIdentity | null;
  skeleton: BrandSkeleton;
  totalCostUsd: number;
  lastModelUsed?: string;
}

function RichnessTag({ level }: { level: RichnessLevel }) {
  const styles: Record<RichnessLevel, { dot: string; text: string; label: string }> = {
    empty: {
      dot: "bg-border-strong",
      text: "text-muted/60",
      label: "unformed",
    },
    faint: {
      dot: "bg-muted",
      text: "text-muted",
      label: "faint",
    },
    emerging: {
      dot: "bg-accent/70",
      text: "text-accent/90",
      label: "emerging",
    },
    anchored: {
      dot: "bg-accent",
      text: "text-foreground",
      label: "anchored",
    },
  };
  const s = styles[level];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] ${s.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function BrandSkeletonPanel({
  activeStep,
  observedIdentity,
  skeleton,
  totalCostUsd,
  lastModelUsed,
}: BrandSkeletonPanelProps) {
  const layers = [
    {
      index: 1,
      name: "Orientation & Target",
      richness: skeleton.direction.richness,
      summary:
        skeleton.direction.twelveMonthSuccess ||
        (skeleton.direction.objectives.length
          ? skeleton.direction.objectives.join(" · ")
          : "Waiting for direction and audience."),
    },
    {
      index: 2,
      name: "Spine",
      richness: skeleton.identity.richness,
      summary:
        skeleton.identity.contrarianBelief ||
        skeleton.identity.characterSentence ||
        (skeleton.identity.values.length
          ? `${skeleton.identity.values.length} values chosen`
          : "Character, rejected identity, values, contrarian edge."),
    },
    {
      index: 3,
      name: "Context",
      richness: skeleton.reference.richness,
      summary:
        skeleton.reference.culturalSignals.provocation ||
        (skeleton.reference.admiredVoices.some((v) => v.name)
          ? skeleton.reference.admiredVoices
              .filter((v) => v.name)
              .map((v) => v.name)
              .join(", ")
          : "Admired voices and cultural signals."),
    },
    {
      index: 4,
      name: "Evidence",
      richness: skeleton.proof.richness,
      summary:
        skeleton.proof.capabilitySignature ||
        (skeleton.proof.moments.some((m) => m.situation)
          ? `${skeleton.proof.moments.filter((m) => m.situation).length} proof moments captured`
          : "Strengths and real proof moments."),
    },
    {
      index: 5,
      name: "Voice Draft",
      richness: skeleton.voiceDraft.richness,
      summary:
        skeleton.voiceDraft.povStatement ||
        (skeleton.voiceDraft.bioBackbone.coreSkill
          ? `${skeleton.voiceDraft.bioBackbone.coreSkill} — ${skeleton.voiceDraft.bioBackbone.differentiator} — ${skeleton.voiceDraft.bioBackbone.impact}`
          : "Full articulation reveal."),
    },
  ];

  return (
    <aside className="flex h-full flex-col justify-between border-l border-border bg-surface/60 p-6 lg:p-8">
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-accent">
              Living Brand Skeleton
            </p>
            <p className="mt-1 text-xs text-muted">
              Updates quietly as clarity emerges
            </p>
          </div>
          {/* Minimalist concentric mark that sharpens with richness */}
          <div className="flex items-center gap-1" aria-hidden="true">
            {layers.map((l) => (
              <span
                key={l.index}
                className={`block w-1 transition-all duration-500 ${
                  l.richness === "anchored"
                    ? "h-5 bg-accent"
                    : l.richness === "emerging"
                      ? "h-3.5 bg-accent/55"
                      : l.richness === "faint"
                        ? "h-2.5 bg-muted/60"
                        : "h-1.5 bg-border-strong"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Observed Signal Quiet Context */}
        {observedIdentity && (
          <div className="border border-border bg-background/70 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.2em] text-muted">
                Observed Signal (Stage 1)
              </span>
              <span className="text-[10px] text-accent">
                {observedIdentity.observed_identity.behavioral_positioning.confidence}%
                signal
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-foreground/85">
              {observedIdentity.observed_identity.behavioral_positioning.text}
            </p>
            {observedIdentity.observed_identity.expertise_map.core.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {observedIdentity.observed_identity.expertise_map.core
                  .slice(0, 4)
                  .map((domain) => (
                    <span
                      key={domain}
                      className="border border-border px-2 py-0.5 text-[10px] text-muted"
                    >
                      {domain}
                    </span>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* 5 Skeleton Layers */}
        <div className="space-y-3">
          {layers.map((layer) => {
            const isCurrent = activeStep === layer.index;
            return (
              <div
                key={layer.index}
                className={`border p-4 transition-colors ${
                  isCurrent
                    ? "border-accent/60 bg-surface-elevated"
                    : layer.richness === "anchored"
                      ? "border-border-strong bg-background/50"
                      : "border-border bg-background/25"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-[0.16em] text-foreground">
                    0{layer.index} · {layer.name}
                  </span>
                  <RichnessTag level={layer.richness} />
                </div>
                <p
                  className={`mt-2 text-xs leading-relaxed ${
                    layer.richness === "empty"
                      ? "text-muted/60 italic"
                      : "text-foreground/85"
                  }`}
                >
                  {layer.summary}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Transparent AWS Bedrock Telemetry */}
      <div className="mt-8 border-t border-border pt-4 text-[10px] text-muted">
        <div className="flex items-center justify-between">
          <span className="uppercase tracking-[0.16em]">Bedrock Session Cost</span>
          <span className="text-foreground">${totalCostUsd.toFixed(5)}</span>
        </div>
        {lastModelUsed && (
          <p className="mt-1 truncate text-muted/80">
            Last model: {lastModelUsed}
          </p>
        )}
      </div>
    </aside>
  );
}
