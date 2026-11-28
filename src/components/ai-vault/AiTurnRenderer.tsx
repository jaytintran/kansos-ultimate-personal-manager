import React, { useEffect, useMemo, useRef, useState } from "react";
import { common, createLowlight } from "lowlight";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Highlighter,
  Maximize2,
  Minimize2,
  Trash2,
  WrapText,
  X,
} from "lucide-react";
import type {
  AiMarginAnnotation,
  AiMarginAnnotationColor,
} from "../../types/aiVault";
import { HIGHLIGHT_COLORS } from "./aiVaultUiUtils";

const lowlight = createLowlight(common);

const LANGUAGE_ALIASES: Record<string, string> = {
  js: "javascript",
  ts: "typescript",
  jsx: "javascript",
  tsx: "typescript",
  py: "python",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  yml: "yaml",
  md: "markdown",
  cs: "csharp",
  "c#": "csharp",
  "c++": "cpp",
};

interface HastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: { className?: string[] };
  children?: HastNode[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderHast(node: HastNode): string {
  if (node.type === "text") return escapeHtml(node.value || "");
  if (node.type === "element" && node.tagName) {
    const cls = node.properties?.className?.join(" ");
    const attr = cls ? ` class="${escapeHtml(cls)}"` : "";
    const inner = (node.children || []).map(renderHast).join("");
    return `<${node.tagName}${attr}>${inner}</${node.tagName}>`;
  }
  if (node.children) return node.children.map(renderHast).join("");
  return "";
}

function highlightCode(code: string, lang?: string | null): string {
  const rawLang = (lang || "").trim().toLowerCase();
  if (
    !rawLang ||
    rawLang === "plaintext" ||
    rawLang === "text" ||
    rawLang === "plain" ||
    rawLang === "math"
  ) {
    return escapeHtml(code);
  }
  const resolved = LANGUAGE_ALIASES[rawLang] || rawLang;
  try {
    if (lowlight.registered(resolved)) {
      const tree = lowlight.highlight(resolved, code) as unknown as HastNode;
      return renderHast(tree);
    }
    const auto = lowlight.highlightAuto(code) as unknown as HastNode;
    return renderHast(auto);
  } catch {
    return escapeHtml(code);
  }
}

function sanitizeTableStyle(rawStyle: string, tagName: string): string {
  const safeDecls: string[] = [];
  for (const decl of rawStyle.split(";")) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx <= 0) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim().toLowerCase();
    if (!val || /url\(|expression\(|javascript:/i.test(val)) continue;
    if ((tagName === "th" || tagName === "td") && prop === "text-align") {
      if (val === "left" || val === "center" || val === "right") {
        safeDecls.push(`text-align: ${val}`);
      }
    } else if (
      (tagName === "table" || tagName === "col") &&
      (prop === "width" || prop === "min-width")
    ) {
      if (/^\d+(?:\.\d+)?(px|%)$/.test(val)) {
        safeDecls.push(`${prop}: ${val}`);
      }
    }
  }
  return safeDecls.join("; ");
}

type TurnRenderSegment =
  | { kind: "html"; html: string; hasTable: boolean }
  | { kind: "code"; language: string; code: string; highlightedHtml: string };

function sanitizeHtmlElementTree(root: HTMLElement): void {
  root
    .querySelectorAll("script, style, iframe, object, embed, link")
    .forEach((el) => el.remove());
  root.querySelectorAll("*").forEach((el) => {
    const tag = el.tagName.toLowerCase();
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const trimmedVal = attr.value.trim().toLowerCase();
      if (
        name.startsWith("on") ||
        ((name === "href" || name === "src") &&
          (trimmedVal.startsWith("javascript:") ||
            trimmedVal.startsWith("vbscript:") ||
            (name === "href" && trimmedVal.startsWith("data:"))))
      ) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (name === "style") {
        if (tag === "table" || tag === "col" || tag === "th" || tag === "td") {
          const safeStyle = sanitizeTableStyle(attr.value, tag);
          if (safeStyle) el.setAttribute("style", safeStyle);
          else el.removeAttribute("style");
        } else {
          el.removeAttribute("style");
        }
      }
    }

    if (tag === "a") {
      const href = (el.getAttribute("href") || "").trim();
      if (href) {
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
      }
    }

    if ((tag === "th" || tag === "td") && !el.getAttribute("style")) {
      const legacyAlign = (el.getAttribute("align") || "")
        .trim()
        .toLowerCase();
      if (
        legacyAlign === "left" ||
        legacyAlign === "center" ||
        legacyAlign === "right"
      ) {
        el.setAttribute("style", `text-align: ${legacyAlign}`);
      }
    }
  });

  const tables = Array.from(root.querySelectorAll("table"));
  tables.forEach((table) => {
    const parent = table.parentElement;
    const alreadyWrapped =
      parent &&
      (parent.classList.contains("tableWrapper") ||
        parent.classList.contains("kanso-table-wrap"));
    if (!alreadyWrapped && parent) {
      const wrapper = root.ownerDocument.createElement("div");
      wrapper.className = "kanso-table-wrap";
      parent.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    }
  });
}

function splitTurnHtmlIntoSegments(
  rawHtml: string,
  turnId: string,
  activeAnnotationId: string | null,
): TurnRenderSegment[] {
  if (!rawHtml || !rawHtml.trim()) return [];
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return [{ kind: "html", html: rawHtml, hasTable: /<table\b/i.test(rawHtml) }];
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, "text/html");
    sanitizeHtmlElementTree(doc.body);

    let hIdx = 0;
    doc.body.querySelectorAll("h1, h2, h3").forEach((h) => {
      h.setAttribute("data-ai-heading-id", `${turnId}::h${hIdx}`);
      hIdx += 1;
    });

    if (activeAnnotationId) {
      doc.body
        .querySelectorAll(`mark[data-annotation-id="${activeAnnotationId}"]`)
        .forEach((m) => m.classList.add("kanso-mark-active"));
    }

    const segments: TurnRenderSegment[] = [];
    let htmlBuffer: string[] = [];

    const flushHtml = () => {
      if (htmlBuffer.length === 0) return;
      const joined = htmlBuffer.join("");
      htmlBuffer = [];
      if (joined.trim()) {
        segments.push({
          kind: "html",
          html: joined,
          hasTable: /<table\b/i.test(joined),
        });
      }
    };

    for (const child of Array.from(doc.body.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        if (el.tagName.toLowerCase() === "pre") {
          flushHtml();
          const codeEl = el.querySelector("code");
          const preLang = el.getAttribute("data-language");
          const codeClass = codeEl?.getAttribute("class") || "";
          const classMatch = codeClass.match(/language-([a-z0-9+#-]+)/i);
          const lang = preLang || classMatch?.[1] || "plaintext";
          const codeText = codeEl ? codeEl.textContent || "" : el.textContent || "";
          segments.push({
            kind: "code",
            language: lang,
            code: codeText,
            highlightedHtml: highlightCode(codeText, lang),
          });
          continue;
        }
        htmlBuffer.push(el.outerHTML);
      } else if (child.nodeType === Node.TEXT_NODE && child.textContent?.trim()) {
        htmlBuffer.push(`<p>${escapeHtml(child.textContent)}</p>`);
      }
    }
    flushHtml();
    return segments;
  } catch {
    return [{ kind: "html", html: rawHtml, hasTable: /<table\b/i.test(rawHtml) }];
  }
}

interface InteractiveCodeBlockProps {
  language: string;
  code: string;
  highlightedHtml: string;
  onRequestEdit?: () => void;
}

const InteractiveCodeBlock: React.FC<InteractiveCodeBlockProps> = ({
  language,
  code,
  highlightedHtml,
  onRequestEdit,
}) => {
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const lineCount = useMemo(() => (code ? code.split("\n").length : 1), [code]);
  const isVeryLong = lineCount > 32;
  const [collapsed, setCollapsed] = useState(false);
  const [expandedLong, setExpandedLong] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div
      className="kanso-code-block-shell my-3 rounded-xl border overflow-hidden"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="flex items-center justify-between gap-2 px-3 py-1.5 border-b text-[11px] select-none"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="font-mono font-semibold"
            style={{ color: "var(--text-secondary)" }}
          >
            {language || "plaintext"}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[10.5px]">
            {lineCount} {lineCount === 1 ? "line" : "lines"}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setWrapped((v) => !v)}
            className="h-6 px-2 rounded-md inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: wrapped ? "var(--accent-soft)" : "transparent",
              color: wrapped ? "var(--accent)" : "var(--text-muted)",
            }}
            title={wrapped ? "Disable word wrap" : "Enable word wrap"}
          >
            <WrapText className="w-3 h-3" />
            <span className="hidden sm:inline">Wrap</span>
          </button>

          {isVeryLong && !collapsed && (
            <button
              type="button"
              onClick={() => setExpandedLong((v) => !v)}
              className="h-6 px-2 rounded-md inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
              style={{
                color: expandedLong ? "var(--accent)" : "var(--text-muted)",
              }}
              title={expandedLong ? "Fold long block" : "Expand all lines"}
            >
              {expandedLong ? (
                <Minimize2 className="w-3 h-3" />
              ) : (
                <Maximize2 className="w-3 h-3" />
              )}
              <span className="hidden sm:inline">
                {expandedLong ? "Fold" : "Full"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="h-6 px-2 rounded-md inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
            style={{ color: "var(--text-muted)" }}
            title={collapsed ? "Expand code" : "Collapse code"}
          >
            {collapsed ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronUp className="w-3 h-3" />
            )}
            <span className="hidden sm:inline">
              {collapsed ? "Show" : "Hide"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="h-6 px-2 rounded-md inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
            style={{ color: copied ? "var(--accent)" : "var(--text-muted)" }}
            title="Copy code"
          >
            {copied ? (
              <Check className="w-3 h-3" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className={isVeryLong && !expandedLong ? "kanso-code-fade relative" : ""}>
          <pre
            data-language={language}
            onDoubleClick={onRequestEdit}
            className={`!m-0 !border-0 !rounded-none ${
              wrapped
                ? "whitespace-pre-wrap break-words overflow-x-hidden"
                : "overflow-x-auto"
            }`}
          >
            <code
              className={`language-${language} ${
                wrapped ? "whitespace-pre-wrap break-words" : ""
              }`}
              dangerouslySetInnerHTML={{ __html: highlightedHtml }}
            />
          </pre>

          {isVeryLong && !expandedLong && (
            <div className="absolute bottom-2 inset-x-0 flex justify-center z-10 pointer-events-none">
              <button
                type="button"
                onClick={() => setExpandedLong(true)}
                className="pointer-events-auto h-7 px-3 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <Maximize2 className="w-3 h-3" />
                <span>Show all {lineCount} lines</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface AiTurnRendererProps {
  turnId: string;
  html: string;
  activeAnnotationId: string | null;
  annotations?: AiMarginAnnotation[];
  onSelectAnnotation?: (annotationId: string) => void;
  onUpdateAnnotation?: (annId: string, patch: Partial<AiMarginAnnotation>) => void;
  onDeleteAnnotation?: (annId: string) => void;
  onOpenHighlightsInspector?: () => void;
  onOpenNote?: (noteId: string, title?: string) => void;
  onAnnotateQuote?: (quoteText: string, color: AiMarginAnnotationColor) => void;
  onRequestEdit?: () => void;
}

export const AiTurnRenderer: React.FC<AiTurnRendererProps> = ({
  turnId,
  html,
  activeAnnotationId,
  annotations = [],
  onSelectAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onOpenHighlightsInspector,
  onOpenNote,
  onAnnotateQuote,
  onRequestEdit,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [readSelection, setReadSelection] = useState<{
    quote: string;
    top: number;
    left: number;
  } | null>(null);

  const [markPopover, setMarkPopover] = useState<{
    annotationId: string;
    top: number;
    left: number;
  } | null>(null);

  const segments = useMemo(
    () => splitTurnHtmlIntoSegments(html, turnId, activeAnnotationId),
    [html, turnId, activeAnnotationId],
  );

  const activeMarkAnnotation = useMemo(
    () =>
      markPopover
        ? annotations.find((a) => a.id === markPopover.annotationId) ?? null
        : null,
    [annotations, markPopover],
  );

  useEffect(() => {
    if (!readSelection && !markPopover) return;
    const dismissScroll = () => {
      setReadSelection(null);
      setMarkPopover(null);
    };
    window.addEventListener("scroll", dismissScroll, true);
    return () => window.removeEventListener("scroll", dismissScroll, true);
  }, [readSelection, markPopover]);

  useEffect(() => {
    if (!markPopover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMarkPopover(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [markPopover]);

  const handleMouseUp = () => {
    if (!onAnnotateQuote || typeof window === "undefined") return;
    const sel = window.getSelection();
    const root = containerRef.current;
    if (!sel || sel.isCollapsed || !root) {
      setReadSelection(null);
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2 || !root.contains(sel.anchorNode)) {
      setReadSelection(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;
    const clampedLeft = Math.max(
      110,
      Math.min(window.innerWidth - 110, rect.left + rect.width / 2),
    );
    const top = rect.top < 56 ? rect.bottom + 8 : rect.top - 42;
    setMarkPopover(null);
    setReadSelection({
      quote: text,
      top,
      left: clampedLeft,
    });
  };

  const handleProseClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const markEl = target.closest(
      "mark[data-annotation-id]",
    ) as HTMLElement | null;
    if (markEl) {
      const aid = markEl.getAttribute("data-annotation-id");
      if (aid) {
        e.stopPropagation();
        onSelectAnnotation?.(aid);
        const rect = markEl.getBoundingClientRect();
        const clampedLeft = Math.max(
          155,
          Math.min(window.innerWidth - 155, rect.left + rect.width / 2),
        );
        const top =
          rect.bottom + 180 > window.innerHeight
            ? Math.max(16, rect.top - 175)
            : rect.bottom + 8;
        setMarkPopover({ annotationId: aid, top, left: clampedLeft });
        return;
      }
    }

    const wikiEl = target.closest("[data-wiki-note-id]") as HTMLElement | null;
    if (wikiEl && onOpenNote) {
      e.preventDefault();
      e.stopPropagation();
      const noteId = wikiEl.getAttribute("data-wiki-note-id");
      const title = wikiEl.textContent || undefined;
      if (noteId) onOpenNote(noteId, title);
      return;
    }

    if (target.closest("a, button, input")) {
      return;
    }

    // Ignore click-to-edit when user just finished dragging a highlight selection
    const sel = typeof window !== "undefined" ? window.getSelection() : null;
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      return;
    }

    onRequestEdit?.();
  };

  if (segments.length === 0) {
    return (
      <p
        onClick={(e) => {
          e.stopPropagation();
          onRequestEdit?.();
        }}
        className="text-sm italic cursor-text py-1"
        style={{ color: "var(--text-muted)" }}
      >
        Click to write content...
      </p>
    );
  }

  return (
    <div
      ref={containerRef}
      onMouseUp={handleMouseUp}
      onClick={handleProseClick}
      className="relative cursor-text"
    >
      {segments.map((seg, idx) =>
        seg.kind === "code" ? (
          <InteractiveCodeBlock
            key={`${turnId}-code-${idx}`}
            language={seg.language}
            code={seg.code}
            highlightedHtml={seg.highlightedHtml}
            onRequestEdit={onRequestEdit}
          />
        ) : (
          <div
            key={`${turnId}-html-${idx}`}
            className={`kanso-rich-content kanso-ai-prose ${
              seg.hasTable ? "kanso-rich-has-table" : ""
            }`}
            dangerouslySetInnerHTML={{ __html: seg.html }}
          />
        ),
      )}

      {readSelection && onAnnotateQuote && (
        <div
          className="fixed z-50 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border"
          style={{
            top: readSelection.top,
            left: readSelection.left,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => e.stopPropagation()}
        >
          <span
            className="inline-flex items-center gap-1 text-[11px] font-medium pr-1"
            style={{ color: "var(--text-secondary)" }}
          >
            <Highlighter
              className="w-3 h-3"
              style={{ color: "var(--accent)" }}
            />
            <span>Highlight</span>
          </span>
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                const quote = readSelection.quote;
                setReadSelection(null);
                window.getSelection()?.removeAllRanges();
                onAnnotateQuote(quote, c.id);
              }}
              title={`Highlight ${c.label} & add takeaway`}
              aria-label={`Highlight ${c.label}`}
              className="w-5 h-5 rounded-full border border-black/15 cursor-pointer hover:scale-110 transition-transform"
              style={{ backgroundColor: c.swatch }}
            />
          ))}
        </div>
      )}

      {markPopover && activeMarkAnnotation && (
        <div
          className="fixed z-50 -translate-x-1/2 w-[300px] rounded-xl border p-3 space-y-2 text-xs"
          style={{
            top: markPopover.top,
            left: markPopover.left,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onUpdateAnnotation?.(activeMarkAnnotation.id, {
                      color: c.id,
                    })
                  }
                  aria-label={`Highlight color ${c.label}`}
                  className="w-3.5 h-3.5 rounded-full cursor-pointer"
                  style={{
                    backgroundColor: c.swatch,
                    outline:
                      activeMarkAnnotation.color === c.id
                        ? "1.5px solid var(--text-primary)"
                        : "none",
                    outlineOffset: "1px",
                  }}
                />
              ))}
            </div>

            <div className="flex items-center gap-1">
              {onOpenHighlightsInspector && (
                <button
                  type="button"
                  onClick={() => {
                    setMarkPopover(null);
                    onOpenHighlightsInspector();
                  }}
                  className="h-6 px-1.5 rounded text-[11px] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  All highlights
                </button>
              )}
              {onDeleteAnnotation && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteAnnotation(activeMarkAnnotation.id);
                    setMarkPopover(null);
                  }}
                  aria-label="Delete highlight"
                  className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setMarkPopover(null)}
                aria-label="Close highlight popover"
                className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <p
            className="text-[11px] italic line-clamp-2"
            style={{ color: "var(--text-muted)" }}
          >
            &ldquo;{activeMarkAnnotation.quoteText}&rdquo;
          </p>

          <textarea
            value={activeMarkAnnotation.comment}
            onChange={(e) =>
              onUpdateAnnotation?.(activeMarkAnnotation.id, {
                comment: e.target.value,
              })
            }
            placeholder="Write your takeaway note..."
            rows={2}
            autoFocus
            className="w-full p-2 rounded-lg border text-xs outline-none focus:border-[var(--accent)] resize-y"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>
      )}
    </div>
  );
};
