import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, FolderInput, Layers, Ban } from "lucide-react";
import type { LevelUpFamily, LevelUpSkillNode } from "../../types/levelUp";

export interface DropActionPillProps {
  label: string;
  tone?: "accent" | "danger" | "neutral";
  className?: string;
}

export const DropActionPill: React.FC<DropActionPillProps> = ({
  label,
  tone = "accent",
  className = "",
}) => {
  const styles: React.CSSProperties =
    tone === "danger"
      ? {
          backgroundColor: "var(--danger)",
          color: "#ffffff",
        }
      : tone === "neutral"
        ? {
            backgroundColor: "var(--bg-elevated)",
            color: "var(--text-secondary)",
            border: "1px solid var(--border-strong)",
          }
        : {
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          };

  return (
    <span
      className={`pointer-events-none inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold tracking-wide whitespace-nowrap shadow-sm ${className}`}
      style={styles}
    >
      {tone === "danger" && <Ban className="w-2.5 h-2.5 shrink-0" />}
      <span>{label}</span>
    </span>
  );
};

interface DragDockBarProps {
  dragKind: "skill" | "domain" | null;
  dragLabel: string;
  currentFamily?: LevelUpFamily;
  currentDomain?: string;
  isSubSkill?: boolean;
  families: LevelUpFamily[];
  domainsByFamily: Record<string, string[]>;
  allSkills?: LevelUpSkillNode[];
  onDropOnFamily: (family: LevelUpFamily) => void;
  onDropOnDomain?: (family: LevelUpFamily, domain: string) => void;
  onPromoteTopLevel?: () => void;
}

export const DragDockBar: React.FC<DragDockBarProps> = ({
  dragKind,
  dragLabel,
  currentFamily,
  currentDomain,
  isSubSkill = false,
  families,
  domainsByFamily,
  allSkills = [],
  onDropOnFamily,
  onDropOnDomain,
  onPromoteTopLevel,
}) => {
  const [hotChip, setHotChip] = useState<string | null>(null);
  const [previewFamily, setPreviewFamily] = useState<LevelUpFamily | null>(null);

  useEffect(() => {
    if (!dragKind) {
      setHotChip(null);
      setPreviewFamily(null);
    } else if (currentFamily) {
      setPreviewFamily(currentFamily);
    }
  }, [dragKind, currentFamily]);

  const activeDockFamily = previewFamily ?? currentFamily ?? families[0] ?? null;

  const domainEntries = useMemo(() => {
    if (!dragKind || dragKind !== "skill") return [];
    const fam = activeDockFamily;
    if (!fam) return [];
    const seen = new Set<string>();
    const list: Array<{ family: LevelUpFamily; domain: string }> = [];
    for (const d of domainsByFamily[fam] ?? []) {
      if (!seen.has(d)) {
        seen.add(d);
        list.push({ family: fam, domain: d });
      }
    }
    for (const sk of allSkills) {
      if (sk.family === fam && !seen.has(sk.domain)) {
        seen.add(sk.domain);
        list.push({ family: fam, domain: sk.domain });
      }
    }
    return list;
  }, [dragKind, activeDockFamily, domainsByFamily, allSkills]);

  if (!dragKind) return null;

  return (
    <div
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 w-[min(96vw,860px)] rounded-2xl border p-2.5 sm:p-3 space-y-2 transition-all"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        boxShadow: "0 18px 40px -12px rgba(0, 0, 0, 0.35)",
      }}
      data-drag-dock="true"
    >
      {/* Header status row */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
          <FolderInput className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
          <span style={{ color: "var(--text-muted)" }}>
            Quick drop {dragKind}:
          </span>
          <span className="font-semibold truncate" style={{ color: "var(--text-primary)" }}>
            {dragLabel}
          </span>
        </div>
        {dragKind === "skill" && isSubSkill && onPromoteTopLevel && (
          <button
            type="button"
            data-dock-action="top-level"
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setHotChip("top-level");
            }}
            onDragLeave={() => {
              if (hotChip === "top-level") setHotChip(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setHotChip(null);
              onPromoteTopLevel();
            }}
            className="h-6.5 px-2.5 rounded-full border border-dashed text-[10.5px] font-medium inline-flex items-center gap-1 shrink-0 transition-all"
            style={{
              borderColor: hotChip === "top-level" ? "var(--accent)" : "var(--border-strong)",
              backgroundColor: hotChip === "top-level" ? "var(--accent-soft)" : "var(--bg-surface)",
              color: hotChip === "top-level" ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <ArrowUpRight className="w-3 h-3" />
            <span>Un-nest to top level</span>
          </button>
        )}
      </div>

      {/* Families row */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <span
          className="text-[9.5px] font-semibold uppercase tracking-wider shrink-0 px-1 inline-flex items-center gap-1"
          style={{ color: "var(--text-muted)" }}
        >
          <Layers className="w-2.5 h-2.5" />
          <span>Families</span>
        </span>
        {families.map((fam) => {
          const isSame = currentFamily === fam;
          const isInvalid = dragKind === "domain" && isSame;
          const isHot = hotChip === `fam::${fam}`;
          const isPreview = dragKind === "skill" && activeDockFamily === fam;

          return (
            <div
              key={fam}
              data-dock-family={fam}
              onDragOver={(e) => {
                if (isInvalid) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "none";
                  if (hotChip !== `fam::${fam}`) setHotChip(`fam::${fam}`);
                  return;
                }
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (hotChip !== `fam::${fam}`) setHotChip(`fam::${fam}`);
                if (dragKind === "skill" && previewFamily !== fam) {
                  setPreviewFamily(fam);
                }
              }}
              onDragLeave={() => {
                if (hotChip === `fam::${fam}`) setHotChip(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setHotChip(null);
                if (isInvalid) return;
                onDropOnFamily(fam);
              }}
              className="relative h-7.5 px-2.5 rounded-lg border text-[11px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 transition-all select-none"
              style={{
                borderColor:
                  isHot && isInvalid
                    ? "var(--danger)"
                    : isHot
                      ? "var(--accent)"
                      : isPreview
                        ? "var(--border-strong)"
                        : "var(--border-subtle)",
                backgroundColor:
                  isHot && isInvalid
                    ? "color-mix(in srgb, var(--danger) 14%, transparent)"
                    : isHot
                      ? "var(--accent-soft)"
                      : isSame
                        ? "var(--bg-canvas)"
                        : "var(--bg-surface)",
                color:
                  isHot && isInvalid
                    ? "var(--danger)"
                    : isHot
                      ? "var(--accent)"
                      : "var(--text-primary)",
                transform: isHot && !isInvalid ? "scale(1.03)" : "none",
              }}
            >
              <span>{fam}</span>
              {isHot && (
                <DropActionPill
                  label={isInvalid ? "Current" : "Move"}
                  tone={isInvalid ? "danger" : "accent"}
                />
              )}
              {!isHot && isSame && (
                <span className="text-[9.5px]" style={{ color: "var(--text-muted)" }}>
                  current
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Domains row (for skill drags) */}
      {dragKind === "skill" && onDropOnDomain && domainEntries.length > 0 && (
        <div
          className="pt-1.5 border-t flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span
            className="text-[9.5px] font-semibold uppercase tracking-wider shrink-0 px-1 truncate max-w-[110px]"
            style={{ color: "var(--text-muted)" }}
            title={`Domains in ${activeDockFamily}`}
          >
            {activeDockFamily}
          </span>
          {domainEntries.map(({ family, domain }) => {
            const key = `dom::${family}::${domain}`;
            const isSame = currentFamily === family && currentDomain === domain;
            const isHot = hotChip === key;

            return (
              <div
                key={key}
                data-dock-domain={domain}
                data-dock-domain-family={family}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = isSame ? "none" : "move";
                  if (hotChip !== key) setHotChip(key);
                }}
                onDragLeave={() => {
                  if (hotChip === key) setHotChip(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setHotChip(null);
                  if (isSame) return;
                  onDropOnDomain(family, domain);
                }}
                className="h-7 px-2.5 rounded-lg border text-[11px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 transition-all select-none"
                style={{
                  borderColor:
                    isHot && isSame
                      ? "var(--danger)"
                      : isHot
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                  backgroundColor:
                    isHot && isSame
                      ? "color-mix(in srgb, var(--danger) 14%, transparent)"
                      : isHot
                        ? "var(--accent-soft)"
                        : "var(--bg-canvas)",
                  color:
                    isHot && isSame
                      ? "var(--danger)"
                      : isHot
                        ? "var(--accent)"
                        : isSame
                          ? "var(--text-muted)"
                          : "var(--text-secondary)",
                  transform: isHot && !isSame ? "scale(1.03)" : "none",
                }}
              >
                <span>{domain}</span>
                {isHot && (
                  <DropActionPill
                    label={isSame ? "Current" : "Move here"}
                    tone={isSame ? "danger" : "accent"}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
