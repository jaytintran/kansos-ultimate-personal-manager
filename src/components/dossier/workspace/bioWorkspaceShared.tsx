import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowRight, Link2, Menu, X } from "lucide-react";
import type { DossierResume } from "../../../types/dossier";

export interface BioUsageEntry {
  id: string;
  title: string;
  targetRole: string;
  linked: boolean;
}

/**
 * Single-pass index mapping every referenced Bio ID (header, summary, timeline,
 * project, custom item, or custom section) to the resumes using it.
 */
export function buildBioUsageIndex(
  resumes: DossierResume[],
): Map<string, BioUsageEntry[]> {
  const index = new Map<string, BioUsageEntry[]>();

  const pushUnique = (key: string, entry: BioUsageEntry) => {
    if (!key) return;
    let list = index.get(key);
    if (!list) {
      list = [];
      index.set(key, list);
    }
    if (!list.some((x) => x.id === entry.id)) {
      list.push(entry);
    }
  };

  for (const res of resumes) {
    if (res.header.bioHeaderId) {
      pushUnique(res.header.bioHeaderId, {
        id: res.id,
        title: res.title,
        targetRole: res.targetRole,
        linked: Boolean(res.header.linkWithBio),
      });
    }

    for (const sec of res.sections) {
      if (sec.bioCustomSectionId) {
        pushUnique(sec.bioCustomSectionId, {
          id: res.id,
          title: res.title,
          targetRole: res.targetRole,
          linked: true,
        });
      }
      for (const item of sec.items) {
        if ("bioSourceId" in item && item.bioSourceId) {
          pushUnique(item.bioSourceId, {
            id: res.id,
            title: res.title,
            targetRole: res.targetRole,
            linked: Boolean(item.linkWithBio),
          });
        }
        if ("bioCustomSectionId" in item && item.bioCustomSectionId) {
          pushUnique(item.bioCustomSectionId, {
            id: res.id,
            title: res.title,
            targetRole: res.targetRole,
            linked: Boolean(item.linkWithBio),
          });
        }
      }
    }
  }

  return index;
}

export function reorderById<T extends { id: string }>(
  arr: T[],
  draggedId: string,
  targetId: string,
  position: "before" | "after",
): T[] {
  const fromIdx = arr.findIndex((x) => x.id === draggedId);
  const targetIdx = arr.findIndex((x) => x.id === targetId);
  if (fromIdx < 0 || targetIdx < 0 || draggedId === targetId) return arr;
  const next = [...arr];
  const [picked] = next.splice(fromIdx, 1);
  const adjustedTarget = next.findIndex((x) => x.id === targetId);
  if (adjustedTarget < 0) return arr;
  const insertIdx = position === "before" ? adjustedTarget : adjustedTarget + 1;
  next.splice(insertIdx, 0, picked);
  return next;
}

export function moveArrayItem<T>(arr: T[], from: number, to: number): T[] {
  if (
    from < 0 ||
    from >= arr.length ||
    to < 0 ||
    to >= arr.length ||
    from === to
  ) {
    return arr;
  }
  const next = [...arr];
  const [picked] = next.splice(from, 1);
  next.splice(to, 0, picked);
  return next;
}

/**
 * Compact usage count pill with click-to-open popover listing linked resumes.
 */
export const BioUsagePill = memo<{
  entries: BioUsageEntry[] | undefined;
  onOpenResume: (resumeId: string) => void;
  compact?: boolean;
}>(({ entries, onOpenResume, compact = false }) => {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);
  const count = entries?.length ?? 0;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (count === 0) {
    return compact ? null : (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] tabular-nums shrink-0"
        style={{
          backgroundColor: "var(--bg-canvas)",
          color: "var(--text-muted)",
        }}
      >
        Unused
      </span>
    );
  }

  return (
    <div ref={popRef} className="relative shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center gap-1 rounded-md border tabular-nums font-medium cursor-pointer transition-colors hover:bg-[var(--accent-soft)] ${
          compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
        }`}
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
          color: "var(--accent)",
        }}
        title={`Used in ${count} resume${count === 1 ? "" : "s"}`}
      >
        <Link2 className={compact ? "w-2.5 h-2.5" : "w-3 h-3"} />
        <span>{compact ? count : `Used in ${count}`}</span>
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full mt-1.5 w-60 rounded-xl border shadow-lg p-1.5 z-50 space-y-0.5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            Linked Resumes ({count})
          </div>
          {entries?.map((res) => (
            <button
              key={res.id}
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenResume(res.id);
              }}
              className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left text-xs hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
            >
              <div className="min-w-0">
                <div
                  className="font-medium truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {res.title || "Untitled Resume"}
                </div>
                {res.targetRole && (
                  <div
                    className="text-[11px] truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {res.targetRole}
                  </div>
                )}
              </div>
              <ArrowRight
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
BioUsagePill.displayName = "BioUsagePill";

export const FieldLabel: React.FC<{
  children: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
}> = ({ children, htmlFor, hint }) => (
  <div className="flex items-baseline justify-between gap-2 mb-1">
    <label
      htmlFor={htmlFor}
      className="text-[11px] font-medium"
      style={{ color: "var(--text-muted)" }}
    >
      {children}
    </label>
    {hint && (
      <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
        {hint}
      </span>
    )}
  </div>
);

/**
 * Single-line text input backed by a local draft with debounced commit and
 * immediate flush on blur/Enter/unmount so parent Bio + resume propagation
 * never fires on every keystroke.
 */
export const DraftInput: React.FC<{
  value: string;
  onCommit: (next: string) => void;
  placeholder?: string;
  type?: string;
  className?: string;
  style?: React.CSSProperties;
  delayMs?: number;
  id?: string;
  ariaLabel?: string;
}> = ({
  value,
  onCommit,
  placeholder,
  type = "text",
  className = "",
  style,
  delayMs = 350,
  id,
  ariaLabel,
}) => {
  const [draft, setDraft] = useState(value);
  const focusedRef = useRef(false);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef(value);
  const latestValueRef = useRef(value);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;
  latestValueRef.current = value;
  const timerRef = useRef<number | null>(null);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (dirtyRef.current && latestDraftRef.current !== latestValueRef.current) {
      dirtyRef.current = false;
      onCommitRef.current(latestDraftRef.current);
    } else {
      dirtyRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(value);
      latestDraftRef.current = value;
      dirtyRef.current = false;
    }
  }, [value]);

  useEffect(() => () => flush(), [flush]);

  const handleChange = (next: string) => {
    setDraft(next);
    latestDraftRef.current = next;
    dirtyRef.current = true;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (dirtyRef.current && latestDraftRef.current !== latestValueRef.current) {
        dirtyRef.current = false;
        onCommitRef.current(latestDraftRef.current);
      }
    }, delayMs);
  };

  return (
    <input
      id={id}
      type={type}
      value={draft}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={() => {
        focusedRef.current = false;
        flush();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          flush();
        }
      }}
      className={`w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] transition-colors ${className}`}
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-canvas)",
        color: "var(--text-primary)",
        ...style,
      }}
    />
  );
};

/**
 * Auto-growing multi-line textarea backed by a local draft with debounced
 * commit and immediate flush on blur/unmount.
 */
export const DraftTextarea: React.FC<{
  value: string;
  onCommit: (next: string) => void;
  placeholder?: string;
  minRows?: number;
  className?: string;
  style?: React.CSSProperties;
  delayMs?: number;
  id?: string;
  ariaLabel?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>, flush: () => void) => void;
  autoFocus?: boolean;
}> = ({
  value,
  onCommit,
  placeholder,
  minRows = 1,
  className = "",
  style,
  delayMs = 350,
  id,
  ariaLabel,
  onKeyDown,
  autoFocus,
}) => {
  const [draft, setDraft] = useState(value);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const focusedRef = useRef(false);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef(value);
  const latestValueRef = useRef(value);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;
  latestValueRef.current = value;
  const timerRef = useRef<number | null>(null);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (dirtyRef.current && latestDraftRef.current !== latestValueRef.current) {
      dirtyRef.current = false;
      onCommitRef.current(latestDraftRef.current);
    } else {
      dirtyRef.current = false;
    }
  }, []);

  const syncHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minRows * 22 + 12)}px`;
  }, [minRows]);

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(value);
      latestDraftRef.current = value;
      dirtyRef.current = false;
    }
  }, [value]);

  useLayoutEffect(() => {
    syncHeight();
  }, [draft, syncHeight]);

  useEffect(() => {
    window.addEventListener("resize", syncHeight);
    return () => {
      window.removeEventListener("resize", syncHeight);
      flush();
    };
  }, [flush, syncHeight]);

  const handleChange = (next: string) => {
    setDraft(next);
    latestDraftRef.current = next;
    dirtyRef.current = true;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (dirtyRef.current && latestDraftRef.current !== latestValueRef.current) {
        dirtyRef.current = false;
        onCommitRef.current(latestDraftRef.current);
      }
    }, delayMs);
  };

  return (
    <textarea
      ref={textareaRef}
      id={id}
      rows={minRows}
      autoFocus={autoFocus}
      value={draft}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={() => {
        focusedRef.current = false;
        flush();
      }}
      onKeyDown={(e) => {
        if (onKeyDown) onKeyDown(e, flush);
      }}
      className={`w-full px-3 py-2 rounded-lg border text-xs leading-relaxed resize-none overflow-hidden bg-transparent focus:outline-none focus:border-[var(--accent)] transition-colors ${className}`}
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-canvas)",
        color: "var(--text-primary)",
        ...style,
      }}
    />
  );
};

/**
 * Full-width, full-height 2-pane workspace shell shared across every Bio tab:
 * - Left directory sidebar (sticky 288px on lg+, slide-over drawer on mobile)
 * - Right independent-scroll editor/overview canvas
 */
export const BioTwoPaneShell: React.FC<{
  mobileLabel: string;
  sidebar: React.ReactNode;
  children: React.ReactNode;
  mobileOpen: boolean;
  onSetMobileOpen: (open: boolean) => void;
  toolbarExtra?: React.ReactNode;
}> = ({
  mobileLabel,
  sidebar,
  children,
  mobileOpen,
  onSetMobileOpen,
  toolbarExtra,
}) => (
  <div className="relative flex-1 min-h-0 w-full flex overflow-hidden">
    {/* Desktop sticky left pane */}
    <aside
      className="hidden lg:flex w-[280px] xl:w-[300px] shrink-0 flex-col border-r min-h-0 overflow-hidden"
      style={{
        backgroundColor: "var(--bg-surface-subtle)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {sidebar}
    </aside>

    {/* Mobile slide-over drawer */}
    {mobileOpen && (
      <div className="fixed inset-0 z-50 lg:hidden flex">
        <div
          className="absolute inset-0 bg-black/40"
          onClick={() => onSetMobileOpen(false)}
          aria-hidden="true"
        />
        <aside
          className="relative w-[300px] max-w-[85vw] h-full flex flex-col border-r shadow-xl z-10 overflow-hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="shrink-0 h-10 px-3 border-b flex items-center justify-between"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="text-xs font-semibold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {mobileLabel}
            </span>
            <button
              type="button"
              onClick={() => onSetMobileOpen(false)}
              className="p-1 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              aria-label="Close directory"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {sidebar}
          </div>
        </aside>
      </div>
    )}

    {/* Right canvas */}
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
      {/* Compact mobile directory trigger bar */}
      <div
        className="lg:hidden shrink-0 h-10 px-3 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => onSetMobileOpen(true)}
          className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <Menu className="w-3.5 h-3.5" />
          <span>{mobileLabel}</span>
        </button>
        {toolbarExtra}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        {children}
      </div>
    </div>
  </div>
);

export interface BioListDragItem {
  id: string;
  label: string;
}

export type BioListDropTarget =
  | { kind: "row"; targetId: string; position: "before" | "after" }
  | { kind: "bucket"; bucketId: string };

/**
 * Fast pointer-based drag-and-drop hook for Bio 2-pane left directories.
 * Supports reordering rows AND dropping rows onto optional bucket targets
 * (e.g., Experience/Education tracks) with a clean floating pill.
 */
export function useBioListDnd({
  enabled = true,
  onReorderRow,
  onDropOnBucket,
}: {
  enabled?: boolean;
  onReorderRow: (draggedId: string, targetId: string, pos: "before" | "after") => void;
  onDropOnBucket?: (draggedId: string, bucketId: string) => void;
}) {
  const [activeDrag, setActiveDrag] = useState<{
    item: BioListDragItem;
    x: number;
    y: number;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<BioListDropTarget | null>(null);

  const rowRefs = useRef(new Map<string, HTMLElement>());
  const bucketRefs = useRef(new Map<string, HTMLElement>());
  const dropTargetRef = useRef<BioListDropTarget | null>(null);
  const onReorderRef = useRef(onReorderRow);
  const onBucketRef = useRef(onDropOnBucket);
  onReorderRef.current = onReorderRow;
  onBucketRef.current = onDropOnBucket;

  const registerRowRef = useCallback((id: string, el: HTMLElement | null) => {
    if (el) rowRefs.current.set(id, el);
    else rowRefs.current.delete(id);
  }, []);

  const registerBucketRef = useCallback((id: string, el: HTMLElement | null) => {
    if (el) bucketRefs.current.set(id, el);
    else bucketRefs.current.delete(id);
  }, []);

  const startDrag = useCallback(
    (item: BioListDragItem, e: React.PointerEvent) => {
      if (!enabled || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;

      const hitTest = (x: number, y: number): BioListDropTarget | null => {
        // Check bucket targets first (tracks)
        if (onBucketRef.current) {
          for (const [bucketId, el] of bucketRefs.current.entries()) {
            const rect = el.getBoundingClientRect();
            if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
              return { kind: "bucket", bucketId };
            }
          }
        }
        for (const [targetId, el] of rowRefs.current.entries()) {
          if (targetId === item.id) continue;
          const rect = el.getBoundingClientRect();
          if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
            const position: "before" | "after" =
              y < rect.top + rect.height / 2 ? "before" : "after";
            return { kind: "row", targetId, position };
          }
        }
        return null;
      };

      const onMove = (ev: PointerEvent) => {
        if (!dragging) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
          dragging = true;
        }
        setActiveDrag({ item, x: ev.clientX, y: ev.clientY });
        const hit = hitTest(ev.clientX, ev.clientY);
        dropTargetRef.current = hit;
        setDropTarget(hit);
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        if (dragging && dropTargetRef.current) {
          const dt = dropTargetRef.current;
          if (dt.kind === "bucket") {
            onBucketRef.current?.(item.id, dt.bucketId);
          } else {
            onReorderRef.current(item.id, dt.targetId, dt.position);
          }
        }
        dropTargetRef.current = null;
        setActiveDrag(null);
        setDropTarget(null);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [enabled],
  );

  const dragGhost = activeDrag ? (
    <div
      className="fixed z-[9999] pointer-events-none px-2.5 py-1.5 rounded-lg border shadow-lg text-xs font-medium max-w-[220px] truncate"
      style={{
        left: activeDrag.x + 12,
        top: activeDrag.y + 12,
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--accent)",
        color: "var(--text-primary)",
      }}
    >
      {activeDrag.item.label}
    </div>
  ) : null;

  return {
    activeDrag,
    dropTarget,
    registerRowRef,
    registerBucketRef,
    startDrag,
    dragGhost,
  };
}
