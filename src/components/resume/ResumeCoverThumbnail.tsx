import React, { useEffect, useState } from "react";
import type { ResumeCareerBank, ResumeRecord } from "../../types/resume";
import {
  isTwoColumnResumeTemplate,
  resolveResumeData,
} from "../../lib/resumeUtils";

interface ResumeCoverThumbnailProps {
  resume: ResumeRecord;
  bank: ResumeCareerBank;
  customCoverDataUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export const ResumeCoverThumbnail: React.FC<ResumeCoverThumbnailProps> =
  React.memo(
    ({ resume, bank, customCoverDataUrl, size = "md", className = "" }) => {
      const [imgFailed, setImgFailed] = useState(false);

      useEffect(() => {
        setImgFailed(false);
      }, [customCoverDataUrl]);

      if (customCoverDataUrl && !imgFailed) {
        return (
          <div
            className={`relative overflow-hidden rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] aspect-[3/4] ${className}`}
          >
            <img
              src={customCoverDataUrl}
              alt={`Cover of ${resume.title}`}
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover pointer-events-none select-none"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-black/22 via-white/8 to-transparent"
            />
          </div>
        );
      }

      const resolved = resolveResumeData(resume, bank);
      const accent = resume.style.accentColor || "#3b6998";
      const template = resume.style.templateId;
      const visibleSections = resolved.sections.filter(
        (s) => s.section.visible && s.entries.some((e) => e.entry.visible),
      );
      const displayName =
        resolved.header?.fullName?.trim() || resume.title || "Untitled";
      const displayHeadline =
        resolved.header?.headline?.trim() ||
        resume.targetRole ||
        resume.companyName ||
        "";

      const isSm = size === "sm";
      const isTwoColLeft = template === "compact-two-col";
      const isTwoColRight = template === "timeline-accent";
      const isTwoCol = isTwoColumnResumeTemplate(template);
      const isModern = template === "modern-executive";
      const isEditorial =
        template === "minimal-editorial" || template === "harvard-academic";
      const isCentered =
        template === "harvard-academic" ||
        template === "jake-tech" ||
        resume.style.headerAlign === "center";

      return (
        <div
          className={`relative overflow-hidden rounded-[4px] border border-[var(--border-subtle)] aspect-[3/4] flex flex-col select-none bg-white text-[#1b1b18] shadow-xs ${className}`}
        >
          {/* Book-style subtle left spine fold */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/[0.08] via-black/[0.02] to-transparent z-20"
          />

          {/* Modern Executive Top Accent Bar */}
          {isModern && (
            <div
              className={
                isSm ? "h-1.5 w-full shrink-0" : "px-3 pt-2.5 pb-2 shrink-0"
              }
              style={{ backgroundColor: accent }}
            >
              {!isSm && (
                <>
                  <div className="text-[10px] font-bold tracking-tight text-white truncate">
                    {displayName}
                  </div>
                  {displayHeadline && (
                    <div className="text-[7px] text-white/85 truncate mt-0.5">
                      {displayHeadline}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Classic / Editorial / Harvard / Jake / Swiss / Two-Col Header */}
          {!isModern && (
            <div
              className={`${
                isSm ? "px-1.5 pt-1.5 pb-1" : "px-3 pt-3 pb-1.5"
              } shrink-0 ${isCentered ? "text-center" : "text-left"}`}
              style={{
                borderBottom: isEditorial
                  ? "1px solid rgba(0,0,0,0.12)"
                  : template === "jake-tech"
                    ? "1px solid #18181b"
                    : `1.5px solid ${accent}`,
              }}
            >
              {isSm ? (
                <div className="space-y-0.5">
                  <div
                    className="h-1 w-3/4 rounded-full"
                    style={{ backgroundColor: accent }}
                  />
                  <div className="h-0.5 w-1/2 rounded-full bg-black/20" />
                </div>
              ) : (
                <>
                  <div
                    className={`text-[10px] font-bold truncate ${
                      isEditorial ? "font-serif-editorial" : ""
                    }`}
                    style={{
                      color:
                        isEditorial || template === "jake-tech"
                          ? "#18181b"
                          : accent,
                    }}
                  >
                    {displayName}
                  </div>
                  {displayHeadline && (
                    <div className="text-[7px] text-black/60 truncate mt-0.5">
                      {displayHeadline}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Miniature Document Body */}
          {isTwoCol ? (
            <div
              className={`flex-1 grid gap-1.5 ${
                isSm ? "p-1.5" : "p-2.5"
              } overflow-hidden`}
              style={{
                gridTemplateColumns: isTwoColRight
                  ? "1fr 34%"
                  : "34% 1fr",
              }}
            >
              {isTwoColLeft && (
                <div
                  className="rounded-xs p-1 space-y-1.5"
                  style={{ backgroundColor: `${accent}10` }}
                >
                  {Array.from({ length: isSm ? 2 : 3 }).map((_, idx) => (
                    <div key={idx} className="space-y-0.5">
                      <div
                        className="h-[2px] w-4/5 rounded-full"
                        style={{ backgroundColor: accent }}
                      />
                      <div className="h-[2px] w-full rounded-full bg-black/15" />
                      <div className="h-[2px] w-2/3 rounded-full bg-black/15" />
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-1.5">
                {visibleSections.slice(0, isSm ? 2 : 3).map((sec) => (
                  <div key={sec.section.id} className="space-y-0.5">
                    {!isSm && (
                      <div
                        className="text-[6px] font-bold uppercase tracking-wider truncate"
                        style={{ color: accent }}
                      >
                        {sec.section.heading}
                      </div>
                    )}
                    <div className="h-[2px] w-5/6 rounded-full bg-black/25" />
                    <div className="h-[2px] w-full rounded-full bg-black/15" />
                    <div className="h-[2px] w-4/5 rounded-full bg-black/12" />
                  </div>
                ))}
              </div>
              {isTwoColRight && (
                <div
                  className="rounded-xs p-1 space-y-1.5"
                  style={{ backgroundColor: `${accent}10` }}
                >
                  {Array.from({ length: isSm ? 2 : 3 }).map((_, idx) => (
                    <div key={idx} className="space-y-0.5">
                      <div
                        className="h-[2px] w-4/5 rounded-full"
                        style={{ backgroundColor: accent }}
                      />
                      <div className="h-[2px] w-full rounded-full bg-black/15" />
                      <div className="h-[2px] w-2/3 rounded-full bg-black/15" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              className={`flex-1 flex flex-col ${
                isSm ? "px-1.5 py-1 gap-1" : "px-3 py-2 gap-1.5"
              } overflow-hidden`}
            >
              {visibleSections.length === 0 ? (
                <div className="space-y-1.5 pt-1 opacity-45">
                  <div className="h-[2px] w-3/5 rounded-full bg-black/25" />
                  <div className="h-[2px] w-full rounded-full bg-black/15" />
                  <div className="h-[2px] w-5/6 rounded-full bg-black/15" />
                </div>
              ) : (
                visibleSections.slice(0, isSm ? 3 : 4).map((sec) => {
                  const visEntries = sec.entries.filter((e) => e.entry.visible);
                  return (
                    <div key={sec.section.id} className="space-y-0.5">
                      {!isSm && (
                        <div className="flex items-center gap-1">
                          <span
                            className={`text-[6.5px] font-bold uppercase tracking-wider truncate ${
                              isEditorial ? "font-serif-editorial" : ""
                            }`}
                            style={{
                              color:
                                isEditorial || template === "jake-tech"
                                  ? "#18181b"
                                  : accent,
                            }}
                          >
                            {sec.section.heading}
                          </span>
                          <span className="flex-1 h-px bg-black/10" />
                        </div>
                      )}
                      {visEntries.slice(0, isSm ? 1 : 2).map((ent) => (
                        <div key={ent.entry.id} className="space-y-[2px]">
                          {isSm ? (
                            <div className="h-[2px] w-4/5 rounded-full bg-black/25" />
                          ) : (
                            <div className="text-[6.5px] font-semibold text-black/80 truncate leading-tight">
                              {ent.title}
                            </div>
                          )}
                          <div className="h-[2px] w-full rounded-full bg-black/12" />
                          {!isSm && (
                            <div className="h-[2px] w-4/5 rounded-full bg-black/10" />
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Bottom template whisper */}
          {!isSm && (
            <div className="px-3 pb-1.5 pt-1 border-t border-black/[0.06] flex items-center justify-between text-[6px] font-mono-tabular uppercase tracking-wider text-black/45">
              <span>{resume.style.paperSize}</span>
              <span>{template.replace(/-/g, " ")}</span>
            </div>
          )}
        </div>
      );
    },
  );
