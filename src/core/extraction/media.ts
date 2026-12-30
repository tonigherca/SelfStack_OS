/**
 * Multimodal Media Signal Extractor (YouTube Transcripts & Video Metadata)
 * Zero-API-key extraction for public YouTube videos (oEmbed + watch-page captionTracks XML)
 * so SelfStack's Seedfeed can read video signals directly into StoryStack or WorkStack.
 */

export interface ExtractedVideoSignal {
  platform: "youtube";
  videoId: string;
  title: string;
  author: string;
  url: string;
  transcript: string;
  hasTranscript: boolean;
}

export function extractYouTubeVideoId(urlRaw?: string): string | null {
  if (!urlRaw) return null;
  const trimmed = urlRaw.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?[^#\s]*v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/i,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchTextSafe(url: string, timeoutMs = 7000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches YouTube metadata + best available caption track (English preferred, else first track).
 */
export async function fetchYouTubeVideoSignal(
  urlRaw: string,
): Promise<ExtractedVideoSignal | null> {
  const videoId = extractYouTubeVideoId(urlRaw);
  if (!videoId) return null;

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  // 1. oEmbed metadata (fast, reliable) + watch page HTML in parallel
  const [oembedRaw, watchHtml] = await Promise.all([
    fetchTextSafe(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
      5000,
    ),
    fetchTextSafe(canonicalUrl, 8000),
  ]);

  let title = "YouTube Video";
  let author = "YouTube Creator";
  if (oembedRaw) {
    try {
      const meta = JSON.parse(oembedRaw) as {
        title?: string;
        author_name?: string;
      };
      if (meta.title) title = meta.title;
      if (meta.author_name) author = meta.author_name;
    } catch {
      // ignore
    }
  }

  let transcript = "";

  if (watchHtml) {
    // Extract captionTracks JSON array embedded in ytInitialPlayerResponse
    const captionMatch = watchHtml.match(
      /"captionTracks"\s*:\s*(\[[\s\S]*?\])\s*,\s*"(?:audioTracks|translationLanguages|defaultAudioTrackIndex)/,
    );
    if (captionMatch?.[1]) {
      try {
        const tracks = JSON.parse(captionMatch[1]) as Array<{
          baseUrl?: string;
          languageCode?: string;
          kind?: string;
        }>;
        const preferred =
          tracks.find(
            (t) => t.languageCode?.startsWith("en") && t.kind !== "asr",
          ) ??
          tracks.find((t) => t.languageCode?.startsWith("en")) ??
          tracks[0];

        if (preferred?.baseUrl) {
          const captionXml = await fetchTextSafe(preferred.baseUrl, 6000);
          if (captionXml) {
            const chunks: string[] = [];
            const regex = /<text[^>]*>([\s\S]*?)<\/text>/gi;
            let m: RegExpExecArray | null;
            while ((m = regex.exec(captionXml)) !== null) {
              const line = decodeHtmlEntities(m[1]);
              if (line) chunks.push(line);
            }
            transcript = chunks.join(" ").slice(0, 6500);
          }
        }
      } catch {
        // Fallback to description below
      }
    }

    // Fallback: extract shortDescription if captions aren't exposed
    if (!transcript) {
      const descMatch = watchHtml.match(
        /"shortDescription"\s*:\s*"((?:\\.|[^"\\])*)"/,
      );
      if (descMatch?.[1]) {
        try {
          transcript = JSON.parse(`"${descMatch[1]}"`).slice(0, 2200);
        } catch {
          // ignore
        }
      }
    }
  }

  return {
    platform: "youtube",
    videoId,
    title,
    author,
    url: canonicalUrl,
    transcript,
    hasTranscript: transcript.length > 80,
  };
}
