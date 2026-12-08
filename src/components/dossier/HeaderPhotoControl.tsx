import React, { useEffect, useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Trash2,
  Upload,
  UserCircle2,
} from "lucide-react";
import type {
  ResumePhotoPosition,
  ResumePhotoShape,
  ResumePhotoSize,
} from "../../types/dossier";
import {
  compressProfileImageFile,
  getPhotoBorderRadius,
} from "../../lib/dossierUtils";

export interface HeaderPhotoPatch {
  photoUrl?: string;
  showPhoto?: boolean;
  photoShape?: ResumePhotoShape;
  photoSize?: ResumePhotoSize;
  photoPosition?: ResumePhotoPosition;
}

interface HeaderPhotoControlProps {
  mode: "bio" | "resume";
  photoUrl?: string;
  showPhoto?: boolean;
  photoShape?: ResumePhotoShape;
  photoSize?: ResumePhotoSize;
  photoPosition?: ResumePhotoPosition;
  compact?: boolean;
  onChange: (patch: HeaderPhotoPatch) => void;
  onToast?: (msg: string, tone?: "success" | "error" | "neutral") => void;
}

export const HeaderPhotoControl: React.FC<HeaderPhotoControlProps> = ({
  mode,
  photoUrl = "",
  showPhoto = true,
  photoShape = "circle",
  photoSize = "md",
  photoPosition = "auto",
  compact = false,
  onChange,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlOpen, setUrlOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState(
    photoUrl.startsWith("data:") ? "" : photoUrl,
  );
  const [uploading, setUploading] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    setImgBroken(false);
    if (!photoUrl.startsWith("data:")) {
      setUrlDraft(photoUrl);
    }
  }, [photoUrl]);

  const hasPhoto = Boolean(photoUrl.trim());
  const isVisibleOnResume = mode === "bio" ? hasPhoto : hasPhoto && showPhoto !== false;
  const thumbRadius = getPhotoBorderRadius(photoShape);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    try {
      const compressed = await compressProfileImageFile(file, 360, 0.84);
      setImgBroken(false);
      setUrlOpen(false);
      onChange(
        mode === "resume"
          ? { photoUrl: compressed, showPhoto: true }
          : { photoUrl: compressed },
      );
      onToast?.("Profile photo uploaded & optimized", "success");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to process image";
      onToast?.(msg, "error");
    } finally {
      setUploading(false);
    }
  };

  const applyUrlDraft = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      onChange({ photoUrl: "" });
      setUrlOpen(false);
      return;
    }
    if (
      !/^(https?:\/\/|data:image\/)/i.test(trimmed)
    ) {
      onToast?.("Enter an http(s):// image URL or upload a file", "error");
      return;
    }
    setImgBroken(false);
    onChange(
      mode === "resume"
        ? { photoUrl: trimmed, showPhoto: true }
        : { photoUrl: trimmed },
    );
    setUrlOpen(false);
    onToast?.("Profile photo updated", "success");
  };

  return (
    <div
      className={`rounded-lg border ${compact ? "p-2.5 space-y-2" : "p-3 space-y-2.5"}`}
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="shrink-0 flex items-center justify-center overflow-hidden border"
            style={{
              width: compact ? "40px" : "46px",
              height: compact ? "40px" : "46px",
              borderRadius: thumbRadius,
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
              opacity: mode === "resume" && hasPhoto && showPhoto === false ? 0.42 : 1,
            }}
          >
            {hasPhoto && !imgBroken ? (
              <img
                src={photoUrl}
                alt="Profile photo"
                referrerPolicy="no-referrer"
                onError={() => setImgBroken(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <UserCircle2
                className={compact ? "w-5 h-5" : "w-6 h-6"}
                style={{ color: "var(--text-muted)" }}
              />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium truncate">
                Profile Photo
              </span>
              {mode === "resume" && hasPhoto && showPhoto === false && (
                <span
                  className="text-[10px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  · Hidden on this resume
                </span>
              )}
            </div>
            <p
              className="text-[11px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {hasPhoto
                ? imgBroken
                  ? "Image URL failed to load"
                  : photoUrl.startsWith("data:")
                    ? "Compressed upload ready"
                    : "Linked via image URL"
                : "Optional headshot for jobs that request one"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0 disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            title="Upload and compress local photo"
          >
            {uploading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Upload className="w-3 h-3" />
            )}
            <span>{hasPhoto ? "Replace" : "Upload"}</span>
          </button>

          <button
            type="button"
            onClick={() => setUrlOpen((v) => !v)}
            className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
            style={{
              backgroundColor: urlOpen ? "var(--accent-soft)" : "var(--bg-surface)",
              borderColor: urlOpen ? "var(--accent)" : "var(--border-subtle)",
              color: urlOpen ? "var(--accent)" : "var(--text-secondary)",
            }}
            title="Use image URL"
          >
            <Link2 className="w-3 h-3" />
            <span>URL</span>
          </button>

          {mode === "resume" && hasPhoto && (
            <button
              type="button"
              onClick={() => onChange({ showPhoto: showPhoto === false })}
              className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
              style={{
                backgroundColor: isVisibleOnResume
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: isVisibleOnResume
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: isVisibleOnResume
                  ? "var(--accent)"
                  : "var(--text-muted)",
              }}
              title={
                isVisibleOnResume
                  ? "Hide photo on this resume (keeps photo saved)"
                  : "Show photo on this resume"
              }
            >
              {isVisibleOnResume ? (
                <Eye className="w-3 h-3" />
              ) : (
                <EyeOff className="w-3 h-3" />
              )}
              <span>{isVisibleOnResume ? "Shown" : "Hidden"}</span>
            </button>
          )}

          {hasPhoto && (
            <button
              type="button"
              onClick={() => {
                setUrlDraft("");
                setUrlOpen(false);
                onChange({ photoUrl: "" });
              }}
              className="h-7 w-7 rounded-md border inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
              title="Remove photo"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {urlOpen && (
        <div className="flex items-center gap-1.5">
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyUrlDraft();
              }
            }}
            placeholder="https://example.com/headshot.jpg"
            className="flex-1 min-w-0 h-7 px-2.5 rounded-md border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <button
            type="button"
            onClick={applyUrlDraft}
            className="h-7 px-2.5 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Apply
          </button>
        </div>
      )}

      {mode === "resume" && hasPhoto && (
        <div
          className="pt-2 border-t flex flex-wrap items-center gap-x-3 gap-y-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {/* Shape */}
          <div className="flex items-center gap-1">
            <span
              className="text-[10px] font-medium mr-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              Shape
            </span>
            {(
              [
                { id: "circle", label: "Circle" },
                { id: "rounded", label: "Rounded" },
                { id: "square", label: "Square" },
              ] as { id: ResumePhotoShape; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ photoShape: opt.id })}
                className="px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor:
                    photoShape === opt.id ? "var(--accent)" : "var(--bg-surface)",
                  color:
                    photoShape === opt.id
                      ? "var(--accent-fg)"
                      : "var(--text-secondary)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Size */}
          <div className="flex items-center gap-1">
            <span
              className="text-[10px] font-medium mr-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              Size
            </span>
            {(
              [
                { id: "sm", label: "S" },
                { id: "md", label: "M" },
                { id: "lg", label: "L" },
              ] as { id: ResumePhotoSize; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ photoSize: opt.id })}
                className="px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor:
                    photoSize === opt.id ? "var(--accent)" : "var(--bg-surface)",
                  color:
                    photoSize === opt.id
                      ? "var(--accent-fg)"
                      : "var(--text-secondary)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Position */}
          <div className="flex items-center gap-1">
            <span
              className="text-[10px] font-medium mr-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              Side
            </span>
            {(
              [
                { id: "auto", label: "Auto" },
                { id: "left", label: "Left" },
                { id: "right", label: "Right" },
              ] as { id: ResumePhotoPosition; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ photoPosition: opt.id })}
                className="px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor:
                    photoPosition === opt.id
                      ? "var(--accent)"
                      : "var(--bg-surface)",
                  color:
                    photoPosition === opt.id
                      ? "var(--accent-fg)"
                      : "var(--text-secondary)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
