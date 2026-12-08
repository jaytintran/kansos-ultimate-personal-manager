import React, { useEffect, useMemo } from "react";
import { Globe, Link2, Mail, MapPin, Phone } from "lucide-react";
import type {
  DossierResume,
  ResumeCustomItem,
  ResumeExperienceItem,
  ResumeHeaderData,
  ResumeProjectItem,
  ResumeSection,
  ResumeSkillItem,
  ResumeSummaryItem,
  ResumeV2Metadata,
  ResumeV2TemplateId,
} from "../../../types/dossier";
import {
  ensureResumeV2Metadata,
  getOrderedVisibleSkillGroups,
  getPaperDimensionsPx,
  getPhotoBorderRadius,
  getPhotoDimensionsPx,
  resolveEffectivePhotoPosition,
} from "../../../lib/dossierUtils";
import {
  ensureGoogleFontLoaded,
  getFontCssStack,
  sanitizeResumeHtml,
  scopeCustomCss,
} from "./v2FontsAndCss";

export interface ResumeV2TemplateMeta {
  id: ResumeV2TemplateId;
  name: string;
  tagline: string;
  twoColumnDefault: boolean;
  defaultPrimary: string;
  defaultHeaderBg: "none" | "banner" | "tint";
  sidebarPosition: "left" | "right";
}

export const RESUME_V2_TEMPLATES: ResumeV2TemplateMeta[] = [
  {
    id: "onyx",
    name: "Onyx",
    tagline: "Crisp top-rule executive layout",
    twoColumnDefault: false,
    defaultPrimary: "#111827",
    defaultHeaderBg: "none",
    sidebarPosition: "right",
  },
  {
    id: "azurill",
    name: "Azurill",
    tagline: "Modern split-column with accent rules",
    twoColumnDefault: true,
    defaultPrimary: "#1e3a8a",
    defaultHeaderBg: "tint",
    sidebarPosition: "right",
  },
  {
    id: "bronzor",
    name: "Bronzor",
    tagline: "Bold primary banner & left-bar headings",
    twoColumnDefault: false,
    defaultPrimary: "#0f766e",
    defaultHeaderBg: "banner",
    sidebarPosition: "right",
  },
  {
    id: "glalie",
    name: "Glalie",
    tagline: "Editorial tinted left sidebar column",
    twoColumnDefault: true,
    defaultPrimary: "#4338ca",
    defaultHeaderBg: "none",
    sidebarPosition: "left",
  },
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if ([r, g, b].every(Number.isFinite)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(30, 58, 138, ${alpha})`;
}

function normalizeUrl(url: string): string {
  const t = (url || "").trim();
  if (!t) return "";
  if (/^https?:\/\//i.test(t) || /^mailto:/i.test(t)) return t;
  return `https://${t}`;
}

export const ResumeV2TemplateThumbnail: React.FC<{
  tpl: ResumeV2TemplateMeta;
  active: boolean;
  primaryColor: string;
}> = ({ tpl, active, primaryColor }) => {
  const accent = active ? primaryColor : tpl.defaultPrimary;
  return (
    <div
      className="w-full aspect-[8.5/11] rounded-md border overflow-hidden bg-white p-2 flex flex-col gap-1.5 relative"
      style={{
        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
        boxShadow: active ? "0 0 0 1px var(--accent)" : "none",
      }}
    >
      {/* Header miniature */}
      {tpl.defaultHeaderBg === "banner" ? (
        <div
          className="rounded-sm px-2 py-1.5 space-y-1"
          style={{ backgroundColor: accent }}
        >
          <div className="h-2 w-16 rounded-xs bg-white/90" />
          <div className="h-1 w-24 rounded-xs bg-white/60" />
        </div>
      ) : tpl.defaultHeaderBg === "tint" ? (
        <div
          className="rounded-sm px-2 py-1.5 space-y-1 border-l-2"
          style={{
            backgroundColor: hexToRgba(accent, 0.08),
            borderColor: accent,
          }}
        >
          <div className="h-2 w-16 rounded-xs" style={{ backgroundColor: accent }} />
          <div className="h-1 w-24 rounded-xs bg-zinc-300" />
        </div>
      ) : (
        <div
          className="pb-1 border-b space-y-1"
          style={{ borderColor: accent }}
        >
          <div className="h-2 w-16 rounded-xs bg-zinc-900" />
          <div className="h-1 w-24 rounded-xs bg-zinc-400" />
        </div>
      )}

      {/* Body miniature */}
      {tpl.twoColumnDefault ? (
        <div
          className={`flex-1 flex gap-1.5 ${
            tpl.sidebarPosition === "left" ? "flex-row-reverse" : "flex-row"
          }`}
        >
          <div className="flex-[2] space-y-1.5">
            <div className="h-1 w-10 rounded-xs" style={{ backgroundColor: accent }} />
            <div className="h-1 w-full rounded-xs bg-zinc-200" />
            <div className="h-1 w-5/6 rounded-xs bg-zinc-200" />
            <div className="h-1 w-10 rounded-xs mt-1" style={{ backgroundColor: accent }} />
            <div className="h-1 w-full rounded-xs bg-zinc-200" />
            <div className="h-1 w-4/5 rounded-xs bg-zinc-200" />
          </div>
          <div
            className="flex-1 rounded-xs p-1 space-y-1"
            style={{
              backgroundColor:
                tpl.id === "glalie" ? hexToRgba(accent, 0.08) : "rgba(0,0,0,0.03)",
            }}
          >
            <div className="h-1 w-8 rounded-xs" style={{ backgroundColor: accent }} />
            <div className="h-1 w-full rounded-xs bg-zinc-300" />
            <div className="h-1 w-4/5 rounded-xs bg-zinc-300" />
          </div>
        </div>
      ) : (
        <div className="flex-1 space-y-1.5">
          <div className="h-1 w-12 rounded-xs" style={{ backgroundColor: accent }} />
          <div className="h-1 w-full rounded-xs bg-zinc-200" />
          <div className="h-1 w-11/12 rounded-xs bg-zinc-200" />
          <div className="h-1 w-12 rounded-xs mt-1" style={{ backgroundColor: accent }} />
          <div className="h-1 w-full rounded-xs bg-zinc-200" />
          <div className="h-1 w-10/12 rounded-xs bg-zinc-200" />
          <div className="h-1 w-full rounded-xs bg-zinc-200" />
        </div>
      )}
    </div>
  );
};

interface ResumeV2ArtboardProps {
  resume: DossierResume;
  showGuides?: boolean;
  spreadMode?: "vertical" | "spread";
  isPrint?: boolean;
  onClickSection?: (sectionId: string) => void;
}

const RichHtmlBlock: React.FC<{
  html?: string;
  underlineLinks: boolean;
}> = ({ html, underlineLinks }) => {
  const safe = useMemo(() => sanitizeResumeHtml(html), [html]);
  if (!safe) return null;
  return (
    <div
      className={`resume-v2-rich ${underlineLinks ? "resume-v2-underline-links" : ""}`}
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  );
};

const ArtboardHeader: React.FC<{
  header: ResumeHeaderData;
  v2: ResumeV2Metadata;
}> = ({ header, v2 }) => {
  const hideIcons = v2.typography.hideIcons;
  const underlineLinks = v2.typography.underlineLinks;
  const isBanner = v2.template === "bronzor";
  const isTint = v2.template === "azurill";

  const linkItems = [
    header.website
      ? { label: header.website.replace(/^https?:\/\//i, ""), url: normalizeUrl(header.website) }
      : null,
    ...(header.links ?? []).map((l) => ({
      label: l.label || l.url.replace(/^https?:\/\//i, ""),
      url: normalizeUrl(l.url),
    })),
  ].filter((x): x is { label: string; url: string } => Boolean(x && x.url));

  const wrapperStyle: React.CSSProperties = isBanner
    ? {
        backgroundColor: "var(--primary)",
        color: "#ffffff",
        padding: "14px 18px",
        borderRadius: "4px",
        marginBottom: "14px",
      }
    : isTint
      ? {
          backgroundColor: hexToRgba(v2.theme.primary, 0.06),
          borderLeft: "3px solid var(--primary)",
          padding: "10px 14px",
          borderRadius: "2px",
          marginBottom: "14px",
        }
      : {
          borderBottom: `1.5px solid ${
            v2.template === "onyx" ? "var(--primary)" : hexToRgba(v2.theme.primary, 0.35)
          }`,
          paddingBottom: "10px",
          marginBottom: "14px",
        };

  const hasPhoto = Boolean(header.photoUrl?.trim()) && header.showPhoto !== false;
  const defaultPhotoSide: "left" | "right" =
    v2.template === "azurill" ? "left" : "right";
  const effectivePhotoPos = resolveEffectivePhotoPosition(
    header.photoPosition,
    defaultPhotoSide,
  );
  const photoSizePx = getPhotoDimensionsPx(header.photoSize);
  const photoRadius = getPhotoBorderRadius(header.photoShape);

  return (
    <header className="resume-v2-header" style={wrapperStyle}>
      <div
        className={hasPhoto ? "flex items-center justify-between gap-4" : undefined}
        style={
          hasPhoto
            ? {
                flexDirection:
                  effectivePhotoPos === "left" ? "row" : "row-reverse",
              }
            : undefined
        }
      >
        {hasPhoto && (
          <img
            src={header.photoUrl}
            alt={header.fullName || "Profile photo"}
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
            style={{
              width: `${photoSizePx}px`,
              height: `${photoSizePx}px`,
              borderRadius: photoRadius,
              objectFit: "cover",
              flexShrink: 0,
              border: isBanner
                ? "2px solid rgba(255,255,255,0.45)"
                : `1px solid ${hexToRgba(v2.theme.text, 0.16)}`,
              backgroundColor: isBanner ? "rgba(255,255,255,0.12)" : "#f8fafc",
            }}
          />
        )}

        <div className="min-w-0 flex-1">
          <h1
            style={{
              fontSize: "1.85em",
              fontWeight: 700,
              lineHeight: 1.15,
              letterSpacing: "-0.02em",
              color: isBanner ? "#ffffff" : "var(--text)",
              margin: 0,
            }}
          >
            {header.fullName || "Your Name"}
          </h1>
          {header.headline && (
            <div
              style={{
                fontSize: "1.05em",
                fontWeight: 500,
                marginTop: "3px",
                color: isBanner ? "rgba(255,255,255,0.9)" : "var(--primary)",
              }}
            >
              {header.headline}
            </div>
          )}

          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-1"
            style={{
              marginTop: "7px",
              fontSize: "0.86em",
              color: isBanner
                ? "rgba(255,255,255,0.88)"
                : hexToRgba(v2.theme.text, 0.78),
            }}
          >
            {header.email && (
              <a
                href={`mailto:${header.email}`}
                className="inline-flex items-center gap-1"
                style={{
                  color: "inherit",
                  textDecoration: underlineLinks ? "underline" : "none",
                }}
              >
                {!hideIcons && <Mail className="w-3 h-3 shrink-0" />}
                <span>{header.email}</span>
              </a>
            )}
            {header.phone && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                {!hideIcons && <Phone className="w-3 h-3 shrink-0" />}
                <span>{header.phone}</span>
              </span>
            )}
            {header.location && (
              <span className="inline-flex items-center gap-1">
                {!hideIcons && <MapPin className="w-3 h-3 shrink-0" />}
                <span>{header.location}</span>
              </span>
            )}
            {linkItems.map((lnk, idx) => (
              <a
                key={`${lnk.url}-${idx}`}
                href={lnk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1"
                style={{
                  color: isBanner ? "#ffffff" : "var(--primary)",
                  textDecoration: underlineLinks ? "underline" : "none",
                }}
              >
                {!hideIcons &&
                  (idx === 0 && header.website ? (
                    <Globe className="w-3 h-3 shrink-0" />
                  ) : (
                    <Link2 className="w-3 h-3 shrink-0" />
                  ))}
                <span>{lnk.label}</span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
};

const ArtboardSectionBlock: React.FC<{
  section: ResumeSection;
  v2: ResumeV2Metadata;
  onClickSection?: (sectionId: string) => void;
}> = ({ section, v2, onClickSection }) => {
  if (section.hidden) return null;
  const visibleItems = section.items.filter((i) => !i.hidden);
  if (visibleItems.length === 0) return null;

  const underlineLinks = v2.typography.underlineLinks;
  const gridCols = section.columns ?? section.customConfig?.columns ?? 1;

  const headingStyle: React.CSSProperties =
    v2.template === "bronzor"
      ? {
          fontSize: "0.95em",
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          color: "var(--primary)",
          borderLeft: "3px solid var(--primary)",
          paddingLeft: "7px",
          marginBottom: "7px",
        }
      : v2.template === "glalie"
        ? {
            fontSize: "0.92em",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--primary)",
            borderBottom: `1px solid ${hexToRgba(v2.theme.primary, 0.25)}`,
            paddingBottom: "3px",
            marginBottom: "7px",
          }
        : {
            fontSize: "0.95em",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            color: v2.template === "azurill" ? "var(--primary)" : "var(--text)",
            borderBottom: `1.5px solid ${
              v2.template === "onyx"
                ? "var(--text)"
                : hexToRgba(v2.theme.primary, 0.45)
            }`,
            paddingBottom: "2.5px",
            marginBottom: "7px",
          };

  const renderSectionBody = () => {
    if (section.kind === "summary") {
      return (
        <div className="space-y-2">
          {(visibleItems as ResumeSummaryItem[]).map((s) => (
            <div key={s.id}>
              {s.richHtml ? (
                <RichHtmlBlock
                  html={s.richHtml}
                  underlineLinks={underlineLinks}
                />
              ) : (
                <p style={{ margin: 0 }}>{s.text}</p>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (section.kind === "experience" || section.kind === "education") {
      return (
        <div
          style={{
            display: gridCols > 1 ? "grid" : "flex",
            flexDirection: gridCols > 1 ? undefined : "column",
            gridTemplateColumns:
              gridCols > 1 ? `repeat(${gridCols}, minmax(0, 1fr))` : undefined,
            gap: "9px 14px",
          }}
        >
          {(visibleItems as ResumeExperienceItem[]).map((e) => {
            const dates = [e.startDate, e.current ? "Present" : e.endDate]
              .filter(Boolean)
              .join(" – ");
            const visibleBullets = e.bullets.filter(
              (b) => !b.hidden && b.text.trim(),
            );
            return (
              <div key={e.id} className="resume-v2-item">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <span style={{ fontWeight: 700 }}>{e.title}</span>
                    {e.organization && (
                      <span style={{ color: "var(--primary)", fontWeight: 500 }}>
                        {" · "}
                        {e.organization}
                      </span>
                    )}
                  </div>
                  {dates && (
                    <span
                      className="shrink-0 tabular-nums"
                      style={{
                        fontSize: "0.86em",
                        color: hexToRgba(v2.theme.text, 0.7),
                      }}
                    >
                      {dates}
                    </span>
                  )}
                </div>
                {e.location && (
                  <div
                    style={{
                      fontSize: "0.85em",
                      color: hexToRgba(v2.theme.text, 0.65),
                    }}
                  >
                    {e.location}
                  </div>
                )}
                {e.richHtml ? (
                  <div style={{ marginTop: "3px" }}>
                    <RichHtmlBlock
                      html={e.richHtml}
                      underlineLinks={underlineLinks}
                    />
                  </div>
                ) : (
                  <>
                    {e.summary && (
                      <p style={{ margin: "3px 0 0" }}>{e.summary}</p>
                    )}
                    {visibleBullets.length > 0 && (
                      <ul
                        style={{
                          margin: "3px 0 0",
                          paddingLeft: "15px",
                          listStyleType: "disc",
                        }}
                      >
                        {visibleBullets.map((b) => (
                          <li key={b.id} style={{ marginBottom: "1.5px" }}>
                            {b.text}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    if (section.kind === "projects") {
      return (
        <div
          style={{
            display: gridCols > 1 ? "grid" : "flex",
            flexDirection: gridCols > 1 ? undefined : "column",
            gridTemplateColumns:
              gridCols > 1 ? `repeat(${gridCols}, minmax(0, 1fr))` : undefined,
            gap: "9px 14px",
          }}
        >
          {(visibleItems as ResumeProjectItem[]).map((p) => {
            const visibleBullets = p.bullets.filter(
              (b) => !b.hidden && b.text.trim(),
            );
            return (
              <div key={p.id} className="resume-v2-item">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <span style={{ fontWeight: 700 }}>{p.name}</span>
                    {p.roleOrContext && (
                      <span style={{ color: "var(--primary)", fontWeight: 500 }}>
                        {" · "}
                        {p.roleOrContext}
                      </span>
                    )}
                  </div>
                  {p.timeframe && (
                    <span
                      className="shrink-0 tabular-nums"
                      style={{
                        fontSize: "0.86em",
                        color: hexToRgba(v2.theme.text, 0.7),
                      }}
                    >
                      {p.timeframe}
                    </span>
                  )}
                </div>

                {p.techStack.length > 0 && (
                  <div
                    style={{
                      fontSize: "0.84em",
                      color: hexToRgba(v2.theme.text, 0.7),
                      marginTop: "1px",
                    }}
                  >
                    {p.techStack.join(" · ")}
                  </div>
                )}

                {p.richHtml ? (
                  <div style={{ marginTop: "3px" }}>
                    <RichHtmlBlock
                      html={p.richHtml}
                      underlineLinks={underlineLinks}
                    />
                  </div>
                ) : (
                  <>
                    {p.summary && (
                      <p style={{ margin: "3px 0 0" }}>{p.summary}</p>
                    )}
                    {visibleBullets.length > 0 && (
                      <ul
                        style={{
                          margin: "3px 0 0",
                          paddingLeft: "15px",
                          listStyleType: "disc",
                        }}
                      >
                        {visibleBullets.map((b) => (
                          <li key={b.id} style={{ marginBottom: "1.5px" }}>
                            {b.text}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    if (section.kind === "skills") {
      const groups = getOrderedVisibleSkillGroups(section);
      const skillCols = section.columns ?? section.skillsConfig?.columns ?? 2;
      const layout = section.skillsConfig?.layout ?? "grid";

      if (layout === "comma") {
        return (
          <div className="space-y-1">
            {groups.map(([cat, list]) => (
              <div key={cat}>
                <strong style={{ color: "var(--primary)" }}>{cat}: </strong>
                <span>{list.map((s) => s.name).join(", ")}</span>
              </div>
            ))}
          </div>
        );
      }

      if (layout === "chips") {
        return (
          <div className="space-y-2">
            {groups.map(([cat, list]) => (
              <div key={cat} className="space-y-1">
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: "0.86em",
                    color: "var(--primary)",
                  }}
                >
                  {cat}
                </div>
                <div className="flex flex-wrap gap-1">
                  {list.map((s: ResumeSkillItem) => (
                    <span
                      key={s.id}
                      style={{
                        fontSize: "0.84em",
                        padding: "1px 6px",
                        borderRadius: "3px",
                        border: `1px solid ${hexToRgba(v2.theme.primary, 0.25)}`,
                        backgroundColor: hexToRgba(v2.theme.primary, 0.05),
                      }}
                    >
                      {s.name}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        );
      }

      return (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${skillCols}, minmax(0, 1fr))`,
            gap: "6px 12px",
          }}
        >
          {groups.map(([cat, list]) => (
            <div key={cat}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: "0.88em",
                  color: "var(--primary)",
                }}
              >
                {cat}
              </div>
              <div style={{ fontSize: "0.9em" }}>
                {list.map((s) => s.name).join(", ")}
              </div>
            </div>
          ))}
        </div>
      );
    }

    // Custom section
    const customItems = visibleItems as ResumeCustomItem[];
    return (
      <div
        style={{
          display: gridCols > 1 ? "grid" : "flex",
          flexDirection: gridCols > 1 ? undefined : "column",
          gridTemplateColumns:
            gridCols > 1 ? `repeat(${gridCols}, minmax(0, 1fr))` : undefined,
          gap: "7px 14px",
        }}
      >
        {customItems.map((c) => {
          if (c.structure === "entries") {
            const visibleBullets = (c.bullets ?? []).filter(
              (b) => !b.hidden && b.text.trim(),
            );
            return (
              <div key={c.id} className="resume-v2-item">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <span style={{ fontWeight: 700 }}>{c.title}</span>
                    {c.subtitle && (
                      <span style={{ color: "var(--primary)", fontWeight: 500 }}>
                        {" · "}
                        {c.subtitle}
                      </span>
                    )}
                  </div>
                  {c.dates && (
                    <span
                      className="shrink-0 tabular-nums"
                      style={{
                        fontSize: "0.86em",
                        color: hexToRgba(v2.theme.text, 0.7),
                      }}
                    >
                      {c.dates}
                    </span>
                  )}
                </div>
                {c.richHtml ? (
                  <div style={{ marginTop: "2px" }}>
                    <RichHtmlBlock
                      html={c.richHtml}
                      underlineLinks={underlineLinks}
                    />
                  </div>
                ) : (
                  visibleBullets.length > 0 && (
                    <ul
                      style={{
                        margin: "3px 0 0",
                        paddingLeft: "15px",
                        listStyleType: "disc",
                      }}
                    >
                      {visibleBullets.map((b) => (
                        <li key={b.id}>{b.text}</li>
                      ))}
                    </ul>
                  )
                )}
              </div>
            );
          }

          if (c.structure === "tags") {
            return (
              <div key={c.id} className="resume-v2-item">
                {c.groupName && (
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: "0.88em",
                      color: "var(--primary)",
                      marginBottom: "2px",
                    }}
                  >
                    {c.groupName}
                  </div>
                )}
                <div className="flex flex-wrap gap-1">
                  {(c.tagNames ?? []).map((tag, idx) => (
                    <span
                      key={`${tag}-${idx}`}
                      style={{
                        fontSize: "0.84em",
                        padding: "1px 6px",
                        borderRadius: "3px",
                        border: `1px solid ${hexToRgba(v2.theme.primary, 0.28)}`,
                        backgroundColor: hexToRgba(v2.theme.primary, 0.05),
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          }

          if (c.structure === "prose") {
            return (
              <div key={c.id} className="resume-v2-item">
                {c.heading && (
                  <div style={{ fontWeight: 700, marginBottom: "2px" }}>
                    {c.heading}
                  </div>
                )}
                {c.richHtml ? (
                  <RichHtmlBlock
                    html={c.richHtml}
                    underlineLinks={underlineLinks}
                  />
                ) : (
                  c.body && <p style={{ margin: 0 }}>{c.body}</p>
                )}
              </div>
            );
          }

          // kv
          return (
            <div key={c.id} className="resume-v2-item">
              <div className="flex items-baseline justify-between gap-2">
                <span style={{ fontWeight: 700 }}>{c.label}</span>
                {c.value && (
                  <span style={{ color: "var(--primary)", fontWeight: 500 }}>
                    {c.value}
                  </span>
                )}
              </div>
              {c.detail && (
                <div
                  style={{
                    fontSize: "0.85em",
                    color: hexToRgba(v2.theme.text, 0.7),
                  }}
                >
                  {c.detail}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <section
      className={`resume-v2-section ${
        onClickSection ? "cursor-pointer hover:outline hover:outline-1 hover:outline-blue-400/50 rounded-[2px]" : ""
      }`}
      data-section-id={section.id}
      onClick={
        onClickSection
          ? (e) => {
              e.stopPropagation();
              onClickSection(section.id);
            }
          : undefined
      }
      style={{ marginBottom: "13px" }}
    >
      <h2 className="resume-v2-section-heading" style={headingStyle}>
        {section.title}
      </h2>
      {renderSectionBody()}
    </section>
  );
};

export const ResumeV2Artboard: React.FC<ResumeV2ArtboardProps> = ({
  resume,
  showGuides = false,
  spreadMode = "vertical",
  isPrint = false,
  onClickSection,
}) => {
  const v2 = useMemo(() => ensureResumeV2Metadata(resume), [resume]);
  const paper = getPaperDimensionsPx(v2.pageFormat);
  const sectionMap = useMemo(
    () => new Map(resume.sections.map((s) => [s.id, s])),
    [resume.sections],
  );

  useEffect(() => {
    ensureGoogleFontLoaded(v2.typography.fontFamily);
  }, [v2.typography.fontFamily]);

  const scopedCss = useMemo(
    () => scopeCustomCss(v2.customCss, resume.id),
    [v2.customCss, resume.id],
  );

  const marginPx = Math.round(v2.marginMm * (96 / 25.4));
  const totalPages = Math.max(1, v2.layout.length);
  const tplMeta =
    RESUME_V2_TEMPLATES.find((t) => t.id === v2.template) ??
    RESUME_V2_TEMPLATES[0];

  const artboardCssVars: React.CSSProperties = {
    ["--primary" as string]: v2.theme.primary,
    ["--text" as string]: v2.theme.text,
    ["--bg" as string]: v2.theme.background,
    ["--font-family" as string]: getFontCssStack(v2.typography.fontFamily),
    ["--font-size" as string]: `${v2.typography.fontSizePt}pt`,
    ["--line-height" as string]: `${v2.typography.lineHeight}`,
    ["--margin" as string]: `${marginPx}px`,
    fontFamily: "var(--font-family)",
    fontSize: "var(--font-size)",
    lineHeight: "var(--line-height)",
    color: "var(--text)",
  };

  return (
    <div
      className="resume-artboard"
      data-resume-id={resume.id}
      data-template={v2.template}
      style={artboardCssVars}
    >
      {/* Base scoped artboard styles for TipTap rich HTML + custom user CSS */}
      <style>{`
        .resume-artboard[data-resume-id="${resume.id}"] .resume-v2-rich p { margin: 0 0 3px 0; }
        .resume-artboard[data-resume-id="${resume.id}"] .resume-v2-rich p:last-child { margin-bottom: 0; }
        .resume-artboard[data-resume-id="${resume.id}"] .resume-v2-rich ul { margin: 2px 0 3px 0; padding-left: 16px; list-style-type: disc; }
        .resume-artboard[data-resume-id="${resume.id}"] .resume-v2-rich ol { margin: 2px 0 3px 0; padding-left: 16px; list-style-type: decimal; }
        .resume-artboard[data-resume-id="${resume.id}"] .resume-v2-rich li { margin-bottom: 1.5px; }
        .resume-artboard[data-resume-id="${resume.id}"] .resume-v2-rich a { color: var(--primary); text-decoration: none; }
        .resume-artboard[data-resume-id="${resume.id}"] .resume-v2-rich.resume-v2-underline-links a { text-decoration: underline; }
        ${scopedCss}
      `}</style>

      <div
        className={
          isPrint
            ? "flex flex-col"
            : spreadMode === "spread"
              ? "grid grid-cols-2 gap-8 items-start"
              : "flex flex-col items-center gap-8"
        }
      >
        {v2.layout.map((pageCols, pageIdx) => {
          const mainIds = pageCols[0] ?? [];
          const sideIds = pageCols[1] ?? [];
          const hasSide = sideIds.some((id) => {
            const s = sectionMap.get(id);
            return s && !s.hidden && s.items.some((i) => !i.hidden);
          });
          const isLeftSide = tplMeta.sidebarPosition === "left";

          return (
            <div
              key={pageIdx}
              className={
                isPrint
                  ? "kanso-dossier-print-sheet"
                  : "flex flex-col items-center gap-2"
              }
            >
              {!isPrint && (
                <div
                  className="kanso-print-hide px-2.5 py-0.5 rounded-md border text-[11px] font-medium tabular-nums"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  Page {pageIdx + 1} of {totalPages}
                </div>
              )}

              <div
                className={`resume-v2-page relative overflow-hidden ${
                  isPrint ? "" : "shadow-xl"
                }`}
                style={{
                  width: `${paper.width}px`,
                  height: `${paper.height}px`,
                  backgroundColor: "var(--bg)",
                  padding: `${marginPx}px`,
                  boxSizing: "border-box",
                  borderRadius: isPrint ? 0 : "2px",
                }}
              >
                {/* Optional Margin & Column Guides */}
                {showGuides && !isPrint && (
                  <div
                    className="pointer-events-none absolute inset-0 z-20"
                    aria-hidden="true"
                  >
                    <div
                      className="absolute border border-dashed"
                      style={{
                        top: `${marginPx}px`,
                        right: `${marginPx}px`,
                        bottom: `${marginPx}px`,
                        left: `${marginPx}px`,
                        borderColor: "rgba(59, 130, 246, 0.45)",
                      }}
                    />
                    {hasSide && (
                      <div
                        className="absolute border-l border-dashed"
                        style={{
                          top: `${marginPx}px`,
                          bottom: `${marginPx}px`,
                          left: isLeftSide ? "34%" : "66%",
                          borderColor: "rgba(59, 130, 246, 0.45)",
                        }}
                      />
                    )}
                  </div>
                )}

                {/* Render Header on Page 1 */}
                {pageIdx === 0 && (
                  <ArtboardHeader header={resume.header} v2={v2} />
                )}

                {/* Page Columns */}
                {hasSide ? (
                  <div
                    className={`flex items-start gap-5 ${
                      isLeftSide ? "flex-row-reverse" : "flex-row"
                    }`}
                  >
                    <div className="min-w-0" style={{ flex: "2 1 0%" }}>
                      {mainIds.map((secId) => {
                        const sec = sectionMap.get(secId);
                        return sec ? (
                          <ArtboardSectionBlock
                            key={sec.id}
                            section={sec}
                            v2={v2}
                            onClickSection={onClickSection}
                          />
                        ) : null;
                      })}
                    </div>

                    <aside
                      className="min-w-0 rounded-sm"
                      style={{
                        flex: "1 1 0%",
                        backgroundColor:
                          v2.template === "glalie"
                            ? hexToRgba(v2.theme.primary, 0.05)
                            : "transparent",
                        padding: v2.template === "glalie" ? "10px 12px" : 0,
                        borderLeft:
                          v2.template === "azurill"
                            ? `1px solid ${hexToRgba(v2.theme.primary, 0.2)}`
                            : undefined,
                        paddingLeft: v2.template === "azurill" ? "14px" : undefined,
                      }}
                    >
                      {sideIds.map((secId) => {
                        const sec = sectionMap.get(secId);
                        return sec ? (
                          <ArtboardSectionBlock
                            key={sec.id}
                            section={sec}
                            v2={v2}
                            onClickSection={onClickSection}
                          />
                        ) : null;
                      })}
                    </aside>
                  </div>
                ) : (
                  <div>
                    {[...mainIds, ...sideIds].map((secId) => {
                      const sec = sectionMap.get(secId);
                      return sec ? (
                        <ArtboardSectionBlock
                          key={sec.id}
                          section={sec}
                          v2={v2}
                          onClickSection={onClickSection}
                        />
                      ) : null;
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
