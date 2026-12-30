import type {
  LayoutGrammarId,
  PortraitStyle,
  RasterStyleId,
  TypographyPairingId,
  VisualIdentity,
  VisualMood,
} from "@/core/domain/types";

export interface VisualPalette {
  id: VisualMood;
  label: string;
  vibe: string;
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  border: string;
}

export const VISUAL_PALETTES: Record<VisualMood, VisualPalette> = {
  warm_paper: {
    id: "warm_paper",
    label: "Warm Paper",
    vibe: "Stripe Press & literary essayist",
    bg: "#FAF8F5",
    surface: "#F2EDE4",
    ink: "#18181B",
    muted: "#6B665E",
    accent: "#9A5B2F",
    border: "rgba(24,24,27,0.14)",
  },
  obsidian_ink: {
    id: "obsidian_ink",
    label: "Obsidian Ink",
    vibe: "Late-night systems engineer",
    bg: "#0B0B0E",
    surface: "#151519",
    ink: "#F4F0E8",
    muted: "#949088",
    accent: "#D4A373",
    border: "rgba(244,240,232,0.16)",
  },
  editorial_sage: {
    id: "editorial_sage",
    label: "Editorial Sage",
    vibe: "Calm product craft & steady compounding",
    bg: "#F3F5F1",
    surface: "#E7ECE4",
    ink: "#19241D",
    muted: "#5B6B60",
    accent: "#2E6F4E",
    border: "rgba(25,36,29,0.14)",
  },
  cobalt_blueprint: {
    id: "cobalt_blueprint",
    label: "Blueprint",
    vibe: "Architectural precision & infrastructure",
    bg: "#0B132B",
    surface: "#132042",
    ink: "#F0F4FF",
    muted: "#94A8D1",
    accent: "#5BC0BE",
    border: "rgba(240,244,255,0.16)",
  },
  swiss_vermilion: {
    id: "swiss_vermilion",
    label: "Swiss Vermilion",
    vibe: "High-conviction contrarian manifesto",
    bg: "#F7F5F0",
    surface: "#ECE8DF",
    ink: "#141414",
    muted: "#5C5852",
    accent: "#C83E2B",
    border: "rgba(20,20,20,0.15)",
  },
  slate_ochre: {
    id: "slate_ochre",
    label: "Slate & Ochre",
    vibe: "Industrial design & technical authority",
    bg: "#16191D",
    surface: "#20242A",
    ink: "#EDEAE2",
    muted: "#9A9EA6",
    accent: "#D99B38",
    border: "rgba(237,234,226,0.15)",
  },
};

export interface TypographyPairing {
  id: TypographyPairingId;
  label: string;
  vibe: string;
  displayFont: string;
  metaFont: string;
  displayName: string;
  metaName: string;
}

export const TYPOGRAPHY_PAIRINGS: Record<TypographyPairingId, TypographyPairing> = {
  editorial_serif: {
    id: "editorial_serif",
    label: "Editorial Classic",
    vibe: "Stripe Press · Monocle",
    displayFont: "Georgia, 'Times New Roman', serif",
    metaFont: "ui-monospace, Menlo, monospace",
    displayName: "Fraunces / Georgia",
    metaName: "JetBrains / Mono",
  },
  swiss_grotesk: {
    id: "swiss_grotesk",
    label: "Swiss Precision",
    vibe: "Linear · Dieter Rams",
    displayFont: "'Helvetica Neue', Arial, sans-serif",
    metaFont: "ui-monospace, Menlo, monospace",
    displayName: "Helvetica / Inter",
    metaName: "Mono Labels",
  },
  technical_mono: {
    id: "technical_mono",
    label: "Systems Mono",
    vibe: "RFCs · DevTools",
    displayFont: "ui-monospace, Menlo, monospace",
    metaFont: "ui-monospace, Menlo, monospace",
    displayName: "Systems Mono",
    metaName: "Technical Mono",
  },
  literary_slab: {
    id: "literary_slab",
    label: "Literary Humanist",
    vibe: "Long-form · Essays",
    displayFont: "Palatino, 'Book Antiqua', Georgia, serif",
    metaFont: "Georgia, serif",
    displayName: "Palatino / Serif",
    metaName: "Book Serif",
  },
};

export const LAYOUT_GRAMMARS: Record<
  LayoutGrammarId,
  { id: LayoutGrammarId; label: string; description: string }
> = {
  hairline_grid: {
    id: "hairline_grid",
    label: "Hairline Grid",
    description: "Crisp 1px architectural frame with generous quiet margins.",
  },
  gallery_quiet: {
    id: "gallery_quiet",
    label: "Gallery Quiet",
    description: "Borderless negative space with pure typographic tension.",
  },
  swiss_accent: {
    id: "swiss_accent",
    label: "Swiss Signal",
    description: "Bold 6px vertical accent spine and high-contrast rule lines.",
  },
};

export interface ArtDirectionTemplate {
  id: string;
  name: string;
  tagline: string;
  mood: VisualMood;
  typography: TypographyPairingId;
  layoutGrammar: LayoutGrammarId;
  portraitStyle: PortraitStyle;
  defaultRasterStyle: RasterStyleId;
}

export const ART_DIRECTION_TEMPLATES: ArtDirectionTemplate[] = [
  {
    id: "essayist",
    name: "The Essayist",
    tagline: "Warm Paper · Editorial Classic · Gallery Quiet",
    mood: "warm_paper",
    typography: "editorial_serif",
    layoutGrammar: "gallery_quiet",
    portraitStyle: "editorial_warm",
    defaultRasterStyle: "editorial_print",
  },
  {
    id: "architect",
    name: "Systems Architect",
    tagline: "Blueprint · Systems Mono · Hairline Grid",
    mood: "cobalt_blueprint",
    typography: "technical_mono",
    layoutGrammar: "hairline_grid",
    portraitStyle: "monochrome",
    defaultRasterStyle: "minimalist_architecture",
  },
  {
    id: "contrarian",
    name: "The Contrarian",
    tagline: "Swiss Vermilion · Swiss Precision · Swiss Signal",
    mood: "swiss_vermilion",
    typography: "swiss_grotesk",
    layoutGrammar: "swiss_accent",
    portraitStyle: "monochrome",
    defaultRasterStyle: "swiss_risograph",
  },
  {
    id: "craftsman",
    name: "Quiet Craftsman",
    tagline: "Obsidian Ink · Editorial Classic · Hairline Grid",
    mood: "obsidian_ink",
    typography: "editorial_serif",
    layoutGrammar: "hairline_grid",
    portraitStyle: "monochrome",
    defaultRasterStyle: "monochrome_photo",
  },
];

export function resolvePalette(visualIdentity: Pick<VisualIdentity, "mood" | "customAccentHex">): VisualPalette {
  const base = VISUAL_PALETTES[visualIdentity.mood] ?? VISUAL_PALETTES.warm_paper;
  const custom = visualIdentity.customAccentHex?.trim();
  if (custom && /^#[0-9a-fA-F]{6}$/.test(custom)) {
    return { ...base, accent: custom };
  }
  return base;
}

export function resolveTypography(id?: TypographyPairingId): TypographyPairing {
  return (id && TYPOGRAPHY_PAIRINGS[id]) || TYPOGRAPHY_PAIRINGS.editorial_serif;
}

export const PORTRAIT_STYLES: Array<{
  id: PortraitStyle;
  label: string;
  cssFilter: string;
}> = [
  {
    id: "monochrome",
    label: "Editorial B&W",
    cssFilter: "grayscale(100%) contrast(1.18) brightness(0.98)",
  },
  {
    id: "editorial_warm",
    label: "Warm Film",
    cssFilter: "sepia(24%) contrast(1.08) saturate(0.85)",
  },
  {
    id: "clean_studio",
    label: "Clean Studio",
    cssFilter: "contrast(1.05) saturate(1.04)",
  },
  {
    id: "monogram",
    label: "Monogram",
    cssFilter: "none",
  },
];

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Resizes an uploaded founder photo to a lightweight 320x320 center-cropped JPEG data URL
 * so it stores cleanly in localStorage and Postgres JSONB.
 */
export function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable."));
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Renders any SVG element to a crisp 2x retina PNG and triggers download.
 */
export async function downloadSvgAsPng(
  svgEl: SVGSVGElement,
  filename: string,
  width: number,
  height: number,
): Promise<void> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  const serialized = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Failed to render SVG visual."));
      image.src = url;
    });

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = filename;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Simple word-wrap helper for crisp multi-line SVG text.
 */
export function wrapSvgLines(
  text: string,
  maxCharsPerLine: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length + 4) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,;:\s]*$/, "") + "…";
  }
  return lines;
}
