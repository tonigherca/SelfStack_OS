"use client";

import { useRef, useState } from "react";
import { Download, Upload, Trash2 } from "lucide-react";
import type {
  PortraitStyle,
  VisualIdentity,
  VisualMood,
} from "@/core/domain/types";
import {
  downloadSvgAsPng,
  getInitials,
  PORTRAIT_STYLES,
  resizeImageFileToDataUrl,
  VISUAL_PALETTES,
  wrapSvgLines,
} from "@/core/visuals/palettes";

interface FounderIdentityCardProps {
  displayName: string;
  povStatement: string;
  bioBackbone: {
    coreSkill: string;
    differentiator: string;
    impact: string;
  };
  visualIdentity: VisualIdentity;
  onChange: (next: VisualIdentity) => void;
}

export function FounderIdentityCard({
  displayName,
  povStatement,
  bioBackbone,
  visualIdentity,
  onChange,
}: FounderIdentityCardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [downloading, setDownloading] = useState(false);

  const palette =
    VISUAL_PALETTES[visualIdentity.mood] ?? VISUAL_PALETTES.warm_paper;
  const initials = getInitials(displayName || "Founder");
  const povLines = wrapSvgLines(
    povStatement || "Build something real. Say what you actually believe.",
    44,
    3,
  );
  const backboneText = [
    bioBackbone.coreSkill,
    bioBackbone.differentiator,
    bioBackbone.impact,
  ]
    .filter(Boolean)
    .join("  —  ");

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      onChange({
        ...visualIdentity,
        photoDataUrl: dataUrl,
        portraitStyle:
          visualIdentity.portraitStyle === "monogram"
            ? "monochrome"
            : visualIdentity.portraitStyle,
      });
    } catch {
      // Ignore invalid images
    }
  }

  async function handleDownloadPng() {
    if (!svgRef.current) return;
    setDownloading(true);
    try {
      const slug = (displayName || "founder")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      await downloadSvgAsPng(
        svgRef.current,
        `${slug}-identity-card.png`,
        1200,
        630,
      );
    } finally {
      setDownloading(false);
    }
  }

  const usePhoto =
    Boolean(visualIdentity.photoDataUrl) &&
    visualIdentity.portraitStyle !== "monogram";

  return (
    <div className="space-y-5">
      {/* Live Editorial Identity Card Preview (1200x630 vector SVG) */}
      <div className="overflow-hidden border border-border-strong shadow-sm">
        <svg
          ref={svgRef}
          viewBox="0 0 1200 630"
          className="block h-auto w-full"
          role="img"
          aria-label="Founder Identity Card"
        >
          <defs>
            <clipPath id="founder-portrait-clip">
              <circle cx="152" cy="176" r="68" />
            </clipPath>
            <filter id="portrait-bw">
              <feColorMatrix
                type="matrix"
                values="0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0 0 0 1 0"
              />
              <feComponentTransfer>
                <feFuncR type="linear" slope="1.18" intercept="-0.06" />
                <feFuncG type="linear" slope="1.18" intercept="-0.06" />
                <feFuncB type="linear" slope="1.18" intercept="-0.06" />
              </feComponentTransfer>
            </filter>
            <filter id="portrait-warm">
              <feColorMatrix
                type="matrix"
                values="0.96 0.12 0.04 0 0.02  0.04 0.92 0.04 0 0.01  0.02 0.06 0.80 0 0  0 0 0 1 0"
              />
            </filter>
          </defs>

          {/* Canvas */}
          <rect width="1200" height="630" fill={palette.bg} />
          {/* Subtle Editorial Frame */}
          <rect
            x="36"
            y="36"
            width="1128"
            height="558"
            fill="none"
            stroke={palette.border}
            strokeWidth="1.5"
          />

          {/* Top Metadata Line */}
          <circle cx="88" cy="76" r="5" fill={palette.accent} />
          <text
            x="106"
            y="81"
            fill={palette.muted}
            fontSize="14"
            fontFamily="ui-monospace, Menlo, monospace"
            letterSpacing="3"
          >
            FOUNDER NARRATIVE · SELFSTACK
          </text>
          <text
            x="1116"
            y="81"
            textAnchor="end"
            fill={palette.muted}
            fontSize="14"
            fontFamily="ui-monospace, Menlo, monospace"
          >
            {visualIdentity.handle || "@founder"}
          </text>

          {/* Portrait or Editorial Monogram */}
          <circle
            cx="152"
            cy="176"
            r="72"
            fill="none"
            stroke={palette.accent}
            strokeWidth="1.5"
          />
          {usePhoto ? (
            <image
              href={visualIdentity.photoDataUrl}
              x="84"
              y="108"
              width="136"
              height="136"
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#founder-portrait-clip)"
              filter={
                visualIdentity.portraitStyle === "monochrome"
                  ? "url(#portrait-bw)"
                  : visualIdentity.portraitStyle === "editorial_warm"
                    ? "url(#portrait-warm)"
                    : undefined
              }
            />
          ) : (
            <>
              <circle cx="152" cy="176" r="68" fill={palette.surface} />
              <text
                x="152"
                y="194"
                textAnchor="middle"
                fill={palette.ink}
                fontSize="48"
                fontFamily="Georgia, serif"
                fontWeight="300"
              >
                {initials}
              </text>
            </>
          )}

          {/* Founder Name & 3-Word Bio Backbone */}
          <text
            x="256"
            y="168"
            fill={palette.ink}
            fontSize="44"
            fontFamily="Georgia, serif"
            fontWeight="400"
          >
            {displayName || "Your Name"}
          </text>
          <text
            x="256"
            y="208"
            fill={palette.accent}
            fontSize="17"
            fontFamily="ui-monospace, Menlo, monospace"
            letterSpacing="1.5"
          >
            {backboneText || "Core Skill  —  Differentiator  —  Impact"}
          </text>

          {/* Divider */}
          <line
            x1="84"
            y1="286"
            x2="1116"
            y2="286"
            stroke={palette.border}
            strokeWidth="1"
          />

          {/* POV Manifesto Statement */}
          <text
            x="84"
            y="330"
            fill={palette.muted}
            fontSize="13"
            fontFamily="ui-monospace, Menlo, monospace"
            letterSpacing="2.5"
          >
            POINT OF VIEW
          </text>
          {povLines.map((line, i) => (
            <text
              key={i}
              x="84"
              y={386 + i * 54}
              fill={palette.ink}
              fontSize="36"
              fontFamily="Georgia, serif"
              fontWeight="300"
            >
              {i === 0 ? `“${line}` : line}
              {i === povLines.length - 1 ? "”" : ""}
            </text>
          ))}
        </svg>
      </div>

      {/* Controls */}
      <div className="space-y-4 border border-border bg-surface/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 border border-border-strong bg-background px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-accent"
            >
              <Upload className="h-3.5 w-3.5 text-accent" />
              {visualIdentity.photoDataUrl ? "Change Photo" : "Upload Photo"}
            </button>
            {visualIdentity.photoDataUrl && (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...visualIdentity,
                    photoDataUrl: undefined,
                    portraitStyle: "monogram",
                  })
                }
                className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] text-muted hover:text-foreground"
              >
                <Trash2 className="h-3 w-3" /> Remove
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 border border-foreground bg-foreground px-3.5 py-1.5 text-[11px] uppercase tracking-[0.14em] text-background hover:bg-transparent hover:text-foreground"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? "Exporting…" : "Download Card (.png)"}
          </button>
        </div>

        {/* Portrait Style & Handle */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted">
              Portrait Treatment
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {PORTRAIT_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...visualIdentity,
                      portraitStyle: st.id as PortraitStyle,
                    })
                  }
                  className={`border px-2 py-1 text-[10px] uppercase tracking-[0.12em] ${
                    visualIdentity.portraitStyle === st.id
                      ? "border-accent bg-accent/15 text-foreground"
                      : "border-border text-muted hover:text-foreground"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted">
              Public Handle
            </p>
            <input
              type="text"
              value={visualIdentity.handle}
              onChange={(e) =>
                onChange({ ...visualIdentity, handle: e.target.value })
              }
              placeholder="@yourhandle"
              className="mt-1.5 w-full border border-border-strong bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        {/* Brand Mood Palette */}
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted">
            Visual Identity Mood (also styles all Studio post visuals)
          </p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {(Object.keys(VISUAL_PALETTES) as VisualMood[]).map((m) => {
              const p = VISUAL_PALETTES[m];
              const active = visualIdentity.mood === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChange({ ...visualIdentity, mood: m })}
                  className={`inline-flex items-center gap-2 border px-2.5 py-1.5 text-[11px] ${
                    active
                      ? "border-accent bg-accent/10 text-foreground"
                      : "border-border bg-background/60 text-muted hover:text-foreground"
                  }`}
                >
                  <span
                    className="inline-block h-3 w-3 rounded-full border border-border-strong"
                    style={{ background: p.bg }}
                  />
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: p.accent }}
                  />
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
