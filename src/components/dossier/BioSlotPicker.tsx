import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Plus, Search, Star, X } from "lucide-react";
import type {
  BioCustomEntryItem,
  BioCustomKvItem,
  BioCustomProseItem,
  BioCustomSection,
  BioCustomTagItem,
  BioHeaderProfile,
  BioProjectItem,
  BioSkillGroup,
  BioSkillToken,
  BioSummaryItem,
  BioTimelineEntry,
  DossierBio,
  ResumeSectionKind,
} from "../../types/dossier";
import {
  getTracksForTimelineKind,
  sortTimelineEntriesChronologically,
} from "../../lib/dossierUtils";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

export type BioSlotTarget =
  | { kind: "header" }
  | { kind: ResumeSectionKind; bioCustomSectionId?: string };

export interface BioSlotAnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

interface BioSlotPickerProps {
  open: boolean;
  target: BioSlotTarget | null;
  anchorRect?: BioSlotAnchorRect | null;
  bio: DossierBio;
  alreadySlottedIds: Set<string>;
  onClose: () => void;
  onSelectHeader?: (header: BioHeaderProfile) => void;
  onSlotSummary?: (item: BioSummaryItem) => void;
  onSlotTimeline?: (item: BioTimelineEntry) => void;
  onSlotProject?: (item: BioProjectItem) => void;
  onToggleSkill?: (token: BioSkillToken, group: BioSkillGroup) => void;
  onSlotSkillGroup?: (group: BioSkillGroup) => void;
  onAddCustomSkill?: (name: string, category?: string) => void;
  onSlotCustom?: (
    sec: BioCustomSection,
    item: BioCustomEntryItem | BioCustomTagItem | BioCustomProseItem | BioCustomKvItem,
  ) => void;
}

export const BioSlotPicker: React.FC<BioSlotPickerProps> = ({
  open,
  target,
  anchorRect,
  bio,
  alreadySlottedIds,
  onClose,
  onSelectHeader,
  onSlotSummary,
  onSlotTimeline,
  onSlotProject,
  onToggleSkill,
  onSlotSkillGroup,
  onAddCustomSkill,
  onSlotCustom,
}) => {
  const [query, setQuery] = useState("");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [selectedTrack, setSelectedTrack] = useState<string>("all");
  const [customSkillInput, setCustomSkillInput] = useState("");
  const [customSkillCat, setCustomSkillCat] = useState("General");
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(open, BACK_PRIORITY.SHEET, onClose);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setPinnedOnly(false);
    setSelectedTrack("all");
    setCustomSkillInput("");
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, target]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const sortedHeaders = useMemo(() => {
    return [...bio.headers]
      .filter((h) => (!pinnedOnly || h.pinned))
      .filter(
        (h) =>
          !q ||
          h.label.toLowerCase().includes(q) ||
          h.fullName.toLowerCase().includes(q) ||
          h.headline.toLowerCase().includes(q),
      )
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [bio.headers, pinnedOnly, q]);

  const sortedSummaries = useMemo(() => {
    return [...bio.summaries]
      .filter((s) => (!pinnedOnly || s.pinned))
      .filter(
        (s) =>
          !q ||
          s.titleTag.toLowerCase().includes(q) ||
          s.targetRole.toLowerCase().includes(q) ||
          s.text.toLowerCase().includes(q),
      )
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [bio.summaries, pinnedOnly, q]);

  const sortedTimeline = useMemo(() => {
    if (!target || (target.kind !== "experience" && target.kind !== "education")) {
      return [];
    }
    const desiredKind = target.kind;
    const filtered = bio.timelineEntries
      .filter((e) => e.kind === desiredKind)
      .filter((e) => selectedTrack === "all" || e.trackId === selectedTrack)
      .filter((e) => !pinnedOnly || e.pinned)
      .filter(
        (e) =>
          !q ||
          e.title.toLowerCase().includes(q) ||
          e.organization.toLowerCase().includes(q) ||
          e.bullets.some((b) => b.text.toLowerCase().includes(q)),
      );
    const chrono = sortTimelineEntriesChronologically(filtered);
    return chrono.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [bio.timelineEntries, target, selectedTrack, pinnedOnly, q]);

  const sortedProjects = useMemo(() => {
    return [...bio.projects]
      .filter((p) => !pinnedOnly || p.pinned)
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.summary.toLowerCase().includes(q) ||
          p.techStack.some((t) => t.toLowerCase().includes(q)),
      )
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [bio.projects, pinnedOnly, q]);

  const filteredSkillGroups = useMemo(() => {
    return bio.skillGroups
      .filter((g) => !pinnedOnly || g.pinned)
      .map((g) => ({
        ...g,
        skills: q
          ? g.skills.filter(
              (s) =>
                s.name.toLowerCase().includes(q) ||
                g.category.toLowerCase().includes(q),
            )
          : g.skills,
      }))
      .filter((g) => g.skills.length > 0);
  }, [bio.skillGroups, pinnedOnly, q]);

  const relevantTimelineTracks = useMemo(() => {
    if (!target || (target.kind !== "experience" && target.kind !== "education")) {
      return [];
    }
    return getTracksForTimelineKind(bio.timelineTracks, target.kind);
  }, [bio.timelineTracks, target]);

  const matchingCustomSections = useMemo(() => {
    if (!target || target.kind !== "custom") return [];
    if (target.bioCustomSectionId) {
      return bio.customSections.filter((c) => c.id === target.bioCustomSectionId);
    }
    return bio.customSections;
  }, [bio.customSections, target]);

  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  if (!open || !target) return null;

  const sectionLabel =
    target.kind === "header"
      ? "Header Profiles"
      : target.kind === "summary"
        ? "Summaries"
        : target.kind === "experience"
          ? "Experience"
          : target.kind === "education"
            ? "Education"
            : target.kind === "projects"
              ? "Projects"
              : target.kind === "skills"
                ? "Skills"
                : "Custom Bio Items";

  const useDesktopPopover = isDesktop && Boolean(anchorRect);
  let popoverStyle: React.CSSProperties | undefined;
  if (useDesktopPopover && anchorRect && typeof window !== "undefined") {
    const popWidth = Math.min(440, window.innerWidth - 24);
    const popMaxHeight = Math.min(480, window.innerHeight - 32);
    const left = Math.max(
      12,
      Math.min(anchorRect.right - popWidth, window.innerWidth - popWidth - 12),
    );
    const spaceBelow = window.innerHeight - anchorRect.bottom - 16;
    const spaceAbove = anchorRect.top - 16;
    const openAbove = spaceBelow < 280 && spaceAbove > spaceBelow;
    popoverStyle = {
      position: "fixed",
      left: `${Math.round(left)}px`,
      width: `${Math.round(popWidth)}px`,
      maxHeight: `${Math.round(
        openAbove ? Math.min(popMaxHeight, spaceAbove) : Math.min(popMaxHeight, Math.max(260, spaceBelow)),
      )}px`,
      ...(openAbove
        ? { bottom: `${Math.round(window.innerHeight - anchorRect.top + 6)}px` }
        : { top: `${Math.round(anchorRect.bottom + 6)}px` }),
      backgroundColor: "var(--bg-elevated)",
      borderColor: "var(--border-strong)",
      color: "var(--text-primary)",
      boxShadow: "var(--shadow-popover)",
    };
  }

  return (
    <div
      className={
        useDesktopPopover
          ? "fixed inset-0 z-50"
          : "fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4"
      }
      style={{
        backgroundColor: useDesktopPopover
          ? "transparent"
          : "rgba(0, 0, 0, 0.35)",
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={
          useDesktopPopover
            ? "rounded-xl border flex flex-col overflow-hidden"
            : "w-full md:max-w-[500px] h-[80vh] md:h-auto md:max-h-[78vh] rounded-t-2xl md:rounded-xl border flex flex-col overflow-hidden shadow-xl"
        }
        style={
          useDesktopPopover
            ? popoverStyle
            : {
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }
        }
        role="dialog"
        aria-label={`Slot ${sectionLabel} from Bio`}
      >
        {/* Top Header */}
        <div
          className="px-3.5 py-2.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface-subtle)",
          }}
        >
          <div className="min-w-0">
            <h3 className="text-xs font-semibold truncate">
              Slot from Bio · {sectionLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close picker"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Search & Filters */}
        <div
          className="px-4 py-2.5 border-b flex flex-wrap items-center gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
        >
          <div
            className="flex-1 min-w-[180px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${sectionLabel.toLowerCase()}...`}
              className="w-full bg-transparent text-xs focus:outline-none"
              style={{ color: "var(--text-primary)" }}
            />
          </div>

          <button
            type="button"
            onClick={() => setPinnedOnly((v) => !v)}
            className="min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            style={{
              backgroundColor: pinnedOnly ? "var(--accent)" : "var(--bg-surface)",
              borderColor: pinnedOnly ? "var(--accent)" : "var(--border-subtle)",
              color: pinnedOnly ? "var(--accent-fg)" : "var(--text-secondary)",
            }}
          >
            <Star className={`w-3.5 h-3.5 ${pinnedOnly ? "fill-current" : ""}`} />
            <span>Starred</span>
          </button>

          {(target.kind === "experience" || target.kind === "education") &&
            relevantTimelineTracks.length > 1 && (
              <div className="w-full flex items-center gap-1 overflow-x-auto pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedTrack("all")}
                  className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor:
                      selectedTrack === "all" ? "var(--accent)" : "transparent",
                    color:
                      selectedTrack === "all" ? "var(--accent-fg)" : "var(--text-secondary)",
                  }}
                >
                  All Timelines
                </button>
                {relevantTimelineTracks.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => setSelectedTrack(tr.id)}
                    className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                    style={{
                      backgroundColor:
                        selectedTrack === tr.id ? "var(--accent)" : "transparent",
                      color:
                        selectedTrack === tr.id
                          ? "var(--accent-fg)"
                          : "var(--text-secondary)",
                    }}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            )}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
          {target.kind === "header" && (
            <>
              {sortedHeaders.length === 0 && (
                <EmptyPickerState label="No matching header profiles in Bio yet." />
              )}
              {sortedHeaders.map((h) => {
                const isActive = alreadySlottedIds.has(h.id);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      onSelectHeader?.(h);
                      onClose();
                    }}
                    className="w-full text-left p-3 rounded-lg border transition-colors cursor-pointer flex items-start justify-between gap-3 hover:opacity-95"
                    style={{
                      backgroundColor: isActive ? "var(--bg-elevated)" : "var(--bg-canvas)",
                      borderColor: isActive ? "var(--accent)" : "var(--border-subtle)",
                    }}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        {h.pinned && (
                          <Star className="w-3 h-3 fill-current shrink-0" style={{ color: "var(--accent)" }} />
                        )}
                        <span className="font-semibold text-sm truncate" style={{ color: "var(--text-primary)" }}>
                          {h.label || h.fullName || "Header Profile"}
                        </span>
                      </div>
                      <div className="text-xs truncate" style={{ color: "var(--text-secondary)" }}>
                        {h.fullName} {h.headline ? `· ${h.headline}` : ""}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                        {[h.email, h.phone, h.location].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <span
                      className="text-xs font-medium shrink-0 mt-0.5 inline-flex items-center gap-1"
                      style={{ color: isActive ? "var(--accent)" : "var(--text-muted)" }}
                    >
                      {isActive ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{isActive ? "Active" : "Use"}</span>
                    </span>
                  </button>
                );
              })}
            </>
          )}

          {target.kind === "summary" && (
            <>
              {sortedSummaries.length === 0 && (
                <EmptyPickerState label="No matching summaries in Bio yet." />
              )}
              {sortedSummaries.map((s) => {
                const slotted = alreadySlottedIds.has(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSlotSummary?.(s)}
                    className="w-full text-left p-3 rounded-lg border transition-colors cursor-pointer space-y-1.5"
                    style={{
                      backgroundColor: slotted ? "var(--bg-elevated)" : "var(--bg-canvas)",
                      borderColor: slotted ? "var(--accent)" : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {s.pinned && (
                          <Star className="w-3 h-3 fill-current shrink-0" style={{ color: "var(--accent)" }} />
                        )}
                        <span className="text-xs font-semibold truncate">{s.titleTag || "Summary"}</span>
                        {s.targetRole && (
                          <span className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                            · {s.targetRole}
                          </span>
                        )}
                      </div>
                      <span
                        className="text-xs font-medium shrink-0 inline-flex items-center gap-1"
                        style={{ color: slotted ? "var(--accent)" : "var(--text-secondary)" }}
                      >
                        {slotted ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>{slotted ? "Slotted" : "Slot"}</span>
                      </span>
                    </div>
                    <p className="text-xs line-clamp-3 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                      {s.text}
                    </p>
                  </button>
                );
              })}
            </>
          )}

          {(target.kind === "experience" || target.kind === "education") && (
            <>
              {sortedTimeline.length === 0 && (
                <EmptyPickerState label={`No matching ${target.kind} entries in Bio yet.`} />
              )}
              {sortedTimeline.map((entry) => {
                const slotted = alreadySlottedIds.has(entry.id);
                const dates = [entry.startDate, entry.current ? "Present" : entry.endDate]
                  .filter(Boolean)
                  .join(" – ");
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onSlotTimeline?.(entry)}
                    className="w-full text-left p-3 rounded-lg border transition-colors cursor-pointer space-y-1.5"
                    style={{
                      backgroundColor: slotted ? "var(--bg-elevated)" : "var(--bg-canvas)",
                      borderColor: slotted ? "var(--accent)" : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {entry.pinned && (
                            <Star className="w-3 h-3 fill-current shrink-0" style={{ color: "var(--accent)" }} />
                          )}
                          <span className="text-sm font-semibold truncate">{entry.title}</span>
                        </div>
                        <div className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                          {[entry.organization, entry.location, dates].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      <span
                        className="text-xs font-medium shrink-0 inline-flex items-center gap-1"
                        style={{ color: slotted ? "var(--accent)" : "var(--text-secondary)" }}
                      >
                        {slotted ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>{slotted ? "Slotted" : "Slot"}</span>
                      </span>
                    </div>
                    {entry.bullets.length > 0 && (
                      <div className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>
                        {entry.bullets.length} {entry.bullets.length === 1 ? "bullet" : "bullets"} · {entry.bullets[0]?.text}
                      </div>
                    )}
                  </button>
                );
              })}
            </>
          )}

          {target.kind === "projects" && (
            <>
              {sortedProjects.length === 0 && (
                <EmptyPickerState label="No matching projects in Bio yet." />
              )}
              {sortedProjects.map((proj) => {
                const slotted = alreadySlottedIds.has(proj.id);
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => onSlotProject?.(proj)}
                    className="w-full text-left p-3 rounded-lg border transition-colors cursor-pointer space-y-1"
                    style={{
                      backgroundColor: slotted ? "var(--bg-elevated)" : "var(--bg-canvas)",
                      borderColor: slotted ? "var(--accent)" : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {proj.pinned && (
                          <Star className="w-3 h-3 fill-current shrink-0" style={{ color: "var(--accent)" }} />
                        )}
                        <span className="text-sm font-semibold truncate">{proj.name}</span>
                        {proj.timeframe && (
                          <span className="text-xs shrink-0" style={{ color: "var(--text-muted)" }}>
                            · {proj.timeframe}
                          </span>
                        )}
                      </div>
                      <span
                        className="text-xs font-medium shrink-0 inline-flex items-center gap-1"
                        style={{ color: slotted ? "var(--accent)" : "var(--text-secondary)" }}
                      >
                        {slotted ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>{slotted ? "Slotted" : "Slot"}</span>
                      </span>
                    </div>
                    {proj.techStack.length > 0 && (
                      <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                        {proj.techStack.join(" · ")}
                      </div>
                    )}
                    {proj.summary && (
                      <p className="text-xs line-clamp-2" style={{ color: "var(--text-secondary)" }}>
                        {proj.summary}
                      </p>
                    )}
                  </button>
                );
              })}
            </>
          )}

          {target.kind === "skills" && (
            <div className="space-y-4">
              {/* Quick add custom skill */}
              {onAddCustomSkill && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = customSkillInput.trim();
                    if (!trimmed) return;
                    onAddCustomSkill(trimmed, customSkillCat.trim() || "General");
                    setCustomSkillInput("");
                  }}
                  className="p-2.5 rounded-lg border flex flex-wrap items-center gap-2"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <input
                    type="text"
                    value={customSkillInput}
                    onChange={(e) => setCustomSkillInput(e.target.value)}
                    placeholder="Add custom skill to resume..."
                    className="flex-1 min-w-[140px] bg-transparent text-xs focus:outline-none"
                  />
                  <input
                    type="text"
                    value={customSkillCat}
                    onChange={(e) => setCustomSkillCat(e.target.value)}
                    placeholder="Category"
                    className="w-28 px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <button
                    type="submit"
                    className="min-h-[32px] px-3 rounded-md text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Add
                  </button>
                </form>
              )}

              {filteredSkillGroups.length === 0 && (
                <EmptyPickerState label="No matching skills in Bio yet." />
              )}

              {filteredSkillGroups.map((group) => {
                const slottedCount = group.skills.filter((tok) =>
                  alreadySlottedIds.has(tok.id),
                ).length;
                const allSlotted =
                  group.skills.length > 0 && slottedCount === group.skills.length;
                return (
                  <div
                    key={group.id}
                    className="rounded-lg border p-2.5 space-y-2"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="text-xs font-semibold truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {group.category}
                        </span>
                        <span
                          className="text-[11px] tabular-nums shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {slottedCount}/{group.skills.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={allSlotted}
                        onClick={() => {
                          if (onSlotSkillGroup) {
                            onSlotSkillGroup(group);
                          } else {
                            for (const tok of group.skills) {
                              if (!alreadySlottedIds.has(tok.id)) {
                                onToggleSkill?.(tok, group);
                              }
                            }
                          }
                        }}
                        className="h-6 px-2 rounded border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-default whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          backgroundColor: allSlotted
                            ? "var(--bg-surface)"
                            : "var(--accent-soft)",
                          borderColor: allSlotted
                            ? "var(--border-subtle)"
                            : "var(--accent)",
                          color: allSlotted
                            ? "var(--text-muted)"
                            : "var(--accent)",
                        }}
                      >
                        {allSlotted ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Category Slotted</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Slot Category</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {group.skills.map((tok) => {
                        const active = alreadySlottedIds.has(tok.id);
                        return (
                          <button
                            key={tok.id}
                            type="button"
                            onClick={() => onToggleSkill?.(tok, group)}
                            className="min-h-[30px] px-2.5 py-1 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active
                                ? "var(--accent)"
                                : "var(--bg-surface)",
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--accent-fg)"
                                : "var(--text-primary)",
                            }}
                          >
                            {active && <Check className="w-3 h-3 shrink-0" />}
                            <span>{tok.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {target.kind === "custom" && (
            <>
              {matchingCustomSections.length === 0 && (
                <EmptyPickerState label="No matching custom Bio sections yet." />
              )}
              {matchingCustomSections.map((cs) => {
                const rawItems =
                  cs.structure === "entries"
                    ? cs.entries
                    : cs.structure === "tags"
                      ? cs.tags
                      : cs.structure === "prose"
                        ? cs.prose
                        : cs.kv;
                const filtered = rawItems.filter((item) => !pinnedOnly || item.pinned);
                if (filtered.length === 0) return null;
                return (
                  <div key={cs.id} className="space-y-2">
                    <div className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                      {cs.title}
                    </div>
                    {filtered.map((item) => {
                      const slotted = alreadySlottedIds.has(item.id);
                      const primaryTitle =
                        cs.structure === "entries"
                          ? (item as BioCustomEntryItem).title
                          : cs.structure === "tags"
                            ? (item as BioCustomTagItem).groupName
                            : cs.structure === "prose"
                              ? (item as BioCustomProseItem).heading
                              : `${(item as BioCustomKvItem).label}: ${(item as BioCustomKvItem).value}`;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSlotCustom?.(cs, item)}
                          className="w-full text-left p-3 rounded-lg border flex items-center justify-between gap-2 cursor-pointer"
                          style={{
                            backgroundColor: slotted ? "var(--bg-elevated)" : "var(--bg-canvas)",
                            borderColor: slotted ? "var(--accent)" : "var(--border-subtle)",
                          }}
                        >
                          <span className="text-xs font-medium truncate">{primaryTitle || "Untitled item"}</span>
                          <span
                            className="text-xs font-medium shrink-0 inline-flex items-center gap-1"
                            style={{ color: slotted ? "var(--accent)" : "var(--text-secondary)" }}
                          >
                            {slotted ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                            <span>{slotted ? "Slotted" : "Slot"}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-4 py-2.5 border-t flex items-center justify-end shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-4 rounded-lg text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

const EmptyPickerState: React.FC<{ label: string }> = ({ label }) => (
  <div
    className="py-10 text-center text-xs rounded-lg border border-dashed"
    style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
  >
    {label}
  </div>
);
