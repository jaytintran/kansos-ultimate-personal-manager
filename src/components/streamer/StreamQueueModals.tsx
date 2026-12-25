import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, FolderOpen, Layers, Save, X } from "lucide-react";
import type { StreamPreset } from "../../types";
import { findDuplicatePlaylists } from "../../utils/streamerQueue";

/* ============================================================================
 * Save Queue Folder Card as Playlist Modal (with name + track-set dupe check)
 * ============================================================================ */

interface SaveQueueAsPlaylistModalProps {
  open: boolean;
  defaultName: string;
  queueStreamIds: string[];
  existingPresets: StreamPreset[];
  onClose: () => void;
  onCreateNew: (name: string) => void;
  onUpdateExisting: (presetId: string, name: string) => void;
}

export const SaveQueueAsPlaylistModal: React.FC<SaveQueueAsPlaylistModalProps> = ({
  open,
  defaultName,
  queueStreamIds,
  existingPresets,
  onClose,
  onCreateNew,
  onUpdateExisting,
}) => {
  const [name, setName] = useState(defaultName);

  useEffect(() => {
    if (open) setName(defaultName);
  }, [open, defaultName]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const matches = useMemo(
    () => findDuplicatePlaylists(name, queueStreamIds, existingPresets),
    [name, queueStreamIds, existingPresets],
  );
  const primaryMatch = matches[0] ?? null;

  if (!open || typeof document === "undefined") return null;

  const trimmed = name.trim();

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Save Queue as Playlist"
        className="relative z-10 w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Save className="w-4 h-4" style={{ color: "var(--accent)" }} />
            <span>Save Queue as Playlist</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="space-y-1">
            <label
              className="text-[11px] font-medium block"
              style={{ color: "var(--text-muted)" }}
            >
              Playlist Name ({queueStreamIds.length} tracks)
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && trimmed && !primaryMatch) {
                  onCreateNew(trimmed);
                }
              }}
              placeholder="e.g. Deep Focus Mix"
              className="w-full h-9 px-3 rounded-xl border text-xs font-medium focus:outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {primaryMatch && (
            <div
              className="rounded-xl border p-3 flex items-start gap-2.5 text-xs"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--text-primary)",
              }}
            >
              <AlertTriangle
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: "var(--accent)" }}
              />
              <div className="space-y-1 min-w-0">
                <div className="font-semibold">
                  {primaryMatch.reason === "both"
                    ? `Playlist "${primaryMatch.preset.name}" already matches both name & tracks`
                    : primaryMatch.reason === "name"
                      ? `A playlist named "${primaryMatch.preset.name}" already exists`
                      : `Playlist "${primaryMatch.preset.name}" already has these exact tracks`}
                </div>
                <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                  Update the existing playlist with this queue, create a brand-new copy, or cancel.
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>

            {primaryMatch && (
              <button
                type="button"
                onClick={() =>
                  onUpdateExisting(
                    primaryMatch.preset.id,
                    trimmed || primaryMatch.preset.name,
                  )
                }
                className="h-8 px-3 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
              >
                Update Existing
              </button>
            )}

            <button
              type="button"
              disabled={!trimmed}
              onClick={() => onCreateNew(trimmed)}
              className="h-8 px-3.5 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-45"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              {primaryMatch ? "Create New" : "Save Playlist"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

/* ============================================================================
 * Nested Playlist Drop Modal (Keep / Skip / Flatten)
 * ============================================================================ */

interface NestedPlaylistDropModalProps {
  open: boolean;
  presetName: string;
  queueCardCount: number;
  totalFlatCount: number;
  topLevelOnlyCount: number;
  onClose: () => void;
  onChoose: (mode: "keep" | "skip" | "flatten") => void;
}

export const NestedPlaylistDropModal: React.FC<NestedPlaylistDropModalProps> = ({
  open,
  presetName,
  queueCardCount,
  totalFlatCount,
  topLevelOnlyCount,
  onClose,
  onChoose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add playlist with nested queue cards"
        className="relative z-10 w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold min-w-0">
            <Layers className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
            <span className="truncate">"{presetName}" contains Queue Cards</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5">
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            This playlist has {queueCardCount} Queue Card
            {queueCardCount === 1 ? "" : "s"} inside it. How should we add it to
            this canvas?
          </p>

          <button
            type="button"
            onClick={() => onChoose("keep")}
            className="w-full p-3 rounded-xl border text-left hover:border-[var(--accent)] hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Keep Queue Cards as they are
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
              Drops all cards from "{presetName}", preserving its nested queues.
            </div>
          </button>

          <button
            type="button"
            disabled={topLevelOnlyCount === 0}
            onClick={() => onChoose("skip")}
            className="w-full p-3 rounded-xl border text-left hover:border-[var(--accent)] hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Skip nested Queue Cards ({topLevelOnlyCount} standalone)
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
              Creates one Queue Card using only the loose streams in "{presetName}".
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChoose("flatten")}
            className="w-full p-3 rounded-xl border text-left hover:border-[var(--accent)] hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Flatten into one Queue Card ({totalFlatCount} tracks)
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
              Combines everything inside "{presetName}" into a single looping queue.
            </div>
          </button>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

/* ============================================================================
 * Unwrap vs Keep 1-Item Queue Folder Confirmation Modal
 * ============================================================================ */

interface UnwrapSingleItemQueueModalProps {
  open: boolean;
  queueName: string;
  actionLabel: string;
  onClose: () => void;
  onUnwrap: () => void;
  onKeepFolder: () => void;
}

export const UnwrapSingleItemQueueModal: React.FC<UnwrapSingleItemQueueModalProps> = ({
  open,
  queueName,
  actionLabel,
  onClose,
  onUnwrap,
  onKeepFolder,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Only one track left in queue"
        className="relative z-10 w-full max-w-sm rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold min-w-0">
            <FolderOpen className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
            <span className="truncate">Only 1 track left</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            After you {actionLabel}, <strong>{queueName}</strong> will only have 1
            track left. Do you want to unwrap it back into a normal single card or
            keep the queue folder?
          </p>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onUnwrap}
              className="h-9 px-3 rounded-xl text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Unwrap to Single Card
            </button>
            <button
              type="button"
              onClick={onKeepFolder}
              className="h-9 px-3 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              Keep as 1-Item Queue Folder
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-xl text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{ color: "var(--text-muted)" }}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
