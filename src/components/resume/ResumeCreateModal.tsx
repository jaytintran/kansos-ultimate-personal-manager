import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  FilePlus2,
  Search,
  X,
} from "lucide-react";
import type {
  ResumeBankItemKind,
  ResumeCareerBank,
  ResumeRecord,
  ResumeSectionInstance,
  ResumeTemplateId,
} from "../../types/resume";
import {
  BANK_KIND_META,
  buildResumeEntryFromBankItem,
  createResumeUid,
  DEFAULT_RESUME_STYLE,
  RESUME_ACCENT_SWATCHES,
  RESUME_TEMPLATE_OPTIONS,
  SECTION_KIND_DEFAULT_COLUMN,
  structuredCloneSafe,
} from "../../lib/resumeUtils";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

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

const ORDERED_KINDS: ResumeBankItemKind[] = [
  "summary",
  "experience",
  "projects",
  "skills",
  "education",
  "certifications",
  "awards",
  "links",
  "custom",
];

export const ResumeCreateModal: React.FC<ResumeCreateModalProps> = ({
  open,
  bank,
  existingResumes,
  onClose,
  onCreate,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Details
  const [title, setTitle] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");
  const [cloneSourceId, setCloneSourceId] = useState<string>("");

  // Step 2: Template & Accent
  const [templateId, setTemplateId] = useState<ResumeTemplateId>("classic-ats");
  const [accentColor, setAccentColor] = useState(
    DEFAULT_RESUME_STYLE.accentColor,
  );

  // Step 3: Pick Bank Pieces
  const [selectedHeaderId, setSelectedHeaderId] = useState<string>(
    bank.defaultHeaderId || bank.headers[0]?.id || "",
  );
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(
    () => new Set(bank.items.map((i) => i.id)),
  );
  const [variantOverrides, setVariantOverrides] = useState<
    Record<string, string>
  >({});
  const [pieceSearch, setPieceSearch] = useState("");

  useBackHandler(open, BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setTitle("");
    setTargetRole("");
    setCompanyName("");
    setTagsRaw("");
    setCloneSourceId("");
    setTemplateId("classic-ats");
    setAccentColor(DEFAULT_RESUME_STYLE.accentColor);
    setSelectedHeaderId(bank.defaultHeaderId || bank.headers[0]?.id || "");
    setSelectedItemIds(new Set(bank.items.map((i) => i.id)));
    setVariantOverrides({});
    setPieceSearch("");
  }, [open, bank]);

  const groupedPieces = useMemo(() => {
    const q = pieceSearch.trim().toLowerCase();
    const groups: Array<{
      kind: ResumeBankItemKind;
      label: string;
      items: typeof bank.items;
    }> = [];

    for (const kind of ORDERED_KINDS) {
      const matching = bank.items.filter((it) => {
        if (it.kind !== kind) return false;
        if (!q) return true;
        return (
          it.title.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q)
        );
      });
      if (matching.length > 0) {
        groups.push({
          kind,
          label: BANK_KIND_META[kind].pluralLabel,
          items: matching,
        });
      }
    }
    return groups;
  }, [bank.items, pieceSearch]);

  if (!open) return null;

  const computedTitle =
    title.trim() ||
    (targetRole.trim() && companyName.trim()
      ? `${targetRole.trim()} — ${companyName.trim()}`
      : targetRole.trim() || `Tailored Resume ${existingResumes.length + 1}`);

  const handleToggleItem = (id: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectCoreOnly = () => {
    const core = new Set<string>();
    let summaryPicked = false;
    for (const it of bank.items) {
      if (it.kind === "summary") {
        if (!summaryPicked) {
          core.add(it.id);
          summaryPicked = true;
        }
      } else if (
        it.kind === "experience" ||
        it.kind === "skills" ||
        it.kind === "education"
      ) {
        core.add(it.id);
      }
    }
    setSelectedItemIds(core);
  };

  const handleFinish = () => {
    const tags = tagsRaw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    if (cloneSourceId) {
      const src = existingResumes.find((r) => r.id === cloneSourceId);
      if (src) {
        const clonedSections = structuredCloneSafe(src.sections).map((s) => ({
          ...s,
          id: createResumeUid("rsec"),
          entries: s.entries.map((en) => ({
            ...en,
            id: createResumeUid("rent"),
          })),
        }));
        onCreate({
          title: computedTitle,
          targetRole: targetRole.trim(),
          companyName: companyName.trim(),
          tags,
          templateId: src.style.templateId,
          accentColor: src.style.accentColor,
          sections: clonedSections,
          cloneFromResumeId: src.id,
        });
        return;
      }
    }

    const sections: ResumeSectionInstance[] = [
      {
        id: createResumeUid("rsec"),
        kind: "header",
        heading: "Header",
        visible: true,
        columnPlacement: "main",
        headerVariantId:
          selectedHeaderId || bank.defaultHeaderId || bank.headers[0]?.id,
        entries: [],
      },
    ];

    for (const kind of ORDERED_KINDS) {
      if (kind === "custom") {
        for (const cdef of bank.customSections) {
          const matching = bank.items.filter(
            (i) =>
              i.kind === "custom" &&
              i.customSectionId === cdef.id &&
              selectedItemIds.has(i.id),
          );
          if (matching.length === 0) continue;
          sections.push({
            id: createResumeUid("rsec"),
            kind: "custom",
            customSectionId: cdef.id,
            heading: cdef.label,
            visible: true,
            columnPlacement: "side",
            entries: matching.map((it) =>
              buildResumeEntryFromBankItem(it, variantOverrides[it.id]),
            ),
          });
        }
        continue;
      }

      const matching = bank.items.filter(
        (i) => i.kind === kind && selectedItemIds.has(i.id),
      );
      if (matching.length === 0) continue;
      sections.push({
        id: createResumeUid("rsec"),
        kind,
        heading: BANK_KIND_META[kind].defaultHeading,
        visible: true,
        columnPlacement: SECTION_KIND_DEFAULT_COLUMN[kind],
        entries: matching.map((it) =>
          buildResumeEntryFromBankItem(it, variantOverrides[it.id]),
        ),
      });
    }

    onCreate({
      title: computedTitle,
      targetRole: targetRole.trim(),
      companyName: companyName.trim(),
      tags,
      templateId,
      accentColor,
      sections,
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
        aria-label="New Resume Wizard"
      >
        {/* Wizard Header + Step Indicator */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <FilePlus2
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <h2 className="text-sm font-semibold truncate">New Resume</h2>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-xs">
            {(
              [
                { n: 1, label: "Details" },
                { n: 2, label: "Template" },
                { n: 3, label: "Bank Pieces" },
              ] as const
            ).map((s, idx) => {
              const active = step === s.n;
              const done = step > s.n;
              const disabled = Boolean(cloneSourceId) && s.n > 1;
              return (
                <React.Fragment key={s.n}>
                  {idx > 0 && (
                    <span style={{ color: "var(--border-strong)" }}>→</span>
                  )}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setStep(s.n)}
                    className="px-2 py-1 rounded-md font-medium cursor-pointer disabled:opacity-40"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: active
                        ? "var(--accent)"
                        : done
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                    }}
                  >
                    <span className="font-mono-tabular mr-1">{s.n}.</span>
                    {s.label}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Close wizard"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Wizard Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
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
                    className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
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
                    className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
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
                    placeholder="e.g. Fintech, Remote"
                    className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </label>
              </div>

              {existingResumes.length > 0 && (
                <div
                  className="p-3 rounded-xl border space-y-2"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    <Copy
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <span>Or clone an existing resume directly</span>
                  </div>
                  <select
                    value={cloneSourceId}
                    onChange={(e) => setCloneSourceId(e.target.value)}
                    className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <option value="">
                      Build fresh from Career Bank (next steps)
                    </option>
                    {existingResumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        Clone: {r.title}
                        {r.companyName ? ` (${r.companyName})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">
                  Choose a Template ({RESUME_TEMPLATE_OPTIONS.length})
                </span>
                <div className="flex items-center gap-1.5">
                  {RESUME_ACCENT_SWATCHES.map((sw) => {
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
                          transform: active ? "scale(1.2)" : "scale(1)",
                        }}
                        aria-label={`Accent ${sw}`}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {RESUME_TEMPLATE_OPTIONS.map((tpl) => {
                  const active = templateId === tpl.id;
                  const isTwoColLeft = tpl.id === "compact-two-col";
                  const isTwoColRight = tpl.id === "timeline-accent";
                  const isModern = tpl.id === "modern-executive";
                  const isEditorial =
                    tpl.id === "minimal-editorial" ||
                    tpl.id === "harvard-academic";
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setTemplateId(tpl.id)}
                      className="p-2.5 rounded-xl border text-left flex items-start gap-2.5 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-canvas)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      }}
                    >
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
                        {isTwoColLeft || isTwoColRight ? (
                          <div
                            className="flex-1 grid gap-0.5 mt-0.5"
                            style={{
                              gridTemplateColumns: isTwoColRight
                                ? "1fr 35%"
                                : "35% 1fr",
                            }}
                          >
                            {isTwoColLeft && (
                              <div
                                className="rounded-[1px]"
                                style={{ backgroundColor: `${accentColor}22` }}
                              />
                            )}
                            <div className="space-y-0.5">
                              <div className="h-[2px] w-full bg-black/20 rounded-full" />
                              <div className="h-[2px] w-4/5 bg-black/15 rounded-full" />
                              <div className="h-[2px] w-full bg-black/15 rounded-full" />
                            </div>
                            {isTwoColRight && (
                              <div
                                className="rounded-[1px]"
                                style={{ backgroundColor: `${accentColor}22` }}
                              />
                            )}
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
          )}

          {step === 3 && (
            <div className="space-y-3">
              {/* Header Profile Picker */}
              {bank.headers.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                  <span className="text-xs font-semibold">Header Profile</span>
                  <select
                    value={selectedHeaderId}
                    onChange={(e) => setSelectedHeaderId(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {bank.headers.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} — {h.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Search + Quick Selection Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search
                    className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={pieceSearch}
                    onChange={(e) => setPieceSearch(e.target.value)}
                    placeholder="Filter Bank pieces…"
                    className="w-full h-8 pl-8 pr-3 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedItemIds(new Set(bank.items.map((i) => i.id)))
                    }
                    className="px-2 py-1 rounded-md border cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    All ({bank.items.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleSelectCoreOnly}
                    className="px-2 py-1 rounded-md border cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    Core Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedItemIds(new Set())}
                    className="px-2 py-1 rounded-md border cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    Clear
                  </button>
                </div>
              </div>

              {groupedPieces.length === 0 ? (
                <p
                  className="text-xs py-6 text-center"
                  style={{ color: "var(--text-muted)" }}
                >
                  Your Career Bank has no matching pieces yet. You can create a
                  blank resume and add pieces inside Studio.
                </p>
              ) : (
                <div className="space-y-3">
                  {groupedPieces.map((grp) => (
                    <div key={grp.kind} className="space-y-1.5">
                      <div
                        className="text-[11px] font-semibold"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {grp.label}
                      </div>
                      <div className="space-y-1">
                        {grp.items.map((item) => {
                          const checked = selectedItemIds.has(item.id);
                          const chosenVar =
                            variantOverrides[item.id] || item.defaultVariantId;
                          return (
                            <div
                              key={item.id}
                              className="px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2"
                              style={{
                                backgroundColor: checked
                                  ? "var(--accent-soft)"
                                  : "var(--bg-canvas)",
                                borderColor: checked
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                              }}
                            >
                              <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => handleToggleItem(item.id)}
                                  className="accent-[var(--accent)] cursor-pointer shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate">
                                    {item.title}
                                  </div>
                                  {(item.subtitle || item.dateText) && (
                                    <div
                                      className="text-[11px] truncate"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {[item.subtitle, item.dateText]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </div>
                                  )}
                                </div>
                              </label>

                              {checked && item.variants.length > 1 && (
                                <select
                                  value={chosenVar}
                                  onChange={(e) =>
                                    setVariantOverrides((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  className="h-7 px-2 rounded-md border text-[11px] outline-none cursor-pointer shrink-0"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  {item.variants.map((v) => (
                                    <option key={v.id} value={v.id}>
                                      {v.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Wizard Footer */}
        <div
          className="px-4 py-3 border-t flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {step === 3 && (
              <span className="font-mono-tabular">
                {selectedItemIds.size} piece
                {selectedItemIds.size === 1 ? "" : "s"} selected
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step > 1 && !cloneSourceId && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="h-8.5 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            {step < 3 && !cloneSourceId ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="h-8.5 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="h-8.5 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Create &amp; Open Studio</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
