import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { z } from "zod";
import {
  estimateBedrockCostUsd,
  getLanguageModel,
  getModelId,
} from "@/core/ai/bedrock";
import { resolvePalette } from "@/core/visuals/palettes";
import {
  enforceBedrockGuard,
  guardHeaders,
  recordServerBedrockSpend,
} from "@/lib/server-guard";

const RasterVisualSchema = z.object({
  provider: z.enum(["gemini", "openai"]).default("gemini"),
  style: z
    .enum([
      "editorial_print",
      "minimalist_architecture",
      "swiss_risograph",
      "monochrome_photo",
    ])
    .default("editorial_print"),
  title: z.string().max(200),
  content: z.string().min(20).max(8000),
  povStatement: z.string().max(500).optional(),
  customDirection: z.string().max(800).optional(),
  mood: z
    .enum([
      "warm_paper",
      "obsidian_ink",
      "editorial_sage",
      "cobalt_blueprint",
      "swiss_vermilion",
      "slate_ochre",
    ])
    .default("warm_paper"),
  customAccentHex: z.string().max(12).optional(),
  aspect: z.enum(["16:9", "1:1"]).default("16:9"),
});

const STYLE_GUIDES: Record<string, string> = {
  editorial_print:
    "The New Yorker / Stripe Press editorial ink-and-paper conceptual illustration, flat matte editorial texture, refined negative space, crisp composition, no text.",
  minimalist_architecture:
    "Minimalist architectural still-life or Dieter Rams industrial geometry, soft directional studio daylight, tactile matte materials, quiet luxury, no text.",
  swiss_risograph:
    "Swiss modernist risograph print, two-tone ink overprint texture, geometric metaphor, museum poster composition, subtle paper grain, no text.",
  monochrome_photo:
    "Editorial 35mm black-and-white Leica documentary photography, natural window light, quiet human craft or workspace detail, subtle film grain, no text.",
};

/**
 * 2-Step Native Raster Visual Pipeline:
 * 1. Amazon Bedrock Nova Pro reads the post deeply + founder's Visual Identity mood palette
 *    and authors a disciplined editorial art-direction prompt (zero generic AI slop).
 * 2. Sends the prompt to Nano Banana (Google Gemini `gemini-2.5-flash-image`) or OpenAI `gpt-image-1`
 *    using encrypted Amplify secrets (`GEMINI_API_KEY` / `OPENAI_API_KEY`) or BYOK headers.
 */
export async function POST(request: NextRequest) {
  try {
    const guard = await enforceBedrockGuard(request, "light");
    if (!guard.allowed && guard.response) return guard.response;

    const body = await request.json();
    const parsed = RasterVisualSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide a post draft (20+ chars) and valid visual parameters." },
        { status: 400 },
      );
    }

    const {
      provider,
      style,
      title,
      content,
      povStatement,
      customDirection,
      mood,
      customAccentHex,
      aspect,
    } = parsed.data;

    const palette = resolvePalette({ mood, customAccentHex });
    const styleGuide = STYLE_GUIDES[style] ?? STYLE_GUIDES.editorial_print;

    // Step 1: Nova Pro Art Director synthesizes a bespoke editorial image prompt
    const modelId = getModelId("reasoning");
    const model = getLanguageModel("reasoning");

    const { text: rawArtPrompt, usage } = await generateText({
      model,
      system: `You are an elite editorial art director (Stripe Press, Monocle, The Economist, Kinfolk).
Translate a solo technical founder's post into ONE concrete, visually arresting image-generation prompt for a native raster model.

STRICT TASTE RULES:
- Create ONE clear visual metaphor grounded directly in the post's specific argument — never generic tech clichés.
- FORBIDDEN CLICHÉS: no glowing neon brains, no holographic HUDs, no robots shaking hands, no cheesy stock-photo smiles, no floating code matrices, NO embedded words or text inside the image.
- Anchor the color mood strictly to this palette: background ${palette.bg}, primary ink ${palette.ink}, subtle accent ${palette.accent}.
- Aesthetic direction: ${styleGuide}
- Output ONLY the final image prompt (2–4 concise sentences, max 90 words). No labels, no markdown, no quotes.`,
      prompt: `POST TITLE: ${title}
FOUNDER POV: ${povStatement || "Direct, evidence-first technical founder."}
${customDirection ? `FOUNDER ART DIRECTION: ${customDirection}` : ""}

POST DRAFT:
${content.slice(0, 3200)}

Write ONLY the final image generation prompt.`,
      temperature: 0.45,
      maxOutputTokens: 220,
    });

    const artPrompt = rawArtPrompt.trim().replace(/^["']|["']$/g, "");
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

    const usagePayload = {
      modelId,
      tier: "reasoning",
      operation: `post_visual_raster_${provider}`,
      inputTokens,
      outputTokens,
      estimatedCostUsd,
    };

    // Step 2: Call selected Native Raster Engine
    if (provider === "gemini") {
      const geminiKey =
        request.headers.get("x-selfstack-gemini-key")?.trim() ||
        process.env.GEMINI_API_KEY?.trim();

      if (!geminiKey) {
        return NextResponse.json(
          {
            needsKey: true,
            provider: "gemini",
            artPrompt,
            usage: usagePayload,
            error:
              "Add your Gemini API Key (Nano Banana) below or in Settings — or copy the Nova Pro art-direction prompt above.",
          },
          { status: 400, headers: guardHeaders(guard) },
        );
      }

      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: artPrompt }] }],
            generationConfig: {
              responseModalities: ["IMAGE"],
              imageConfig: { aspectRatio: aspect },
            },
          }),
        },
      );

      if (!geminiRes.ok) {
        const errText = await geminiRes.text().catch(() => "");
        return NextResponse.json(
          {
            artPrompt,
            usage: usagePayload,
            error: `Nano Banana (Gemini) returned HTTP ${geminiRes.status}: ${errText.slice(0, 180)}`,
          },
          { status: 502, headers: guardHeaders(guard) },
        );
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = (await geminiRes.json()) as any;
      const parts = data?.candidates?.[0]?.content?.parts ?? [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const imgPart = parts.find((p: any) => p?.inlineData?.data);
      if (!imgPart?.inlineData?.data) {
        return NextResponse.json(
          {
            artPrompt,
            usage: usagePayload,
            error: "Nano Banana did not return image bytes. Try a different direction.",
          },
          { status: 502, headers: guardHeaders(guard) },
        );
      }

      const mime = imgPart.inlineData.mimeType || "image/png";
      return NextResponse.json(
        {
          imageDataUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
          provider: "gemini",
          modelUsed: "gemini-2.5-flash-image",
          artPrompt,
          usage: usagePayload,
        },
        { headers: guardHeaders(guard) },
      );
    }

    // provider === "openai" (gpt-image-1)
    const openaiKey =
      request.headers.get("x-selfstack-openai-key")?.trim() ||
      process.env.OPENAI_API_KEY?.trim();

    if (!openaiKey) {
      return NextResponse.json(
        {
          needsKey: true,
          provider: "openai",
          artPrompt,
          usage: usagePayload,
          error:
            "Add your OpenAI API Key (gpt-image-1) below or in Settings — or copy the Nova Pro art-direction prompt above.",
        },
        { status: 400, headers: guardHeaders(guard) },
      );
    }

    const openaiRes = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-image-1",
        prompt: artPrompt,
        size: aspect === "16:9" ? "1536x1024" : "1024x1024",
        quality: "medium",
      }),
    });

    if (!openaiRes.ok) {
      const errText = await openaiRes.text().catch(() => "");
      return NextResponse.json(
        {
          artPrompt,
          usage: usagePayload,
          error: `OpenAI gpt-image-1 returned HTTP ${openaiRes.status}: ${errText.slice(0, 180)}`,
        },
        { status: 502, headers: guardHeaders(guard) },
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const oaiData = (await openaiRes.json()) as any;
    const b64 = oaiData?.data?.[0]?.b64_json;
    const url = oaiData?.data?.[0]?.url;

    if (!b64 && !url) {
      return NextResponse.json(
        {
          artPrompt,
          usage: usagePayload,
          error: "OpenAI did not return image data.",
        },
        { status: 502, headers: guardHeaders(guard) },
      );
    }

    return NextResponse.json(
      {
        imageDataUrl: b64 ? `data:image/png;base64,${b64}` : url,
        provider: "openai",
        modelUsed: "gpt-image-1",
        artPrompt,
        usage: usagePayload,
      },
      { headers: guardHeaders(guard) },
    );
  } catch (err) {
    console.error("[/api/visuals/raster] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Raster visual generation failed.",
      },
      { status: 500 },
    );
  }
}
