import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, FileText, Sparkles, Star, X } from "lucide-react";
import type {
  DossierBio,
  DossierResume,
  ResumeSection,
  ResumeTemplateId,
} from "../../types/dossier";
import {
  createEmptyResumeSections,
  DEFAULT_RESUME_DISPLAY,
  DEFAULT_RESUME_FORMAT,
  dossierUid,
  RESUME_TEMPLATES,
  slotCustomEntryFromBio,
  slotHeaderFromBio,
  slotProjectFromBio,
  slotSkillFromBio,
  slotSummaryFromBio,
  slotTimelineFromBio,
  sortTimelineEntriesChronologically,
  TEMPLATE_META_MAP,
} from "../../lib/dossierUtils";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

interface ResumeCreateModalProps {
  open: boolean;
  bio: DossierBio;
  onClose: () => void;
  onCreate: (draft: Partial<Omit<DossierResume, "id" | "createdAt" | "updatedAt">>) => void;
}

export const ResumeCreateModal: React.FC<ResumeCreateModalProps> = ({
  open,
  bio,
  onClose,
  onCreate,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [templateId, setTemplateId] = useState<ResumeTemplateId>("modern-sans");

  const [selectedHeaderId, setSelectedHeaderId] = useState<string>("");
  const [selectedSummaryIds, setSelectedSummaryIds] = useState<Set<string>>(new Set());
  const [selectedTimelineIds, setSelectedTimelineIds] = useState<Set<string>>(new Set());
  const [selectedProjectIds, setSelectedProjectIds] = useState<Set<string>>(new Set());
  const [selectedSkillIds, setSelectedSkillIds] = useState<Set<string>>(new Set());
  const [selectedCustomIds, setSelectedCustomIds] = useState<Set<string>>(new Set());

  useBackHandler(open, BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setTitle("");
    setTargetRole("");
    setTagsText("");
    setTemplateId("modern-sans");

    const defaultHeader = bio.headers.find((h) => h.pinned) ?? bio.headers[0];
    setSelectedHeaderId(defaultHeader?.id ?? "");
    setSelectedSummaryIds(
      new Set(
        bio.summaries.filter((s) => s.pinned).slice(0, 1).map((s) => s.id),
      ),
    );
    setSelectedTimelineIds(
      new Set(bio.timelineEntries.filter((e) => e.pinned).map((e) => e.id)),
    );
    setSelectedProjectIds(
      new Set(bio.projects.filter((p) => p.pinned).map((p) => p.id)),
    );
    setSelectedSkillIds(
      new Set(
        bio.skillGroups
          .filter((g) => g.pinned)
          .flatMap((g) => g.skills.map((sk) => sk.id)),
      ),
    );
    setSelectedCustomIds(new Set());
  }, [open, bio]);

  if (!open) return null;

  const toggleId = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string,
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const buildAndSubmit = (skipBio: boolean) => {
    const cleanTitle = title.trim() || targetRole.trim() || "Untitled Resume";
    const parsedTags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const tplMeta = TEMPLATE_META_MAP[templateId];
    const display = {
      ...DEFAULT_RESUME_DISPLAY,
      templateId,
      ...tplMeta.defaultDisplay,
    };

    const chosenHeader = !skipBio
      ? bio.headers.find((h) => h.id === selectedHeaderId)
      : undefined;
    const header = chosenHeader
      ? slotHeaderFromBio(chosenHeader, false)
      : {
          linkWithBio: false,
          fullName: bio.headers[0]?.fullName ?? "",
          headline: "",
          email: bio.headers[0]?.email ?? "",
          phone: bio.headers[0]?.phone ?? "",
          location: bio.headers[0]?.location ?? "",
          website: bio.headers[0]?.website ?? "",
          links: [],
        };

    const sections: ResumeSection[] = createEmptyResumeSections();

    if (!skipBio) {
      const sumSec = sections.find((s) => s.kind === "summary");
      if (sumSec) {
        sumSec.items = bio.summaries
          .filter((s) => selectedSummaryIds.has(s.id))
          .map((s) => slotSummaryFromBio(s, false));
      }

      const expSec = sections.find((s) => s.kind === "experience");
      if (expSec) {
        const expEntries = sortTimelineEntriesChronologically(
          bio.timelineEntries.filter(
            (e) => e.kind === "experience" && selectedTimelineIds.has(e.id),
          ),
        );
        expSec.items = expEntries.map((e) => slotTimelineFromBio(e, false));
      }

      const eduSec = sections.find((s) => s.kind === "education");
      if (eduSec) {
        const eduEntries = sortTimelineEntriesChronologically(
          bio.timelineEntries.filter(
            (e) => e.kind === "education" && selectedTimelineIds.has(e.id),
          ),
        );
        eduSec.items = eduEntries.map((e) => slotTimelineFromBio(e, false));
      }

      const projSec = sections.find((s) => s.kind === "projects");
      if (projSec) {
        projSec.items = bio.projects
          .filter((p) => selectedProjectIds.has(p.id))
          .map((p) => slotProjectFromBio(p, false));
      }

      const skSec = sections.find((s) => s.kind === "skills");
      if (skSec) {
        const slottedSkills = [];
        for (const grp of bio.skillGroups) {
          for (const tok of grp.skills) {
            if (selectedSkillIds.has(tok.id)) {
              slottedSkills.push(slotSkillFromBio(tok, grp, false));
            }
          }
        }
        skSec.items = slottedSkills;
      }

      for (const cs of bio.customSections) {
        const raw =
          cs.structure === "entries"
            ? cs.entries
            : cs.structure === "tags"
              ? cs.tags
              : cs.structure === "prose"
                ? cs.prose
                : cs.kv;
        const picked = raw.filter((it) => selectedCustomIds.has(it.id));
        if (picked.length > 0) {
          sections.push({
            id: dossierUid("sec"),
            kind: "custom",
            title: cs.title,
            column: "side",
            hidden: false,
            bioCustomSectionId: cs.id,
            customStructure: cs.structure,
            items: picked.map((it) => slotCustomEntryFromBio(cs, it, false)),
          });
        }
      }
    }

    onCreate({
      title: cleanTitle,
      targetRole: targetRole.trim(),
      tags: parsedTags,
      header,
      sections,
      display,
      format: { ...DEFAULT_RESUME_FORMAT },
      jobs: [],
    });
    onClose();
  };

  const timelineSorted = sortTimelineEntriesChronologically(bio.timelineEntries);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.42)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full md:max-w-2xl h-[88vh] md:h-auto md:max-h-[86vh] rounded-t-2xl md:rounded-xl border flex flex-col overflow-hidden shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
        role="dialog"
        aria-label="Create New Resume"
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
              <h2 className="text-sm font-semibold">New Resume</h2>
              <span className="text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                · Step {step} of 2
              </span>
            </div>
            <p className="text-xs mt-0.5 truncate" style={{ color: "var(--text-muted)" }}>
              {step === 1
                ? "Name your resume, set a target role, and choose a layout template"
                : "Optionally slot existing Bio items into your new resume (independent copy by default)"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {step === 1 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                    Resume Title
                  </span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Staff Frontend — Design Systems"
                    autoFocus
                    className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                    Target Role Subtitle
                  </span>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Staff Frontend Engineer"
                    className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </label>
              </div>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  Tags (optional, comma-separated — first tag is used for tag grouping)
                </span>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="e.g. Frontend, Systems, Remote"
                  className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </label>

              <div className="space-y-2">
                <div className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  Choose Template
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {RESUME_TEMPLATES.map((tpl) => {
                    const selected = templateId === tpl.id;
                    const accent = tpl.defaultDisplay.accentColor || "#1e3a8a";
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setTemplateId(tpl.id)}
                        className="text-left p-2.5 rounded-xl border transition-all cursor-pointer space-y-2"
                        style={{
                          backgroundColor: selected ? "var(--bg-elevated)" : "var(--bg-canvas)",
                          borderColor: selected ? "var(--accent)" : "var(--border-subtle)",
                          boxShadow: selected ? "0 0 0 1px var(--accent)" : "none",
                        }}
                      >
                        {/* Mini wireframe */}
                        <div
                          className="h-16 rounded-md border bg-white p-1.5 flex flex-col gap-1 overflow-hidden"
                          style={{ borderColor: "#e5e7eb" }}
                        >
                          <div
                            className="h-2 rounded-sm"
                            style={{
                              width: tpl.defaultDisplay.headerAlign === "center" ? "65%" : "80%",
                              marginLeft: tpl.defaultDisplay.headerAlign === "center" ? "auto" : 0,
                              marginRight: tpl.defaultDisplay.headerAlign === "center" ? "auto" : 0,
                              backgroundColor: accent,
                            }}
                          />
                          {tpl.twoColumn ? (
                            <div className="flex-1 flex gap-1">
                              <div className="flex-1 space-y-1">
                                <div className="h-1.5 bg-zinc-200 rounded-sm w-full" />
                                <div className="h-1 bg-zinc-100 rounded-sm w-4/5" />
                                <div className="h-1.5 bg-zinc-200 rounded-sm w-full mt-1" />
                              </div>
                              <div className="w-1/3 bg-zinc-50 rounded-sm p-0.5 space-y-1">
                                <div className="h-1 bg-zinc-200 rounded-sm" />
                                <div className="h-1 bg-zinc-200 rounded-sm w-3/4" />
                              </div>
                            </div>
                          ) : (
                            <div className="flex-1 space-y-1">
                              <div className="h-1 bg-zinc-200 rounded-sm w-full" />
                              <div className="h-1 bg-zinc-100 rounded-sm w-5/6" />
                              <div className="h-1 bg-zinc-200 rounded-sm w-11/12" />
                              <div className="h-1 bg-zinc-100 rounded-sm w-2/3" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{tpl.name}</div>
                          <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                            {tpl.tagline}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* Header profile */}
              {bio.headers.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                    Personal Header Profile
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {bio.headers.map((h) => {
                      const active = selectedHeaderId === h.id;
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => setSelectedHeaderId(active ? "" : h.id)}
                          className="text-left p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer"
                          style={{
                            backgroundColor: active ? "var(--bg-elevated)" : "var(--bg-canvas)",
                            borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                          }}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate flex items-center gap-1">
                              {h.pinned && (
                                <Star className="w-3 h-3 fill-current shrink-0" style={{ color: "var(--accent)" }} />
                              )}
                              <span>{h.label || h.fullName}</span>
                            </div>
                            <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                              {h.fullName} · {h.email}
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Summaries */}
              {bio.summaries.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                    Summaries ({selectedSummaryIds.size} selected)
                  </div>
                  <div className="space-y-1.5">
                    {bio.summaries.map((s) => {
                      const active = selectedSummaryIds.has(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleId(setSelectedSummaryIds, s.id)}
                          className="w-full text-left p-2.5 rounded-lg border flex items-start justify-between gap-2 cursor-pointer"
                          style={{
                            backgroundColor: active ? "var(--bg-elevated)" : "var(--bg-canvas)",
                            borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                          }}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">
                              {s.titleTag}
                              {s.targetRole && (
                                <span className="font-normal" style={{ color: "var(--text-muted)" }}>
                                  {" "}
                                  · {s.targetRole}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] line-clamp-2 mt-0.5" style={{ color: "var(--text-secondary)" }}>
                              {s.text}
                            </p>
                          </div>
                          <CheckBoxIcon checked={active} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Timeline entries */}
              {timelineSorted.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                    Experience & Education ({selectedTimelineIds.size} selected)
                  </div>
                  <div className="space-y-1.5">
                    {timelineSorted.map((entry) => {
                      const active = selectedTimelineIds.has(entry.id);
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => toggleId(setSelectedTimelineIds, entry.id)}
                          className="w-full text-left p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer"
                          style={{
                            backgroundColor: active ? "var(--bg-elevated)" : "var(--bg-canvas)",
                            borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                          }}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              {entry.title}
                              {entry.organization ? ` · ${entry.organization}` : ""}
                            </div>
                            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                              {entry.kind === "education" ? "Education" : "Experience"} ·{" "}
                              {[entry.startDate, entry.current ? "Present" : entry.endDate]
                                .filter(Boolean)
                                .join(" – ")}
                            </div>
                          </div>
                          <CheckBoxIcon checked={active} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Projects */}
              {bio.projects.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                    Projects ({selectedProjectIds.size} selected)
                  </div>
                  <div className="space-y-1.5">
                    {bio.projects.map((p) => {
                      const active = selectedProjectIds.has(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleId(setSelectedProjectIds, p.id)}
                          className="w-full text-left p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer"
                          style={{
                            backgroundColor: active ? "var(--bg-elevated)" : "var(--bg-canvas)",
                            borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                          }}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{p.name}</div>
                            {p.techStack.length > 0 && (
                              <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                                {p.techStack.join(" · ")}
                              </div>
                            )}
                          </div>
                          <CheckBoxIcon checked={active} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Skills */}
              {bio.skillGroups.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                    Skills ({selectedSkillIds.size} selected)
                  </div>
                  <div className="space-y-2">
                    {bio.skillGroups.map((g) => (
                      <div key={g.id} className="space-y-1">
                        <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                          {g.category}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {g.skills.map((sk) => {
                            const active = selectedSkillIds.has(sk.id);
                            return (
                              <button
                                key={sk.id}
                                type="button"
                                onClick={() => toggleId(setSelectedSkillIds, sk.id)}
                                className="px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer transition-colors"
                                style={{
                                  backgroundColor: active ? "var(--accent)" : "var(--bg-canvas)",
                                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                                  color: active ? "var(--accent-fg)" : "var(--text-primary)",
                                }}
                              >
                                {sk.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom sections */}
              {bio.customSections.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                    Custom Bio Sections ({selectedCustomIds.size} selected)
                  </div>
                  {bio.customSections.map((cs) => {
                    const list =
                      cs.structure === "entries"
                        ? cs.entries
                        : cs.structure === "tags"
                          ? cs.tags
                          : cs.structure === "prose"
                            ? cs.prose
                            : cs.kv;
                    if (list.length === 0) return null;
                    return (
                      <div key={cs.id} className="space-y-1">
                        <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                          {cs.title}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {list.map((it) => {
                            const active = selectedCustomIds.has(it.id);
                            const label =
                              "title" in it
                                ? it.title
                                : "groupName" in it
                                  ? it.groupName
                                  : "heading" in it
                                    ? it.heading
                                    : `${it.label}: ${it.value}`;
                            return (
                              <button
                                key={it.id}
                                type="button"
                                onClick={() => toggleId(setSelectedCustomIds, it.id)}
                                className="px-2.5 py-1 rounded-md border text-xs cursor-pointer"
                                style={{
                                  backgroundColor: active ? "var(--accent)" : "var(--bg-canvas)",
                                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                                  color: active ? "var(--accent-fg)" : "var(--text-primary)",
                                }}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-3.5 rounded-lg border text-xs font-medium cursor-pointer"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-[38px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              >
                <span>Next: Slot Bio Items</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[38px] px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => buildAndSubmit(true)}
                  className="min-h-[38px] px-3.5 rounded-lg border text-xs font-medium cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                >
                  Skip & Start Blank
                </button>
                <button
                  type="button"
                  onClick={() => buildAndSubmit(false)}
                  className="min-h-[38px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Create Resume</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const CheckBoxIcon: React.FC<{ checked: boolean }> = ({ checked }) => (
  <span
    className="w-4 h-4 rounded border flex items-center justify-center shrink-0 mt-0.5"
    style={{
      backgroundColor: checked ? "var(--accent)" : "transparent",
      borderColor: checked ? "var(--accent)" : "var(--border-subtle)",
      color: checked ? "var(--accent-fg)" : "transparent",
    }}
  >
    <Check className="w-3 h-3" />
  </span>
);
