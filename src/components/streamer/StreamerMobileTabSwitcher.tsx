import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Library,
  ListMusic,
  MonitorPlay,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import type { StackSlot, StreamItem, StreamPreset } from "../../types";
import { DynamicIcon } from "../IconLibrary";

interface StreamerMobileTabSwitcherProps {
  open: boolean;
  onClose: () => void;
  presets: StreamPreset[];
  openPresetIds: string[];
  scratchTabOpen: boolean;
  scratchSlots: StackSlot[];
  activeTabKey: string | null;
  playingCountByTab: Record<string, number>;
  streamById: Map<string, StreamItem>;
  onSelectTab: (tabKey: string) => void;
  onCloseTab: (tabKey: string) => void;
  onCloseAllTabs: () => void;
  onCreateNewTab: () => void;
  onOpenPlaylistsDrawer: () => void;
}

interface TabCardPreviewItem {
  tabKey: string;
  label: string;
  icon?: string;
  isScratch: boolean;
  streamIds: string[];
  playingCount: number;
}

export const StreamerMobileTabSwitcher: React.FC<
  StreamerMobileTabSwitcherProps
> = ({
  open,
  onClose,
  presets,
  openPresetIds,
  scratchTabOpen,
  scratchSlots,
  activeTabKey,
  playingCountByTab,
  streamById,
  onSelectTab,
  onCloseTab,
  onCloseAllTabs,
  onCreateNewTab,
  onOpenPlaylistsDrawer,
}) => {
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const presetMap = new Map<string, StreamPreset>();
  for (const p of presets) presetMap.set(p.id, p);

  const cards: TabCardPreviewItem[] = [];
  if (scratchTabOpen) {
    cards.push({
      tabKey: "scratch",
      label: "Scratch Mix",
      isScratch: true,
      streamIds: scratchSlots.map((s) => s.streamId),
      playingCount: playingCountByTab["scratch"] || 0,
    });
  }
  for (const id of openPresetIds) {
    const preset = presetMap.get(id);
    if (!preset) continue;
    const ids =
      preset.slots && preset.slots.length > 0
        ? preset.slots.map((s) => s.streamId)
        : preset.streamIds;
    cards.push({
      tabKey: preset.id,
      label: preset.name,
      icon: preset.icon,
      isScratch: false,
      streamIds: ids,
      playingCount: playingCountByTab[preset.id] || 0,
    });
  }

  const renderPreviewBox = (card: TabCardPreviewItem) => {
    const previewStreams = card.streamIds
      .map((sid) => streamById.get(sid))
      .filter((s): s is StreamItem => Boolean(s))
      .slice(0, 4);

    if (previewStreams.length === 0) {
      return (
        <div
          className="w-full h-full flex flex-col items-center justify-center gap-1.5"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <MonitorPlay className="w-6 h-6 opacity-55" />
          <span className="text-[11px] font-medium">Empty</span>
        </div>
      );
    }

    const renderThumb = (stream: StreamItem, idx: number) => {
      const broken = brokenThumbs[stream.id];
      if (!stream.thumbnailUrl || broken) {
        return (
          <div
            key={`${stream.id}-${idx}`}
            className="w-full h-full flex items-center justify-center overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <MonitorPlay className="w-5 h-5 opacity-60" />
          </div>
        );
      }
      return (
        <div
          key={`${stream.id}-${idx}`}
          className="w-full h-full overflow-hidden"
          style={{ backgroundColor: "var(--bg-surface-subtle)" }}
        >
          <img
            src={stream.thumbnailUrl}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() =>
              setBrokenThumbs((prev) =>
                prev[stream.id] ? prev : { ...prev, [stream.id]: true },
              )
            }
            className="w-full h-full object-cover"
          />
        </div>
      );
    };

    if (previewStreams.length === 1) {
      return renderThumb(previewStreams[0], 0);
    }
    if (previewStreams.length === 2) {
      return (
        <div className="w-full h-full grid grid-cols-2 gap-0.5">
          {previewStreams.map((s, i) => renderThumb(s, i))}
        </div>
      );
    }
    return (
      <div className="w-full h-full grid grid-cols-2 grid-rows-2 gap-0.5">
        {previewStreams.map((s, i) => renderThumb(s, i))}
      </div>
    );
  };

  return createPortal(
    <div
      className="md:hidden fixed inset-0 z-[80] flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Open tabs switcher"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Top Bar */}
      <div
        className="h-13 px-3.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <h2
            className="text-base font-semibold tracking-tight"
            style={{ color: "var(--text-primary)" }}
          >
            Tabs
          </h2>
          <span
            className="h-5 min-w-[20px] px-1.5 rounded-md border text-[11px] font-semibold tabular-nums inline-flex items-center justify-center"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {cards.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {cards.length > 1 && (
            <button
              type="button"
              onClick={onCloseAllTabs}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Close all</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg text-xs font-semibold hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            Done
          </button>
        </div>
      </div>

      {/* Card Grid (Chrome / Brave Mobile style) */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5">
        {cards.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 gap-3">
            <div
              className="w-12 h-12 rounded-2xl border flex items-center justify-center"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <ListMusic className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p
                className="text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                No open tabs
              </p>
              <p
                className="text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Start a new playlist tab or open one from Playlists.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPlaylistsDrawer();
                }}
                className="h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Library className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                <span>Playlists</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCreateNewTab();
                  onClose();
                }}
                className="h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Tab</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 pb-4">
            {cards.map((card) => {
              const isActive = activeTabKey === card.tabKey;
              const streamCount = card.streamIds.length;
              return (
                <div
                  key={card.tabKey}
                  className={`rounded-xl border overflow-hidden flex flex-col transition-colors ${
                    isActive ? "ring-2 ring-[var(--accent)]" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: isActive
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  {/* Card Header Bar (Browser Tab Title + Close X) */}
                  <div
                    className="h-9 pl-2.5 pr-1 flex items-center gap-1.5 border-b shrink-0"
                    style={{
                      backgroundColor: isActive
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab(card.tabKey);
                        onClose();
                      }}
                      className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                    >
                      {card.isScratch ? (
                        <SlidersHorizontal
                          className="w-3.5 h-3.5 shrink-0"
                          style={{
                            color: isActive
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        />
                      ) : card.icon ? (
                        <DynamicIcon
                          name={card.icon}
                          className="w-3.5 h-3.5 shrink-0"
                          style={{
                            color: isActive
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        />
                      ) : (
                        <ListMusic
                          className="w-3.5 h-3.5 shrink-0"
                          style={{
                            color: isActive
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        />
                      )}
                      <span
                        className={`text-xs truncate ${
                          isActive ? "font-semibold" : "font-medium"
                        }`}
                        style={{
                          color: isActive
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                      >
                        {card.label}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(card.tabKey);
                      }}
                      aria-label={`Close ${card.label}`}
                      className="h-7 w-7 rounded-md flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Preview Box */}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTab(card.tabKey);
                      onClose();
                    }}
                    className="relative aspect-[4/3] w-full overflow-hidden cursor-pointer text-left"
                    style={{ backgroundColor: "var(--bg-surface-subtle)" }}
                    aria-label={`Switch to ${card.label}`}
                  >
                    {renderPreviewBox(card)}

                    {/* Bottom overlay badges */}
                    <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1 pointer-events-none">
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums"
                        style={{
                          backgroundColor: "rgba(0, 0, 0, 0.65)",
                          color: "#fff",
                        }}
                      >
                        {streamCount} {streamCount === 1 ? "stream" : "streams"}
                      </span>

                      {card.playingCount > 0 && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                          <span>Playing</span>
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div
        className="px-3.5 py-2.5 border-t flex items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenPlaylistsDrawer();
          }}
          className="h-10 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <Library className="w-4 h-4" style={{ color: "var(--accent)" }} />
          <span>Playlists</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onCreateNewTab();
            onClose();
          }}
          className="h-10 flex-1 max-w-[200px] px-4 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          <Plus className="w-4 h-4" />
          <span>New Tab</span>
        </button>
      </div>
    </div>,
    document.body,
  );
};
