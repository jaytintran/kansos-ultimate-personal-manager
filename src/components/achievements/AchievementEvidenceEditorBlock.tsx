import React, { useRef, useState } from "react";
import {
  Award,
  ClipboardPaste,
  ExternalLink,
  ImagePlus,
  Link2,
  Shield,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { openExternalUrlSafely } from "../../utils/listBookLinks";
import { normalizeSafeExternalUrl } from "../../utils/audioCoverUrl";
import {
  formatIdentityDisplayLabel,
  normalizeIdentityKey,
  resolveProofImageFromUrlInput,
  saveProofImageFile,
  useResolvedProofImageSrc,
} from "../../utils/achievementEvidence";

interface AchievementEvidenceEditorBlockProps {
  coreProof: boolean;
  onChangeCoreProof: (next: boolean) => void;
  proofTakeaway: string;
  onChangeProofTakeaway: (next: string) => void;
  proofUrl: string;
  onChangeProofUrl: (next: string) => void;
  proofImageUrl: string;
  onChangeProofImageUrl: (next: string) => void;
  identityLabels: string[];
  onChangeIdentityLabels: (next: string[]) => void;
  availableIdentities: string[];
  onCreateIdentity?: (key: string) => void;
  compact?: boolean;
}

export const AchievementEvidenceEditorBlock: React.FC<
  AchievementEvidenceEditorBlockProps
> = ({
  coreProof,
  onChangeCoreProof,
  proofTakeaway,
  onChangeProofTakeaway,
  proofUrl,
  onChangeProofUrl,
  proofImageUrl,
  onChangeProofImageUrl,
  identityLabels,
  onChangeIdentityLabels,
  availableIdentities,
  onCreateIdentity,
  compact = false,
}) => {
  const [identityInput, setIdentityInput] = useState("");
  const [imageUrlDraft, setImageUrlDraft] = useState("");
  const [showImageUrlInput, setShowImageUrlInput] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imgLoadFailed, setImgLoadFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedImageSrc = useResolvedProofImageSrc(proofImageUrl);
  React.useEffect(() => {
    setImgLoadFailed(false);
  }, [resolvedImageSrc]);
  const safeExternalUrl = normalizeSafeExternalUrl(proofUrl);

  const handleAddIdentity = (raw: string) => {
    const key = normalizeIdentityKey(raw);
    if (!key) {
      setIdentityInput("");
      return;
    }
    if (!identityLabels.includes(key)) {
      onChangeIdentityLabels([...identityLabels, key]);
    }
    onCreateIdentity?.(key);
    setIdentityInput("");
  };

  const handleImageFile = async (file: File) => {
    setImageBusy(true);
    setImageError(null);
    try {
      const uri = await saveProofImageFile(file);
      onChangeProofImageUrl(uri);
    } catch (err) {
      setImageError(
        err instanceof Error ? err.message : "Could not attach image.",
      );
    } finally {
      setImageBusy(false);
    }
  };

  const handlePasteEvent = (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imgItem = items.find((it) => it.type.startsWith("image/"));
    if (imgItem) {
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        void handleImageFile(file);
        return;
      }
    }
    const text = e.clipboardData?.getData("text/plain")?.trim();
    if (text && /^https?:\/\//i.test(text) && !proofImageUrl) {
      // Allow paste into explicit URL box without hijacking takeaway/url fields
    }
  };

  const handleClipboardButton = async () => {
    setImageError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.read !== "function"
    ) {
      setImageError("Click inside the proof media box and press Ctrl+V / Cmd+V.");
      return;
    }
    setImageBusy(true);
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith("image/"));
        if (imgType) {
          const blob = await item.getType(imgType);
          const file = new File([blob], "pasted-proof.png", { type: imgType });
          await handleImageFile(file);
          return;
        }
      }
      setImageError("No image found in clipboard. Copy a screenshot first.");
    } catch {
      setImageError("Clipboard access blocked. Press Ctrl+V / Cmd+V in the box below.");
    } finally {
      setImageBusy(false);
    }
  };

  const handleApplyImageUrl = async () => {
    if (!imageUrlDraft.trim()) return;
    setImageBusy(true);
    setImageError(null);
    try {
      const res = await resolveProofImageFromUrlInput(imageUrlDraft);
      onChangeProofImageUrl(res.imageUrl);
      setImageUrlDraft("");
      setShowImageUrlInput(false);
    } catch (err) {
      setImageError(
        err instanceof Error ? err.message : "Could not load image URL.",
      );
    } finally {
      setImageBusy(false);
    }
  };

  const labelWidth = compact ? "w-[88px]" : "w-[110px]";

  return (
    <div className="space-y-2.5">
      {/* Core Proof Toggle */}
      <div className="flex items-center gap-2 py-0.5 min-h-[28px] text-xs">
        <div
          className={`${labelWidth} shrink-0 flex items-center gap-1.5 select-none`}
          style={{ color: "var(--text-muted)" }}
        >
          <Star className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span className="truncate font-medium">Core Proof</span>
        </div>
        <div className="flex-1 min-w-0">
          <button
            type="button"
            onClick={() => onChangeCoreProof(!coreProof)}
            aria-pressed={coreProof}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 -mx-1 text-xs font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: coreProof
                ? "rgba(217, 119, 6, 0.14)"
                : "transparent",
              color: coreProof ? "var(--warning)" : "var(--text-secondary)",
            }}
          >
            <Star
              className="w-3.5 h-3.5 shrink-0"
              fill={coreProof ? "currentColor" : "none"}
            />
            <span>{coreProof ? "Pinned as Core Proof" : "Mark as Core Proof"}</span>
          </button>
        </div>
      </div>

      {/* What this proved (1-liner) */}
      <div className="flex items-start gap-2 py-0.5 min-h-[28px] text-xs">
        <div
          className={`${labelWidth} shrink-0 flex items-center gap-1.5 select-none pt-1`}
          style={{ color: "var(--text-muted)" }}
        >
          <Award className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span className="truncate font-medium">Proved</span>
        </div>
        <div className="flex-1 min-w-0">
          <input
            type="text"
            value={proofTakeaway}
            onChange={(e) => onChangeProofTakeaway(e.target.value)}
            placeholder="What did this prove about you?"
            aria-label="What this proved about me"
            className="w-full bg-transparent rounded-md px-2 py-1 -mx-1 text-xs outline-none transition-colors hover:bg-[var(--bg-surface-hover)] focus:bg-[var(--bg-surface-hover)] placeholder:opacity-55"
            style={{ color: "var(--text-primary)" }}
          />
        </div>
      </div>

      {/* Identities (Multiple per achievement) */}
      <div className="flex items-start gap-2 py-0.5 min-h-[28px] text-xs">
        <div
          className={`${labelWidth} shrink-0 flex items-center gap-1.5 select-none pt-1`}
          style={{ color: "var(--text-muted)" }}
        >
          <Shield className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span className="truncate font-medium">Identities</span>
        </div>
        <div className="flex-1 min-w-0 space-y-1.5 -mx-1 px-1 py-0.5">
          <div className="flex flex-wrap items-center gap-1">
            {identityLabels.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() =>
                  onChangeIdentityLabels(
                    identityLabels.filter((item) => item !== key),
                  )
                }
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold tracking-wide cursor-pointer"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
                title="Click to remove identity"
              >
                <span>{formatIdentityDisplayLabel(key)}</span>
                <X className="w-2.5 h-2.5 opacity-65" />
              </button>
            ))}
            <input
              type="text"
              value={identityInput}
              onChange={(e) => setIdentityInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddIdentity(identityInput);
                }
              }}
              onBlur={() => {
                if (identityInput.trim()) handleAddIdentity(identityInput);
              }}
              placeholder="+ Add identity"
              className="w-28 bg-transparent rounded-md px-1.5 py-0.5 text-[11px] font-mono outline-none transition-colors hover:bg-[var(--bg-surface-hover)] focus:bg-[var(--bg-surface-hover)] placeholder:opacity-55"
              style={{ color: "var(--text-primary)" }}
            />
          </div>

          {availableIdentities.filter((k) => !identityLabels.includes(k)).length >
            0 && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {availableIdentities
                .filter((k) => !identityLabels.includes(k))
                .slice(0, 8)
                .map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handleAddIdentity(k)}
                    className="text-[10px] font-mono hover:underline cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    + {formatIdentityDisplayLabel(k)}
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Source URL + Open Link */}
      <div className="flex items-center gap-2 py-0.5 min-h-[28px] text-xs">
        <div
          className={`${labelWidth} shrink-0 flex items-center gap-1.5 select-none`}
          style={{ color: "var(--text-muted)" }}
        >
          <Link2 className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span className="truncate font-medium">Source URL</span>
        </div>
        <div className="flex-1 min-w-0 flex items-center gap-1.5 -mx-1">
          <input
            type="url"
            value={proofUrl}
            onChange={(e) => onChangeProofUrl(e.target.value)}
            placeholder="https://..."
            aria-label="Source URL"
            className="flex-1 min-w-0 bg-transparent rounded-md px-2 py-1 text-xs outline-none transition-colors hover:bg-[var(--bg-surface-hover)] focus:bg-[var(--bg-surface-hover)] placeholder:opacity-55"
            style={{ color: "var(--text-primary)" }}
          />
          {safeExternalUrl && (
            <button
              type="button"
              onClick={() => openExternalUrlSafely(safeExternalUrl)}
              className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
            >
              <span>Open Link</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {/* Proof Image / Screenshot */}
      <div
        className="flex items-start gap-2 py-0.5 min-h-[28px] text-xs"
        onPaste={handlePasteEvent}
      >
        <div
          className={`${labelWidth} shrink-0 flex items-center gap-1.5 select-none pt-1`}
          style={{ color: "var(--text-muted)" }}
        >
          <ImagePlus className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span className="truncate font-medium">Proof Media</span>
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImageFile(file);
              e.target.value = "";
            }}
          />

          {resolvedImageSrc && (
            <div
              className="relative group rounded-lg border overflow-hidden"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  if (!imgLoadFailed) setLightboxOpen(true);
                }}
                className="block w-full text-left cursor-pointer"
                title={imgLoadFailed ? "Image could not be loaded" : "View proof image"}
              >
                {imgLoadFailed ? (
                  <div
                    className="h-24 w-full flex items-center justify-center text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Image URL could not be loaded
                  </div>
                ) : (
                  <img
                    src={resolvedImageSrc}
                    alt="Achievement proof"
                    referrerPolicy="no-referrer"
                    onError={() => setImgLoadFailed(true)}
                    className="w-full max-h-44 object-cover"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => onChangeProofImageUrl("")}
                aria-label="Remove proof image"
                title="Remove proof image"
                className="absolute top-1.5 right-1.5 h-6 w-6 rounded-md flex items-center justify-center bg-black/65 text-white hover:bg-black/80 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}

          <div
            tabIndex={0}
            className="rounded-lg border border-dashed p-2 space-y-1.5 outline-none focus:border-[var(--accent)] transition-colors"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface-subtle)",
            }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={imageBusy}
                onClick={() => fileInputRef.current?.click()}
                className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap disabled:opacity-50"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Upload className="w-3 h-3 shrink-0" />
                <span>{imageBusy ? "Saving..." : "Upload"}</span>
              </button>

              <button
                type="button"
                disabled={imageBusy}
                onClick={() => void handleClipboardButton()}
                className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap disabled:opacity-50"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <ClipboardPaste className="w-3 h-3 shrink-0" />
                <span>Paste</span>
              </button>

              <button
                type="button"
                onClick={() => setShowImageUrlInput((v) => !v)}
                className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: showImageUrlInput
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: showImageUrlInput
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: showImageUrlInput
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <Link2 className="w-3 h-3 shrink-0" />
                <span>Image URL</span>
              </button>
            </div>

            {showImageUrlInput && (
              <div className="flex items-center gap-1.5 pt-1">
                <input
                  type="url"
                  value={imageUrlDraft}
                  onChange={(e) => setImageUrlDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleApplyImageUrl();
                    }
                  }}
                  placeholder="https://example.com/screenshot.png"
                  className="flex-1 min-w-0 h-7 px-2 rounded-md border text-[11px] outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="button"
                  disabled={imageBusy || !imageUrlDraft.trim()}
                  onClick={() => void handleApplyImageUrl()}
                  className="h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Apply
                </button>
              </div>
            )}

            <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              Upload a file, focus here & press Ctrl+V / Cmd+V to paste, or attach an image URL.
            </p>
            {imageError && (
              <p className="text-[11px]" style={{ color: "var(--danger)" }}>
                {imageError}
              </p>
            )}
          </div>
        </div>
      </div>

      {lightboxOpen && resolvedImageSrc && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Proof image preview"
        >
          <div
            className="relative max-w-3xl max-h-[85vh] rounded-xl overflow-hidden border"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--bg-canvas)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={resolvedImageSrc}
              alt="Achievement proof"
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[82vh] object-contain"
            />
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close preview"
              className="absolute top-2.5 right-2.5 h-8 w-8 rounded-lg flex items-center justify-center bg-black/70 text-white hover:bg-black/85 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
