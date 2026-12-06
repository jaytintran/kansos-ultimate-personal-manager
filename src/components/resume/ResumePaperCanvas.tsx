import React, { useEffect, useRef } from "react";
import type { ResumeCareerBank, ResumeRecord } from "../../types/resume";
import {
  isTwoColumnResumeTemplate,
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
  const headerSelected = interactive && selectedTarget?.kind === "header";

  const tpl = style.templateId;
  const isEditorial = tpl === "minimal-editorial";
  const isModern = tpl === "modern-executive";
  const isTwoColLeft = tpl === "compact-two-col";
  const isTwoColRight = tpl === "timeline-accent";
  const isTwoCol = isTwoColumnResumeTemplate(tpl);
  const isHarvard = tpl === "harvard-academic";
  const isJake = tpl === "jake-tech";
  const isSwiss = tpl === "swiss-grid";

  const getInteractiveEntryProps = (sectionId: string, entryId: string) => {
    if (!interactive) return {};
    const isSelected =
      selectedTarget?.kind === "entry" && selectedTarget.entryId === entryId;
    return {
      onClick: (e: React.MouseEvent) => {
        e.stopPropagation();
        onSelectEntry?.(sectionId, entryId);
      },
      title: "Click to focus & edit in center editor",
      className: `cursor-pointer rounded-sm transition-shadow ${
        isSelected
          ? "ring-2 ring-sky-500/75 ring-offset-2 ring-offset-white bg-sky-500/[0.05]"
          : "hover:ring-1 hover:ring-sky-500/45 hover:ring-offset-2 hover:ring-offset-white"
      }`,
    };
  };

  const renderEntriesList = (
    sec: ResolvedResumeSection,
    variant: "main" | "side",
  ) => {
    const visEntries = sec.entries.filter((e) => e.entry.visible);
    return (
      <div className={isJake ? "space-y-1.5" : "space-y-2"}>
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
                  {item.tags.length > 0 ? item.tags.join(", ") : item.summary}
                </span>
              </div>
            );
          }

          const rightParts =
            variant === "side"
              ? [item.dateText].filter(Boolean)
              : isHarvard || isJake
                ? [item.dateText, item.location].filter(Boolean)
                : [item.location, item.dateText].filter(Boolean);

          return (
            <div
              key={item.entry.id}
              {...interactiveProps}
              className={`break-inside-avoid ${interactiveProps.className ?? ""}`}
            >
              {isHarvard ? (
                <>
                  <div className="flex items-baseline justify-between gap-3">
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: `${baseFontPx * 1.02}px`,
                        color: "#111827",
                      }}
                    >
                      {item.subtitle || item.title}
                    </span>
                    {item.location && (
                      <span
                        style={{
                          fontSize: `${baseFontPx * 0.92}px`,
                          color: "#374151",
                        }}
                      >
                        {item.location}
                      </span>
                    )}
                  </div>
                  {(item.subtitle ? item.title : "") || item.dateText ? (
                    <div className="flex items-baseline justify-between gap-3">
                      <span
                        style={{
                          fontStyle: "italic",
                          fontSize: `${baseFontPx * 0.97}px`,
                          color: "#1f2937",
                        }}
                      >
                        {item.subtitle ? item.title : ""}
                      </span>
                      {item.dateText && (
                        <span
                          className="shrink-0 font-mono-tabular"
                          style={{
                            fontSize: `${baseFontPx * 0.88}px`,
                            color: "#4b5563",
                          }}
                        >
                          {item.dateText}
                        </span>
                      )}
                    </div>
                  ) : null}
                </>
              ) : (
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
                          fontWeight: isJake ? 400 : 500,
                          fontStyle: isJake ? "italic" : "normal",
                          fontSize: `${baseFontPx * 0.98}px`,
                          color: "#3f3f46",
                        }}
                      >
                        {isJake ? " | " : " — "}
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
              )}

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
                  className={`${isJake ? "mt-0.5" : "mt-1"} pl-4 space-y-0.5 list-disc`}
                  style={{
                    fontSize: `${baseFontPx * 0.95}px`,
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
    );
  };

  const renderSectionBlock = (
    sec: ResolvedResumeSection,
    variant: "main" | "side",
  ) => {
    const visEntries = sec.entries.filter((e) => e.entry.visible);
    if (visEntries.length === 0) return null;

    if (isSwiss && variant === "main") {
      return (
        <section
          key={sec.section.id}
          style={{ marginBottom: `${style.sectionGapPx}px` }}
          className="last:mb-0 grid grid-cols-[22%_1fr] gap-4 pt-2 border-t border-black/10 first:border-t-0 first:pt-0"
        >
          <div>
            <h2
              style={{
                fontSize: `${baseFontPx * 0.88}px`,
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: accent,
              }}
            >
              {sec.section.heading}
            </h2>
          </div>
          <div>{renderEntriesList(sec, variant)}</div>
        </section>
      );
    }

    return (
      <section
        key={sec.section.id}
        style={{ marginBottom: `${style.sectionGapPx}px` }}
        className="last:mb-0"
      >
        <div
          className="flex items-center gap-2 mb-1.5"
          style={{
            borderBottom:
              isEditorial || isHarvard
                ? "1px solid #d4d4d8"
                : isJake
                  ? "1px solid #18181b"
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
              letterSpacing: isEditorial || isHarvard ? "0.08em" : "0.06em",
              textTransform: isHarvard ? "uppercase" : "uppercase",
              color:
                isEditorial || isHarvard || isJake ? "#18181b" : accent,
            }}
          >
            {sec.section.heading}
          </h2>
        </div>

        {renderEntriesList(sec, variant)}
      </section>
    );
  };

  const renderContactLine = (onDark = false, centeredOverride?: boolean) => {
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
    const centered = centeredOverride ?? style.headerAlign === "center";
    return (
      <div
        className="flex flex-wrap gap-x-2.5 gap-y-0.5 mt-1"
        style={{
          justifyContent: centered ? "center" : "flex-start",
          fontSize: `${baseFontPx * 0.88}px`,
          color: onDark ? "rgba(255,255,255,0.9)" : "#52525b",
        }}
      >
        {items.map((txt, i) => (
          <React.Fragment key={`${txt}-${i}`}>
            {i > 0 && <span aria-hidden="true">{isJake ? "|" : "·"}</span>}
            <span>{txt}</span>
          </React.Fragment>
        ))}
      </div>
    );
  };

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

  const effectiveHeaderCentered =
    isHarvard || isJake || style.headerAlign === "center";

  const resolvedFontFamily =
    isEditorial || isHarvard
      ? "'Source Serif 4', Georgia, serif"
      : fontStack;

  return (
    <div
      ref={sheetRef}
      className={`kanso-resume-sheet relative bg-white text-[#18181b] shadow-md ${className}`}
      style={{
        width: `${paper.width}px`,
        minHeight: `${paper.height}px`,
        fontFamily: resolvedFontFamily,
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
        {/* Standard / Harvard / Jake / Swiss / Two-Col Header */}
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
              textAlign: effectiveHeaderCentered ? "center" : "left",
              paddingBottom: isJake ? "6px" : "10px",
              marginBottom: `${style.sectionGapPx}px`,
              borderBottom:
                isEditorial || isHarvard
                  ? "1px solid #d4d4d8"
                  : isJake
                    ? "none"
                    : isSwiss
                      ? `2px solid ${accent}`
                      : `2px solid ${accent}`,
            }}
          >
            <h1
              style={{
                fontSize: `${baseFontPx * (isJake ? 2.15 : 2.05)}px`,
                fontWeight: isEditorial || isHarvard ? 600 : 700,
                letterSpacing: isSwiss ? "-0.03em" : "-0.02em",
                lineHeight: 1.15,
                color:
                  isEditorial || isHarvard || isJake ? "#18181b" : accent,
              }}
            >
              {resolved.header.fullName}
            </h1>
            {resolved.header.headline && (
              <div
                style={{
                  fontSize: `${baseFontPx * 1.03}px`,
                  color: "#3f3f46",
                  marginTop: "2px",
                  fontWeight: 500,
                }}
              >
                {resolved.header.headline}
              </div>
            )}
            {renderContactLine(false, effectiveHeaderCentered)}
          </header>
        )}

        {isTwoColLeft ? (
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
        ) : isTwoColRight ? (
          <div
            className="grid gap-6"
            style={{ gridTemplateColumns: "1fr 31%" }}
          >
            <main>
              {mainSections.map((sec) => renderSectionBlock(sec, "main"))}
            </main>
            <aside
              className="rounded-md p-3 self-start"
              style={{ backgroundColor: `${accent}0d` }}
            >
              {sideSections.map((sec) => renderSectionBlock(sec, "side"))}
            </aside>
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
