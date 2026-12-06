import React, { useEffect, useRef } from "react";
import type { ResumeCareerBank, ResumeRecord } from "../../types/resume";
import {
  MM_TO_PX,
  PAPER_DIMENSIONS_PX,
  resolveResumeData,
  RESUME_FONT_STACK_MAP,
  type ResolvedResumeSection,
} from "../../lib/resumeUtils";

export type ResumeCanvasTarget =
  | { kind: "header" }
  | { kind: "entry"; sectionId: string; entryId: string };

interface ResumePaperCanvasProps {
  resume: ResumeRecord;
  bank: ResumeCareerBank;
  showPageBreaks?: boolean;
  interactive?: boolean;
  selectedTarget?: ResumeCanvasTarget | null;
  onSelectHeader?: () => void;
  onSelectEntry?: (sectionId: string, entryId: string) => void;
  onMeasureHeight?: (heightPx: number, pageCount: number) => void;
  className?: string;
}

export const ResumePaperCanvas: React.FC<ResumePaperCanvasProps> = ({
  resume,
  bank,
  showPageBreaks = true,
  interactive = false,
  selectedTarget = null,
  onSelectHeader,
  onSelectEntry,
  onMeasureHeight,
  className = "",
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const { style } = resume;
  const paper = PAPER_DIMENSIONS_PX[style.paperSize] ?? PAPER_DIMENSIONS_PX.a4;
  const resolved = resolveResumeData(resume, bank);
  const accent = style.accentColor || "#3b6998";
  const fontStack =
    RESUME_FONT_STACK_MAP[style.fontFamily] ?? RESUME_FONT_STACK_MAP["dm-sans"];
  const paddingPx = Math.round(style.marginMm * MM_TO_PX);
  const baseFontPx = (style.fontSizePt * 96) / 72;

  useEffect(() => {
    const el = sheetRef.current;
    if (!el || !onMeasureHeight) return;

    const report = () => {
      const h = el.scrollHeight;
      const pages = Math.max(1, Math.ceil((h - 4) / paper.height));
      onMeasureHeight(h, pages);
    };

    report();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onMeasureHeight, paper.height, resume, bank]);

  const visibleSections = resolved.sections.filter(
    (s) => s.section.visible && s.entries.some((e) => e.entry.visible),
  );

  const showHeader = resolved.header && (resolved.headerSection?.visible ?? true);
  const headerSelected =
    interactive && selectedTarget?.kind === "header";

  const getInteractiveEntryProps = (sectionId: string, entryId: string) => {
    if (!interactive) return {};
    const isSelected =
      selectedTarget?.kind === "entry" && selectedTarget.entryId === entryId;
    return {
      onClick: (e: React.MouseEvent) => {
        e.stopPropagation();
        onSelectEntry?.(sectionId, entryId);
      },
      title: "Click to edit this piece",
      className: `cursor-pointer rounded-sm transition-shadow ${
        isSelected
          ? "ring-2 ring-sky-500/70 ring-offset-2 ring-offset-white bg-sky-500/[0.04]"
          : "hover:ring-1 hover:ring-sky-500/45 hover:ring-offset-2 hover:ring-offset-white"
      }`,
    };
  };

  const renderSectionBlock = (
    sec: ResolvedResumeSection,
    variant: "main" | "side",
  ) => {
    const visEntries = sec.entries.filter((e) => e.entry.visible);
    if (visEntries.length === 0) return null;

    const isEditorial = style.templateId === "minimal-editorial";
    const isModern = style.templateId === "modern-executive";

    return (
      <section
        key={sec.section.id}
        style={{ marginBottom: `${style.sectionGapPx}px` }}
        className="last:mb-0"
      >
        <div
          className="flex items-center gap-2 mb-1.5"
          style={{
            borderBottom: isEditorial
              ? "1px solid #d4d4d8"
              : isModern
                ? `1.5px solid ${accent}40`
                : `1px solid ${accent}`,
            paddingBottom: "2px",
          }}
        >
          <h2
            style={{
              fontSize: `${baseFontPx * (variant === "side" ? 0.92 : 1.02)}px`,
              fontWeight: 700,
              letterSpacing: isEditorial ? "0.08em" : "0.06em",
              textTransform: "uppercase",
              color: isEditorial ? "#18181b" : accent,
            }}
          >
            {sec.section.heading}
          </h2>
        </div>

        <div className="space-y-2">
          {visEntries.map((item) => {
            const interactiveProps = getInteractiveEntryProps(
              sec.section.id,
              item.entry.id,
            );

            if (sec.section.kind === "summary") {
              return (
                <p
                  key={item.entry.id}
                  {...interactiveProps}
                  style={{
                    fontSize: `${baseFontPx}px`,
                    lineHeight: style.lineHeight,
                    color: "#27272a",
                  }}
                >
                  {item.summary}
                </p>
              );
            }

            if (sec.section.kind === "skills") {
              return (
                <div
                  key={item.entry.id}
                  {...interactiveProps}
                  style={{ lineHeight: style.lineHeight }}
                >
                  {item.title && (
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: `${baseFontPx * 0.96}px`,
                        color: "#18181b",
                      }}
                    >
                      {item.title}
                      {item.tags.length > 0 || item.summary ? ": " : ""}
                    </span>
                  )}
                  <span
                    style={{
                      fontSize: `${baseFontPx * 0.94}px`,
                      color: "#3f3f46",
                    }}
                  >
                    {item.tags.length > 0
                      ? item.tags.join(", ")
                      : item.summary}
                  </span>
                </div>
              );
            }

            const rightParts =
              variant === "side"
                ? [item.dateText].filter(Boolean)
                : [item.location, item.dateText].filter(Boolean);

            return (
              <div
                key={item.entry.id}
                {...interactiveProps}
                className={`break-inside-avoid ${interactiveProps.className ?? ""}`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: `${baseFontPx * 1.02}px`,
                        color: "#18181b",
                      }}
                    >
                      {item.title}
                    </span>
                    {item.subtitle && variant !== "side" && (
                      <span
                        style={{
                          fontWeight: 500,
                          fontSize: `${baseFontPx * 0.98}px`,
                          color: "#3f3f46",
                        }}
                      >
                        {" — "}
                        {item.subtitle}
                      </span>
                    )}
                  </div>
                  {rightParts.length > 0 && (
                    <span
                      className="shrink-0 font-mono-tabular"
                      style={{
                        fontSize: `${baseFontPx * 0.86}px`,
                        color: "#52525b",
                      }}
                    >
                      {rightParts.join(" · ")}
                    </span>
                  )}
                </div>

                {item.subtitle && variant === "side" && (
                  <div
                    style={{
                      fontSize: `${baseFontPx * 0.92}px`,
                      color: "#52525b",
                    }}
                  >
                    {item.subtitle}
                  </div>
                )}

                {item.summary && (
                  <p
                    className="mt-0.5"
                    style={{
                      fontSize: `${baseFontPx * 0.96}px`,
                      lineHeight: style.lineHeight,
                      color: "#27272a",
                    }}
                  >
                    {item.summary}
                  </p>
                )}

                {item.visibleBullets.length > 0 && (
                  <ul
                    className="mt-1 pl-4 space-y-0.5 list-disc"
                    style={{
                      fontSize: `${baseFontPx * 0.96}px`,
                      lineHeight: style.lineHeight,
                      color: "#27272a",
                    }}
                  >
                    {item.visibleBullets.map((b) => (
                      <li key={b.id}>{b.text}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  const renderContactLine = (onDark = false) => {
    if (!resolved.header) return null;
    const h = resolved.header;
    const items = [
      h.location,
      h.email,
      h.phone,
      h.website,
      ...h.links.map((l) => l.label || l.url),
    ].filter(Boolean);

    if (items.length === 0) return null;
    return (
      <div
        className="flex flex-wrap gap-x-2.5 gap-y-0.5 mt-1"
        style={{
          justifyContent:
            style.headerAlign === "center" ? "center" : "flex-start",
          fontSize: `${baseFontPx * 0.88}px`,
          color: onDark ? "rgba(255,255,255,0.9)" : "#52525b",
        }}
      >
        {items.map((txt, i) => (
          <React.Fragment key={`${txt}-${i}`}>
            {i > 0 && <span aria-hidden="true">·</span>}
            <span>{txt}</span>
          </React.Fragment>
        ))}
      </div>
    );
  };

  const isEditorial = style.templateId === "minimal-editorial";
  const isModern = style.templateId === "modern-executive";
  const isTwoCol = style.templateId === "compact-two-col";

  const sideSections = isTwoCol
    ? visibleSections.filter(
        (s) =>
          (s.section.columnPlacement ??
            (s.section.kind === "skills" ||
            s.section.kind === "education" ||
            s.section.kind === "certifications" ||
            s.section.kind === "awards" ||
            s.section.kind === "links"
              ? "side"
              : "main")) === "side",
      )
    : [];

  const mainSections = isTwoCol
    ? visibleSections.filter((s) => !sideSections.includes(s))
    : visibleSections;

  return (
    <div
      ref={sheetRef}
      className={`kanso-resume-sheet relative bg-white text-[#18181b] shadow-md ${className}`}
      style={{
        width: `${paper.width}px`,
        minHeight: `${paper.height}px`,
        fontFamily: isEditorial
          ? "'Source Serif 4', Georgia, serif"
          : fontStack,
        fontSize: `${baseFontPx}px`,
        lineHeight: style.lineHeight,
        boxSizing: "border-box",
      }}
    >
      {/* Page break indicator lines (hidden on print) */}
      {showPageBreaks &&
        [1, 2, 3].map((pageIdx) => (
          <div
            key={pageIdx}
            aria-hidden="true"
            className="kanso-print-hide pointer-events-none absolute inset-x-0 border-t border-dashed border-amber-500/70 flex justify-end pr-2 z-10"
            style={{ top: `${paper.height * pageIdx}px` }}
          >
            <span className="-translate-y-2.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[9px] font-mono-tabular border border-amber-200">
              Page {pageIdx} break
            </span>
          </div>
        ))}

      {/* Modern Executive Banner Header */}
      {showHeader && isModern && resolved.header && (
        <header
          onClick={
            interactive
              ? (e) => {
                  e.stopPropagation();
                  onSelectHeader?.();
                }
              : undefined
          }
          title={interactive ? "Click to edit header & identity" : undefined}
          className={
            interactive
              ? `cursor-pointer transition-shadow ${
                  headerSelected
                    ? "ring-2 ring-sky-400 ring-inset"
                    : "hover:brightness-105"
                }`
              : undefined
          }
          style={{
            backgroundColor: accent,
            color: "#ffffff",
            padding: `${Math.max(18, paddingPx * 0.72)}px ${paddingPx}px`,
            textAlign: style.headerAlign === "center" ? "center" : "left",
          }}
        >
          <h1
            style={{
              fontSize: `${baseFontPx * 2.05}px`,
              fontWeight: 700,
              letterSpacing: "-0.02em",
              lineHeight: 1.15,
            }}
          >
            {resolved.header.fullName}
          </h1>
          {resolved.header.headline && (
            <div
              style={{
                fontSize: `${baseFontPx * 1.06}px`,
                color: "rgba(255,255,255,0.9)",
                marginTop: "3px",
              }}
            >
              {resolved.header.headline}
            </div>
          )}
          {renderContactLine(true)}
        </header>
      )}

      <div
        style={{
          padding: isModern
            ? `${Math.max(14, paddingPx * 0.65)}px ${paddingPx}px ${paddingPx}px`
            : `${paddingPx}px`,
        }}
      >
        {/* Classic ATS / Minimal Editorial / Two-Column Header */}
        {showHeader && !isModern && resolved.header && (
          <header
            onClick={
              interactive
                ? (e) => {
                    e.stopPropagation();
                    onSelectHeader?.();
                  }
                : undefined
            }
            title={interactive ? "Click to edit header & identity" : undefined}
            className={
              interactive
                ? `cursor-pointer rounded-sm transition-shadow ${
                    headerSelected
                      ? "ring-2 ring-sky-500/70 ring-offset-2 ring-offset-white"
                      : "hover:ring-1 hover:ring-sky-500/45 hover:ring-offset-2 hover:ring-offset-white"
                  }`
                : undefined
            }
            style={{
              textAlign: style.headerAlign === "center" ? "center" : "left",
              paddingBottom: "10px",
              marginBottom: `${style.sectionGapPx}px`,
              borderBottom: isEditorial
                ? "1px solid #d4d4d8"
                : `2px solid ${accent}`,
            }}
          >
            <h1
              style={{
                fontSize: `${baseFontPx * 2.05}px`,
                fontWeight: isEditorial ? 600 : 700,
                letterSpacing: "-0.02em",
                lineHeight: 1.15,
                color: isEditorial ? "#18181b" : accent,
              }}
            >
              {resolved.header.fullName}
            </h1>
            {resolved.header.headline && (
              <div
                style={{
                  fontSize: `${baseFontPx * 1.05}px`,
                  color: "#3f3f46",
                  marginTop: "2px",
                  fontWeight: 500,
                }}
              >
                {resolved.header.headline}
              </div>
            )}
            {renderContactLine(false)}
          </header>
        )}

        {isTwoCol ? (
          <div
            className="grid gap-6"
            style={{ gridTemplateColumns: "31% 1fr" }}
          >
            <aside
              className="rounded-md p-3 self-start"
              style={{ backgroundColor: `${accent}0d` }}
            >
              {sideSections.map((sec) => renderSectionBlock(sec, "side"))}
            </aside>
            <main>
              {mainSections.map((sec) => renderSectionBlock(sec, "main"))}
            </main>
          </div>
        ) : (
          <div>
            {mainSections.map((sec) => renderSectionBlock(sec, "main"))}
          </div>
        )}
      </div>
    </div>
  );
};
