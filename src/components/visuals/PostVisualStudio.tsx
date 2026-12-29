"use client";

import { useRef, useState } from "react";
import { Download, X } from "lucide-react";
import type { PostVisualSpec, VisualIdentity } from "@/core/domain/types";
import {
  downloadSvgAsPng,
  getInitials,
  VISUAL_PALETTES,
  wrapSvgLines,
} from "@/core/visuals/palettes";

interface PostVisualStudioProps {
  spec: PostVisualSpec;
  displayName: string;
  visualIdentity: VisualIdentity;
  onClose: () => void;
}

type LayoutKey = "contrast" | "quote" | "flow" | "before_after";
type AspectKey = "16:9" | "1:1";

export function PostVisualStudio({
  spec,
  displayName,
  visualIdentity,
  onClose,
}: PostVisualStudioProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [layout, setLayout] = useState<LayoutKey>(
    spec.recommendedLayout ?? "contrast",
  );
  const [aspect, setAspect] = useState<AspectKey>("16:9");
  const [downloading, setDownloading] = useState(false);

  const palette =
    VISUAL_PALETTES[visualIdentity.mood] ?? VISUAL_PALETTES.warm_paper;
  const W = aspect === "16:9" ? 1200 : 1080;
  const H = aspect === "16:9" ? 675 : 1080;
  const initials = getInitials(displayName || "Founder");

  const headlineLines = wrapSvgLines(
    spec.headline || "Founder Note",
    aspect === "16:9" ? 38 : 30,
    2,
  );
  const quoteLines = wrapSvgLines(
    spec.quote?.text || spec.headline || "",
    aspect === "16:9" ? 34 : 26,
    4,
  );

  async function handleDownload() {
    if (!svgRef.current) return;
    setDownloading(true);
    try {
      await downloadSvgAsPng(
        svgRef.current,
        `selfstack-${layout}-${aspect.replace(":", "x")}.png`,
        W,
        H,
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-4 border border-border-strong bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-accent">
            Figma-Free Post Visual · {palette.label}
          </p>
          <p className="text-[11px] text-muted">
            Switch layouts or aspect ratios — downloads as crisp 2× retina PNG.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Layout & Aspect Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 text-[10px]">
          {(
            [
              ["contrast", "Contrast Split"],
              ["quote", "Pull-Quote"],
              ["flow", "3-Step Flow"],
              ["before_after", "Before → After"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setLayout(k)}
              className={`border px-2.5 py-1.5 uppercase tracking-[0.12em] ${
                layout === k
                  ? "border-accent bg-accent text-background"
                  : "border-border text-muted hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex border border-border text-[10px]">
            {(["16:9", "1:1"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setAspect(r)}
                className={`px-2 py-1 ${
                  aspect === r
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 border border-foreground bg-foreground px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-background hover:bg-transparent hover:text-foreground"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? "Exporting…" : "Download PNG"}
          </button>
        </div>
      </div>

      {/* Crisp Vector SVG Preview */}
      <div className="overflow-hidden border border-border shadow-sm">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full"
          role="img"
          aria-label="Generated Editorial Post Visual"
        >
          <rect width={W} height={H} fill={palette.bg} />
          <rect
            x="36"
            y="36"
            width={W - 72}
            height={H - 72}
            fill="none"
            stroke={palette.border}
            strokeWidth="1.5"
          />

          {/* Top Kicker */}
          <circle cx="84" cy="84" r="5" fill={palette.accent} />
          <text
            x="102"
            y="89"
            fill={palette.accent}
            fontSize="14"
            fontFamily="ui-monospace, Menlo, monospace"
            letterSpacing="3"
          >
            {(spec.kicker || "FOUNDER NOTE").toUpperCase()}
          </text>

          {/* Headline (for non-quote layouts) */}
          {layout !== "quote" &&
            headlineLines.map((line, i) => (
              <text
                key={i}
                x="84"
                y={152 + i * 52}
                fill={palette.ink}
                fontSize="42"
                fontFamily="Georgia, serif"
                fontWeight="300"
              >
                {line}
              </text>
            ))}

          {/* LAYOUT 1: CONTRAST SPLIT */}
          {layout === "contrast" && (
            <g transform={`translate(84, ${aspect === "16:9" ? 260 : 300})`}>
              {/* Left Column */}
              <rect
                x="0"
                y="0"
                width={(W - 196) / 2}
                height={aspect === "16:9" ? 280 : 540}
                fill={palette.surface}
                stroke={palette.border}
              />
              <text
                x="28"
                y="44"
                fill={palette.muted}
                fontSize="14"
                fontFamily="ui-monospace, Menlo, monospace"
                letterSpacing="2"
              >
                {(spec.contrast.leftLabel || "CONVENTIONAL").toUpperCase()}
              </text>
              {spec.contrast.leftPoints.slice(0, 3).map((pt, idx) => (
                <text
                  key={idx}
                  x="28"
                  y={104 + idx * 62}
                  fill={palette.muted}
                  fontSize="20"
                  fontFamily="ui-monospace, Menlo, monospace"
                >
                  — {pt.slice(0, 40)}
                </text>
              ))}

              {/* Right Column */}
              <rect
                x={(W - 196) / 2 + 28}
                y="0"
                width={(W - 196) / 2}
                height={aspect === "16:9" ? 280 : 540}
                fill={palette.bg}
                stroke={palette.accent}
                strokeWidth="2"
              />
              <text
                x={(W - 196) / 2 + 56}
                y="44"
                fill={palette.accent}
                fontSize="14"
                fontFamily="ui-monospace, Menlo, monospace"
                letterSpacing="2"
              >
                {(spec.contrast.rightLabel || "REALITY").toUpperCase()}
              </text>
              {spec.contrast.rightPoints.slice(0, 3).map((pt, idx) => (
                <text
                  key={idx}
                  x={(W - 196) / 2 + 56}
                  y={104 + idx * 62}
                  fill={palette.ink}
                  fontSize="20"
                  fontFamily="ui-monospace, Menlo, monospace"
                >
                  → {pt.slice(0, 40)}
                </text>
              ))}
            </g>
          )}

          {/* LAYOUT 2: PULL-QUOTE MANIFESTO */}
          {layout === "quote" && (
            <g transform={`translate(84, ${aspect === "16:9" ? 210 : 320})`}>
              <line
                x1="0"
                y1="-30"
                x2="72"
                y2="-30"
                stroke={palette.accent}
                strokeWidth="3"
              />
              {quoteLines.map((line, i) => (
                <text
                  key={i}
                  x="0"
                  y={36 + i * 64}
                  fill={palette.ink}
                  fontSize={aspect === "16:9" ? 46 : 48}
                  fontFamily="Georgia, serif"
                  fontWeight="300"
                >
                  {i === 0 ? `“${line}` : line}
                  {i === quoteLines.length - 1 ? "”" : ""}
                </text>
              ))}
              {spec.quote.subtext && (
                <text
                  x="0"
                  y={80 + quoteLines.length * 64}
                  fill={palette.muted}
                  fontSize="18"
                  fontFamily="ui-monospace, Menlo, monospace"
                >
                  {spec.quote.subtext}
                </text>
              )}
            </g>
          )}

          {/* LAYOUT 3: 3-STEP FLOW */}
          {layout === "flow" && (
            <g transform={`translate(84, ${aspect === "16:9" ? 260 : 310})`}>
              {spec.flow.steps.slice(0, 3).map((step, i) => {
                const colW = (W - 216) / 3;
                const x = aspect === "16:9" ? i * (colW + 24) : 0;
                const y = aspect === "16:9" ? 0 : i * 195;
                const boxW = aspect === "16:9" ? colW : W - 168;
                const boxH = aspect === "16:9" ? 270 : 165;
                const detailLines = wrapSvgLines(
                  step.detail,
                  aspect === "16:9" ? 26 : 56,
                  3,
                );
                return (
                  <g key={i} transform={`translate(${x}, ${y})`}>
                    <rect
                      width={boxW}
                      height={boxH}
                      fill={palette.surface}
                      stroke={palette.border}
                    />
                    <text
                      x="24"
                      y="42"
                      fill={palette.accent}
                      fontSize="15"
                      fontFamily="ui-monospace, Menlo, monospace"
                    >
                      {step.number || `0${i + 1}`}
                    </text>
                    <text
                      x="24"
                      y="86"
                      fill={palette.ink}
                      fontSize="26"
                      fontFamily="Georgia, serif"
                    >
                      {step.title}
                    </text>
                    {detailLines.map((dl, li) => (
                      <text
                        key={li}
                        x="24"
                        y={128 + li * 28}
                        fill={palette.muted}
                        fontSize="15"
                        fontFamily="ui-monospace, Menlo, monospace"
                      >
                        {dl}
                      </text>
                    ))}
                  </g>
                );
              })}
            </g>
          )}

          {/* LAYOUT 4: BEFORE -> AFTER */}
          {layout === "before_after" && (
            <g transform={`translate(84, ${aspect === "16:9" ? 260 : 320})`}>
              <rect
                x="0"
                y="0"
                width={W - 168}
                height={aspect === "16:9" ? 120 : 220}
                fill={palette.surface}
                stroke={palette.border}
              />
              <text
                x="28"
                y="40"
                fill={palette.muted}
                fontSize="13"
                fontFamily="ui-monospace, Menlo, monospace"
                letterSpacing="2"
              >
                BEFORE · {(spec.beforeAfter.beforeTitle || "").toUpperCase()}
              </text>
              {wrapSvgLines(spec.beforeAfter.beforeBody, 68, 2).map((l, i) => (
                <text
                  key={i}
                  x="28"
                  y={76 + i * 28}
                  fill={palette.muted}
                  fontSize="19"
                  fontFamily="ui-monospace, Menlo, monospace"
                >
                  {l}
                </text>
              ))}

              <rect
                x="0"
                y={aspect === "16:9" ? 148 : 260}
                width={W - 168}
                height={aspect === "16:9" ? 132 : 240}
                fill={palette.bg}
                stroke={palette.accent}
                strokeWidth="2"
              />
              <text
                x="28"
                y={aspect === "16:9" ? 188 : 302}
                fill={palette.accent}
                fontSize="13"
                fontFamily="ui-monospace, Menlo, monospace"
                letterSpacing="2"
              >
                AFTER · {(spec.beforeAfter.afterTitle || "").toUpperCase()}
              </text>
              {wrapSvgLines(spec.beforeAfter.afterBody, 64, 2).map((l, i) => (
                <text
                  key={i}
                  x="28"
                  y={(aspect === "16:9" ? 228 : 344) + i * 32}
                  fill={palette.ink}
                  fontSize="22"
                  fontFamily="Georgia, serif"
                >
                  {l}
                </text>
              ))}
            </g>
          )}

          {/* Footer Attribution */}
          <line
            x1="84"
            y1={H - 96}
            x2={W - 84}
            y2={H - 96}
            stroke={palette.border}
          />
          <circle cx="104" cy={H - 64} r="18" fill={palette.surface} stroke={palette.accent} />
          <text
            x="104"
            y={H - 58}
            textAnchor="middle"
            fill={palette.ink}
            fontSize="13"
            fontFamily="Georgia, serif"
          >
            {initials}
          </text>
          <text
            x="136"
            y={H - 59}
            fill={palette.ink}
            fontSize="16"
            fontFamily="ui-monospace, Menlo, monospace"
          >
            {displayName || "Founder"} · {visualIdentity.handle || "@founder"}
          </text>
          <text
            x={W - 84}
            y={H - 59}
            textAnchor="end"
            fill={palette.muted}
            fontSize="13"
            fontFamily="ui-monospace, Menlo, monospace"
            letterSpacing="2"
          >
            SELFSTACK
          </text>
        </svg>
      </div>
    </div>
  );
}
