import { useEffect, useState } from "react";
import { extractNoteImageId, isLocalNoteImageUri, noteImageDb } from "../lib/db";
import { compressCoverImageToDataUrl } from "../lib/formatters";
import { emitSyncBodyDirty } from "../lib/bodyStore";
import { normalizeSafeExternalUrl } from "./audioCoverUrl";

export function normalizeIdentityKey(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, "")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Formats an identity key per specification: ALL CAPS with "-" replaced by a space.
 */
export function formatIdentityDisplayLabel(key: string): string {
  return key.trim().replace(/-/g, " ").toUpperCase();
}

export function getAchievementIdentities(
  tags: string[] | undefined,
  identityLabels: string[] | undefined,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...(identityLabels ?? []), ...(tags ?? [])]) {
    const key = normalizeIdentityKey(raw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

const proofImageCache = new Map<string, string>();

function makeImageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `ach-${crypto.randomUUID()}`;
  }
  return `ach-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function saveProofImageFile(file: File): Promise<string> {
  if (!file || !file.type.startsWith("image/")) {
    throw new Error("Please select an image file.");
  }
  const dataUrl = await compressCoverImageToDataUrl(file, 1080, 1080, 0.85);
  const id = makeImageId();
  const uri = await noteImageDb.saveImage(id, dataUrl, "image/jpeg");
  proofImageCache.set(uri, dataUrl);
  emitSyncBodyDirty("image", id);
  return uri;
}

function probeImageElement(url: string, timeoutMs = 6000): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(false);
    }, timeoutMs);
    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve((img.naturalWidth || img.width || 0) > 0);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(false);
    };
    img.src = url;
  });
}

export async function resolveProofImageFromUrlInput(
  rawInput: string,
): Promise<{ imageUrl: string; storedLocally: boolean }> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Enter an image URL.");
  }

  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    const id = makeImageId();
    const uri = await noteImageDb.saveImage(id, trimmed, "image/jpeg");
    proofImageCache.set(uri, trimmed);
    emitSyncBodyDirty("image", id);
    return { imageUrl: uri, storedLocally: true };
  }

  const safeUrl = normalizeSafeExternalUrl(trimmed);
  if (!safeUrl) {
    throw new Error("Enter a valid http(s) image URL.");
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(safeUrl, {
      mode: "cors",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      const blob = await res.blob();
      if (blob.type.startsWith("image/") && blob.size > 0) {
        const file = new File([blob], "proof.jpg", { type: blob.type });
        const uri = await saveProofImageFile(file);
        return { imageUrl: uri, storedLocally: true };
      }
    }
  } catch {
    // CORS or network blocked direct blob download — verify image loads via <img>
  }

  const ok = await probeImageElement(safeUrl, 6000);
  if (!ok) {
    throw new Error("Could not load an image from that URL.");
  }
  return { imageUrl: safeUrl, storedLocally: false };
}

export function useResolvedProofImageSrc(
  proofImageUrl: string | undefined | null,
): string | null {
  const raw = (proofImageUrl ?? "").trim();
  const isIdb = isLocalNoteImageUri(raw);

  const [resolved, setResolved] = useState<string | null>(() => {
    if (!raw) return null;
    if (!isIdb) return raw;
    return proofImageCache.get(raw) ?? null;
  });

  useEffect(() => {
    if (!raw) {
      setResolved(null);
      return;
    }
    if (!isIdb) {
      setResolved(raw);
      return;
    }
    const cached = proofImageCache.get(raw);
    if (cached) {
      setResolved(cached);
      return;
    }
    let cancelled = false;
    const id = extractNoteImageId(raw);
    void noteImageDb.getImage(id).then((dataUrl) => {
      if (cancelled) return;
      if (dataUrl) {
        proofImageCache.set(raw, dataUrl);
        setResolved(dataUrl);
      } else {
        setResolved(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [raw, isIdb]);

  return resolved;
}
