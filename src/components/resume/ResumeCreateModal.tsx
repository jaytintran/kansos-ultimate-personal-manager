import React, { useEffect, useState } from "react";
import { Check, Copy, FilePlus2, Layers, Sparkles, X } from "lucide-react";
import type {
  ResumeCareerBank,
  ResumeRecord,
  ResumeSectionInstance,
  ResumeTemplateId,
} from "../../types/resume";
import {
  BANK_KIND_META,
  buildResumeEntryFromBankItem,
  createDefaultResumeSectionsFromBank,
  createResumeUid,
  DEFAULT_RESUME_STYLE,
  RESUME_ACCENT_SWATCHES,
  RESUME_TEMPLATE_OPTIONS,
  SECTION_KIND_DEFAULT_COLUMN,
  structuredCloneSafe,
} from "../../lib/resumeUtils";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

export type ResumeStarterMode = "all-bank" | "core" | "blank" | "clone";

export interface ResumeCreateDraftPayload {
  title: string;
  targetRole: string;
  companyName: string;
  tags: string[];
  templateId: ResumeTemplateId;
  accentColor: string;
  sections: ResumeSectionInstance[];
  cloneFromResumeId?: string;
}

interface ResumeCreateModalProps {
  open: boolean;
  bank: ResumeCareerBank;
  existingResumes: ResumeRecord[];
  onClose: () => void;
  onCreate: (payload: ResumeCreateDraftPayload) => void;
}

function buildCoreSectionsFromBank(
  bank: ResumeCareerBank,
): ResumeSectionInstance[] {
  const coreKinds = ["summary", "experience", "skills", "education"] as const;
  const sections: ResumeSectionInstance[] = [
    {
      id: createResumeUid("rsec"),
      kind: "header",
      heading: "Header",
      visible: true,
      columnPlacement: "main",
      headerVariantId: bank.defaultHeaderId || bank.headers[0]?.id,
      entries: [],
    },
  ];
  for (const kind of coreKinds) {
    const matching = bank.items.filter((i) => i.kind === kind);
    const entries =
      kind === "summary"
        ? matching.slice(0, 1).map((i) => buildResumeEntryFromBankItem(i))
        : matching.map((i) => buildResumeEntryFromBankItem(i));
    sections.push({
      id: createResumeUid("rsec"),
      kind,
      heading: BANK_KIND_META[kind].defaultHeading,
      visible: entries.length > 0 || kind === "experience",
      columnPlacement: SECTION_KIND_DEFAULT_COLUMN[kind],
      entries,
    });
  }
  return sections;
}

export const ResumeCreateModal: React.FC<ResumeCreateModalProps> = ({
  open,
  bank,
  existingResumes,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");
  const [templateId, setTemplateId] = useState<ResumeTemplateId>("classic-ats");
  const [accentColor, setAccentColor] = useState(
    DEFAULT_RESUME_STYLE.accentColor,
  );
  const [starterMode, setStarterMode] = useState<ResumeStarterMode>("all-bank");
  const [cloneSourceId, setCloneSourceId] = useState<string>(
    existingResumes[0]?.id ?? "",
  );

  useBackHandler(open, BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setTargetRole("");
    setCompanyName("");
    setTagsRaw("");
    setTemplateId("classic-ats");
    setAccentColor(DEFAULT_RESUME_STYLE.accentColor);
    setStarterMode("all-bank");
    setCloneSourceId(existingResumes[0]?.id ?? "");
  }, [open, existingResumes]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle =
      title.trim() ||
      (targetRole.trim() && companyName.trim()
        ? `${targetRole.trim()} — ${companyName.trim()}`
        : targetRole.trim() ||
          `Tailored Resume ${existingResumes.length + 1}`);

    const tags = tagsRaw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    let sections: ResumeSectionInstance[];
    let finalTemplate = templateId;
    let finalAccent = accentColor;

    if (starterMode === "clone" && cloneSourceId) {
      const src = existingResumes.find((r) => r.id === cloneSourceId);
      if (src) {
        sections = structuredCloneSafe(src.sections).map((s) => ({
          ...s,
          id: createResumeUid("rsec"),
          entries: s.entries.map((en) => ({
            ...en,
            id: createResumeUid("rent"),
          })),
        }));
        finalTemplate = src.style.templateId;
        finalAccent = src.style.accentColor;
      } else {
        sections = createDefaultResumeSectionsFromBank(bank);
      }
    } else if (starterMode === "core") {
      sections = buildCoreSectionsFromBank(bank);
    } else if (starterMode === "blank") {
      sections = createDefaultResumeSectionsFromBank({
        ...bank,
        items: [],
        customSections: [],
      });
    } else {
      sections = createDefaultResumeSectionsFromBank(bank);
    }

    onCreate({
      title: trimmedTitle,
      targetRole: targetRole.trim(),
      companyName: companyName.trim(),
      tags,
      templateId: finalTemplate,
      accentColor: finalAccent,
      sections,
      ...(starterMode === "clone" && cloneSourceId
        ? { cloneFromResumeId: cloneSourceId }
        : {}),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.48)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] rounded-2xl border flex flex-col overflow-hidden shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="New Resume Setup"
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <FilePlus2
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <h2 className="text-sm font-semibold truncate">
              Create New Resume
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Close new resume modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-4 space-y-4"
        >
          {/* Role, Company, Title & Tags */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span
                className="text-[11px] font-medium block"
                style={{ color: "var(--text-muted)" }}
              >
                Resume Title
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Staff Frontend — Acme"
                autoFocus
                className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </label>
            <label className="space-y-1">
              <span
                className="text-[11px] font-medium block"
                style={{ color: "var(--text-muted)" }}
              >
                Target Role
              </span>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Senior Product Engineer"
                className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </label>
            <label className="space-y-1">
              <span
                className="text-[11px] font-medium block"
                style={{ color: "var(--text-muted)" }}
              >
                Company (Optional)
              </span>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Stripe"
                className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </label>
            <label className="space-y-1">
              <span
                className="text-[11px] font-medium block"
                style={{ color: "var(--text-muted)" }}
              >
                Tags (comma-separated)
              </span>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="e.g. Fintech, Remote, Q2"
                className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </label>
          </div>

          {/* Template Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Visual Template</span>
              <div className="flex items-center gap-1.5">
                {RESUME_ACCENT_SWATCHES.slice(0, 6).map((sw) => {
                  const active =
                    accentColor.toLowerCase() === sw.toLowerCase();
                  return (
                    <button
                      key={sw}
                      type="button"
                      onClick={() => setAccentColor(sw)}
                      className="w-4 h-4 rounded-full border cursor-pointer transition-transform"
                      style={{
                        backgroundColor: sw,
                        borderColor: active
                          ? "var(--text-primary)"
                          : "transparent",
                        transform: active ? "scale(1.18)" : "scale(1)",
                      }}
                      aria-label={`Accent ${sw}`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {RESUME_TEMPLATE_OPTIONS.map((tpl) => {
                const active = templateId === tpl.id;
                const isTwoCol = tpl.id === "compact-two-col";
                const isModern = tpl.id === "modern-executive";
                const isEditorial = tpl.id === "minimal-editorial";
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={starterMode === "clone"}
                    onClick={() => setTemplateId(tpl.id)}
                    className="p-2.5 rounded-xl border text-left flex items-start gap-2.5 cursor-pointer transition-colors disabled:opacity-50"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "var(--bg-surface-subtle)",
                      borderColor: active
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    }}
                  >
                    {/* Tiny structural wireframe preview */}
                    <div
                      className="w-9 h-12 rounded-[3px] border bg-white shrink-0 overflow-hidden flex flex-col p-1 gap-0.5"
                      style={{ borderColor: "rgba(0,0,0,0.12)" }}
                    >
                      {isModern ? (
                        <div
                          className="h-2 w-full rounded-[1px]"
                          style={{ backgroundColor: accentColor }}
                        />
                      ) : (
                        <div
                          className="h-1.5 w-4/5 rounded-[1px]"
                          style={{
                            backgroundColor: isEditorial
                              ? "#27272a"
                              : accentColor,
                          }}
                        />
                      )}
                      {isTwoCol ? (
                        <div className="flex-1 grid grid-cols-[35%_1fr] gap-0.5 mt-0.5">
                          <div
                            className="rounded-[1px]"
                            style={{ backgroundColor: `${accentColor}22` }}
                          />
                          <div className="space-y-0.5">
                            <div className="h-[2px] w-full bg-black/20 rounded-full" />
                            <div className="h-[2px] w-4/5 bg-black/15 rounded-full" />
                            <div className="h-[2px] w-full bg-black/15 rounded-full" />
                          </div>
                        </div>
                      ) : (
                        <div className="flex-1 space-y-1 mt-0.5">
                          <div className="h-[2px] w-full bg-black/20 rounded-full" />
                          <div className="h-[2px] w-5/6 bg-black/15 rounded-full" />
                          <div className="h-[2px] w-full bg-black/15 rounded-full" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="text-xs font-semibold truncate"
                          style={{
                            color: active
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          {tpl.label}
                        </span>
                        {active && (
                          <Check
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                        )}
                      </div>
                      <p
                        className="text-[11px] mt-0.5 leading-snug"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {tpl.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Starter Content */}
          <div className="space-y-2">
            <span className="text-xs font-semibold block">Starter Content</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  {
                    id: "all-bank",
                    label: "All Resume Bank Pieces",
                    desc: `Populate & link all ${bank.items.length} reusable pieces`,
                    icon: Layers,
                  },
                  {
                    id: "core",
                    label: "Core Sections Only",
                    desc: "Summary, Experience, Skills, and Education",
                    icon: Sparkles,
                  },
                  {
                    id: "blank",
                    label: "Blank (Header Only)",
                    desc: "Start clean and pick pieces piece-by-piece",
                    icon: FilePlus2,
                  },
                  {
                    id: "clone",
                    label: "Duplicate Existing Resume",
                    desc: "Copy layout, style, and linked pieces from another resume",
                    icon: Copy,
                    disabled: existingResumes.length === 0,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = starterMode === opt.id;
                const disabled = "disabled" in opt && Boolean(opt.disabled);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setStarterMode(opt.id)}
                    className="p-2.5 rounded-xl border text-left flex items-start gap-2 cursor-pointer disabled:opacity-40 transition-colors"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "var(--bg-surface-subtle)",
                      borderColor: active
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    }}
                  >
                    <Icon
                      className="w-3.5 h-3.5 mt-0.5 shrink-0"
                      style={{
                        color: active ? "var(--accent)" : "var(--text-muted)",
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div
                        className="text-[11px] leading-snug mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {opt.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {starterMode === "clone" && existingResumes.length > 0 && (
              <select
                value={cloneSourceId}
                onChange={(e) => setCloneSourceId(e.target.value)}
                className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
                aria-label="Choose resume to clone"
              >
                {existingResumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                    {r.companyName ? ` (${r.companyName})` : ""}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div
            className="pt-3 border-t flex items-center justify-end gap-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={onClose}
              className="h-8.5 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8.5 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>Create &amp; Open Editor</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
