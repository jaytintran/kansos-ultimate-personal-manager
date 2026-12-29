import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Keyboard,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import type {
  KeyboardShortcutActionId,
  KeyboardShortcutsMap,
} from "../../types";
import {
  countCustomShortcuts,
  findShortcutConflicts,
  formatShortcutDisplay,
  formatShortcutTokens,
  getBrowserRiskWarning,
  KEYBOARD_SHORTCUT_DEFINITIONS,
  KEYBOARD_SHORTCUT_MAP,
  resolveShortcutBinding,
  SHORTCUT_SCOPE_META,
  shortcutFromKeyboardEvent,
  type ShortcutScope,
} from "../../lib/keyboardShortcuts";

interface ShortcutsSettingsPanelProps {
  shortcuts?: KeyboardShortcutsMap;
  onUpdateShortcuts: (next: KeyboardShortcutsMap | undefined) => void;
  onToast: (text: string, tone?: "neutral" | "success" | "error") => void;
}

const SCOPE_ORDER: ShortcutScope[] = ["global", "navigation", "editor"];

export const ShortcutsSettingsPanel: React.FC<ShortcutsSettingsPanelProps> = ({
  shortcuts,
  onUpdateShortcuts,
  onToast,
}) => {
  const [search, setSearch] = useState("");
  const [recordingId, setRecordingId] =
    useState<KeyboardShortcutActionId | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    actionId: KeyboardShortcutActionId;
    binding: string;
    conflictsWith: KeyboardShortcutActionId[];
  } | null>(null);

  const customCount = useMemo(
    () => countCustomShortcuts(shortcuts),
    [shortcuts],
  );

  const applyBinding = (
    actionId: KeyboardShortcutActionId,
    nextBinding: string | null,
  ) => {
    const def = KEYBOARD_SHORTCUT_MAP[actionId];
    const nextMap: KeyboardShortcutsMap = { ...(shortcuts || {}) };
    if (nextBinding === def.defaultBinding) {
      delete nextMap[actionId];
    } else {
      nextMap[actionId] = nextBinding;
    }
    const hasAny = Object.keys(nextMap).length > 0;
    onUpdateShortcuts(hasAny ? nextMap : undefined);
  };

  const handleSwapConflict = (
    actionId: KeyboardShortcutActionId,
    binding: string,
    otherId: KeyboardShortcutActionId,
  ) => {
    const currentForAction = resolveShortcutBinding(actionId, shortcuts);
    const nextMap: KeyboardShortcutsMap = { ...(shortcuts || {}) };

    const setOrDelete = (
      id: KeyboardShortcutActionId,
      value: string | null,
    ) => {
      if (value === KEYBOARD_SHORTCUT_MAP[id].defaultBinding) {
        delete nextMap[id];
      } else {
        nextMap[id] = value;
      }
    };

    setOrDelete(actionId, binding);
    setOrDelete(otherId, currentForAction);
    onUpdateShortcuts(Object.keys(nextMap).length > 0 ? nextMap : undefined);
    setPendingConflict(null);
    onToast(
      `Swapped ${KEYBOARD_SHORTCUT_MAP[actionId].label} & ${KEYBOARD_SHORTCUT_MAP[otherId].label}`,
      "success",
    );
  };

  const handleReplaceConflict = (
    actionId: KeyboardShortcutActionId,
    binding: string,
    conflictIds: KeyboardShortcutActionId[],
  ) => {
    const nextMap: KeyboardShortcutsMap = { ...(shortcuts || {}) };
    const setOrDelete = (
      id: KeyboardShortcutActionId,
      value: string | null,
    ) => {
      if (value === KEYBOARD_SHORTCUT_MAP[id].defaultBinding) {
        delete nextMap[id];
      } else {
        nextMap[id] = value;
      }
    };
    for (const cid of conflictIds) {
      setOrDelete(cid, null);
    }
    setOrDelete(actionId, binding);
    onUpdateShortcuts(Object.keys(nextMap).length > 0 ? nextMap : undefined);
    setPendingConflict(null);
    onToast(
      `Assigned ${formatShortcutDisplay(binding)} to ${KEYBOARD_SHORTCUT_MAP[actionId].label}`,
      "success",
    );
  };

  // Capture keystrokes while recording a binding
  useEffect(() => {
    if (!recordingId) return;

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setRecordingId(null);
        setRecordError(null);
        return;
      }

      if (
        (e.key === "Backspace" || e.key === "Delete") &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey
      ) {
        applyBinding(recordingId, null);
        setRecordingId(null);
        setRecordError(null);
        setPendingConflict(null);
        onToast(
          `Cleared shortcut for ${KEYBOARD_SHORTCUT_MAP[recordingId].label}`,
          "neutral",
        );
        return;
      }

      const combo = shortcutFromKeyboardEvent(e);
      if (!combo) {
        if (
          ![
            "Control",
            "Meta",
            "Shift",
            "Alt",
            "OS",
          ].includes(e.key)
        ) {
          setRecordError(
            "Include Ctrl/⌘, Alt, or use an F-key (e.g. Ctrl+F, Ctrl+Shift+F).",
          );
        }
        return;
      }

      const conflicts = findShortcutConflicts(recordingId, combo, shortcuts);
      setRecordingId(null);
      setRecordError(null);
      if (conflicts.length > 0) {
        setPendingConflict({
          actionId: recordingId,
          binding: combo,
          conflictsWith: conflicts.map((c) => c.id),
        });
        return;
      }
      setPendingConflict(null);
      applyBinding(recordingId, combo);
      onToast(
        `${KEYBOARD_SHORTCUT_MAP[recordingId].label} set to ${formatShortcutDisplay(combo)}`,
        "success",
      );
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingId, shortcuts]);

  const query = search.trim().toLowerCase();
  const filteredDefs = useMemo(() => {
    if (!query) return KEYBOARD_SHORTCUT_DEFINITIONS;
    return KEYBOARD_SHORTCUT_DEFINITIONS.filter((def) => {
      const effective = resolveShortcutBinding(def.id, shortcuts);
      const display = formatShortcutDisplay(effective).toLowerCase();
      return (
        def.label.toLowerCase().includes(query) ||
        def.description.toLowerCase().includes(query) ||
        def.appliesTo.toLowerCase().includes(query) ||
        display.includes(query)
      );
    });
  }, [query, shortcuts]);

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold">Keyboard Shortcuts</div>
          <div
            className="text-xs mt-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            {customCount > 0
              ? `${customCount} customized · Syncs across devices`
              : "Using defaults · Syncs across devices"}
          </div>
        </div>

        <button
          type="button"
          disabled={customCount === 0}
          onClick={() => {
            onUpdateShortcuts(undefined);
            setPendingConflict(null);
            setRecordingId(null);
            onToast("Restored default keyboard shortcuts", "success");
          }}
          className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset All</span>
        </button>
      </div>

      {/* Search Filter */}
      <div
        className="h-9 px-3 rounded-xl border flex items-center gap-2"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <Search
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: "var(--text-muted)" }}
        />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search shortcuts..."
          aria-label="Search keyboard shortcuts"
          className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
          style={{ color: "var(--text-primary)" }}
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            aria-label="Clear shortcut search"
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Recording hint / error banner */}
      {recordingId && (
        <div
          className="px-3 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--text-primary)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Keyboard
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span className="truncate">
              Press a new shortcut for{" "}
              <strong>{KEYBOARD_SHORTCUT_MAP[recordingId].label}</strong> (Esc
              cancel, Backspace unbind)
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setRecordingId(null);
              setRecordError(null);
            }}
            className="text-[11px] font-semibold underline cursor-pointer shrink-0"
            style={{ color: "var(--accent)" }}
          >
            Cancel
          </button>
        </div>
      )}

      {recordError && (
        <div
          className="px-3 py-2 rounded-xl border text-xs flex items-center gap-2"
          style={{
            backgroundColor: "color-mix(in srgb, #f59e0b 10%, transparent)",
            borderColor: "color-mix(in srgb, #f59e0b 35%, transparent)",
            color: "var(--text-primary)",
          }}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
          <span>{recordError}</span>
        </div>
      )}

      {/* Pending conflict resolver */}
      {pendingConflict && (
        <div
          className="p-3 rounded-xl border space-y-2.5"
          style={{
            backgroundColor: "color-mix(in srgb, #f59e0b 10%, transparent)",
            borderColor: "color-mix(in srgb, #f59e0b 40%, transparent)",
          }}
        >
          <div className="flex items-start gap-2 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
            <div className="min-w-0">
              <div className="font-semibold">
                {formatShortcutDisplay(pendingConflict.binding)} is already used
              </div>
              <p
                className="text-[11px] mt-0.5"
                style={{ color: "var(--text-secondary)" }}
              >
                Currently assigned to{" "}
                <strong>
                  {pendingConflict.conflictsWith
                    .map((id) => KEYBOARD_SHORTCUT_MAP[id].label)
                    .join(", ")}
                </strong>
                . Choose how to resolve:
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-6">
            {pendingConflict.conflictsWith.length === 1 && (
              <button
                type="button"
                onClick={() =>
                  handleSwapConflict(
                    pendingConflict.actionId,
                    pendingConflict.binding,
                    pendingConflict.conflictsWith[0],
                  )
                }
                className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Swap</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                handleReplaceConflict(
                  pendingConflict.actionId,
                  pendingConflict.binding,
                  pendingConflict.conflictsWith,
                )
              }
              className="h-7 px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              Replace &amp; Unbind Other
            </button>
            <button
              type="button"
              onClick={() => setPendingConflict(null)}
              className="h-7 px-2 rounded-lg text-[11px] font-medium cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Scope Groups */}
      {filteredDefs.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed py-10 px-4 text-center text-xs"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          No matching shortcuts.
        </div>
      ) : (
        SCOPE_ORDER.map((scope) => {
          const defs = filteredDefs.filter((d) => d.scope === scope);
          if (defs.length === 0) return null;
          const meta = SHORTCUT_SCOPE_META[scope];

          return (
            <div
              key={scope}
              className="rounded-xl border overflow-hidden"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="text-xs font-semibold">{meta.label}</span>
                <span
                  className="text-[11px] truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {meta.description}
                </span>
              </div>

              <div
                className="divide-y"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {defs.map((def) => {
                  const effective = resolveShortcutBinding(def.id, shortcuts);
                  const isCustom = effective !== def.defaultBinding;
                  const isRecording = recordingId === def.id;
                  const tokens = formatShortcutTokens(effective);
                  const conflicts = findShortcutConflicts(
                    def.id,
                    effective,
                    shortcuts,
                  );
                  const riskWarning = getBrowserRiskWarning(effective);

                  return (
                    <div
                      key={def.id}
                      className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold">
                            {def.label}
                          </span>
                          <span
                            className="text-[10px] px-1.5 py-0.5 rounded font-medium"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              color: "var(--text-muted)",
                            }}
                          >
                            {def.appliesTo}
                          </span>
                        </div>
                        <p
                          className="text-[11px] leading-snug"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {def.description}
                        </p>
                        {conflicts.length > 0 && (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 pt-0.5">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>
                              Conflicts with{" "}
                              {conflicts.map((c) => c.label).join(", ")}
                            </span>
                          </div>
                        )}
                        {riskWarning && (
                          <div
                            className="text-[11px] flex items-center gap-1 pt-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <AlertTriangle className="w-3 h-3 shrink-0 text-amber-500" />
                            <span>{riskWarning}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRecordError(null);
                            setPendingConflict(null);
                            setRecordingId(isRecording ? null : def.id);
                          }}
                          title="Click to record a new keyboard shortcut"
                          className="h-8 px-2.5 rounded-lg border inline-flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: isRecording
                              ? "var(--accent-soft)"
                              : "var(--bg-canvas)",
                            borderColor: isRecording
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: isRecording
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          {isRecording ? (
                            <span className="text-[11px] font-semibold">
                              Press keys…
                            </span>
                          ) : tokens.length > 0 ? (
                            <span className="inline-flex items-center gap-0.5">
                              {tokens.map((tok, i) => (
                                <kbd
                                  key={`${tok}-${i}`}
                                  className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold leading-none"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-strong)",
                                    color: "var(--text-primary)",
                                  }}
                                >
                                  {tok}
                                </kbd>
                              ))}
                            </span>
                          ) : (
                            <span
                              className="text-[11px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Unbound
                            </span>
                          )}
                        </button>

                        {isCustom && (
                          <button
                            type="button"
                            onClick={() => {
                              applyBinding(def.id, def.defaultBinding);
                              setPendingConflict(null);
                              onToast(
                                `Reset ${def.label} to ${formatShortcutDisplay(def.defaultBinding)}`,
                                "neutral",
                              );
                            }}
                            title={`Reset to ${formatShortcutDisplay(def.defaultBinding)}`}
                            aria-label={`Reset ${def.label} shortcut`}
                            className="h-8 w-8 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-muted)",
                            }}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}

      <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
        On mobile touch devices without a hardware keyboard, use the in-app
        search buttons. Click any shortcut above to rebind it, press Esc to
        cancel, or Backspace to unbind.
      </p>
    </div>
  );
};
