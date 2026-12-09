import {
  Check,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Link2,
  Palette,
  RotateCcw,
  X,
} from "lucide-react";
import React, { useRef, useState } from "react";
import {
  COVER_PALETTES,
  COVER_STYLES,
  compressCoverImageToDataUrl,
} from "../../lib/formatters";
import type { BookFormat, CoverStyle } from "../../types/library";
import {
  resolveAudioCoverFromUrlInput,
  type YouTubeCoverExtractInfo,
} from "../../utils/audioCoverUrl";
import { BookCover } from "./BookCover";

interface CoverCustomizerProps {
  title: string;
  author: string;
  format: BookFormat;
  coverDataUrl: string | null;
  coverPaletteIndex: number;
  coverStyle: CoverStyle;
  onChange: (patch: {
    coverDataUrl?: string | null;
    coverPaletteIndex?: number;
    coverStyle?: CoverStyle;
  }) => void;
  compact?: boolean;
  collapsibleGenerated?: boolean;
  allowUrlInput?: boolean;
  onApplyYouTubeInfo?: (patch: {
    title?: string;
    artist?: string;
    sourceUrl?: string;
  }) => void;
}

interface YouTubeSuggestionState extends YouTubeCoverExtractInfo {
  appliedTitle: boolean;
  appliedArtist: boolean;
  appliedSourceUrl: boolean;
}

export const CoverCustomizer: React.FC<CoverCustomizerProps> = ({
  title,
  author,
  format,
  coverDataUrl,
  coverPaletteIndex,
  coverStyle,
  onChange,
  compact = false,
  collapsibleGenerated = false,
  allowUrlInput = false,
  onApplyYouTubeInfo,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [urlStatus, setUrlStatus] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isResolvingUrl, setIsResolvingUrl] = useState(false);
  const [coverUrlInput, setCoverUrlInput] = useState("");
  const [youtubeOffer, setYoutubeOffer] =
    useState<YouTubeSuggestionState | null>(null);
  const [showGeneratedControls, setShowGeneratedControls] =
    useState(!collapsibleGenerated);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUrlStatus(null);
    setYoutubeOffer(null);
    setIsProcessing(true);
    try {
      const dataUrl = await compressCoverImageToDataUrl(file);
      onChange({ coverDataUrl: dataUrl });
    } catch {
      setUploadError("Could not read that image. Try PNG, JPG, or WebP.");
    } finally {
      setIsProcessing(false);
      e.target.value = "";
    }
  };

  const handleApplyCoverUrl = async () => {
    const trimmed = coverUrlInput.trim();
    if (!trimmed || isResolvingUrl) return;
    setUploadError(null);
    setUrlStatus(null);
    setYoutubeOffer(null);
    setIsResolvingUrl(true);
    try {
      const result = await resolveAudioCoverFromUrlInput(trimmed);
      onChange({ coverDataUrl: result.coverDataUrl });
      if (result.youtubeInfo) {
        setUrlStatus(
          result.storedLocally
            ? "YouTube thumbnail cached locally."
            : "YouTube thumbnail linked.",
        );
        if (onApplyYouTubeInfo) {
          setYoutubeOffer({
            ...result.youtubeInfo,
            appliedTitle: false,
            appliedArtist: false,
            appliedSourceUrl: false,
          });
        }
      } else {
        setUrlStatus(
          result.storedLocally
            ? "Cover image cached locally."
            : "Cover image linked via URL.",
        );
      }
      setCoverUrlInput("");
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : "Could not load an image from that URL.",
      );
    } finally {
      setIsResolvingUrl(false);
    }
  };

  const generatedControlsVisible =
    !collapsibleGenerated || showGeneratedControls;

  return (
    <div className="space-y-3.5">
      {/* Upload / Customize Generated Cover / Reset Row */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={isProcessing || isResolvingUrl}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>
            {isProcessing
              ? "Processing..."
              : coverDataUrl
                ? "Replace Image"
                : "Upload Cover"}
          </span>
        </button>

        {collapsibleGenerated && (
          <button
            type="button"
            aria-expanded={showGeneratedControls}
            onClick={() => setShowGeneratedControls((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              showGeneratedControls
                ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Generated Cover Style</span>
            {showGeneratedControls ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        )}

        {coverDataUrl && (
          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              setUrlStatus(null);
              setYoutubeOffer(null);
              onChange({ coverDataUrl: null });
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Use Generated Cover</span>
          </button>
        )}
      </div>

      {/* Paste Cover URL or YouTube Link */}
      {allowUrlInput && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Link2 className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={coverUrlInput}
                onChange={(e) => {
                  setCoverUrlInput(e.target.value);
                  if (uploadError) setUploadError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                    void handleApplyCoverUrl();
                  }
                }}
                placeholder="Paste cover image or YouTube URL..."
                aria-label="Paste cover image or YouTube URL"
                className="w-full h-8 pl-8 pr-7 text-xs rounded-md border border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
              />
              {coverUrlInput && (
                <button
                  type="button"
                  onClick={() => setCoverUrlInput("")}
                  aria-label="Clear cover URL"
                  className="h-6 w-6 rounded flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={!coverUrlInput.trim() || isResolvingUrl}
              onClick={() => void handleApplyCoverUrl()}
              className="h-8 px-3 text-xs font-medium rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--accent)] disabled:opacity-50 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              {isResolvingUrl ? "Fetching..." : "Apply URL"}
            </button>
          </div>

          {urlStatus && !uploadError && (
            <p className="text-[11px] text-[var(--text-muted)]">{urlStatus}</p>
          )}

          {youtubeOffer && onApplyYouTubeInfo && (
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-semibold text-[var(--text-primary)]">
                    Fill details from YouTube?
                  </p>
                  {youtubeOffer.title && (
                    <p
                      className="text-[11px] text-[var(--text-secondary)] truncate"
                      title={youtubeOffer.title}
                    >
                      {youtubeOffer.title}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setYoutubeOffer(null)}
                  aria-label="Dismiss YouTube suggestions"
                  className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {youtubeOffer.title && (
                  <button
                    type="button"
                    disabled={youtubeOffer.appliedTitle}
                    onClick={() => {
                      onApplyYouTubeInfo({ title: youtubeOffer.title });
                      setYoutubeOffer((prev) =>
                        prev ? { ...prev, appliedTitle: true } : null,
                      );
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                      youtubeOffer.appliedTitle
                        ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                        : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]"
                    }`}
                  >
                    {youtubeOffer.appliedTitle && (
                      <Check className="w-3 h-3 shrink-0" />
                    )}
                    <span>
                      {youtubeOffer.appliedTitle ? "Title Filled" : "Use Title"}
                    </span>
                  </button>
                )}

                {youtubeOffer.channel && (
                  <button
                    type="button"
                    disabled={youtubeOffer.appliedArtist}
                    onClick={() => {
                      onApplyYouTubeInfo({ artist: youtubeOffer.channel });
                      setYoutubeOffer((prev) =>
                        prev ? { ...prev, appliedArtist: true } : null,
                      );
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                      youtubeOffer.appliedArtist
                        ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                        : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]"
                    }`}
                  >
                    {youtubeOffer.appliedArtist && (
                      <Check className="w-3 h-3 shrink-0" />
                    )}
                    <span>
                      {youtubeOffer.appliedArtist
                        ? "Artist Filled"
                        : "Use Artist"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={youtubeOffer.appliedSourceUrl}
                  onClick={() => {
                    onApplyYouTubeInfo({
                      sourceUrl: youtubeOffer.normalizedUrl,
                    });
                    setYoutubeOffer((prev) =>
                      prev ? { ...prev, appliedSourceUrl: true } : null,
                    );
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                    youtubeOffer.appliedSourceUrl
                      ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                      : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]"
                  }`}
                >
                  {youtubeOffer.appliedSourceUrl && (
                    <Check className="w-3 h-3 shrink-0" />
                  )}
                  <span>
                    {youtubeOffer.appliedSourceUrl
                      ? "Source URL Set"
                      : "Set Source URL"}
                  </span>
                </button>

                {(!youtubeOffer.appliedSourceUrl ||
                  (youtubeOffer.title && !youtubeOffer.appliedTitle) ||
                  (youtubeOffer.channel && !youtubeOffer.appliedArtist)) && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyYouTubeInfo({
                        ...(youtubeOffer.title ? { title: youtubeOffer.title } : {}),
                        ...(youtubeOffer.channel
                          ? { artist: youtubeOffer.channel }
                          : {}),
                        sourceUrl: youtubeOffer.normalizedUrl,
                      });
                      setYoutubeOffer((prev) =>
                        prev
                          ? {
                              ...prev,
                              appliedTitle: Boolean(prev.title),
                              appliedArtist: Boolean(prev.channel),
                              appliedSourceUrl: true,
                            }
                          : null,
                      );
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
                  >
                    <span>Fill All</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {uploadError && (
        <p className="text-[11px] text-[var(--danger)]">{uploadError}</p>
      )}

      {/* Generated Cover Style & Palette Controls */}
      {generatedControlsVisible && (
        <div className="space-y-3 pt-1">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Generated Cover Style
              </span>
              {coverDataUrl && (
                <span className="text-[10px] text-[var(--text-muted)]">
                  Selecting a style switches off custom image
                </span>
              )}
            </div>
            <div
              className={`grid ${compact ? "grid-cols-2" : "grid-cols-4"} gap-2`}
            >
              {COVER_STYLES.map((style) => {
                const active = !coverDataUrl && coverStyle === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() =>
                      onChange({ coverStyle: style.id, coverDataUrl: null })
                    }
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-md border text-left transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="w-10">
                      <BookCover
                        title={title}
                        author={author}
                        format={format}
                        coverDataUrl={null}
                        paletteIndex={coverPaletteIndex}
                        coverStyle={style.id}
                        size="sm"
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[var(--text-primary)] truncate w-full text-center">
                      {style.label.split(" ")[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1.5">
              Archival Palette
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {COVER_PALETTES.map((pal, idx) => {
                const active = !coverDataUrl && coverPaletteIndex === idx;
                return (
                  <button
                    key={pal.name}
                    type="button"
                    title={pal.name}
                    aria-label={`Select ${pal.name} cover palette`}
                    onClick={() =>
                      onChange({ coverPaletteIndex: idx, coverDataUrl: null })
                    }
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--text-primary)] font-medium"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-xs shrink-0 border border-black/15"
                      style={{ backgroundColor: pal.bg }}
                    />
                    <span>{pal.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
