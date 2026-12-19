import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CornerDownRight, ListChecks, Search, X } from "lucide-react";
import {
  AUTOFOCUS_TYPE_META,
  getAutofocusEntryType,
  getTaskSubtaskCounts,
} from "../../lib/autofocusUtils";
import type { Entry } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

export interface AutofocusNestModalState {
  sourceIds: string[];
  skippedCount?: number;
}

interface FocusAutofocusNestModalProps {
  state: AutofocusNestModalState | null;
  entries: Entry[];
  onClose: () => void;
  onSelectTarget: (sourceIds: string[], targetId: string) => void;
}

export const FocusAutofocusNestModal: React.FC<
  FocusAutofocusNestModalProps
> = ({ state, entries, onClose, onSelectTarget }) => {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(Boolean(state), BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!state) return;
    setQuery("");
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [state, onClose]);

  const candidates = useMemo(() => {
    if (!state) return [];
    const sourceSet = new Set(state.sourceIds);
    const q = query.trim().toLowerCase();
    return entries
      .filter(
        (e) =>
          e.source === "autofocus" &&
          !e.archived &&
          !e.completed &&
          getAutofocusEntryType(e) === "t" &&
          !sourceSet.has(e.id),
      )
      .filter((e) => !q || e.title.toLowerCase().includes(q));
  }, [state, entries, query]);

  if (!state || typeof document === "undefined") return null;

  const sourceCount = state.sourceIds.length;
  const firstSourceTitle =
    sourceCount === 1
      ? entries.find((e) => e.id === state.sourceIds[0])?.title
      : undefined;

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Nest into task"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full sm:max-w-md max-h-[82dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border overflow-hidden animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2 pb-1 shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>

        <div
          className="px-4 py-3 border-b flex items-start justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold flex items-center gap-1.5">
              <CornerDownRight
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span>
                Nest {sourceCount === 1 ? "item" : `${sourceCount} [t] tasks`}{" "}
                into…
              </span>
            </h3>
            <p
              className="text-[11.5px] mt-0.5 truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {firstSourceTitle
                ? `"${firstSourceTitle}" → inner checklist (item removed)`
                : "Absorbs titles as checklist steps and removes source tasks."}
              {state.skippedCount && state.skippedCount > 0
                ? ` · ${state.skippedCount} non-[t] skipped`
                : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className="px-4 py-2.5 border-b shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="flex items-center gap-2 h-9 px-2.5 rounded-xl border"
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
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search open [t] tasks..."
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="opacity-65 hover:opacity-100 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-2">
          {candidates.length === 0 ? (
            <div
              className="px-3 py-8 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching open [t] tasks found.
            </div>
          ) : (
            candidates.map((target) => {
              const counts = getTaskSubtaskCounts(target.subtasks);
              return (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => {
                    onSelectTarget(state.sourceIds, target.id);
                    onClose();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-subtle)] flex items-center justify-between gap-2 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span
                      className="font-mono font-bold text-[11px] shrink-0"
                      style={{ color: AUTOFOCUS_TYPE_META.t.accentCss }}
                    >
                      [t]
                    </span>
                    <span className="text-xs font-medium truncate">
                      {target.title}
                    </span>
                  </span>
                  {counts.total > 0 && (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[10.5px] shrink-0"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <ListChecks className="w-3 h-3" />
                      <span>
                        {counts.done}/{counts.total}
                      </span>
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
