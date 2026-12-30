"use client";

import { useRef, useState } from "react";
import { Check, Copy, Download, Trash2, Upload } from "lucide-react";
import type {
  LayoutGrammarId,
  PortraitStyle,
  TypographyPairingId,
  VisualIdentity,
  VisualMood,
} from "@/core/domain/types";
import {
  ART_DIRECTION_TEMPLATES,
  downloadSvgAsPng,
  getInitials,
  LAYOUT_GRAMMARS,
  PORTRAIT_STYLES,
  resizeImageFileToDataUrl,
  resolvePalette,
  resolveTypography,
  TYPOGRAPHY_PAIRINGS,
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
  const cardSvgRef = useRef<SVGSVGElement | null>(null);
  const sheetSvgRef = useRef<SVGSVGElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [previewMode, setPreviewMode] = useState<"card" | "sheet">("card");
  const [downloading, setDownloading] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const palette = resolvePalette(visualIdentity);
  const typo = resolveTypography(visualIdentity.typography);
  const grammar: LayoutGrammarId =
    visualIdentity.layoutGrammar ?? "hairline_grid";
  const grammarInfo = LAYOUT_GRAMMARS[grammar];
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

  const swatches = [
    { label: "Canvas", hex: palette.bg },
    { label: "Surface", hex: palette.surface },
    { label: "Primary Ink", hex: palette.ink },
    { label: "Accent", hex: palette.accent },
  ];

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
    const target =
      previewMode === "sheet" ? sheetSvgRef.current : cardSvgRef.current;
    if (!target) return;
    setDownloading(true);
    try {
      const slug = (displayName || "founder")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      await downloadSvgAsPng(
        target,
        previewMode === "sheet"
          ? `${slug}-brand-art-direction.png`
          : `${slug}-identity-card.png`,
        1200,
        previewMode === "sheet" ? 680 : 630,
      );
    } finally {
      setDownloading(false);
    }
  }

  function applyTemplate(tpl: (typeof ART_DIRECTION_TEMPLATES)[number]) {
    onChange({
      ...visualIdentity,
      mood: tpl.mood,
      typography: tpl.typography,
      layoutGrammar: tpl.layoutGrammar,
      customAccentHex: undefined,
      defaultRasterStyle: tpl.defaultRasterStyle,
      portraitStyle: visualIdentity.photoDataUrl
        ? tpl.portraitStyle
        : visualIdentity.portraitStyle,
    });
  }

  const usePhoto =
    Boolean(visualIdentity.photoDataUrl) &&
    visualIdentity.portraitStyle !== "monogram";

  return (
    <div className="space-y-5">
      {/* 1-Click Minimal Branding Art Direction Templates */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] uppercase tracking-[0.18em] text-accent">
            Art Direction Templates (1-Click Brand System)
          </p>
          <div className="flex border border-border text-[10px]">
            {(
              [
                ["card", "Identity Card"],
                ["sheet", "Brand Style Sheet"],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setPreviewMode(m)}
                className={`px-2.5 py-1 uppercase tracking-[0.12em] ${
                  previewMode === m
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {ART_DIRECTION_TEMPLATES.map((tpl) => {
            const tp = VISUAL_PALETTES[tpl.mood];
            const isActive =
              visualIdentity.mood === tpl.mood &&
              (visualIdentity.typography ?? "editorial_serif") ===
                tpl.typography &&
              (visualIdentity.layoutGrammar ?? "hairline_grid") ===
                tpl.layoutGrammar &&
              !visualIdentity.customAccentHex;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className={`flex flex-col justify-between border p-2.5 text-left transition-colors ${
                  isActive
                    ? "border-accent bg-accent/10"
                    : "border-border bg-surface/60 hover:border-border-strong"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground">
                    {tpl.name}
                  </span>
                  <div className="flex items-center gap-1">
                    <span
                      className="h-3 w-3 rounded-full border border-border-strong"
                      style={{ background: tp.bg }}
                    />
                    <span
                      className="h-3 w-3 rounded-full border border-border-strong"
                      style={{ background: tp.ink }}
                    />
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ background: tp.accent }}
                    />
                  </div>
                </div>
                <p className="mt-1 text-[10px] leading-snug text-muted">
                  {tpl.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Preview: Identity Card OR Brand Style Sheet */}
      <div className="overflow-hidden border border-border-strong shadow-sm">
        {previewMode === "card" ? (
          <svg
            ref={cardSvgRef}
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

            {/* Canvas + Layout Grammar */}
            <rect width="1200" height="630" fill={palette.bg} />
            {grammar === "hairline_grid" && (
              <rect
                x="36"
                y="36"
                width="1128"
                height="558"
                fill="none"
                stroke={palette.border}
                strokeWidth="1.5"
              />
            )}
            {grammar === "swiss_accent" && (
              <>
                <rect x="0" y="0" width="14" height="630" fill={palette.accent} />
                <line
                  x1="84"
                  y1="96"
                  x2="1116"
                  y2="96"
                  stroke={palette.ink}
                  strokeWidth="1.5"
                />
              </>
            )}

            {/* Top Metadata Line */}
            <circle cx="88" cy="72" r="5" fill={palette.accent} />
            <text
              x="106"
              y="77"
              fill={palette.muted}
              fontSize="14"
              fontFamily={typo.metaFont}
              letterSpacing="3"
            >
              FOUNDER NARRATIVE · SELFSTACK
            </text>
            <text
              x="1116"
              y="77"
              textAnchor="end"
              fill={palette.muted}
              fontSize="14"
              fontFamily={typo.metaFont}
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
                  fontSize="46"
                  fontFamily={typo.displayFont}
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
              fontFamily={typo.displayFont}
              fontWeight="400"
            >
              {displayName || "Your Name"}
            </text>
            <text
              x="256"
              y="208"
              fill={palette.accent}
              fontSize="16"
              fontFamily={typo.metaFont}
              letterSpacing="1.2"
            >
              {backboneText || "Core Skill  —  Differentiator  —  Impact"}
            </text>

            {/* Divider */}
            {grammar !== "gallery_quiet" && (
              <line
                x1="84"
                y1="286"
                x2="1116"
                y2="286"
                stroke={palette.border}
                strokeWidth="1"
              />
            )}

            {/* POV Manifesto Statement */}
            <text
              x="84"
              y="330"
              fill={palette.muted}
              fontSize="13"
              fontFamily={typo.metaFont}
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
                fontFamily={typo.displayFont}
                fontWeight="300"
              >
                {i === 0 ? `“${line}` : line}
                {i === povLines.length - 1 ? "”" : ""}
              </text>
            ))}
          </svg>
        ) : (
          /* MINIMAL BRAND ART DIRECTION STYLE SHEET (1200x680) */
          <svg
            ref={sheetSvgRef}
            viewBox="0 0 1200 680"
            className="block h-auto w-full"
            role="img"
            aria-label="Minimal Branding Art Direction Style Sheet"
          >
            <rect width="1200" height="680" fill={palette.bg} />
            {grammar === "hairline_grid" && (
              <rect
                x="36"
                y="36"
                width="1128"
                height="608"
                fill="none"
                stroke={palette.border}
                strokeWidth="1.5"
              />
            )}
            {grammar === "swiss_accent" && (
              <rect x="0" y="0" width="14" height="680" fill={palette.accent} />
            )}

            {/* Header */}
            <text
              x="84"
              y="88"
              fill={palette.accent}
              fontSize="13"
              fontFamily={typo.metaFont}
              letterSpacing="3"
            >
              MINIMAL BRAND ART DIRECTION · {palette.label.toUpperCase()}
            </text>
            <text
              x="1116"
              y="88"
              textAnchor="end"
              fill={palette.muted}
              fontSize="13"
              fontFamily={typo.metaFont}
            >
              {displayName || "Founder"} · {visualIdentity.handle || "@founder"}
            </text>
            <line
              x1="84"
              y1="108"
              x2="1116"
              y2="108"
              stroke={palette.border}
            />

            {/* Section 1: Color Swatches */}
            <text
              x="84"
              y="148"
              fill={palette.muted}
              fontSize="12"
              fontFamily={typo.metaFont}
              letterSpacing="2.5"
            >
              01 · COLOR SWATCHES
            </text>
            {swatches.map((sw, idx) => {
              const x = 84 + idx * 262;
              return (
                <g key={sw.label} transform={`translate(${x}, 168)`}>
                  <rect
                    width="240"
                    height="92"
                    fill={sw.hex}
                    stroke={palette.border}
                    strokeWidth="1.5"
                  />
                  <text
                    x="0"
                    y="116"
                    fill={palette.ink}
                    fontSize="14"
                    fontFamily={typo.metaFont}
                  >
                    {sw.label}
                  </text>
                  <text
                    x="240"
                    y="116"
                    textAnchor="end"
                    fill={palette.muted}
                    fontSize="13"
                    fontFamily={typo.metaFont}
                  >
                    {sw.hex.toUpperCase()}
                  </text>
                </g>
              );
            })}

            {/* Section 2: Typography Specimen */}
            <line
              x1="84"
              y1="322"
              x2="1116"
              y2="322"
              stroke={palette.border}
            />
            <text
              x="84"
              y="362"
              fill={palette.muted}
              fontSize="12"
              fontFamily={typo.metaFont}
              letterSpacing="2.5"
            >
              02 · TYPOGRAPHY PAIRING ({typo.label.toUpperCase()})
            </text>

            <text
              x="84"
              y="444"
              fill={palette.ink}
              fontSize="74"
              fontFamily={typo.displayFont}
              fontWeight="300"
            >
              Aa Bb
            </text>
            <text
              x="330"
              y="406"
              fill={palette.ink}
              fontSize="24"
              fontFamily={typo.displayFont}
            >
              Display: {typo.displayName}
            </text>
            <text
              x="330"
              y="442"
              fill={palette.muted}
              fontSize="16"
              fontFamily={typo.metaFont}
            >
              Metadata &amp; Labels: {typo.metaName} · {typo.vibe}
            </text>

            {/* Section 3: Layout Grammar & Voice Anchor */}
            <line
              x1="84"
              y1="490"
              x2="1116"
              y2="490"
              stroke={palette.border}
            />
            <text
              x="84"
              y="528"
              fill={palette.muted}
              fontSize="12"
              fontFamily={typo.metaFont}
              letterSpacing="2.5"
            >
              03 · LAYOUT GRAMMAR — {grammarInfo.label.toUpperCase()}
            </text>
            <text
              x="84"
              y="564"
              fill={palette.ink}
              fontSize="20"
              fontFamily={typo.displayFont}
            >
              {grammarInfo.description}
            </text>
            <text
              x="84"
              y="608"
              fill={palette.accent}
              fontSize="14"
              fontFamily={typo.metaFont}
            >
              POV: {(povStatement || "Evidence over hype.").slice(0, 88)}
            </text>
          </svg>
        )}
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
            {downloading
              ? "Exporting…"
              : previewMode === "sheet"
                ? "Download Brand Sheet (.png)"
                : "Download Card (.png)"}
          </button>
        </div>

        {/* Live Color Swatches + Copy HEX + Custom Accent Picker */}
        <div className="space-y-2 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted">
              Color Palette &amp; Swatches (styles all SVG &amp; Raster visuals)
            </p>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted hover:text-foreground">
              <span>Custom Accent</span>
              <input
                type="color"
                value={palette.accent}
                onChange={(e) =>
                  onChange({
                    ...visualIdentity,
                    customAccentHex: e.target.value,
                  })
                }
                className="h-5 w-6 cursor-pointer border border-border bg-transparent p-0"
              />
              {visualIdentity.customAccentHex && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onChange({ ...visualIdentity, customAccentHex: undefined });
                  }}
                  className="text-[10px] text-accent hover:underline"
                >
                  Reset
                </button>
              )}
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(VISUAL_PALETTES) as VisualMood[]).map((m) => {
              const p = VISUAL_PALETTES[m];
              const active = visualIdentity.mood === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...visualIdentity,
                      mood: m,
                      customAccentHex: undefined,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-[11px] ${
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

          {/* Click-to-copy 4-swatch strip */}
          <div className="grid grid-cols-2 gap-1.5 pt-1 sm:grid-cols-4">
            {swatches.map((sw) => (
              <button
                key={sw.label}
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(sw.hex.toUpperCase());
                  setCopiedHex(sw.hex);
                  setTimeout(() => setCopiedHex(null), 1400);
                }}
                className="flex items-center justify-between border border-border bg-background/70 px-2 py-1.5 text-left hover:border-accent"
                title="Copy HEX"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-4 w-4 shrink-0 border border-border-strong"
                    style={{ background: sw.hex }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[9px] uppercase tracking-[0.12em] text-muted">
                      {sw.label}
                    </p>
                    <p className="text-[10px] font-mono text-foreground">
                      {sw.hex.toUpperCase()}
                    </p>
                  </div>
                </div>
                {copiedHex === sw.hex ? (
                  <Check className="h-3 w-3 shrink-0 text-emerald-500" />
                ) : (
                  <Copy className="h-2.5 w-2.5 shrink-0 text-muted" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Typography Pairing & Layout Grammar */}
        <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted">
              Typography Pairing
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {(Object.keys(TYPOGRAPHY_PAIRINGS) as TypographyPairingId[]).map(
                (tid) => {
                  const t = TYPOGRAPHY_PAIRINGS[tid];
                  const active =
                    (visualIdentity.typography ?? "editorial_serif") === tid;
                  return (
                    <button
                      key={tid}
                      type="button"
                      onClick={() =>
                        onChange({ ...visualIdentity, typography: tid })
                      }
                      className={`border px-2 py-1 text-[10px] ${
                        active
                          ? "border-accent bg-accent/15 text-foreground"
                          : "border-border text-muted hover:text-foreground"
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                },
              )}
            </div>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted">
              Layout Grammar
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {(Object.keys(LAYOUT_GRAMMARS) as LayoutGrammarId[]).map(
                (gid) => {
                  const g = LAYOUT_GRAMMARS[gid];
                  const active = grammar === gid;
                  return (
                    <button
                      key={gid}
                      type="button"
                      onClick={() =>
                        onChange({ ...visualIdentity, layoutGrammar: gid })
                      }
                      className={`border px-2 py-1 text-[10px] ${
                        active
                          ? "border-accent bg-accent/15 text-foreground"
                          : "border-border text-muted hover:text-foreground"
                      }`}
                    >
                      {g.label}
                    </button>
                  );
                },
              )}
            </div>
          </div>
        </div>

        {/* Portrait Style & Handle */}
        <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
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
      </div>
    </div>
  );
}
