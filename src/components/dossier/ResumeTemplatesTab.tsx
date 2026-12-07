import React from "react";
import { Check, RotateCcw } from "lucide-react";
import type { ResumeDisplayConfig, ResumeTemplateId } from "../../types/dossier";
import { RESUME_TEMPLATES, type TemplateMeta } from "../../lib/dossierUtils";

interface ResumeTemplatesTabProps {
  display: ResumeDisplayConfig;
  onSelectTemplate: (tpl: TemplateMeta) => void;
  onResetTemplateDefaults: (tpl: TemplateMeta) => void;
}

const TemplateWireframe: React.FC<{
  tpl: TemplateMeta;
  accentColor: string;
}> = ({ tpl, accentColor }) => {
  const id: ResumeTemplateId = tpl.id;
  const isBanner =
    id === "canva-executive-banner" || id === "executive";
  const isMonogram = id === "canva-monogram-split";
  const isTimeline = id === "canva-timeline-rail";
  const isEditorial = id === "canva-editorial" || id === "minimalist";
  const isCentered =
    id === "classic-serif" ||
    id === "harvard-academic" ||
    id === "jakes-tech" ||
    id === "canva-editorial";
  const isLeftCol = id === "swiss-grid";
  const isDenseAts = id === "canva-tech-ats" || id === "jakes-tech";

  const mutedLine = "rgba(113, 113, 122, 0.24)";
  const darkLine = "rgba(24, 24, 27, 0.72)";
  const subtleFill = "rgba(113, 113, 122, 0.08)";

  return (
    <div
      className="w-full aspect-[4/3] rounded-lg border bg-white p-2.5 flex flex-col gap-2 overflow-hidden"
      style={{ borderColor: "rgba(0,0,0,0.08)" }}
      aria-hidden="true"
    >
      {/* Header Wireframe */}
      {isBanner ? (
        <div
          className="rounded px-2 py-2 space-y-1 shrink-0"
          style={{ backgroundColor: accentColor }}
        >
          <div className="h-2 w-2/5 rounded-sm bg-white/95" />
          <div className="h-1 w-3/5 rounded-sm bg-white/65" />
          <div className="flex gap-1 pt-0.5">
            <div className="h-1 w-8 rounded-sm bg-white/50" />
            <div className="h-1 w-8 rounded-sm bg-white/50" />
            <div className="h-1 w-8 rounded-sm bg-white/50" />
          </div>
        </div>
      ) : isMonogram ? (
        <div
          className="flex items-center justify-between gap-2 pb-1.5 border-b shrink-0"
          style={{ borderColor: accentColor }}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <div
              className="w-5 h-5 rounded flex items-center justify-center text-[8px] font-bold text-white shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              JA
            </div>
            <div className="space-y-1 flex-1">
              <div className="h-1.5 w-3/4 rounded-sm" style={{ backgroundColor: darkLine }} />
              <div className="h-1 w-1/2 rounded-sm" style={{ backgroundColor: accentColor }} />
            </div>
          </div>
          <div className="space-y-1 w-10 shrink-0 flex flex-col items-end">
            <div className="h-1 w-full rounded-sm" style={{ backgroundColor: mutedLine }} />
            <div className="h-1 w-4/5 rounded-sm" style={{ backgroundColor: mutedLine }} />
          </div>
        </div>
      ) : (
        <div
          className={`pb-1.5 shrink-0 space-y-1 ${isCentered ? "flex flex-col items-center" : ""}`}
          style={{
            borderBottom: isEditorial
              ? `1px solid ${mutedLine}`
              : `1.5px solid ${accentColor}`,
          }}
        >
          <div className="h-2 w-2/5 rounded-sm" style={{ backgroundColor: darkLine }} />
          <div
            className="h-1 w-1/3 rounded-sm"
            style={{ backgroundColor: isEditorial ? mutedLine : accentColor }}
          />
          <div className="flex gap-1.5 pt-0.5">
            <div className="h-1 w-7 rounded-sm" style={{ backgroundColor: mutedLine }} />
            <div className="h-1 w-7 rounded-sm" style={{ backgroundColor: mutedLine }} />
            <div className="h-1 w-7 rounded-sm" style={{ backgroundColor: mutedLine }} />
          </div>
        </div>
      )}

      {/* Body Wireframe */}
      {tpl.twoColumn ? (
        <div
          className={`flex-1 min-h-0 flex gap-2 ${isLeftCol ? "flex-row-reverse" : "flex-row"}`}
        >
          <div className="flex-1 space-y-2">
            {[0, 1].map((blk) => (
              <div key={blk} className="space-y-1">
                <div
                  className="h-1.5 w-14 rounded-sm"
                  style={{ backgroundColor: accentColor, opacity: 0.85 }}
                />
                <div className="h-1 w-full rounded-sm" style={{ backgroundColor: darkLine }} />
                <div className="h-1 w-11/12 rounded-sm" style={{ backgroundColor: mutedLine }} />
                <div className="h-1 w-4/5 rounded-sm" style={{ backgroundColor: mutedLine }} />
              </div>
            ))}
          </div>
          <div
            className="w-[35%] rounded p-1.5 space-y-1.5"
            style={{ backgroundColor: subtleFill }}
          >
            <div
              className="h-1.5 w-10 rounded-sm"
              style={{ backgroundColor: accentColor, opacity: 0.85 }}
            />
            <div className="flex flex-wrap gap-1">
              <div className="h-2 w-6 rounded-sm bg-white border border-black/10" />
              <div className="h-2 w-7 rounded-sm bg-white border border-black/10" />
              <div className="h-2 w-5 rounded-sm bg-white border border-black/10" />
            </div>
            <div className="h-1 w-full rounded-sm" style={{ backgroundColor: mutedLine }} />
            <div className="h-1 w-4/5 rounded-sm" style={{ backgroundColor: mutedLine }} />
          </div>
        </div>
      ) : isTimeline ? (
        <div className="flex-1 min-h-0 space-y-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="pl-2.5 border-l relative space-y-1"
              style={{ borderColor: accentColor }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-white border absolute -left-[3.5px] top-0.5"
                style={{ borderColor: accentColor }}
              />
              <div className="flex justify-between gap-2">
                <div className="h-1.5 w-20 rounded-sm" style={{ backgroundColor: darkLine }} />
                <div className="h-1 w-9 rounded-sm" style={{ backgroundColor: mutedLine }} />
              </div>
              <div className="h-1 w-full rounded-sm" style={{ backgroundColor: mutedLine }} />
              <div className="h-1 w-4/5 rounded-sm" style={{ backgroundColor: mutedLine }} />
            </div>
          ))}
        </div>
      ) : (
        <div className={`flex-1 min-h-0 ${isDenseAts ? "space-y-1.5" : "space-y-2"}`}>
          <div className="space-y-1">
            <div
              className="h-1.5 w-14 rounded-sm"
              style={{ backgroundColor: isEditorial ? mutedLine : accentColor }}
            />
            <div className="flex justify-between">
              <div className="h-1.5 w-24 rounded-sm" style={{ backgroundColor: darkLine }} />
              <div className="h-1 w-10 rounded-sm" style={{ backgroundColor: mutedLine }} />
            </div>
            <div className="h-1 w-full rounded-sm" style={{ backgroundColor: mutedLine }} />
            <div className="h-1 w-5/6 rounded-sm" style={{ backgroundColor: mutedLine }} />
          </div>

          <div className="space-y-1">
            <div
              className="h-1.5 w-12 rounded-sm"
              style={{ backgroundColor: isEditorial ? mutedLine : accentColor }}
            />
            {isDenseAts ? (
              <div className="grid grid-cols-3 gap-1">
                <div className="h-1.5 rounded-sm" style={{ backgroundColor: darkLine }} />
                <div className="h-1.5 col-span-2 rounded-sm" style={{ backgroundColor: mutedLine }} />
                <div className="h-1.5 rounded-sm" style={{ backgroundColor: darkLine }} />
                <div className="h-1.5 col-span-2 rounded-sm" style={{ backgroundColor: mutedLine }} />
              </div>
            ) : (
              <>
                <div className="h-1 w-full rounded-sm" style={{ backgroundColor: mutedLine }} />
                <div className="h-1 w-3/4 rounded-sm" style={{ backgroundColor: mutedLine }} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const ResumeTemplatesTab: React.FC<ResumeTemplatesTabProps> = ({
  display,
  onSelectTemplate,
  onResetTemplateDefaults,
}) => {
  const activeMeta = RESUME_TEMPLATES.find((t) => t.id === display.templateId);

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold">Resume Templates</div>
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Switching layouts keeps your custom accent color and font pairing
          </p>
        </div>
        {activeMeta && (
          <button
            type="button"
            onClick={() => onResetTemplateDefaults(activeMeta)}
            className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title="Apply active template's original recommended colors and fonts"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Use {activeMeta.name} Palette</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {RESUME_TEMPLATES.map((tpl) => {
          const active = display.templateId === tpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onSelectTemplate(tpl)}
              className="text-left rounded-xl border p-2.5 space-y-2.5 cursor-pointer transition-all hover:shadow-sm"
              style={{
                backgroundColor: active
                  ? "var(--bg-elevated)"
                  : "var(--bg-surface)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                boxShadow: active ? "0 0 0 1px var(--accent)" : "none",
              }}
            >
              <TemplateWireframe
                tpl={tpl}
                accentColor={display.accentColor}
              />

              <div className="space-y-1 px-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">
                    {tpl.name}
                  </span>
                  {active && (
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
                <p
                  className="text-[11px] leading-snug line-clamp-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  {tpl.tagline}
                </p>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {tpl.badges.map((badge) => (
                    <span
                      key={badge}
                      className="px-1.5 py-0.5 rounded text-[10px] font-medium border"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color:
                          badge === "Canva"
                            ? "var(--accent)"
                            : "var(--text-muted)",
                      }}
                    >
                      {badge}
                    </span>
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
