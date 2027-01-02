import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Folder, ListMusic, RotateCcw, X } from "lucide-react";
import { DynamicIcon } from "../IconLibrary";
import { IconPicker } from "../IconPicker";

export interface StreamerFolderColorOption {
  id: string;
  label: string;
  color: string;
}

export const STREAMER_FOLDER_COLOR_PALETTE: StreamerFolderColorOption[] = [
  { id: "teal", label: "Teal", color: "#0D9488" },
  { id: "indigo", label: "Indigo", color: "#6366F1" },
  { id: "amber", label: "Amber", color: "#D97706" },
  { id: "sage", label: "Sage", color: "#16A34A" },
  { id: "rose", label: "Rose", color: "#E11D48" },
  { id: "cobalt", label: "Cobalt", color: "#2563EB" },
  { id: "plum", label: "Plum", color: "#8B5CF6" },
  { id: "stone", label: "Stone", color: "#78716C" },
];

export type StreamerEditModalTarget =
  | {
      kind: "playlist";
      id: string;
      name: string;
      icon?: string;
    }
  | {
      kind: "folder";
      id: string;
      name: string;
      icon?: string;
      color?: string;
      resolvedColor: string;
    };

interface StreamerItemEditModalProps {
  target: StreamerEditModalTarget | null;
  onClose: () => void;
  onSavePlaylist: (
    id: string,
    patch: { name: string; icon?: string },
  ) => void;
  onSaveFolder: (
    id: string,
    patch: { name: string; icon?: string; color?: string },
  ) => void;
}

export const StreamerItemEditModal: React.FC<StreamerItemEditModalProps> = ({
  target,
  onClose,
  onSavePlaylist,
  onSaveFolder,
}) => {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string | undefined>(undefined);
  const [color, setColor] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!target) return;
    setName(target.name);
    setIcon(target.icon);
    setColor(target.kind === "folder" ? target.color : undefined);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [target, onClose]);

  if (!target || typeof document === "undefined") return null;

  const isFolder = target.kind === "folder";
  const effectiveColor = isFolder
    ? color || target.resolvedColor
    : "var(--accent)";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (isFolder) {
      onSaveFolder(target.id, {
        name: trimmed,
        icon,
        color,
      });
    } else {
      onSavePlaylist(target.id, {
        name: trimmed,
        icon,
      });
    }
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isFolder ? "Edit folder & icon" : "Edit playlist & icon"}
    >
      <div
        className="fixed inset-0 bg-black/50"
        onClick={onClose}
        aria-hidden="true"
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full sm:max-w-md max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: isFolder
                  ? `color-mix(in srgb, ${effectiveColor} 14%, transparent)`
                  : "var(--accent-soft)",
                borderColor: isFolder
                  ? `color-mix(in srgb, ${effectiveColor} 28%, transparent)`
                  : "color-mix(in srgb, var(--accent) 28%, transparent)",
                color: effectiveColor,
              }}
            >
              {icon ? (
                <DynamicIcon name={icon} className="w-4 h-4" />
              ) : isFolder ? (
                <Folder className="w-4 h-4" />
              ) : (
                <ListMusic className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <h2
                className="text-sm font-semibold truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {isFolder ? "Edit Folder & Icon" : "Edit Playlist & Icon"}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {/* Name Field */}
          <div className="space-y-1.5">
            <label
              htmlFor="streamer-edit-item-name"
              className="text-xs font-medium block"
              style={{ color: "var(--text-secondary)" }}
            >
              {isFolder ? "Folder name" : "Playlist name"}
            </label>
            <input
              id="streamer-edit-item-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isFolder ? "Folder name..." : "Playlist name..."}
              autoFocus
              className="w-full h-9 px-2.5 rounded-lg border text-sm outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {/* Folder Color Swatches */}
          {isFolder && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Folder color
                </span>
                {color && (
                  <button
                    type="button"
                    onClick={() => setColor(undefined)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Auto</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {STREAMER_FOLDER_COLOR_PALETTE.map((swatch) => {
                  const selected = color === swatch.color;
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      title={swatch.label}
                      aria-label={`Set folder color to ${swatch.label}`}
                      aria-pressed={selected}
                      onClick={() => setColor(swatch.color)}
                      className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                        selected ? "scale-110 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-elevated)]" : "opacity-85 hover:opacity-100 hover:scale-105"
                      }`}
                      style={{ backgroundColor: swatch.color }}
                    >
                      {selected && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Icon Picker */}
          <div className="space-y-2">
            <span
              className="text-xs font-medium block"
              style={{ color: "var(--text-secondary)" }}
            >
              Icon
            </span>
            <div
              className="p-2.5 rounded-xl border"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <IconPicker
                value={icon}
                onChange={(nextIcon) => setIcon(nextIcon)}
                onClear={() => setIcon(undefined)}
                allowClear
                clearLabel="Default"
                accentColor={isFolder ? effectiveColor : undefined}
                compact
                maxGridHeightClass="max-h-[210px]"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-4 py-3 border-t flex items-center justify-end gap-2 shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Save Changes</span>
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
};
