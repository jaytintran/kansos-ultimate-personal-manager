import { compressCoverImageToDataUrl } from "../lib/formatters";
import { fetchYouTubeMetadata, parseYouTubeUrl } from "./youtube";

export interface YouTubeCoverExtractInfo {
  videoId: string;
  normalizedUrl: string;
  title?: string;
  channel?: string;
}

export interface ResolvedAudioCoverResult {
  coverDataUrl: string;
  storedLocally: boolean;
  youtubeInfo?: YouTubeCoverExtractInfo;
}

const IMAGE_EXT_FROM_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * Validates and normalizes an external http/https URL, blocking unsafe schemes.
 */
export function normalizeSafeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("file:")
  ) {
    return null;
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes(".")) {
      // Allow localhost explicitly if needed, otherwise require a domain dot
      if (parsed.hostname !== "localhost") return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Returns a clean, readable short label for displaying a Source URL.
 */
export function formatSourceUrlDisplay(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, "");
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    const query = parsed.search || "";
    const combined = `${host}${path}${query}`;
    return combined.length > 46 ? `${combined.slice(0, 44)}…` : combined;
  } catch {
    return url;
  }
}

function probeImageElement(
  url: string,
  timeoutMs = 6000,
): Promise<{ ok: boolean; width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, width: 0, height: 0 });
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve({
        ok: true,
        width: img.naturalWidth || img.width || 0,
        height: img.naturalHeight || img.height || 0,
      });
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve({ ok: false, width: 0, height: 0 });
    };

    img.src = url;
  });
}

async function tryDownloadAndCompressCover(
  imageUrl: string,
  timeoutMs = 5000,
): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(imageUrl, {
      mode: "cors",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!response.ok) return null;

    const blob = await response.blob();
    if (!blob.type.startsWith("image/") || blob.size === 0) {
      return null;
    }

    const ext = IMAGE_EXT_FROM_MIME[blob.type.toLowerCase()] ?? "jpg";
    const file = new File([blob], `cover.${ext}`, { type: blob.type });
    return await compressCoverImageToDataUrl(file, 480, 480, 0.84);
  } catch {
    return null;
  }
}

async function resolveBestYouTubeThumbnailUrl(videoId: string): Promise<string> {
  const maxResUrl = `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
  const hqUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  // YouTube returns a 120x90 placeholder or 404 when maxresdefault does not exist
  const probe = await probeImageElement(maxResUrl, 4500);
  if (probe.ok && probe.width > 200 && probe.height > 120) {
    return maxResUrl;
  }
  return hqUrl;
}

/**
 * Resolves a pasted image URL or YouTube URL into an audio cover.
 * Attempts to download and compress locally first, falling back to the verified URL if CORS blocks fetching.
 */
export async function resolveAudioCoverFromUrlInput(
  rawInput: string,
): Promise<ResolvedAudioCoverResult> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Paste an image URL or YouTube link.");
  }

  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    return { coverDataUrl: trimmed, storedLocally: true };
  }

  const parsedYouTube = parseYouTubeUrl(trimmed);
  if (parsedYouTube) {
    const [chosenThumbUrl, meta] = await Promise.all([
      resolveBestYouTubeThumbnailUrl(parsedYouTube.videoId),
      fetchYouTubeMetadata(parsedYouTube.normalizedUrl),
    ]);

    const probeFallback = await probeImageElement(chosenThumbUrl, 5000);
    if (!probeFallback.ok) {
      throw new Error("Could not load thumbnail for that YouTube video.");
    }

    const localDataUrl = await tryDownloadAndCompressCover(chosenThumbUrl);
    return {
      coverDataUrl: localDataUrl ?? chosenThumbUrl,
      storedLocally: Boolean(localDataUrl),
      youtubeInfo: {
        videoId: parsedYouTube.videoId,
        normalizedUrl: parsedYouTube.normalizedUrl,
        title: meta?.fetchedOnline ? meta.title : undefined,
        channel: meta?.fetchedOnline && meta.channel ? meta.channel : undefined,
      },
    };
  }

  const safeUrl = normalizeSafeExternalUrl(trimmed);
  if (!safeUrl) {
    throw new Error("Enter a valid http(s) image URL or YouTube link.");
  }

  const localDataUrl = await tryDownloadAndCompressCover(safeUrl);
  if (localDataUrl) {
    return { coverDataUrl: localDataUrl, storedLocally: true };
  }

  const probe = await probeImageElement(safeUrl, 6000);
  if (!probe.ok || probe.width === 0) {
    throw new Error("Could not load an image from that URL.");
  }

  return { coverDataUrl: safeUrl, storedLocally: false };
}
