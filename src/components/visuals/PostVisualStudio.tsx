"use client";

import { useRef, useState } from "react";
import { Check, Copy, Download, Image as ImageIcon, Loader2, Sparkles, Wand2, X } from "lucide-react";
import type { PostVisualSpec, VisualIdentity } from "@/core/domain/types";
import {
  downloadSvgAsPng,
  getInitials,
  resolvePalette,
  resolveTypography,
  wrapSvgLines,
} from "@/core/visuals/palettes";
import { getAuthHeaders } from "@/lib/backend-client";

interface VisualConcept {
  title: string;
  visualType: string;
  whyItFits: string;
  prompt: string;
}

interface PostVisualStudioProps {
  spec: PostVisualSpec;
  displayName: string;
  visualIdentity: VisualIdentity;
  draftTitle?: string;
  draftContent?: string;
  povStatement?: string;
  onRecordUsage?: (usage?: {
    modelId: string;
    tier: string;
    operation: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  }) => void;
  onClose: () => void;
}

type LayoutKey =
  | "contrast"
  | "quote"
  | "flow"
  | "before_after"
  | "custom"
  | "raster";
type AspectKey = "16:9" | "1:1";
type RasterProvider = "gemini" | "openai";
type RasterStyle =
  | "editorial_print"
  | "minimalist_architecture"
  | "swiss_risograph"
  | "monochrome_photo";

export function PostVisualStudio({
  spec,
  displayName,
  visualIdentity,
  draftTitle,
  draftContent,
  povStatement,
  onRecordUsage,
  onClose,
}: PostVisualStudioProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const customContainerRef = useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState<LayoutKey>(
    spec.recommendedLayout ?? "contrast",
  );
  const [aspect, setAspect] = useState<AspectKey>("16:9");
  const [downloading, setDownloading] = useState(false);

  // Deep Custom Art Direction state
  const [concepts, setConcepts] = useState<VisualConcept[]>([]);
  const [conceptsLoading, setConceptsLoading] = useState(false);
  const [artPrompt, setArtPrompt] = useState("");
  const [customSvg, setCustomSvg] = useState<string | null>(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [refineInput, setRefineInput] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);

  // Native Raster Visuals (Nano Banana / GPT Image) state
  const [rasterProvider, setRasterProvider] = useState<RasterProvider>("gemini");
  const [rasterStyle, setRasterStyle] = useState<RasterStyle>(
    visualIdentity.defaultRasterStyle ?? "editorial_print",
  );
  const [rasterDirection, setRasterDirection] = useState("");
  const [rasterLoading, setRasterLoading] = useState(false);
  const [rasterImageUrl, setRasterImageUrl] = useState<string | null>(null);
  const [rasterArtPrompt, setRasterArtPrompt] = useState<string | null>(null);
  const [rasterError, setRasterError] = useState<string | null>(null);
  const [rasterPromptCopied, setRasterPromptCopied] = useState(false);
  const [inlineKeyOpen, setInlineKeyOpen] = useState(false);
  const [inlineGeminiKey, setInlineGeminiKey] = useState(() =>
    typeof window !== "undefined"
      ? window.localStorage.getItem("selfstack_byok_gemini") ?? ""
      : "",
  );
  const [inlineOpenaiKey, setInlineOpenaiKey] = useState(() =>
    typeof window !== "undefined"
      ? window.localStorage.getItem("selfstack_byok_openai") ?? ""
      : "",
  );

  const palette = resolvePalette(visualIdentity);
  const typo = resolveTypography(visualIdentity.typography);
  const grammar = visualIdentity.layoutGrammar ?? "hairline_grid";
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

  async function handleProposeConcepts() {
    if (!draftContent || draftContent.trim().length < 20) {
      setCustomError("Write at least a short draft first so the Art Director can read it.");
      return;
    }
    setCustomError(null);
    setConceptsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/visuals/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          action: "concepts",
          title: draftTitle || spec.headline,
          content: draftContent,
          povStatement,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCustomError(json.error || "Could not propose concepts.");
        return;
      }
      onRecordUsage?.(json.usage);
      setConcepts(json.concepts ?? []);
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setConceptsLoading(false);
    }
  }

  async function handleRenderCustom(overridePrompt?: string, isRefinement = false) {
    if (!draftContent || draftContent.trim().length < 20) {
      setCustomError("Draft needs at least 20 characters.");
      return;
    }
    setCustomError(null);
    setCustomLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/visuals/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          action: "render",
          title: draftTitle || spec.headline,
          content: draftContent,
          povStatement,
          mood: visualIdentity.mood,
          customAccentHex: visualIdentity.customAccentHex,
          typography: visualIdentity.typography,
          layoutGrammar: visualIdentity.layoutGrammar,
          aspect,
          displayName,
          handle: visualIdentity.handle || "@founder",
          artDirection: overridePrompt ?? artPrompt,
          previousSvg: isRefinement ? customSvg ?? undefined : undefined,
          refinement: isRefinement ? refineInput.trim() : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCustomError(json.error || "Custom visual generation failed.");
        return;
      }
      onRecordUsage?.(json.usage);
      setCustomSvg(json.svg);
      if (isRefinement) setRefineInput("");
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setCustomLoading(false);
    }
  }

  async function handleGenerateRaster() {
    if (!draftContent || draftContent.trim().length < 20) {
      setRasterError("Write at least a short draft first so the Art Director can read it.");
      return;
    }
    setRasterError(null);
    setRasterLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/visuals/raster", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          provider: rasterProvider,
          style: rasterStyle,
          title: draftTitle || spec.headline,
          content: draftContent,
          povStatement,
          customDirection: rasterDirection.trim() || undefined,
          mood: visualIdentity.mood,
          customAccentHex: visualIdentity.customAccentHex,
          aspect,
        }),
      });
      const json = await res.json();
      if (json.usage) onRecordUsage?.(json.usage);
      if (json.artPrompt) setRasterArtPrompt(json.artPrompt);
      if (!res.ok) {
        if (json.needsKey) setInlineKeyOpen(true);
        setRasterError(json.error || "Raster generation failed.");
        return;
      }
      setRasterImageUrl(json.imageDataUrl);
    } catch (err) {
      setRasterError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setRasterLoading(false);
    }
  }

  async function handleDownload() {
    if (layout === "raster" && rasterImageUrl) {
      const a = document.createElement("a");
      a.href = rasterImageUrl;
      a.download = `selfstack-${rasterProvider}-${aspect.replace(":", "x")}.png`;
      a.click();
      return;
    }
    const targetSvg =
      layout === "custom"
        ? (customContainerRef.current?.querySelector("svg") as SVGSVGElement | null)
        : svgRef.current;
    if (!targetSvg) return;
    setDownloading(true);
    try {
      await downloadSvgAsPng(
        targetSvg,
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
              ["custom", "Custom SVG"],
              ["raster", "Nano Banana / GPT"],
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
            disabled={
              downloading ||
              (layout === "custom" && !customSvg) ||
              (layout === "raster" && !rasterImageUrl)
            }
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 border border-foreground bg-foreground px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-background hover:bg-transparent hover:text-foreground disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? "Exporting…" : "Download PNG"}
          </button>
        </div>
      </div>

      {/* NATIVE RASTER EDITORIAL ENGINE (Nano Banana / GPT Image) */}
      {layout === "raster" && (
        <div className="space-y-4 border border-border bg-background/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-accent">
                Editorial Raster Illustration · Nova Pro Art Director
              </p>
              <p className="text-[11px] text-muted">
                Nova Pro translates your post + {palette.label} palette into an
                editorial art prompt, rendered natively by Nano Banana or GPT Image.
              </p>
            </div>
            <div className="flex border border-border text-[10px]">
              {(
                [
                  ["gemini", "Nano Banana (Gemini)"],
                  ["openai", "GPT Image (OpenAI)"],
                ] as const
              ).map(([p, label]) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setRasterProvider(p)}
                  className={`px-2.5 py-1.5 uppercase tracking-[0.12em] ${
                    rasterProvider === p
                      ? "bg-foreground text-background"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1 text-[10px]">
              {(
                [
                  ["editorial_print", "Editorial Print"],
                  ["minimalist_architecture", "Minimalist Arch"],
                  ["swiss_risograph", "Swiss Risograph"],
                  ["monochrome_photo", "Monochrome Photo"],
                ] as const
              ).map(([s, label]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setRasterStyle(s)}
                  className={`border px-2.5 py-1 uppercase tracking-[0.12em] ${
                    rasterStyle === s
                      ? "border-accent text-accent"
                      : "border-border text-muted hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setInlineKeyOpen((o) => !o)}
              className="text-[10px] uppercase tracking-[0.14em] text-muted hover:text-accent"
            >
              {inlineKeyOpen ? "Hide API Key" : "BYOK API Key"}
            </button>
          </div>

          {inlineKeyOpen && (
            <div className="grid gap-2 border border-border bg-surface p-3 sm:grid-cols-2">
              <div>
                <label className="text-[9px] uppercase tracking-[0.14em] text-muted">
                  Gemini Key (Nano Banana · Local Browser Only)
                </label>
                <input
                  type="password"
                  value={inlineGeminiKey}
                  onChange={(e) => {
                    setInlineGeminiKey(e.target.value);
                    window.localStorage.setItem("selfstack_byok_gemini", e.target.value);
                  }}
                  placeholder="AIza..."
                  className="mt-1 w-full border border-border-strong bg-background px-2.5 py-1.5 text-xs focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[9px] uppercase tracking-[0.14em] text-muted">
                  OpenAI Key (gpt-image-1 · Local Browser Only)
                </label>
                <input
                  type="password"
                  value={inlineOpenaiKey}
                  onChange={(e) => {
                    setInlineOpenaiKey(e.target.value);
                    window.localStorage.setItem("selfstack_byok_openai", e.target.value);
                  }}
                  placeholder="sk-..."
                  className="mt-1 w-full border border-border-strong bg-background px-2.5 py-1.5 text-xs focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={rasterDirection}
              onChange={(e) => setRasterDirection(e.target.value)}
              placeholder="Optional metaphor or art direction (leave blank for Nova Pro to propose automatically)..."
              className="min-w-0 flex-1 border border-border-strong bg-background px-3 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              disabled={rasterLoading}
              onClick={() => void handleGenerateRaster()}
              className="inline-flex items-center gap-1.5 border border-accent bg-accent px-3.5 py-2 text-[10px] uppercase tracking-[0.14em] text-background hover:opacity-90 disabled:opacity-50"
            >
              {rasterLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImageIcon className="h-3.5 w-3.5" />
              )}
              {rasterLoading ? "Rendering…" : "Generate Raster"}
            </button>
          </div>

          {rasterError && (
            <p className="text-xs text-red-400">{rasterError}</p>
          )}

          {rasterArtPrompt && (
            <div className="border border-border bg-surface p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[9px] uppercase tracking-[0.16em] text-accent">
                  Nova Pro Art-Direction Prompt
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(rasterArtPrompt);
                    setRasterPromptCopied(true);
                    setTimeout(() => setRasterPromptCopied(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 text-[10px] text-muted hover:text-foreground"
                >
                  {rasterPromptCopied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy Prompt
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-muted">
                {rasterArtPrompt}
              </p>
            </div>
          )}

          {rasterImageUrl && (
            <div className="overflow-hidden border border-border shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={rasterImageUrl}
                alt="Generated Editorial Raster Visual"
                className="block h-auto w-full"
              />
            </div>
          )}
        </div>
      )}

      {/* DEEP CUSTOM ART DIRECTION MODE */}
      {layout === "custom" && (
        <div className="space-y-4 border border-border bg-background/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-accent">
                Deep Post Art Direction · Bespoke Editorial SVG
              </p>
              <p className="text-[11px] text-muted">
                Let Nova Pro read your post deeply and propose 3 bespoke diagram
                concepts, or write your own visual direction.
              </p>
            </div>
            <button
              type="button"
              disabled={conceptsLoading}
              onClick={handleProposeConcepts}
              className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-foreground hover:border-accent hover:text-accent disabled:opacity-50"
            >
              {conceptsLoading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3 text-accent" />
              )}
              {conceptsLoading ? "Reading Post…" : "Propose 3 Visual Angles"}
            </button>
          </div>

          {concepts.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-3">
              {concepts.map((c, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={customLoading}
                  onClick={() => {
                    setArtPrompt(c.prompt);
                    handleRenderCustom(c.prompt, false);
                  }}
                  className="flex flex-col justify-between border border-border bg-surface p-3 text-left transition-colors hover:border-accent"
                >
                  <div className="space-y-1">
                    <span className="text-[9px] uppercase tracking-[0.16em] text-accent">
                      {c.visualType}
                    </span>
                    <p className="text-xs font-medium text-foreground">
                      {c.title}
                    </p>
                    <p className="text-[11px] leading-relaxed text-muted">
                      {c.whyItFits}
                    </p>
                  </div>
                  <span className="mt-2.5 text-[10px] uppercase tracking-[0.14em] text-accent">
                    Render this angle →
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={artPrompt}
              onChange={(e) => setArtPrompt(e.target.value)}
              placeholder="e.g. 2x2 matrix comparing quiet compounding vs loud performative growth..."
              className="min-w-0 flex-1 border border-border-strong bg-background px-3 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              disabled={customLoading}
              onClick={() => handleRenderCustom(undefined, false)}
              className="inline-flex items-center gap-1.5 border border-accent bg-accent px-3.5 py-2 text-[10px] uppercase tracking-[0.14em] text-background hover:opacity-90 disabled:opacity-50"
            >
              {customLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              {customLoading ? "Composing…" : "Generate Visual"}
            </button>
          </div>

          {customError && (
            <p className="text-xs text-red-400">{customError}</p>
          )}

          {customSvg && (
            <div className="space-y-3">
              <div
                ref={customContainerRef}
                className="overflow-hidden border border-border shadow-sm [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
                dangerouslySetInnerHTML={{ __html: customSvg }}
              />
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={refineInput}
                  onChange={(e) => setRefineInput(e.target.value)}
                  placeholder="Refine this visual (e.g. make it sparser, bigger headline, add arrows)..."
                  className="min-w-0 flex-1 border border-border bg-surface px-3 py-1.5 text-xs text-foreground focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  disabled={customLoading || !refineInput.trim()}
                  onClick={() => handleRenderCustom(undefined, true)}
                  className="border border-border-strong px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-foreground hover:border-accent hover:text-accent disabled:opacity-40"
                >
                  Refine →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Crisp Vector SVG Preview (4 Fast Layouts) */}
      {layout !== "custom" && layout !== "raster" && (
      <div className="overflow-hidden border border-border shadow-sm">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full"
          role="img"
          aria-label="Generated Editorial Post Visual"
        >
          <rect width={W} height={H} fill={palette.bg} />
          {grammar === "hairline_grid" && (
            <rect
              x="36"
              y="36"
              width={W - 72}
              height={H - 72}
              fill="none"
              stroke={palette.border}
              strokeWidth="1.5"
            />
          )}
          {grammar === "swiss_accent" && (
            <rect x="0" y="0" width="12" height={H} fill={palette.accent} />
          )}

          {/* Top Kicker */}
          <circle cx="84" cy="84" r="5" fill={palette.accent} />
          <text
            x="102"
            y="89"
            fill={palette.accent}
            fontSize="14"
            fontFamily={typo.metaFont}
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
                fontFamily={typo.displayFont}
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
      )}
    </div>
  );
}
