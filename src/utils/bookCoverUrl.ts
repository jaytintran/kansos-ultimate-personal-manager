import { compressCoverImageToDataUrl } from "../lib/formatters";
import { normalizeSafeExternalUrl } from "./audioCoverUrl";

export interface ResolvedBookCoverResult {
  coverDataUrl: string;
  storedLocally: boolean;
  sourceKind: "data" | "image" | "webpage";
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

async function compressDataUrlOrBlob(
  blob: Blob,
  mimeFallback = "image/jpeg",
): Promise<string> {
  const type = blob.type && blob.type.startsWith("image/") ? blob.type : mimeFallback;
  const file = new File([blob], "cover.jpg", { type });
  return await compressCoverImageToDataUrl(file);
}

async function tryDirectClientImageFetch(imageUrl: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const response = await fetch(imageUrl, {
      mode: "cors",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!response.ok) return null;
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (!contentType.startsWith("image/")) return null;
    const blob = await response.blob();
    if (blob.size === 0) return null;
    return await compressDataUrlOrBlob(blob, contentType);
  } catch {
    return null;
  }
}

async function dataUrlToCompressedCover(dataUrl: string): Promise<string> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return await compressDataUrlOrBlob(blob);
}

/**
 * Resolves a pasted image URL or webpage URL (via OpenGraph/Twitter meta extraction)
 * into a compressed local cover data URL when possible, falling back to a verified image URL.
 */
export async function resolveBookCoverFromUrlInput(
  rawInput: string,
): Promise<ResolvedBookCoverResult> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Paste an image or webpage URL.");
  }

  if (/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,/i.test(trimmed)) {
    try {
      const compressed = await dataUrlToCompressedCover(trimmed);
      return {
        coverDataUrl: compressed,
        storedLocally: true,
        sourceKind: "data",
      };
    } catch {
      return {
        coverDataUrl: trimmed,
        storedLocally: true,
        sourceKind: "data",
      };
    }
  }

  const safeUrl = normalizeSafeExternalUrl(trimmed);
  if (!safeUrl) {
    throw new Error("Enter a valid http(s) image or webpage URL.");
  }

  // Fast path if URL directly serves a CORS-enabled image
  const directCompressed = await tryDirectClientImageFetch(safeUrl);
  if (directCompressed) {
    return {
      coverDataUrl: directCompressed,
      storedLocally: true,
      sourceKind: "image",
    };
  }

  // Server-side extraction for webpage OpenGraph/Twitter meta tags or CORS-restricted images
  let serverError: string | null = null;
  try {
    const apiRes = await fetch("/api/extract-cover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: safeUrl }),
    });
    const payload = (await apiRes.json().catch(() => null)) as {
      kind?: "image" | "webpage";
      imageUrl?: string;
      dataUrl?: string;
      error?: string;
    } | null;

    if (apiRes.ok && payload) {
      const kind = payload.kind === "webpage" ? "webpage" : "image";
      if (payload.dataUrl) {
        try {
          const compressed = await dataUrlToCompressedCover(payload.dataUrl);
          return {
            coverDataUrl: compressed,
            storedLocally: true,
            sourceKind: kind,
          };
        } catch {
          return {
            coverDataUrl: payload.dataUrl,
            storedLocally: true,
            sourceKind: kind,
          };
        }
      }
      if (payload.imageUrl) {
        const probe = await probeImageElement(payload.imageUrl, 5500);
        if (probe.ok && probe.width > 0) {
          return {
            coverDataUrl: payload.imageUrl,
            storedLocally: false,
            sourceKind: kind,
          };
        }
      }
    } else if (payload?.error) {
      serverError = payload.error;
    }
  } catch {
    // Fallback to client direct image probe below
  }

  // Final fallback for offline/static preview environments if direct image loads in <img>
  const probe = await probeImageElement(safeUrl, 5500);
  if (probe.ok && probe.width > 0) {
    return {
      coverDataUrl: safeUrl,
      storedLocally: false,
      sourceKind: "image",
    };
  }

  throw new Error(
    serverError || "Could not extract a cover image from that URL.",
  );
}
