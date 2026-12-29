import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Search, X } from "lucide-react";

interface TiptapFindBarProps {
  open: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}

const MATCH_HIGHLIGHT_NAME = "kanso-find-match";
const ACTIVE_HIGHLIGHT_NAME = "kanso-find-active";

interface CssHighlightRegistry {
  set: (name: string, highlight: unknown) => void;
  delete: (name: string) => void;
}

function getCssHighlightRegistry(): {
  registry: CssHighlightRegistry;
  HighlightCtor: new (...ranges: Range[]) => unknown;
} | null {
  if (typeof window === "undefined") return null;
  const cssAny = (window as unknown as { CSS?: { highlights?: CssHighlightRegistry } }).CSS;
  const HighlightCtor = (
    window as unknown as { Highlight?: new (...ranges: Range[]) => unknown }
  ).Highlight;
  if (cssAny?.highlights && HighlightCtor) {
    return { registry: cssAny.highlights, HighlightCtor };
  }
  return null;
}

function clearHighlights() {
  const api = getCssHighlightRegistry();
  if (!api) return;
  api.registry.delete(MATCH_HIGHLIGHT_NAME);
  api.registry.delete(ACTIVE_HIGHLIGHT_NAME);
}

function collectTextRanges(root: HTMLElement, query: string): Range[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      // Skip our own find bar UI or hidden nodes
      if (parent.closest("[data-kanso-find-bar='true']")) {
        return NodeFilter.FILTER_REJECT;
      }
      if (
        parent.tagName === "SCRIPT" ||
        parent.tagName === "STYLE" ||
        !node.textContent
      ) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let current = walker.nextNode();
  while (current) {
    const text = current.textContent || "";
    const lower = text.toLowerCase();
    let idx = 0;
    while (idx <= lower.length - needle.length) {
      const hit = lower.indexOf(needle, idx);
      if (hit === -1) break;
      try {
        const range = document.createRange();
        range.setStart(current, hit);
        range.setEnd(current, hit + needle.length);
        ranges.push(range);
      } catch {
        // Skip invalid text offsets
      }
      idx = hit + Math.max(needle.length, 1);
      if (ranges.length >= 500) return ranges;
    }
    current = walker.nextNode();
  }
  return ranges;
}

function scrollRangeIntoView(range: Range) {
  const rect = range.getBoundingClientRect();
  const el =
    range.startContainer.nodeType === Node.ELEMENT_NODE
      ? (range.startContainer as HTMLElement)
      : range.startContainer.parentElement;
  if (!el) return;
  if (
    rect.width === 0 &&
    rect.height === 0 &&
    typeof el.scrollIntoView === "function"
  ) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  const margin = 96;
  if (rect.top < margin || rect.bottom > window.innerHeight - margin) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

export const TiptapFindBar: React.FC<TiptapFindBarProps> = ({
  open,
  containerRef,
  onClose,
}) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rangesRef = useRef<Range[]>([]);

  const applyHighlights = useCallback(
    (ranges: Range[], targetIdx: number, shouldScroll: boolean) => {
      const api = getCssHighlightRegistry();
      if (ranges.length === 0) {
        clearHighlights();
        return;
      }
      const safeIdx = ((targetIdx % ranges.length) + ranges.length) % ranges.length;
      const activeRange = ranges[safeIdx];

      if (api) {
        api.registry.set(MATCH_HIGHLIGHT_NAME, new api.HighlightCtor(...ranges));
        api.registry.set(
          ACTIVE_HIGHLIGHT_NAME,
          new api.HighlightCtor(activeRange),
        );
      } else {
        // Fallback for browsers without CSS Custom Highlight API
        try {
          const sel = window.getSelection();
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(activeRange);
          }
        } catch {
          // Ignore selection errors
        }
      }

      if (shouldScroll) {
        scrollRangeIntoView(activeRange);
      }
    },
    [],
  );

  // Focus input when opened, clear highlights when closed
  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    } else {
      clearHighlights();
      rangesRef.current = [];
      setMatchCount(0);
      setActiveIndex(0);
    }
    return () => {
      if (!open) return;
      clearHighlights();
    };
  }, [open]);

  // Re-scan DOM non-destructively whenever query changes while open
  useEffect(() => {
    if (!open) return;
    const root = containerRef.current;
    if (!root || !query.trim()) {
      rangesRef.current = [];
      setMatchCount(0);
      setActiveIndex(0);
      clearHighlights();
      return;
    }
    const contentRoot =
      (root.querySelector(".ProseMirror") as HTMLElement | null) ?? root;
    const ranges = collectTextRanges(contentRoot, query);
    rangesRef.current = ranges;
    setMatchCount(ranges.length);
    const nextIdx = ranges.length > 0 ? 0 : 0;
    setActiveIndex(nextIdx);
    applyHighlights(ranges, nextIdx, ranges.length > 0);
  }, [open, query, containerRef, applyHighlights]);

  const stepMatch = useCallback(
    (delta: number) => {
      const ranges = rangesRef.current;
      if (ranges.length === 0) return;
      const next =
        (((activeIndex + delta) % ranges.length) + ranges.length) %
        ranges.length;
      setActiveIndex(next);
      applyHighlights(ranges, next, true);
    },
    [activeIndex, applyHighlights],
  );

  if (!open) return null;

  return (
    <div
      data-kanso-find-bar="true"
      role="search"
      aria-label="Find in current item"
      className="sticky top-2 z-40 ml-auto mb-2 w-full sm:w-[300px] h-9 px-2.5 rounded-xl border flex items-center gap-1.5 shadow-sm"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        boxShadow: "var(--shadow-popover)",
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
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          } else if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            stepMatch(e.shiftKey ? -1 : 1);
          }
        }}
        placeholder="Find in item..."
        aria-label="Find text inside this item"
        className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
        style={{ color: "var(--text-primary)" }}
      />
      {query.trim() && (
        <span
          className="text-[10px] font-mono tabular-nums shrink-0 px-1"
          style={{
            color: matchCount > 0 ? "var(--text-secondary)" : "#dc2626",
          }}
        >
          {matchCount > 0 ? `${activeIndex + 1}/${matchCount}` : "0/0"}
        </span>
      )}
      <button
        type="button"
        onClick={() => stepMatch(-1)}
        disabled={matchCount === 0}
        aria-label="Previous match"
        title="Previous match (Shift+Enter)"
        className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed shrink-0"
        style={{ color: "var(--text-secondary)" }}
      >
        <ChevronUp className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => stepMatch(1)}
        disabled={matchCount === 0}
        aria-label="Next match"
        title="Next match (Enter)"
        className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed shrink-0"
        style={{ color: "var(--text-secondary)" }}
      >
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close find bar"
        title="Close (Esc)"
        className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
        style={{ color: "var(--text-muted)" }}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
