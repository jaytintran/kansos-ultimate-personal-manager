import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type {
  DossierResume,
  ResumeCustomItem,
  ResumeDisplayConfig,
  ResumeExperienceItem,
  ResumeHeaderData,
  ResumeProjectItem,
  ResumeSection,
  ResumeSkillItem,
  ResumeSummaryItem,
} from "../../types/dossier";
import {
  getPaperDimensionsPx,
  isTwoColumnTemplate,
  RESUME_FONT_PAIRINGS,
  TEMPLATE_META_MAP,
} from "../../lib/dossierUtils";

export type ResumeFocusTarget =
  | { kind: "header" }
  | { kind: "section"; sectionId: string; itemId?: string };

export type ResumeZoomMode = "fit" | "0.75" | "1" | "1.25";

interface ResumePaperCanvasProps {
  resume: DossierResume;
  currentPage?: number;
  zoomMode?: ResumeZoomMode;
  fixedScale?: number;
  showGuides?: boolean;
  interactive?: boolean;
  activeFocusSectionId?: string | null;
  activeFocusItemId?: string | null;
  onPageCountChange?: (count: number) => void;
  onFocusBlock?: (target: ResumeFocusTarget) => void;
}

const MM_TO_PX = 96 / 25.4;

function mmToPx(mm: number): number {
  return Math.round(mm * MM_TO_PX);
}

function getInkColors(inkTone: ResumeDisplayConfig["inkTone"]): {
  primary: string;
  secondary: string;
  muted: string;
  rule: string;
} {
  if (inkTone === "pure-black") {
    return {
      primary: "#0a0a0a",
      secondary: "#262626",
      muted: "#525252",
      rule: "#d4d4d4",
    };
  }
  if (inkTone === "slate") {
    return {
      primary: "#0f172a",
      secondary: "#334155",
      muted: "#64748b",
      rule: "#cbd5e1",
    };
  }
  return {
    primary: "#18181b",
    secondary: "#3f3f46",
    muted: "#71717a",
    rule: "#e4e4e7",
  };
}

interface MeasuredBlock {
  key: string;
  column: "header" | "main" | "side";
  sectionId?: string;
  itemId?: string;
  pageBreakBefore?: boolean;
  isHeadingOnly?: boolean;
  render: () => React.ReactNode;
}

interface PageLayoutPlan {
  totalPages: number;
  // For single-column templates, mainPages holds all body blocks; sidePages is empty.
  // For two-column templates, mainPages holds main column blocks, sidePages holds side column blocks.
  mainPages: string[][];
  sidePages: string[][];
}

function paginateBlocks(
  blocks: MeasuredBlock[],
  heights: Record<string, number>,
  pageCapacityPx: number,
  gapPx: number,
): string[][] {
  if (blocks.length === 0) return [[]];

  const pages: string[][] = [[]];
  let usedHeight = 0;

  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const h = heights[blk.key] ?? 24;
    const currentPageArr = pages[pages.length - 1];
    const neededHeight = currentPageArr.length === 0 ? h : h + gapPx;

    if (blk.pageBreakBefore && currentPageArr.length > 0) {
      pages.push([blk.key]);
      usedHeight = h;
      continue;
    }

    if (currentPageArr.length > 0 && usedHeight + neededHeight > pageCapacityPx) {
      pages.push([blk.key]);
      usedHeight = h;
    } else {
      currentPageArr.push(blk.key);
      usedHeight += neededHeight;
    }
  }

  return pages;
}

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r)) return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r)) return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(30, 58, 138, ${alpha})`;
}

function getInitials(name: string): string {
  const parts = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "YN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function renderContactMiniSvg(kind: "mail" | "phone" | "pin" | "link", color: string) {
  const common = {
    width: 10,
    height: 10,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: color,
    strokeWidth: 2.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    style: { flexShrink: 0, display: "inline-block" },
  };
  if (kind === "mail") {
    return (
      <svg {...common}>
        <rect width="20" height="16" x="2" y="4" rx="2" />
        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
      </svg>
    );
  }
  if (kind === "phone") {
    return (
      <svg {...common}>
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.81.37 1.6.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c1.21.33 2 .58 2.81.7A2 2 0 0 1 22 16.92z" />
      </svg>
    );
  }
  if (kind === "pin") {
    return (
      <svg {...common}>
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
      <path d="M2 12h20" />
    </svg>
  );
}

function buildSectionHeadingNode(
  sec: ResumeSection,
  display: ResumeDisplayConfig,
  ink: ReturnType<typeof getInkColors>,
  headingFont: string,
  interactive: boolean,
  onFocus?: (target: ResumeFocusTarget) => void,
): React.ReactNode {
  const tpl = display.templateId;
  const headingStyle = display.sectionHeadingStyle ?? "underline";
  const ruleStyle = display.sectionRuleStyle ?? "solid";
  const caps = display.sectionHeadingCaps ?? "uppercase";

  const borderBottom =
    ruleStyle === "none"
      ? "none"
      : ruleStyle === "thin"
        ? `1px solid ${ink.rule}`
        : ruleStyle === "double"
          ? `3px double ${display.accentColor}`
          : ruleStyle === "dashed"
            ? `1px dashed ${ink.muted}`
            : `${tpl === "executive" || tpl === "canva-executive-banner" ? "1.5px" : "1px"} solid ${
                tpl === "jakes-tech" || tpl === "harvard-academic"
                  ? ink.primary
                  : display.accentColor
              }`;

  const isPill = headingStyle === "pill";
  const isLeftBar = headingStyle === "left-bar";
  const isMinimal = headingStyle === "minimal";

  return (
    <div
      onClick={
        interactive && onFocus
          ? (e) => {
              e.stopPropagation();
              onFocus({ kind: "section", sectionId: sec.id });
            }
          : undefined
      }
      className={
        interactive
          ? "cursor-pointer transition-colors hover:bg-black/[0.03]"
          : undefined
      }
      style={{
        borderBottom: isPill ? "none" : borderBottom,
        borderRadius: 0,
        paddingBottom: ruleStyle !== "none" && !isPill ? "3px" : "1px",
        marginBottom: "5px",
      }}
    >
      <span
        style={{
          fontFamily: headingFont,
          fontSize: isMinimal
            ? "0.86em"
            : tpl === "jakes-tech" || tpl === "harvard-academic"
              ? "1.04em"
              : "0.96em",
          fontWeight: isMinimal ? 600 : 700,
          letterSpacing: isMinimal ? "0.1em" : isPill ? "0.05em" : "0.03em",
          textTransform: caps === "uppercase" ? "uppercase" : "none",
          color: isMinimal
            ? ink.muted
            : tpl === "jakes-tech" || tpl === "harvard-academic"
              ? ink.primary
              : display.accentColor,
          borderLeft: isLeftBar ? `3px solid ${display.accentColor}` : undefined,
          paddingLeft: isLeftBar ? "7px" : isPill ? "8px" : undefined,
          paddingRight: isPill ? "8px" : undefined,
          paddingTop: isPill ? "1.5px" : undefined,
          paddingBottom: isPill ? "1.5px" : undefined,
          backgroundColor: isPill ? hexToRgba(display.accentColor, 0.1) : undefined,
          borderRadius: isPill ? "4px" : undefined,
          display: "inline-block",
        }}
      >
        {sec.title}
      </span>
    </div>
  );
}

function buildHeaderNode(
  header: ResumeHeaderData,
  display: ResumeDisplayConfig,
  ink: ReturnType<typeof getInkColors>,
  headingFont: string,
  interactive: boolean,
  isActive: boolean,
  onFocus?: (target: ResumeFocusTarget) => void,
): React.ReactNode {
  const align = display.headerAlign;
  const styleVariant = display.headerStyle;
  const contactLayout = display.headerContactLayout ?? "separator-dots";
  const isMonogram = display.templateId === "canva-monogram-split";

  const contactParts: {
    text: string;
    url?: string;
    icon: "mail" | "phone" | "pin" | "link";
  }[] = [];

  if (header.email) contactParts.push({ text: header.email, icon: "mail" });
  if (header.phone) contactParts.push({ text: header.phone, icon: "phone" });
  if (header.location) contactParts.push({ text: header.location, icon: "pin" });
  if (header.website) contactParts.push({ text: header.website, icon: "link" });
  for (const link of header.links ?? []) {
    if (link.label || link.url) {
      contactParts.push({
        text: link.label || link.url,
        url: link.url,
        icon: "link",
      });
    }
  }

  const isBanner = styleVariant === "banner";
  const isRuled = styleVariant === "ruled";
  const isCompact = styleVariant === "compact";
  const contactTextColor = isBanner ? "rgba(255,255,255,0.9)" : ink.secondary;
  const iconColor = isBanner ? "rgba(255,255,255,0.85)" : display.accentColor;

  const renderContacts = (justify: "flex-start" | "center" | "flex-end") => {
    if (contactParts.length === 0) return null;
    if (contactLayout === "stacked-grid") {
      return (
        <div
          style={{
            fontSize: "0.84em",
            marginTop: "5px",
            color: contactTextColor,
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, auto))",
            gap: "2px 14px",
            justifyContent: justify,
          }}
        >
          {contactParts.map((part, idx) => (
            <span key={idx} className="inline-flex items-center gap-1.5">
              {renderContactMiniSvg(part.icon, iconColor)}
              <span>{part.text}</span>
            </span>
          ))}
        </div>
      );
    }

    if (contactLayout === "inline-icons") {
      return (
        <div
          style={{
            fontSize: "0.85em",
            marginTop: "5px",
            color: contactTextColor,
            display: "flex",
            flexWrap: "wrap",
            justifyContent: justify,
            gap: "4px 12px",
          }}
        >
          {contactParts.map((part, idx) => (
            <span key={idx} className="inline-flex items-center gap-1">
              {renderContactMiniSvg(part.icon, iconColor)}
              <span>{part.text}</span>
            </span>
          ))}
        </div>
      );
    }

    return (
      <div
        style={{
          fontSize: "0.86em",
          marginTop: "4px",
          color: contactTextColor,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: justify,
          gap: "4px 10px",
        }}
      >
        {contactParts.map((part, idx) => (
          <span key={idx}>
            {idx > 0 && <span style={{ marginRight: "10px", opacity: 0.45 }}>•</span>}
            {part.text}
          </span>
        ))}
      </div>
    );
  };

  return (
    <header
      onClick={
        interactive && onFocus
          ? (e) => {
              e.stopPropagation();
              onFocus({ kind: "header" });
            }
          : undefined
      }
      className={
        interactive
          ? "cursor-pointer transition-colors hover:bg-black/[0.025]"
          : undefined
      }
      style={{
        padding: isBanner ? "14px 16px" : isCompact ? "0 0 6px 0" : "0 0 10px 0",
        marginBottom: isCompact ? "6px" : "10px",
        backgroundColor: isBanner ? display.accentColor : "transparent",
        color: isBanner ? "#ffffff" : ink.primary,
        borderBottom: isRuled
          ? `1.5px solid ${display.accentColor}`
          : styleVariant === "classic"
            ? `1px solid ${ink.rule}`
            : "none",
        outline: isActive ? `2px solid ${display.accentColor}` : "none",
        outlineOffset: "2px",
        borderRadius: isBanner ? "4px" : "0px",
      }}
    >
      {align === "split" ? (
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {isMonogram && (
              <div
                style={{
                  width: "38px",
                  height: "38px",
                  borderRadius: "8px",
                  backgroundColor: isBanner
                    ? "rgba(255,255,255,0.18)"
                    : display.accentColor,
                  color: "#ffffff",
                  fontFamily: headingFont,
                  fontWeight: 700,
                  fontSize: "1.1em",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {getInitials(header.fullName)}
              </div>
            )}
            <div className="min-w-0">
              <h1
                style={{
                  fontFamily: headingFont,
                  fontSize: isCompact ? "1.65em" : "2.05em",
                  fontWeight: 700,
                  lineHeight: 1.12,
                  letterSpacing: "-0.015em",
                  color: isBanner ? "#ffffff" : ink.primary,
                }}
              >
                {header.fullName || "Your Name"}
              </h1>
              {header.headline && (
                <div
                  style={{
                    fontSize: "1.02em",
                    fontWeight: 500,
                    marginTop: "2px",
                    color: isBanner ? "rgba(255,255,255,0.88)" : display.accentColor,
                  }}
                >
                  {header.headline}
                </div>
              )}
            </div>
          </div>
          {contactParts.length > 0 && (
            <div
              className="text-right shrink-0"
              style={{
                fontSize: "0.84em",
                lineHeight: 1.42,
                color: contactTextColor,
              }}
            >
              {contactParts.map((part, idx) => (
                <div key={idx} className="flex items-center justify-end gap-1.5">
                  <span>{part.text}</span>
                  {contactLayout !== "separator-dots" &&
                    renderContactMiniSvg(part.icon, iconColor)}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          className={isMonogram && align !== "center" ? "flex items-center gap-3.5" : undefined}
          style={{ textAlign: align === "center" ? "center" : "left" }}
        >
          {isMonogram && align !== "center" && (
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "8px",
                backgroundColor: isBanner
                  ? "rgba(255,255,255,0.18)"
                  : display.accentColor,
                color: "#ffffff",
                fontFamily: headingFont,
                fontWeight: 700,
                fontSize: "1.15em",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {getInitials(header.fullName)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1
              style={{
                fontFamily: headingFont,
                fontSize: isCompact ? "1.65em" : "2.05em",
                fontWeight: 700,
                lineHeight: 1.12,
                letterSpacing: "-0.015em",
                color: isBanner ? "#ffffff" : ink.primary,
              }}
            >
              {header.fullName || "Your Name"}
            </h1>
            {header.headline && (
              <div
                style={{
                  fontSize: "1.02em",
                  fontWeight: 500,
                  marginTop: "2px",
                  color: isBanner ? "rgba(255,255,255,0.88)" : display.accentColor,
                }}
              >
                {header.headline}
              </div>
            )}
            {renderContacts(align === "center" ? "center" : "flex-start")}
          </div>
        </div>
      )}
    </header>
  );
}

function renderBulletList(
  visibleBullets: { id: string; text: string }[],
  display: ResumeDisplayConfig,
  ink: ReturnType<typeof getInkColors>,
) {
  if (visibleBullets.length === 0) return null;
  const bulletStyle = display.bulletStyle ?? "disc";

  if (bulletStyle === "dash" || bulletStyle === "chevron" || bulletStyle === "none") {
    const marker = bulletStyle === "dash" ? "–" : bulletStyle === "chevron" ? "▸" : "";
    return (
      <ul
        style={{
          margin: "3px 0 0 0",
          paddingLeft: bulletStyle === "none" ? "0" : "2px",
          listStyleType: "none",
          color: ink.secondary,
        }}
      >
        {visibleBullets.map((b) => (
          <li
            key={b.id}
            style={{
              marginBottom: "1.5px",
              display: "flex",
              alignItems: "baseline",
              gap: marker ? "6px" : "0",
            }}
          >
            {marker && (
              <span
                style={{
                  color: bulletStyle === "chevron" ? display.accentColor : ink.muted,
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {marker}
              </span>
            )}
            <span>{b.text}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul
      style={{
        margin: "3px 0 0 0",
        paddingLeft: "15px",
        listStyleType: bulletStyle === "square" ? "square" : "disc",
        color: ink.secondary,
      }}
    >
      {visibleBullets.map((b) => (
        <li key={b.id} style={{ marginBottom: "1.5px" }}>
          {b.text}
        </li>
      ))}
    </ul>
  );
}

function buildSectionItemNode(
  sec: ResumeSection,
  item: unknown,
  display: ResumeDisplayConfig,
  ink: ReturnType<typeof getInkColors>,
  headingFont: string,
  interactive: boolean,
  isFocused: boolean,
  onFocus?: (target: ResumeFocusTarget) => void,
): React.ReactNode {
  const tpl = display.templateId;
  const dateAlign = display.dateAlignment ?? "right";
  const isTimelineRail = tpl === "canva-timeline-rail";
  const itemObj = item as { id?: string };

  const wrapperProps = {
    onClick:
      interactive && onFocus && itemObj?.id
        ? (e: React.MouseEvent) => {
            e.stopPropagation();
            onFocus({ kind: "section", sectionId: sec.id, itemId: itemObj.id });
          }
        : undefined,
    className: interactive
      ? `cursor-pointer ${isTimelineRail ? "" : "rounded-sm "}transition-colors hover:bg-black/[0.03]`
      : undefined,
    style: {
      outline: isFocused ? `1.5px solid ${display.accentColor}` : "none",
      outlineOffset: "2px",
      ...(isTimelineRail && sec.kind !== "summary"
        ? {
            borderLeft: `1.5px solid ${hexToRgba(display.accentColor, 0.3)}`,
            borderRadius: 0,
            paddingLeft: "11px",
            marginLeft: "4px",
            position: "relative" as const,
          }
        : {}),
    } as React.CSSProperties,
  };

  const timelineDot =
    isTimelineRail && sec.kind !== "summary" ? (
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          left: "-4.25px",
          top: "5px",
          width: "7px",
          height: "7px",
          borderRadius: "9999px",
          backgroundColor: "#ffffff",
          border: `1.75px solid ${display.accentColor}`,
        }}
      />
    ) : null;

  if (sec.kind === "summary") {
    const s = item as ResumeSummaryItem;
    return (
      <div {...wrapperProps}>
        <p style={{ color: ink.secondary, margin: 0 }}>{s.text}</p>
      </div>
    );
  }

  if (sec.kind === "experience" || sec.kind === "education") {
    const e = item as ResumeExperienceItem;
    const dates = [e.startDate, e.current ? "Present" : e.endDate]
      .filter(Boolean)
      .join(" – ");
    const visibleBullets = (e.bullets ?? []).filter((b) => !b.hidden && b.text.trim());

    return (
      <div {...wrapperProps}>
        {timelineDot}
        {dateAlign === "stacked" ? (
          <div>
            <div style={{ fontWeight: 700, color: ink.primary, fontFamily: headingFont }}>
              {e.title || "Untitled Role"}
              {e.organization && (
                <span style={{ fontWeight: 500, color: ink.secondary }}>
                  {tpl === "jakes-tech" ? " — " : ", "}
                  {e.organization}
                </span>
              )}
            </div>
            {(dates || e.location) && (
              <div
                className="tabular-nums"
                style={{ fontSize: "0.86em", color: ink.muted, marginTop: "1px" }}
              >
                {[dates, e.location].filter(Boolean).join(" · ")}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <div style={{ fontWeight: 700, color: ink.primary, fontFamily: headingFont }}>
                {e.title || "Untitled Role"}
                {e.organization && (
                  <span style={{ fontWeight: 500, color: ink.secondary }}>
                    {tpl === "jakes-tech" ? " — " : ", "}
                    {e.organization}
                  </span>
                )}
              </div>
              {dates && (
                <div
                  className="shrink-0 tabular-nums"
                  style={{ fontSize: "0.88em", color: ink.muted, fontWeight: 500 }}
                >
                  {dates}
                </div>
              )}
            </div>
            {e.location && (
              <div style={{ fontSize: "0.88em", color: ink.muted, fontStyle: "italic" }}>
                {e.location}
              </div>
            )}
          </>
        )}
        {e.summary && (
          <p style={{ margin: "2px 0 0 0", color: ink.secondary }}>{e.summary}</p>
        )}
        {renderBulletList(visibleBullets, display, ink)}
      </div>
    );
  }

  if (sec.kind === "projects") {
    const p = item as ResumeProjectItem;
    const visibleBullets = (p.bullets ?? []).filter((b) => !b.hidden && b.text.trim());
    return (
      <div {...wrapperProps}>
        {timelineDot}
        {dateAlign === "stacked" ? (
          <div>
            <div style={{ fontWeight: 700, color: ink.primary, fontFamily: headingFont }}>
              {p.name || "Untitled Project"}
              {p.roleOrContext && (
                <span style={{ fontWeight: 400, color: ink.muted }}>
                  {" "}
                  · {p.roleOrContext}
                </span>
              )}
            </div>
            {p.timeframe && (
              <div className="tabular-nums" style={{ fontSize: "0.86em", color: ink.muted }}>
                {p.timeframe}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-baseline justify-between gap-2">
            <div style={{ fontWeight: 700, color: ink.primary, fontFamily: headingFont }}>
              {p.name || "Untitled Project"}
              {p.roleOrContext && (
                <span style={{ fontWeight: 400, color: ink.muted }}>
                  {" "}
                  · {p.roleOrContext}
                </span>
              )}
            </div>
            {p.timeframe && (
              <div className="shrink-0 tabular-nums" style={{ fontSize: "0.88em", color: ink.muted }}>
                {p.timeframe}
              </div>
            )}
          </div>
        )}
        {p.techStack.length > 0 && (
          <div style={{ fontSize: "0.86em", color: display.accentColor, fontWeight: 500 }}>
            {p.techStack.join(" · ")}
          </div>
        )}
        {p.summary && (
          <p style={{ margin: "2px 0 0 0", color: ink.secondary }}>{p.summary}</p>
        )}
        {renderBulletList(visibleBullets, display, ink)}
      </div>
    );
  }

  // Custom item
  const c = item as ResumeCustomItem;
  if (c.structure === "entries") {
    const visibleBullets = (c.bullets ?? []).filter((b) => !b.hidden && b.text.trim());
    return (
      <div {...wrapperProps}>
        {timelineDot}
        <div className="flex items-baseline justify-between gap-2">
          <div style={{ fontWeight: 700, color: ink.primary }}>
            {c.title}
            {c.subtitle && (
              <span style={{ fontWeight: 400, color: ink.secondary }}>
                {" "}
                · {c.subtitle}
              </span>
            )}
          </div>
          {c.dates && (
            <div className="shrink-0 tabular-nums" style={{ fontSize: "0.88em", color: ink.muted }}>
              {c.dates}
            </div>
          )}
        </div>
        {renderBulletList(visibleBullets, display, ink)}
      </div>
    );
  }
  if (c.structure === "tags") {
    return (
      <div {...wrapperProps} style={{ ...wrapperProps.style, color: ink.secondary }}>
        {c.groupName && (
          <strong style={{ color: ink.primary }}>{c.groupName}: </strong>
        )}
        <span>{(c.tagNames ?? []).join(", ")}</span>
      </div>
    );
  }
  if (c.structure === "prose") {
    return (
      <div {...wrapperProps}>
        {c.heading && (
          <div style={{ fontWeight: 600, color: ink.primary }}>{c.heading}</div>
        )}
        {c.body && <p style={{ margin: "2px 0 0 0", color: ink.secondary }}>{c.body}</p>}
      </div>
    );
  }
  return (
    <div {...wrapperProps} style={{ ...wrapperProps.style, color: ink.secondary }}>
      <strong style={{ color: ink.primary }}>{c.label}: </strong>
      <span>{c.value}</span>
      {c.detail && <span style={{ color: ink.muted }}> ({c.detail})</span>}
    </div>
  );
}

function buildSkillsContentNode(
  sec: ResumeSection,
  skills: ResumeSkillItem[],
  display: ResumeDisplayConfig,
  ink: ReturnType<typeof getInkColors>,
  interactive: boolean,
  focusedItemId: string | null | undefined,
  onFocus?: (target: ResumeFocusTarget) => void,
): React.ReactNode {
  const layout = display.skillsLayout ?? "comma";
  const grouped = new Map<string, ResumeSkillItem[]>();
  for (const sk of skills) {
    const cat = (sk.category || "Skills").trim();
    const list = grouped.get(cat) ?? [];
    list.push(sk);
    grouped.set(cat, list);
  }

  const skillClickProps = (sk: ResumeSkillItem) => ({
    onClick:
      interactive && onFocus
        ? (e: React.MouseEvent) => {
            e.stopPropagation();
            onFocus({
              kind: "section",
              sectionId: sec.id,
              itemId: sk.id,
            });
          }
        : undefined,
    style: {
      outline:
        focusedItemId === sk.id
          ? `1.5px solid ${display.accentColor}`
          : "none",
      borderRadius: "3px",
    } as React.CSSProperties,
  });

  if (layout === "chips") {
    return (
      <div
        onClick={
          interactive && onFocus
            ? (e) => {
                e.stopPropagation();
                onFocus({ kind: "section", sectionId: sec.id });
              }
            : undefined
        }
        className={interactive ? "cursor-pointer space-y-1.5" : "space-y-1.5"}
      >
        {Array.from(grouped.entries()).map(([cat, list]) => (
          <div key={cat} className="space-y-1">
            {grouped.size > 1 && (
              <div style={{ fontSize: "0.86em", fontWeight: 700, color: ink.primary }}>
                {cat}
              </div>
            )}
            <div className="flex flex-wrap gap-1">
              {list.map((sk) => {
                const cp = skillClickProps(sk);
                return (
                  <span
                    key={sk.id}
                    onClick={cp.onClick}
                    style={{
                      ...cp.style,
                      fontSize: "0.86em",
                      padding: "1.5px 6px",
                      border: `1px solid ${ink.rule}`,
                      backgroundColor: hexToRgba(display.accentColor, 0.05),
                      color: ink.primary,
                      borderRadius: "4px",
                      display: "inline-block",
                    }}
                  >
                    {sk.name}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "table") {
    return (
      <div
        onClick={
          interactive && onFocus
            ? (e) => {
                e.stopPropagation();
                onFocus({ kind: "section", sectionId: sec.id });
              }
            : undefined
        }
        className={interactive ? "cursor-pointer space-y-1" : "space-y-1"}
      >
        {Array.from(grouped.entries()).map(([cat, list]) => (
          <div
            key={cat}
            style={{
              display: "grid",
              gridTemplateColumns: grouped.size > 1 ? "118px minmax(0, 1fr)" : "minmax(0, 1fr)",
              gap: "6px",
              alignItems: "baseline",
              color: ink.secondary,
              lineHeight: display.lineHeight,
            }}
          >
            {grouped.size > 1 && (
              <strong style={{ color: ink.primary, fontSize: "0.92em" }}>{cat}</strong>
            )}
            <span>
              {list.map((sk, idx) => {
                const cp = skillClickProps(sk);
                return (
                  <React.Fragment key={sk.id}>
                    {idx > 0 && " · "}
                    <span onClick={cp.onClick} style={cp.style}>
                      {sk.name}
                    </span>
                  </React.Fragment>
                );
              })}
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "bars") {
    return (
      <div
        onClick={
          interactive && onFocus
            ? (e) => {
                e.stopPropagation();
                onFocus({ kind: "section", sectionId: sec.id });
              }
            : undefined
        }
        className={interactive ? "cursor-pointer space-y-1.5" : "space-y-1.5"}
      >
        {Array.from(grouped.entries()).map(([cat, list]) => (
          <div key={cat} className="space-y-1">
            {grouped.size > 1 && (
              <div style={{ fontSize: "0.86em", fontWeight: 700, color: ink.primary }}>
                {cat}
              </div>
            )}
            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
              {list.map((sk) => {
                const cp = skillClickProps(sk);
                return (
                  <div
                    key={sk.id}
                    onClick={cp.onClick}
                    style={{
                      ...cp.style,
                      fontSize: "0.88em",
                      color: ink.primary,
                      borderBottom: `2px solid ${hexToRgba(display.accentColor, 0.45)}`,
                      paddingBottom: "1px",
                    }}
                  >
                    {sk.name}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Default: inline comma list
  return (
    <div
      onClick={
        interactive && onFocus
          ? (e) => {
              e.stopPropagation();
              onFocus({ kind: "section", sectionId: sec.id });
            }
          : undefined
      }
      className={interactive ? "cursor-pointer space-y-1" : "space-y-1"}
    >
      {Array.from(grouped.entries()).map(([cat, list]) => (
        <div
          key={cat}
          style={{
            color: ink.secondary,
            lineHeight: display.lineHeight,
          }}
        >
          {grouped.size > 1 && (
            <strong style={{ color: ink.primary }}>{cat}: </strong>
          )}
          <span>
            {list.map((sk, idx) => {
              const cp = skillClickProps(sk);
              return (
                <React.Fragment key={sk.id}>
                  {idx > 0 && ", "}
                  <span onClick={cp.onClick} style={cp.style}>
                    {sk.name}
                  </span>
                </React.Fragment>
              );
            })}
          </span>
        </div>
      ))}
    </div>
  );
}

export const ResumePaperCanvas: React.FC<ResumePaperCanvasProps> = ({
  resume,
  currentPage = 1,
  zoomMode = "fit",
  fixedScale,
  showGuides = false,
  interactive = true,
  activeFocusSectionId,
  activeFocusItemId,
  onPageCountChange,
  onFocusBlock,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(640);

  const paper = useMemo(
    () => getPaperDimensionsPx(resume.format.paperSize),
    [resume.format.paperSize],
  );
  const display = resume.display;
  const format = resume.format;
  const twoColumn = isTwoColumnTemplate(display.templateId);
  const isLeftSidebarTwoCol = display.templateId === "swiss-grid";

  const fontMeta = useMemo(
    () =>
      RESUME_FONT_PAIRINGS.find((f) => f.id === display.fontPairing) ??
      RESUME_FONT_PAIRINGS[0],
    [display.fontPairing],
  );

  const ink = useMemo(() => getInkColors(display.inkTone), [display.inkTone]);

  const marginPx = useMemo(
    () => ({
      top: mmToPx(format.marginTopMm),
      right: mmToPx(format.marginRightMm),
      bottom: mmToPx(format.marginBottomMm),
      left: mmToPx(format.marginLeftMm),
    }),
    [
      format.marginTopMm,
      format.marginRightMm,
      format.marginBottomMm,
      format.marginLeftMm,
    ],
  );

  const contentWidthPx = Math.max(
    240,
    paper.width - marginPx.left - marginPx.right,
  );
  const colGapPx = 18;
  const sidebarRatio =
    Math.min(44, Math.max(24, display.sidebarWidthPct ?? 33)) / 100;
  const sideWidthPx = twoColumn
    ? Math.round((contentWidthPx - colGapPx) * sidebarRatio)
    : 0;
  const mainWidthPx = twoColumn
    ? contentWidthPx - colGapPx - sideWidthPx
    : contentWidthPx;

  useEffect(() => {
    if (fixedScale !== undefined || zoomMode !== "fit") return;
    const el = outerRef.current;
    if (!el) return;
    const updateWidth = () => {
      setContainerWidth(Math.max(240, el.clientWidth - 24));
    };
    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fixedScale, zoomMode]);

  const computedScale = useMemo(() => {
    if (fixedScale !== undefined) return fixedScale;
    if (zoomMode === "fit") {
      return Math.min(1.15, Math.max(0.28, containerWidth / paper.width));
    }
    return parseFloat(zoomMode) || 1;
  }, [fixedScale, zoomMode, containerWidth, paper.width]);

  // Build ordered blocks for measurement & pagination
  const { headerBlock, mainBlocks, sideBlocks, blockMap } = useMemo(() => {
    const hdr: MeasuredBlock = {
      key: "hdr",
      column: "header",
      render: () =>
        buildHeaderNode(
          resume.header,
          display,
          ink,
          fontMeta.headingFont,
          interactive,
          activeFocusSectionId === "__header__",
          onFocusBlock,
        ),
    };

    const mBlocks: MeasuredBlock[] = [];
    const sBlocks: MeasuredBlock[] = [];
    const map = new Map<string, MeasuredBlock>();
    map.set(hdr.key, hdr);

    const visibleSections = resume.sections.filter((sec) => !sec.hidden);

    for (const sec of visibleSections) {
      const visibleItems = sec.items.filter((it) => !it.hidden);
      if (visibleItems.length === 0) continue;

      const targetCol: "main" | "side" =
        twoColumn && sec.column === "side" ? "side" : "main";
      const targetArr = targetCol === "side" ? sBlocks : mBlocks;

      if (sec.kind === "skills") {
        const key = `sec_${sec.id}_skills`;
        const blk: MeasuredBlock = {
          key,
          column: targetCol,
          sectionId: sec.id,
          pageBreakBefore: Boolean(sec.pageBreakBefore),
          render: () => (
            <div style={{ marginTop: `${display.sectionSpacingPx}px` }}>
              {buildSectionHeadingNode(
                sec,
                display,
                ink,
                fontMeta.headingFont,
                interactive,
                onFocusBlock,
              )}
              {buildSkillsContentNode(
                sec,
                visibleItems as ResumeSkillItem[],
                display,
                ink,
                interactive,
                activeFocusItemId,
                onFocusBlock,
              )}
            </div>
          ),
        };
        targetArr.push(blk);
        map.set(key, blk);
        continue;
      }

      // Glue section heading to first visible item so heading never orphans at page bottom
      const firstItem = visibleItems[0];
      const firstKey = `sec_${sec.id}_item_${firstItem.id}`;
      const firstBlk: MeasuredBlock = {
        key: firstKey,
        column: targetCol,
        sectionId: sec.id,
        itemId: firstItem.id,
        pageBreakBefore: Boolean(
          sec.pageBreakBefore || ("pageBreakBefore" in firstItem && firstItem.pageBreakBefore),
        ),
        render: () => (
          <div style={{ marginTop: `${display.sectionSpacingPx}px` }}>
            {buildSectionHeadingNode(
              sec,
              display,
              ink,
              fontMeta.headingFont,
              interactive,
              onFocusBlock,
            )}
            <div style={{ marginTop: "3px" }}>
              {buildSectionItemNode(
                sec,
                firstItem,
                display,
                ink,
                fontMeta.headingFont,
                interactive,
                activeFocusItemId === firstItem.id,
                onFocusBlock,
              )}
            </div>
          </div>
        ),
      };
      targetArr.push(firstBlk);
      map.set(firstKey, firstBlk);

      for (let i = 1; i < visibleItems.length; i++) {
        const item = visibleItems[i];
        const key = `sec_${sec.id}_item_${item.id}`;
        const blk: MeasuredBlock = {
          key,
          column: targetCol,
          sectionId: sec.id,
          itemId: item.id,
          pageBreakBefore: Boolean(
            "pageBreakBefore" in item && item.pageBreakBefore,
          ),
          render: () => (
            <div style={{ marginTop: `${display.itemSpacingPx}px` }}>
              {buildSectionItemNode(
                sec,
                item,
                display,
                ink,
                fontMeta.headingFont,
                interactive,
                activeFocusItemId === item.id,
                onFocusBlock,
              )}
            </div>
          ),
        };
        targetArr.push(blk);
        map.set(key, blk);
      }
    }

    return {
      headerBlock: hdr,
      mainBlocks: mBlocks,
      sideBlocks: sBlocks,
      blockMap: map,
    };
  }, [
    resume.header,
    resume.sections,
    display,
    ink,
    fontMeta.headingFont,
    twoColumn,
    interactive,
    activeFocusSectionId,
    activeFocusItemId,
    onFocusBlock,
  ]);

  const [layoutPlan, setLayoutPlan] = useState<PageLayoutPlan>({
    totalPages: 1,
    mainPages: [mainBlocks.map((b) => b.key)],
    sidePages: twoColumn ? [sideBlocks.map((b) => b.key)] : [],
  });

  useLayoutEffect(() => {
    const container = measureRef.current;
    if (!container) return;

    const heights: Record<string, number> = {};
    const nodes = container.querySelectorAll<HTMLElement>("[data-measure-key]");
    nodes.forEach((el) => {
      const k = el.getAttribute("data-measure-key");
      if (k) {
        heights[k] = el.getBoundingClientRect().height || el.offsetHeight;
      }
    });

    const headerHeight = heights.hdr ?? 64;
    const totalPageContentHeight = Math.max(
      180,
      paper.height - marginPx.top - marginPx.bottom,
    );
    const page1Capacity = Math.max(100, totalPageContentHeight - headerHeight - 6);

    // Measure first page against page1Capacity, subsequent pages against totalPageContentHeight
    const paginateWithPage1 = (blocks: MeasuredBlock[]): string[][] => {
      if (blocks.length === 0) return [[]];
      const pages: string[][] = [[]];
      let used = 0;
      let cap = page1Capacity;

      for (const blk of blocks) {
        const h = heights[blk.key] ?? 24;
        const cur = pages[pages.length - 1];
        if (blk.pageBreakBefore && cur.length > 0) {
          pages.push([blk.key]);
          used = h;
          cap = totalPageContentHeight;
          continue;
        }
        if (cur.length > 0 && used + h > cap) {
          pages.push([blk.key]);
          used = h;
          cap = totalPageContentHeight;
        } else {
          cur.push(blk.key);
          used += h;
        }
      }
      return pages;
    };

    const mPages = paginateWithPage1(mainBlocks);
    const sPages = twoColumn ? paginateWithPage1(sideBlocks) : [];
    const totalPages = Math.max(mPages.length, sPages.length, 1);

    setLayoutPlan({
      totalPages,
      mainPages: mPages,
      sidePages: sPages,
    });
    onPageCountChange?.(totalPages);
  }, [
    mainBlocks,
    sideBlocks,
    twoColumn,
    paper.height,
    marginPx.top,
    marginPx.bottom,
    onPageCountChange,
  ]);

  const clampedPage = Math.max(1, Math.min(currentPage, layoutPlan.totalPages));
  const pageIdx = clampedPage - 1;

  const baseTypographyStyle: React.CSSProperties = {
    fontFamily: fontMeta.bodyFont,
    fontSize: `${display.baseFontSizePt}pt`,
    lineHeight: display.lineHeight,
    color: ink.primary,
    WebkitFontSmoothing: "antialiased",
  };

  const sidebarTint = display.sidebarTint ?? "subtle";
  const sideAccentBg =
    sidebarTint === "none"
      ? "transparent"
      : sidebarTint === "accent"
        ? hexToRgba(display.accentColor, 0.065)
        : display.templateId === "deedy-two-col"
          ? "rgba(15, 118, 110, 0.035)"
          : "rgba(0, 0, 0, 0.025)";

  const renderSheet = (targetPageIdx: number) => {
    const mKeys = layoutPlan.mainPages[targetPageIdx] ?? [];
    const sKeys = layoutPlan.sidePages[targetPageIdx] ?? [];
    const showHeaderOnThisPage = targetPageIdx === 0;

    return (
      <div
        className="relative bg-white text-left select-text overflow-hidden"
        style={{
          width: `${paper.width}px`,
          height: `${paper.height}px`,
          paddingTop: `${marginPx.top}px`,
          paddingRight: `${marginPx.right}px`,
          paddingBottom: `${marginPx.bottom}px`,
          paddingLeft: `${marginPx.left}px`,
          boxSizing: "border-box",
          ...baseTypographyStyle,
        }}
      >
        {/* Margin & Column Guides */}
        {showGuides && (
          <div
            className="pointer-events-none absolute inset-0 z-20"
            aria-hidden="true"
          >
            <div
              className="absolute border border-dashed"
              style={{
                top: `${marginPx.top}px`,
                right: `${marginPx.right}px`,
                bottom: `${marginPx.bottom}px`,
                left: `${marginPx.left}px`,
                borderColor: "rgba(59, 130, 246, 0.35)",
              }}
            />
            {twoColumn && (
              <div
                className="absolute border-l border-dashed"
                style={{
                  top: `${marginPx.top}px`,
                  bottom: `${marginPx.bottom}px`,
                  left: isLeftSidebarTwoCol
                    ? `${marginPx.left + sideWidthPx + colGapPx / 2}px`
                    : `${marginPx.left + mainWidthPx + colGapPx / 2}px`,
                  borderColor: "rgba(59, 130, 246, 0.35)",
                }}
              />
            )}
          </div>
        )}

        {showHeaderOnThisPage && headerBlock.render()}

        {twoColumn ? (
          <div
            className="flex items-start"
            style={{
              gap: `${colGapPx}px`,
              flexDirection: isLeftSidebarTwoCol ? "row-reverse" : "row",
            }}
          >
            <div style={{ width: `${mainWidthPx}px`, minWidth: 0 }}>
              {mKeys.map((k) => (
                <React.Fragment key={k}>
                  {blockMap.get(k)?.render()}
                </React.Fragment>
              ))}
            </div>
            <div
              style={{
                width: `${sideWidthPx}px`,
                minWidth: 0,
                backgroundColor: sideAccentBg,
                padding: sideAccentBg !== "transparent" ? "6px 8px" : 0,
                borderRadius: "4px",
              }}
            >
              {sKeys.map((k) => (
                <React.Fragment key={k}>
                  {blockMap.get(k)?.render()}
                </React.Fragment>
              ))}
            </div>
          </div>
        ) : (
          <div>
            {mKeys.map((k) => (
              <React.Fragment key={k}>{blockMap.get(k)?.render()}</React.Fragment>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div ref={outerRef} className="w-full flex flex-col items-center">
      {/* Off-screen measurement container */}
      <div
        ref={measureRef}
        aria-hidden="true"
        style={{
          position: "fixed",
          left: "-99999px",
          top: 0,
          width: `${paper.width}px`,
          paddingLeft: `${marginPx.left}px`,
          paddingRight: `${marginPx.right}px`,
          boxSizing: "border-box",
          visibility: "hidden",
          pointerEvents: "none",
          ...baseTypographyStyle,
        }}
      >
        <div data-measure-key="hdr">{headerBlock.render()}</div>
        <div style={{ width: `${mainWidthPx}px` }}>
          {mainBlocks.map((b) => (
            <div key={b.key} data-measure-key={b.key}>
              {b.render()}
            </div>
          ))}
        </div>
        {twoColumn && (
          <div style={{ width: `${sideWidthPx}px` }}>
            {sideBlocks.map((b) => (
              <div key={b.key} data-measure-key={b.key}>
                {b.render()}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Visible scaled single-page sheet */}
      <div
        style={{
          width: `${Math.round(paper.width * computedScale)}px`,
          height: `${Math.round(paper.height * computedScale)}px`,
          boxShadow: "0 12px 34px rgba(0, 0, 0, 0.14), 0 2px 6px rgba(0, 0, 0, 0.08)",
          borderRadius: "2px",
          overflow: "hidden",
          backgroundColor: "#ffffff",
        }}
      >
        <div
          style={{
            width: `${paper.width}px`,
            height: `${paper.height}px`,
            transform: `scale(${computedScale})`,
            transformOrigin: "top left",
          }}
        >
          {renderSheet(pageIdx)}
        </div>
      </div>
    </div>
  );
};

// Suppress unused helper lint warning if any while keeping paginateBlocks exported for reuse
export { paginateBlocks };

/**
 * Isolated Print Portal rendering all pages at 1:1 physical paper dimensions.
 */
export const ResumePrintPortal: React.FC<{
  resume: DossierResume | null;
  onAfterPrint: () => void;
}> = ({ resume, onAfterPrint }) => {
  const [totalPages, setTotalPages] = useState(1);
  const triggeredRef = useRef(false);

  useEffect(() => {
    if (!resume) {
      triggeredRef.current = false;
      return;
    }
    document.body.classList.add("kanso-printing-dossier");
    const timer = window.setTimeout(() => {
      if (triggeredRef.current) return;
      triggeredRef.current = true;
      window.print();
    }, 120);

    const handleAfter = () => {
      document.body.classList.remove("kanso-printing-dossier");
      onAfterPrint();
    };
    window.addEventListener("afterprint", handleAfter);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", handleAfter);
      document.body.classList.remove("kanso-printing-dossier");
    };
  }, [resume, onAfterPrint]);

  if (!resume || typeof document === "undefined") return null;

  return createPortal(
    <div className="kanso-dossier-print-root hidden print:block">
      {Array.from({ length: totalPages }, (_, i) => (
        <div key={i} className="kanso-dossier-print-sheet">
          <ResumePaperCanvas
            resume={resume}
            currentPage={i + 1}
            fixedScale={1}
            interactive={false}
            onPageCountChange={i === 0 ? setTotalPages : undefined}
          />
        </div>
      ))}
    </div>,
    document.body,
  );
};
