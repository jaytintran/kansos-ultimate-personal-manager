import React, { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import {
  extractNoteImageId,
  isLocalNoteImageUri,
  noteImageDb,
} from "../../../lib/db";
import { levelUpUid } from "../../../lib/levelUpUtils";

/** In-memory LRU cache so local IndexedDB photos render instantly across lens switches & scroll */
const MAX_IMAGE_CACHE = 120;
const resolvedImageCache = new Map<string, string>();

function getCachedImage(key: string): string | undefined {
  const hit = resolvedImageCache.get(key);
  if (hit !== undefined) {
    resolvedImageCache.delete(key);
    resolvedImageCache.set(key, hit);
  }
  return hit;
}

function setCachedImage(key: string, dataUrl: string): void {
  if (resolvedImageCache.has(key)) {
    resolvedImageCache.delete(key);
  } else if (resolvedImageCache.size >= MAX_IMAGE_CACHE) {
    const oldest = resolvedImageCache.keys().next().value;
    if (oldest !== undefined) resolvedImageCache.delete(oldest);
  }
  resolvedImageCache.set(key, dataUrl);
}

/**
 * Compresses an uploaded image file to a crisp WebP/JPEG data URL and stores it
 * in Kanso's IndexedDB `noteImageDb`, returning a `kanso-idb-image://...` URI.
 */
export async function compressAndStoreVisionImage(
  file: File,
  maxDimension = 1400,
): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read image file"));
    };
    reader.onerror = () => reject(reader.error || new Error("Read failed"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Unsupported image format"));
    el.src = rawDataUrl;
  });

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const id = levelUpUid("vision");
    const uri = await noteImageDb.saveImage(
      id,
      rawDataUrl,
      file.type || "image/jpeg",
    );
    setCachedImage(id, rawDataUrl);
    return uri;
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let dataUrl = canvas.toDataURL("image/webp", 0.82);
  let mimeType = "image/webp";
  if (!dataUrl.startsWith("data:image/webp") || dataUrl.length > 900_000) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    mimeType = "image/jpeg";
  }

  const id = levelUpUid("vision");
  const uri = await noteImageDb.saveImage(id, dataUrl, mimeType);
  setCachedImage(id, dataUrl);
  return uri;
}

interface CompassImageProps {
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}

export const CompassImage: React.FC<CompassImageProps> = ({
  src,
  alt,
  className,
  style,
}) => {
  const [resolved, setResolved] = useState<string | null>(() => {
    if (!src) return null;
    if (!isLocalNoteImageUri(src)) return src;
    return getCachedImage(extractNoteImageId(src)) ?? null;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    if (!src) {
      setResolved(null);
      return;
    }
    if (!isLocalNoteImageUri(src)) {
      setResolved(src);
      return;
    }
    const id = extractNoteImageId(src);
    const cached = getCachedImage(id);
    if (cached) {
      setResolved(cached);
      return;
    }
    setResolved(null);
    void noteImageDb.getImage(id).then((dataUrl) => {
      if (!active) return;
      if (dataUrl) {
        setCachedImage(id, dataUrl);
        setResolved(dataUrl);
      } else {
        setFailed(true);
      }
    });
    return () => {
      active = false;
    };
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center ${className ?? ""}`}
        style={{
          backgroundColor: "var(--bg-canvas)",
          color: "var(--text-muted)",
          ...style,
        }}
        aria-label={alt}
      >
        <ImageOff className="w-5 h-5 opacity-60" />
      </div>
    );
  }

  if (!resolved) {
    return (
      <div
        className={className}
        style={{
          backgroundColor: "var(--bg-elevated)",
          ...style,
        }}
        aria-label={alt}
      />
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      className={className}
      style={style}
      onError={() => setFailed(true)}
      decoding="async"
    />
  );
};
