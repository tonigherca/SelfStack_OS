import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { z } from "zod";
import {
  estimateBedrockCostUsd,
  extractJsonObject,
  getLanguageModel,
  getModelId,
} from "@/core/ai/bedrock";
import {
  resolvePalette,
  resolveTypography,
} from "@/core/visuals/palettes";
import {
  enforceBedrockGuard,
  guardHeaders,
  recordServerBedrockSpend,
} from "@/lib/server-guard";

const CustomVisualSchema = z.object({
  action: z.enum(["concepts", "render"]),
  title: z.string().max(200),
  content: z.string().min(20).max(8000),
  povStatement: z.string().max(500).optional(),
  mood: z
    .enum([
      "warm_paper",
      "obsidian_ink",
      "editorial_sage",
      "cobalt_blueprint",
      "swiss_vermilion",
      "slate_ochre",
    ])
    .optional(),
  customAccentHex: z.string().max(12).optional(),
  typography: z
    .enum(["editorial_serif", "swiss_grotesk", "technical_mono", "literary_slab"])
    .optional(),
  layoutGrammar: z
    .enum(["hairline_grid", "gallery_quiet", "swiss_accent"])
    .optional(),
  aspect: z.enum(["16:9", "1:1"]).optional(),
  displayName: z.string().max(100).optional(),
  handle: z.string().max(80).optional(),
  artDirection: z.string().max(1000).optional(),
  previousSvg: z.string().max(25000).optional(),
  refinement: z.string().max(600).optional(),
});

/**
 * Strict SVG sanitizer for AI-authored editorial diagrams:
 * - Extracts the <svg>...</svg> block
 * - Removes <script>, <foreignObject>, <iframe>, <object>, <embed>, <image>, <style> with @import
 * - Strips all on* event attributes and javascript: URLs
 * - Enforces exact viewBox and xmlns
 */
function sanitizeEditorialSvg(raw: string, width: number, height: number): string | null {
  const match = raw.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;
  let svg = match[0];

  // Strip dangerous elements completely
  svg = svg.replace(/<(script|foreignObject|iframe|object|embed|image|audio|video)\b[\s\S]*?<\/\1>/gi, "");
  svg = svg.replace(/<(script|foreignObject|iframe|object|embed|image)\b[^>]*\/?>/gi, "");

  // Strip event handlers & javascript: URIs
  svg = svg.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  svg = svg.replace(/(?:xlink:)?href\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");
  svg = svg.replace(/javascript:/gi, "");
  svg = svg.replace(/@import/gi, "");

  // Normalize root <svg> tag attributes for predictable scaling & PNG export
  svg = svg.replace(
    /<svg\b[^>]*>/i,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">`,
  );

  // Sanity check: must contain at least one visible primitive
  if (!/<(rect|circle|line|path|polygon|polyline|text|g)\b/i.test(svg)) {
    return null;
  }
  return svg;
}

/**
 * Deep Custom Post Visuals Art Director:
 * Inspired by AntV Infographic & Swiss editorial diagrams.
 * - action="concepts": Deeply reads the post and proposes 3 bespoke visual metaphors/diagrams.
 * - action="render": Authors a crisp, sanitized, brand-palette editorial SVG diagram with iterative refinement.
 */
export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "light");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = CustomVisualSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide a post draft (20+ chars) and valid visual parameters." },
        { status: 400 },
      );
    }

    const {
      action,
      title,
      content,
      povStatement,
      mood = "warm_paper",
      customAccentHex,
      typography,
      layoutGrammar = "hairline_grid",
      aspect = "16:9",
      displayName = "Founder",
      handle = "@founder",
      artDirection,
      previousSvg,
      refinement,
    } = parsed.data;

    const modelId = getModelId("reasoning");
    const model = getLanguageModel("reasoning");

    if (action === "concepts") {
      const { text, usage } = await generateText({
        model,
        system: `You are an editorial art director (like The Economist, Stripe Press, or Linear's design team) proposing bespoke diagrams for a solo technical founder's post.
Read the post deeply and propose 3 DIFFERENT visual concepts that illuminate the post's core insight — NOT generic templates.
Favor crisp structural forms: 2x2 matrices, architectural stack diagrams, tension/spectrum axes, compounding curves, decision trees, or minimalist Swiss typographic posters.

Return ONLY valid JSON:
{
  "concepts": [
    {
      "title": "<3-5 word concept title>",
      "visualType": "<e.g. 2x2 Matrix | System Diagram | Spectrum Axis | Timeline | Editorial Poster>",
      "whyItFits": "<1 crisp sentence explaining why this visual makes the post clearer>",
      "prompt": "<concrete art-direction prompt describing the exact layout, labels, geometry, and hierarchy>"
    }
  ]
}`,
        prompt: `POST TITLE: ${title}
FOUNDER POV: ${povStatement || "Direct, evidence-first technical founder."}

POST DRAFT:
${content.slice(0, 4200)}

Return ONLY the JSON object with exactly 3 distinct concepts.`,
        temperature: 0.45,
        maxOutputTokens: 900,
      });

      const data = extractJsonObject<{
        concepts?: Array<{
          title: string;
          visualType: string;
          whyItFits: string;
          prompt: string;
        }>;
      }>(text);

      const inputTokens = usage?.inputTokens ?? 0;
      const outputTokens = usage?.outputTokens ?? 0;
      const estimatedCostUsd = estimateBedrockCostUsd(
        modelId,
        inputTokens,
        outputTokens,
      );

      recordServerBedrockSpend({
        rateKey: guard.rateKey,
        ownerId: guard.user?.id,
        routeKind: "light",
        modelId,
        inputTokens,
        outputTokens,
        estimatedCostUsd,
      });

      return NextResponse.json(
        {
          concepts: (data.concepts ?? []).slice(0, 3),
          usage: {
            modelId,
            tier: "reasoning",
            operation: "post_visual_concepts",
            inputTokens,
            outputTokens,
            estimatedCostUsd,
          },
        },
        { headers: guardHeaders(guard) },
      );
    }

    // action === "render"
    const palette = resolvePalette({ mood, customAccentHex });
    const typo = resolveTypography(typography);
    const W = aspect === "16:9" ? 1200 : 1080;
    const H = aspect === "16:9" ? 675 : 1080;

    const frameRule =
      layoutGrammar === "gallery_quiet"
        ? `Borderless gallery canvas: <rect width="${W}" height="${H}" fill="${palette.bg}" /> with NO outer border box.`
        : layoutGrammar === "swiss_accent"
          ? `Swiss Signal spine: <rect width="${W}" height="${H}" fill="${palette.bg}" /> plus a bold left accent spine <rect x="0" y="0" width="12" height="${H}" fill="${palette.accent}" />.`
          : `Hairline architectural frame: <rect width="${W}" height="${H}" fill="${palette.bg}" /> and subtle inner frame <rect x="36" y="36" width="${W - 72}" height="${H - 72}" fill="none" stroke="${palette.border}" stroke-width="1.5" />.`;

    const systemPrompt = `You are a master Swiss editorial SVG illustrator and information designer (Stripe Press / Linear / Economist visual desk).
Generate a single, publication-grade, crisp vector SVG for a technical founder's post.

STRICT TECHNICAL & DESIGN RULES:
1. Output ONLY raw <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">...</svg> with NO markdown fences, NO explanations, NO prose outside the SVG.
2. Canvas size: exactly ${W} x ${H}. ${frameRule}
3. Palette ONLY (no random rainbow colors):
   - Background: ${palette.bg}
   - Surface / cards: ${palette.surface}
   - Primary Ink: ${palette.ink}
   - Muted Ink: ${palette.muted}
   - Accent: ${palette.accent}
   - Hairline Border: ${palette.border}
4. Typography ONLY:
   - Editorial headlines & callouts: font-family="${typo.displayFont}"
   - Labels, kickers, metadata, nodes: font-family="${typo.metaFont}"
5. STRICT COORDINATE & ANTI-OVERLAP HYGIENE (CRITICAL):
   - Outer safe box: x from 84 to ${W - 84}, y from 68 to ${H - 48}.
   - HEADER BAND (y = 76 to y = 148):
     * Kicker at (x=84, y=84), font-size="13", uppercase, letter-spacing="3".
     * Single-line headline at (x=84, y=132), font-size="34", Georgia serif, MAXIMUM 38 characters so it NEVER clips the right margin. Do NOT add a long subtitle.
   - DIAGRAM CANVAS BAND (y = 176 to y = ${H - 132}):
     * ALL diagram rectangles, axes, arrows, cards, and labels MUST stay strictly inside x=[84..${W - 84}] and y=[176..${H - 132}].
     * NEVER place ANY element below y = ${H - 128} except the footer!
     * Keep layouts spacious and minimal: MAXIMUM 3 columns horizontally (each box width >= 260px with >= 28px gap) or a clean 2x2 grid (each cell width >= 460px).
     * Inside any box/node: use text-anchor="middle" centered at boxX + boxW/2, font-size="15" or "16", MAXIMUM 22 characters per text line, and at least 26px vertical spacing between lines. NEVER let text touch or cross box borders.
   - FOOTER BAND (y = ${H - 96} to y = ${H - 48}):
     * Hairline <line x1="84" y1="${H - 92}" x2="${W - 84}" y2="${H - 92}" stroke="${palette.border}" />
     * Left attribution at (x=84, y=${H - 58}): "${displayName} · ${handle}" (font-size="14", monospace).
     * Right wordmark at (x=${W - 84}, y=${H - 58}, text-anchor="end"): "SELFSTACK" (font-size="13", monospace, letter-spacing="2").
   - NO <script>, NO <foreignObject>, NO <image>, NO emojis, NO generic clip-art icons. Use clean geometric primitives: <rect>, <line>, <circle>, <path>, <polygon>, subtle grid dots, crisp arrows, and generous negative space.`;

    const userPrompt = previousSvg && refinement
      ? `Refine the existing editorial SVG below according to the founder's direction, keeping it grounded in the post and palette.

POST TITLE: ${title}
REFINEMENT REQUEST: ${refinement}

EXISTING SVG:
${previousSvg.slice(0, 12000)}

Return ONLY the updated raw <svg>...</svg>.`
      : `POST TITLE: ${title}
FOUNDER POV: ${povStatement || "Direct, evidence-first technical founder."}
ART DIRECTION: ${artDirection || "Design a crisp editorial diagram or 2x2 framework that captures the central tension and insight of this post."}

POST DRAFT:
${content.slice(0, 3500)}

Return ONLY the raw <svg>...</svg>.`;

    const { text, usage } = await generateText({
      model,
      system: systemPrompt,
      prompt: userPrompt,
      temperature: 0.35,
      maxOutputTokens: 2800,
    });

    const svg = sanitizeEditorialSvg(text, W, H);
    if (!svg) {
      return NextResponse.json(
        { error: "Could not synthesize a valid editorial SVG. Try a more specific prompt." },
        { status: 422 },
      );
    }

    const inputTokens = usage?.inputTokens ?? 0;
    const outputTokens = usage?.outputTokens ?? 0;
    const estimatedCostUsd = estimateBedrockCostUsd(
      modelId,
      inputTokens,
      outputTokens,
    );

    recordServerBedrockSpend({
      rateKey: guard.rateKey,
      ownerId: guard.user?.id,
      routeKind: "light",
      modelId,
      inputTokens,
      outputTokens,
      estimatedCostUsd,
    });

    return NextResponse.json(
      {
        svg,
        width: W,
        height: H,
        usage: {
          modelId,
          tier: "reasoning",
          operation: refinement ? "post_visual_custom_refine" : "post_visual_custom_svg",
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/visuals/custom] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Custom visual generation failed.",
      },
      { status: 500 },
    );
  }
}
