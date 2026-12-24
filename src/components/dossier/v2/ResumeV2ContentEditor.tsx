import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Briefcase,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileText,
  FolderGit2,
  GraduationCap,
  GripVertical,
  Layers,
  Link2,
  MoreHorizontal,
  Plus,
  Sparkles,
  Trash2,
  Unlink2,
  User,
  Wrench,
  X,
} from "lucide-react";
import type {
  BioLink,
  DossierResume,
  ResumeBulletItem,
  ResumeCustomItem,
  ResumeExperienceItem,
  ResumeProjectItem,
  ResumeSection,
  ResumeSectionItem,
  ResumeSectionKind,
  ResumeSkillItem,
  ResumeSummaryItem,
} from "../../../types/dossier";
import { dossierUid } from "../../../lib/dossierUtils";
import { getCustomFieldLabels } from "../../../lib/dossierCustomPresets";
import { HeaderPhotoControl } from "../HeaderPhotoControl";
import {
  CustomItemEditor,
  type CustomItemEditorValue,
} from "../CustomItemEditor";
import type { BioSlotAnchorRect, BioSlotTarget } from "../BioSlotPicker";
import {
  DraftInput,
  DraftTextarea,
  FieldLabel,
  moveArrayItem,
  useBioListDnd,
} from "../workspace/bioWorkspaceShared";

interface ResumeV2ContentEditorProps {
  resume: DossierResume;
  focusedSectionId: string | null;
  onFocusSectionChange?: (sectionId: string | null) => void;
  onPatchHeader: (patch: Partial<DossierResume["header"]>) => void;
  onUpdateSection: (
    sectionId: string,
    updater: (sec: ResumeSection) => ResumeSection,
  ) => void;
  onDeleteSection: (sectionId: string) => void;
  onReorderItems: (
    sectionId: string,
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  onSaveItem: (sectionId: string, updatedItem: ResumeSectionItem) => void;
  onAddBlankItem: (sec: ResumeSection) => string;
  onToggleItemHidden: (sectionId: string, itemId: string) => void;
  onDuplicateItem: (sectionId: string, itemId: string) => void;
  onDeleteItem: (sectionId: string, itemId: string) => void;
  onToggleItemBioLink: (sectionId: string, itemId: string) => void;
  onSaveItemToBio: (sectionId: string, itemId: string) => void;
  onOpenSlotPicker: (
    target: BioSlotTarget,
    sectionId: string | null,
    anchor?: BioSlotAnchorRect | null,
  ) => void;
  onOpenBioSkillsDrawer: (sectionId: string) => void;
  onOpenAddSection: (anchor?: BioSlotAnchorRect | null) => void;
  onToast: (text: string, tone?: "neutral" | "success" | "error") => void;
}

function getSectionIcon(kind: ResumeSectionKind) {
  switch (kind) {
    case "summary":
      return FileText;
    case "experience":
      return Briefcase;
    case "education":
      return GraduationCap;
    case "projects":
      return FolderGit2;
    case "skills":
      return Wrench;
    default:
      return Layers;
  }
}

function shortRailLabel(title: string, kind: ResumeSectionKind): string {
  const clean = (title || kind).trim();
  if (clean.length <= 9) return clean;
  const firstWord = clean.split(/\s+/)[0];
  if (firstWord && firstWord.length <= 9) return firstWord;
  return clean.slice(0, 8) + "…";
}

function getSlotTargetForSection(sec: ResumeSection): BioSlotTarget {
  if (sec.kind === "summary") return { kind: "summary" };
  if (sec.kind === "experience") return { kind: "experience" };
  if (sec.kind === "education") return { kind: "education" };
  if (sec.kind === "projects") return { kind: "projects" };
  if (sec.kind === "skills") return { kind: "skills" };
  return { kind: "custom" };
}

function getItemSummaryLine(
  kind: ResumeSectionKind,
  raw: ResumeSectionItem,
): { title: string; subtitle: string } {
  if (kind === "summary") {
    const it = raw as ResumeSummaryItem;
    const plain = (it.text || "").replace(/\s+/g, " ").trim();
    return {
      title: it.titleTag || it.targetRole || "Summary",
      subtitle: plain ? plain.slice(0, 80) : "Empty summary",
    };
  }
  if (kind === "experience" || kind === "education") {
    const it = raw as ResumeExperienceItem;
    const dates = [it.startDate, it.current ? "Present" : it.endDate]
      .filter(Boolean)
      .join(" – ");
    const subParts = [it.organization, dates].filter(Boolean);
    return {
      title:
        it.title ||
        it.organization ||
        (kind === "education" ? "Untitled Degree" : "Untitled Role"),
      subtitle: subParts.join(" · ") || "Click to add details",
    };
  }
  if (kind === "projects") {
    const it = raw as ResumeProjectItem;
    const subParts = [it.roleOrContext, it.timeframe].filter(Boolean);
    return {
      title: it.name || "Untitled Project",
      subtitle: subParts.join(" · ") || it.summary?.slice(0, 60) || "Click to edit",
    };
  }
  if (kind === "skills") {
    const it = raw as ResumeSkillItem;
    return {
      title: it.name || "Skill",
      subtitle: it.category || "General",
    };
  }
  const it = raw as ResumeCustomItem;
  if (it.structure === "entries") {
    return {
      title: it.title || "Untitled Entry",
      subtitle: [it.subtitle, it.dates].filter(Boolean).join(" · ") || "Click to edit",
    };
  }
  if (it.structure === "tags") {
    return {
      title: it.groupName || "Tag Group",
      subtitle: (it.tagNames ?? []).join(", ") || "No tags yet",
    };
  }
  if (it.structure === "prose") {
    return {
      title: it.heading || "Note",
      subtitle: (it.body || "").replace(/\s+/g, " ").trim().slice(0, 70) || "Empty note",
    };
  }
  return {
    title: it.label || "Item",
    subtitle: [it.value, it.detail].filter(Boolean).join(" · ") || "Click to edit",
  };
}

/**
 * Click-outside three-dot menu used for calm secondary item & section actions.
 */
const OverflowMenu: React.FC<{
  children: (close: () => void) => React.ReactNode;
  ariaLabel?: string;
  align?: "right" | "left";
}> = ({ children, ariaLabel = "More actions", align = "right" }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className="relative shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="h-7 w-7 rounded-md inline-flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
        style={{
          color: open ? "var(--text-primary)" : "var(--text-muted)",
          backgroundColor: open ? "var(--bg-surface-hover)" : "transparent",
        }}
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {open && (
        <div
          className={`absolute top-full mt-1 w-44 rounded-lg border shadow-lg p-1 z-40 space-y-0.5 ${
            align === "right" ? "right-0" : "left-0"
          }`}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
};

const MenuRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}> = ({ icon, label, onClick, danger = false, disabled = false }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="w-full h-8 px-2 rounded-md text-xs flex items-center gap-2 text-left cursor-pointer hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 disabled:pointer-events-none transition-colors"
    style={{
      color: danger ? "var(--danger, #dc2626)" : "var(--text-primary)",
    }}
  >
    <span className="shrink-0 opacity-80">{icon}</span>
    <span className="truncate">{label}</span>
  </button>
);

/**
 * Auto-growing borderless bullet list editor with Enter-to-add & reorder.
 */
const InlineBulletsEditor: React.FC<{
  bullets: ResumeBulletItem[];
  onChange: (next: ResumeBulletItem[]) => void;
  placeholder?: string;
}> = ({ bullets, onChange, placeholder = "Describe impact, metric, or outcome..." }) => {
  const [focusId, setFocusId] = useState<string | null>(null);

  const updateText = (id: string, text: string) => {
    onChange(bullets.map((b) => (b.id === id ? { ...b, text } : b)));
  };

  const toggleHidden = (id: string) => {
    onChange(
      bullets.map((b) => (b.id === id ? { ...b, hidden: !b.hidden } : b)),
    );
  };

  const remove = (id: string) => {
    onChange(bullets.filter((b) => b.id !== id));
  };

  const addAfter = (afterIdx?: number) => {
    const id = dossierUid("rb");
    const next = [...bullets];
    const insertAt = afterIdx === undefined ? next.length : afterIdx + 1;
    next.splice(insertAt, 0, { id, text: "", hidden: false });
    setFocusId(id);
    onChange(next);
  };

  const move = (idx: number, delta: -1 | 1) => {
    onChange(moveArrayItem(bullets, idx, idx + delta));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <FieldLabel>Bullet Points ({bullets.length})</FieldLabel>
        <button
          type="button"
          onClick={() => addAfter()}
          className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--accent-soft)] transition-colors"
          style={{ color: "var(--accent)" }}
        >
          <Plus className="w-3 h-3" />
          <span>Add bullet</span>
        </button>
      </div>

      {bullets.length === 0 ? (
        <button
          type="button"
          onClick={() => addAfter()}
          className="w-full py-4 border-y border-dashed text-xs cursor-pointer hover:bg-[var(--bg-surface-hover)]/60 transition-colors"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          Click to add your first bullet point
        </button>
      ) : (
        <div
          className="divide-y border-y"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {bullets.map((b, idx) => (
            <div
              key={b.id}
              className="group flex items-start gap-2 py-1.5"
              style={{ opacity: b.hidden ? 0.5 : 1 }}
            >
              <span
                className="pt-2 text-xs select-none shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                •
              </span>
              <div className="flex-1 min-w-0">
                <DraftTextarea
                  value={b.text}
                  autoFocus={focusId === b.id}
                  minRows={1}
                  delayMs={280}
                  placeholder={placeholder}
                  onCommit={(text) => updateText(b.id, text)}
                  onKeyDown={(e, flush) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      flush();
                      addAfter(idx);
                    }
                  }}
                  className="border-transparent hover:border-[var(--border-subtle)] focus:border-[var(--accent)] px-1.5 py-1 bg-transparent"
                  style={{ backgroundColor: "transparent" }}
                />
              </div>
              <div className="flex items-center gap-0.5 pt-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => move(idx, -1)}
                  title="Move up"
                  className="h-6 w-6 rounded inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-25 cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === bullets.length - 1}
                  onClick={() => move(idx, 1)}
                  title="Move down"
                  className="h-6 w-6 rounded inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-25 cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleHidden(b.id)}
                  title={b.hidden ? "Show bullet" : "Hide bullet"}
                  className="h-6 w-6 rounded inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  {b.hidden ? (
                    <EyeOff className="w-3 h-3" />
                  ) : (
                    <Eye className="w-3 h-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => remove(b.id)}
                  title="Remove bullet"
                  className="h-6 w-6 rounded inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Debounced wrapper around CustomItemEditor so typing updates a local draft
 * instantly and commits to the live resume preview smoothly.
 */
const DraftCustomItemEditor: React.FC<{
  item: ResumeCustomItem;
  section: ResumeSection;
  onCommit: (next: ResumeCustomItem) => void;
}> = ({ item, section, onCommit }) => {
  const [draft, setDraft] = useState<ResumeCustomItem>(item);
  const timerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const latestRef = useRef(item);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  useEffect(() => {
    setDraft(item);
    latestRef.current = item;
    dirtyRef.current = false;
  }, [item.id]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (dirtyRef.current) onCommitRef.current(latestRef.current);
    };
  }, []);

  const fields = useMemo(
    () => getCustomFieldLabels(section.customPresetId, section.title),
    [section.customPresetId, section.title],
  );

  const handlePatch = (patch: Partial<CustomItemEditorValue>) => {
    const next: ResumeCustomItem = { ...latestRef.current, ...patch };
    latestRef.current = next;
    setDraft(next);
    dirtyRef.current = true;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      dirtyRef.current = false;
      onCommitRef.current(latestRef.current);
    }, 280);
  };

  return (
    <CustomItemEditor
      value={draft}
      fields={fields}
      onChange={handlePatch}
      renderBulletsOverride={
        draft.structure === "entries"
          ? () => (
              <InlineBulletsEditor
                bullets={draft.bullets ?? []}
                onChange={(bullets) => handlePatch({ bullets })}
                placeholder={fields.bulletPlaceholder || "Detail bullet..."}
              />
            )
          : undefined
      }
    />
  );
};

/**
 * Calm inline Header editor with Bio import & borderless fields.
 */
const InlineHeaderEditor: React.FC<{
  resume: DossierResume;
  onPatchHeader: (patch: Partial<DossierResume["header"]>) => void;
  onOpenSlotPicker: ResumeV2ContentEditorProps["onOpenSlotPicker"];
  onToast: ResumeV2ContentEditorProps["onToast"];
}> = ({ resume, onPatchHeader, onOpenSlotPicker, onToast }) => {
  const header = resume.header;
  const fromBioBtnRef = useRef<HTMLButtonElement>(null);

  const addLink = () => {
    onPatchHeader({
      links: [...header.links, { id: dossierUid("lnk"), label: "", url: "" }],
    });
  };

  const updateLink = (id: string, patch: Partial<BioLink>) => {
    onPatchHeader({
      links: header.links.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  };

  const removeLink = (id: string) => {
    onPatchHeader({
      links: header.links.filter((l) => l.id !== id),
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div
        className="shrink-0 h-12 px-4 border-b flex items-center justify-between gap-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="min-w-0">
          <h3
            className="text-sm font-semibold truncate"
            style={{ color: "var(--text-primary)" }}
          >
            Header & Contact
          </h3>
        </div>
        <button
          ref={fromBioBtnRef}
          type="button"
          onClick={() => {
            const rect = fromBioBtnRef.current?.getBoundingClientRect();
            onOpenSlotPicker({ kind: "header" }, null, rect ?? null);
          }}
          className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0 transition-colors"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <Sparkles className="w-3 h-3" style={{ color: "var(--accent)" }} />
          <span>From Bio</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
        {header.bioHeaderId && (
          <div
            className="flex items-center justify-between gap-2 pb-3 border-b text-xs"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="inline-flex items-center gap-1.5 text-[11px]"
              style={{
                color: header.linkWithBio
                  ? "var(--accent)"
                  : "var(--text-muted)",
              }}
            >
              <Link2 className="w-3.5 h-3.5" />
              {header.linkWithBio
                ? "Synced with Dossier Bio"
                : "Detached from Bio"}
            </span>
            <button
              type="button"
              onClick={() =>
                onPatchHeader({ linkWithBio: !header.linkWithBio })
              }
              className="text-[11px] font-medium cursor-pointer hover:underline"
              style={{ color: "var(--text-secondary)" }}
            >
              {header.linkWithBio ? "Unlink" : "Relink"}
            </button>
          </div>
        )}

        <div className="space-y-3">
          <div>
            <FieldLabel>Full Name</FieldLabel>
            <DraftInput
              value={header.fullName}
              delayMs={260}
              onCommit={(fullName) => onPatchHeader({ fullName })}
              placeholder="Your full name"
              className="font-medium"
            />
          </div>
          <div>
            <FieldLabel>Headline</FieldLabel>
            <DraftInput
              value={header.headline}
              delayMs={260}
              onCommit={(headline) => onPatchHeader({ headline })}
              placeholder="e.g. Senior Product Engineer"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel>Email</FieldLabel>
              <DraftInput
                type="email"
                value={header.email}
                delayMs={260}
                onCommit={(email) => onPatchHeader({ email })}
                placeholder="you@domain.com"
              />
            </div>
            <div>
              <FieldLabel>Phone</FieldLabel>
              <DraftInput
                value={header.phone}
                delayMs={260}
                onCommit={(phone) => onPatchHeader({ phone })}
                placeholder="+1 (555) 000-0000"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel>Location</FieldLabel>
              <DraftInput
                value={header.location}
                delayMs={260}
                onCommit={(location) => onPatchHeader({ location })}
                placeholder="City, Country"
              />
            </div>
            <div>
              <FieldLabel>Website</FieldLabel>
              <DraftInput
                value={header.website}
                delayMs={260}
                onCommit={(website) => onPatchHeader({ website })}
                placeholder="https://..."
              />
            </div>
          </div>
        </div>

        <div
          className="pt-4 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <HeaderPhotoControl
            mode="resume"
            compact
            photoUrl={header.photoUrl}
            showPhoto={header.showPhoto}
            photoShape={header.photoShape}
            photoSize={header.photoSize}
            photoPosition={header.photoPosition}
            onChange={(patch) => onPatchHeader(patch)}
            onToast={onToast}
          />
        </div>

        <div
          className="pt-4 border-t space-y-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between">
            <FieldLabel>Profile Links ({header.links.length})</FieldLabel>
            <button
              type="button"
              onClick={addLink}
              className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--accent-soft)] transition-colors"
              style={{ color: "var(--accent)" }}
            >
              <Plus className="w-3 h-3" />
              <span>Add link</span>
            </button>
          </div>

          {header.links.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Add GitHub, LinkedIn, or portfolio links.
            </p>
          ) : (
            <div
              className="divide-y border-y"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {header.links.map((lnk) => (
                <div
                  key={lnk.id}
                  className="py-2 flex items-center gap-2"
                >
                  <div className="w-28 shrink-0">
                    <DraftInput
                      value={lnk.label}
                      delayMs={260}
                      placeholder="Label"
                      onCommit={(label) => updateLink(lnk.id, { label })}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <DraftInput
                      value={lnk.url}
                      delayMs={260}
                      placeholder="https://..."
                      onCommit={(url) => updateLink(lnk.id, { url })}
                      className="h-8 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLink(lnk.id)}
                    title="Remove link"
                    className="h-7 w-7 rounded inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Calm borderless Skills section editor with prominent Bio Skills Import trigger.
 */
const InlineSkillsEditor: React.FC<{
  section: ResumeSection;
  onUpdateSection: ResumeV2ContentEditorProps["onUpdateSection"];
  onDeleteSection: (id: string) => void;
  onOpenBioSkillsDrawer: (sectionId: string) => void;
}> = ({ section, onUpdateSection, onDeleteSection, onOpenBioSkillsDrawer }) => {
  const [quickDraftByCat, setQuickDraftByCat] = useState<Record<string, string>>(
    {},
  );
  const [newGroupName, setNewGroupName] = useState("");
  const [addingGroup, setAddingGroup] = useState(false);

  const grouped = useMemo(() => {
    const map = new Map<string, ResumeSkillItem[]>();
    const order = section.skillsConfig?.categoryOrder ?? [];
    for (const c of order) map.set(c, []);
    for (const raw of section.items) {
      const sk = raw as ResumeSkillItem;
      const cat = (sk.category || "General").trim() || "General";
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(sk);
    }
    return Array.from(map.entries());
  }, [section]);

  const addSkillToCategory = (cat: string) => {
    const raw = (quickDraftByCat[cat] || "").trim();
    if (!raw) return;
    const tokens = raw
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;

    onUpdateSection(section.id, (sec) => {
      const prevOrder = sec.skillsConfig?.categoryOrder ?? [];
      const nextOrder = prevOrder.some(
        (c) => c.toLowerCase() === cat.toLowerCase(),
      )
        ? prevOrder
        : [...prevOrder, cat];
      return {
        ...sec,
        skillsConfig: {
          ...(sec.skillsConfig ?? {}),
          categoryOrder: nextOrder,
        },
        items: [
          ...sec.items,
          ...tokens.map(
            (name): ResumeSkillItem => ({
              id: dossierUid("rit"),
              linkWithBio: false,
              name,
              category: cat,
            }),
          ),
        ],
      };
    });
    setQuickDraftByCat((prev) => ({ ...prev, [cat]: "" }));
  };

  const removeSkill = (skillId: string) => {
    onUpdateSection(section.id, (sec) => ({
      ...sec,
      items: sec.items.filter((it) => it.id !== skillId),
    }));
  };

  const toggleSkillHidden = (skillId: string) => {
    onUpdateSection(section.id, (sec) => ({
      ...sec,
      items: sec.items.map((it) =>
        it.id === skillId
          ? ({ ...it, hidden: !("hidden" in it && it.hidden) } as ResumeSectionItem)
          : it,
      ),
    }));
  };

  const removeCategory = (cat: string) => {
    onUpdateSection(section.id, (sec) => ({
      ...sec,
      skillsConfig: {
        ...(sec.skillsConfig ?? {}),
        categoryOrder: (sec.skillsConfig?.categoryOrder ?? []).filter(
          (c) => c !== cat,
        ),
      },
      items: sec.items.filter((raw) => {
        const sk = raw as ResumeSkillItem;
        return ((sk.category || "General").trim() || "General") !== cat;
      }),
    }));
  };

  const createGroup = () => {
    const clean = newGroupName.trim();
    if (!clean) return;
    onUpdateSection(section.id, (sec) => {
      const prevOrder = sec.skillsConfig?.categoryOrder ?? [];
      if (prevOrder.some((c) => c.toLowerCase() === clean.toLowerCase())) {
        return sec;
      }
      return {
        ...sec,
        skillsConfig: {
          ...(sec.skillsConfig ?? {}),
          categoryOrder: [...prevOrder, clean],
        },
      };
    });
    setNewGroupName("");
    setAddingGroup(false);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div
        className="shrink-0 h-12 px-3 border-b flex items-center justify-between gap-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex-1 min-w-0">
          <DraftInput
            value={section.title}
            delayMs={260}
            ariaLabel="Section title"
            onCommit={(title) =>
              onUpdateSection(section.id, (s) => ({
                ...s,
                title: title.trim() || "Skills",
              }))
            }
            className="h-8 px-1.5 border-transparent hover:border-[var(--border-subtle)] focus:border-[var(--accent)] text-sm font-semibold bg-transparent"
            style={{ backgroundColor: "transparent" }}
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onOpenBioSkillsDrawer(section.id)}
            className="h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Sparkles className="w-3 h-3" />
            <span>Import from Bio</span>
          </button>

          <OverflowMenu ariaLabel="Section actions">
            {(close) => (
              <>
                <MenuRow
                  icon={
                    section.hidden ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )
                  }
                  label={section.hidden ? "Show section" : "Hide section"}
                  onClick={() => {
                    onUpdateSection(section.id, (s) => ({
                      ...s,
                      hidden: !s.hidden,
                    }));
                    close();
                  }}
                />
                <MenuRow
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  label="Delete section"
                  danger
                  onClick={() => {
                    onDeleteSection(section.id);
                    close();
                  }}
                />
              </>
            )}
          </OverflowMenu>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
        {section.items.length === 0 && grouped.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              No skills added yet. Import whole tracks or groups directly from
              your Dossier Bio.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onOpenBioSkillsDrawer(section.id)}
                className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Open Bio Skills Import</span>
              </button>
              <button
                type="button"
                onClick={() => setAddingGroup(true)}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                + New Group
              </button>
            </div>
          </div>
        ) : (
          <div
            className="divide-y"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {grouped.map(([cat, skills]) => (
              <div key={cat} className="py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="text-xs font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {cat}
                    </span>
                    <span
                      className="text-[10px] tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {skills.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCategory(cat)}
                    title={`Remove ${cat}`}
                    className="h-6 px-1.5 rounded text-[11px] inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {skills.map((sk) => (
                    <span
                      key={sk.id}
                      onClick={() => toggleSkillHidden(sk.id)}
                      title={
                        sk.hidden
                          ? "Hidden — click to show on resume"
                          : "Click to temporarily hide on resume"
                      }
                      className="inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-md border text-[11px] cursor-pointer transition-colors"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: sk.hidden
                          ? "transparent"
                          : "var(--bg-surface)",
                        color: sk.hidden
                          ? "var(--text-muted)"
                          : "var(--text-primary)",
                        textDecoration: sk.hidden ? "line-through" : "none",
                      }}
                    >
                      <span>{sk.name}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeSkill(sk.id);
                        }}
                        aria-label={`Remove ${sk.name}`}
                        className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={quickDraftByCat[cat] || ""}
                    onChange={(e) =>
                      setQuickDraftByCat((prev) => ({
                        ...prev,
                        [cat]: e.target.value,
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addSkillToCategory(cat);
                      }
                    }}
                    placeholder={`+ Add skill to ${cat} (comma-separated)...`}
                    className="flex-1 min-w-0 h-7 px-2 rounded-md border text-[11px] bg-transparent focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                  {(quickDraftByCat[cat] || "").trim() && (
                    <button
                      type="button"
                      onClick={() => addSkillToCategory(cat)}
                      className="h-7 px-2 rounded-md text-[11px] font-medium cursor-pointer shrink-0"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Add
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="pt-3 mt-1">
          {addingGroup ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    createGroup();
                  } else if (e.key === "Escape") {
                    setAddingGroup(false);
                    setNewGroupName("");
                  }
                }}
                placeholder="Group name (e.g. Cloud & DevOps)"
                className="flex-1 h-8 px-2.5 rounded-md border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="button"
                onClick={createGroup}
                className="h-8 px-2.5 rounded-md text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingGroup(false);
                  setNewGroupName("");
                }}
                className="h-8 w-8 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingGroup(true)}
              className="h-8 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
              style={{ color: "var(--text-muted)" }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add category group</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Inline drill-in form for editing a single Resume item inside the left pane.
 */
const InlineItemDrillInEditor: React.FC<{
  section: ResumeSection;
  item: ResumeSectionItem;
  onBack: () => void;
  onSaveItem: (sectionId: string, updated: ResumeSectionItem) => void;
  onToggleHidden: () => void;
  onToggleBioLink: () => void;
  onSaveToBio: () => void;
  onDelete: () => void;
}> = ({
  section,
  item,
  onBack,
  onSaveItem,
  onToggleHidden,
  onToggleBioLink,
  onSaveToBio,
  onDelete,
}) => {
  const [techDraft, setTechDraft] = useState("");
  const hasBioSource = "bioSourceId" in item && Boolean(item.bioSourceId);
  const isLinked = "linkWithBio" in item && Boolean(item.linkWithBio);
  const isHidden = "hidden" in item && Boolean(item.hidden);

  const patch = (partial: Record<string, unknown>) => {
    onSaveItem(section.id, { ...item, ...partial } as ResumeSectionItem);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Sticky back bar */}
      <div
        className="shrink-0 h-12 px-3 border-b flex items-center justify-between gap-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={onBack}
          className="h-8 px-2 -ml-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors min-w-0"
          style={{ color: "var(--text-primary)" }}
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{section.title}</span>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={hasBioSource ? onToggleBioLink : onSaveToBio}
            title={
              hasBioSource
                ? isLinked
                  ? "Synced with Bio — click to unlink"
                  : "Unlinked — click to relink with Bio"
                : "Save item to Dossier Bio"
            }
            className="h-7 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
            style={{
              color: hasBioSource && isLinked ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            {hasBioSource ? (
              isLinked ? (
                <Link2 className="w-3.5 h-3.5" />
              ) : (
                <Unlink2 className="w-3.5 h-3.5" />
              )
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {hasBioSource ? (isLinked ? "Linked" : "Unlinked") : "Save to Bio"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleHidden}
            title={isHidden ? "Show on resume" : "Hide on resume"}
            className="h-7 w-7 rounded-md inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: isHidden ? "var(--accent)" : "var(--text-muted)" }}
          >
            {isHidden ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onDelete}
            title="Delete item"
            className="h-7 w-7 rounded-md inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-muted)" }}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable form body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
        {section.kind === "summary" && (() => {
          const it = item as ResumeSummaryItem;
          return (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Label / Tag</FieldLabel>
                  <DraftInput
                    value={it.titleTag}
                    delayMs={260}
                    onCommit={(titleTag) => patch({ titleTag })}
                    placeholder="e.g. Executive Summary"
                  />
                </div>
                <div>
                  <FieldLabel>Target Role</FieldLabel>
                  <DraftInput
                    value={it.targetRole}
                    delayMs={260}
                    onCommit={(targetRole) => patch({ targetRole })}
                    placeholder="e.g. Staff Engineer"
                  />
                </div>
              </div>
              <div>
                <FieldLabel>Summary</FieldLabel>
                <DraftTextarea
                  value={it.text}
                  minRows={5}
                  delayMs={280}
                  onCommit={(text) => patch({ text })}
                  placeholder="Write a sharp, tailored 2–4 sentence professional summary..."
                />
              </div>
            </>
          );
        })()}

        {(section.kind === "experience" || section.kind === "education") && (() => {
          const it = item as ResumeExperienceItem;
          const isEdu = section.kind === "education";
          return (
            <>
              <div>
                <FieldLabel>{isEdu ? "Degree / Program" : "Role Title"}</FieldLabel>
                <DraftInput
                  value={it.title}
                  delayMs={260}
                  onCommit={(title) => patch({ title })}
                  placeholder={isEdu ? "e.g. B.S. Computer Science" : "e.g. Senior Engineer"}
                  className="font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel>{isEdu ? "Institution" : "Company / Org"}</FieldLabel>
                  <DraftInput
                    value={it.organization}
                    delayMs={260}
                    onCommit={(organization) => patch({ organization })}
                    placeholder={isEdu ? "University or school" : "Company name"}
                  />
                </div>
                <div>
                  <FieldLabel>Location</FieldLabel>
                  <DraftInput
                    value={it.location}
                    delayMs={260}
                    onCommit={(location) => patch({ location })}
                    placeholder="City or Remote"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Start Date</FieldLabel>
                  <DraftInput
                    value={it.startDate}
                    delayMs={260}
                    onCommit={(startDate) => patch({ startDate })}
                    placeholder="e.g. Jan 2022"
                  />
                </div>
                <div>
                  <FieldLabel
                    hint={
                      <label className="inline-flex items-center gap-1 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(it.current)}
                          onChange={(e) =>
                            patch({
                              current: e.target.checked,
                              ...(e.target.checked ? { endDate: "Present" } : {}),
                            })
                          }
                          className="accent-[var(--accent)]"
                        />
                        <span>Current</span>
                      </label>
                    }
                  >
                    End Date
                  </FieldLabel>
                  <DraftInput
                    value={it.current ? "Present" : it.endDate}
                    delayMs={260}
                    onCommit={(endDate) =>
                      patch({ endDate, current: endDate.toLowerCase() === "present" })
                    }
                    placeholder="e.g. Present"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>
                  {isEdu ? "Focus / Coursework (optional)" : "Context Summary (optional)"}
                </FieldLabel>
                <DraftTextarea
                  value={it.summary || ""}
                  minRows={2}
                  delayMs={280}
                  onCommit={(summary) => patch({ summary })}
                  placeholder={
                    isEdu
                      ? "Relevant coursework, GPA, or honors..."
                      : "Brief overview of scope, team, or product..."
                  }
                />
              </div>

              <div
                className="pt-2 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <InlineBulletsEditor
                  bullets={it.bullets}
                  onChange={(bullets) => patch({ bullets })}
                />
              </div>
            </>
          );
        })()}

        {section.kind === "projects" && (() => {
          const it = item as ResumeProjectItem;
          const commitTech = () => {
            const tokens = techDraft
              .split(/[,;]+/)
              .map((s) => s.trim())
              .filter(Boolean);
            if (tokens.length === 0) return;
            const existing = new Set(it.techStack.map((t) => t.toLowerCase()));
            const additions = tokens.filter((t) => !existing.has(t.toLowerCase()));
            if (additions.length > 0) {
              patch({ techStack: [...it.techStack, ...additions] });
            }
            setTechDraft("");
          };

          return (
            <>
              <div>
                <FieldLabel>Project Name</FieldLabel>
                <DraftInput
                  value={it.name}
                  delayMs={260}
                  onCommit={(name) => patch({ name })}
                  placeholder="Project title"
                  className="font-medium"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Role / Context</FieldLabel>
                  <DraftInput
                    value={it.roleOrContext}
                    delayMs={260}
                    onCommit={(roleOrContext) => patch({ roleOrContext })}
                    placeholder="e.g. Solo Builder"
                  />
                </div>
                <div>
                  <FieldLabel>Timeframe</FieldLabel>
                  <DraftInput
                    value={it.timeframe}
                    delayMs={260}
                    onCommit={(timeframe) => patch({ timeframe })}
                    placeholder="e.g. 2024"
                  />
                </div>
              </div>
              <div>
                <FieldLabel>Summary</FieldLabel>
                <DraftTextarea
                  value={it.summary}
                  minRows={2}
                  delayMs={280}
                  onCommit={(summary) => patch({ summary })}
                  placeholder="One or two sentences explaining what it does and why it matters..."
                />
              </div>

              <div className="space-y-2">
                <FieldLabel>Tech Stack</FieldLabel>
                <div className="flex flex-wrap items-center gap-1.5">
                  {it.techStack.map((tech, idx) => (
                    <span
                      key={`${tech}-${idx}`}
                      className="inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-md border text-[11px]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <span>{tech}</span>
                      <button
                        type="button"
                        onClick={() =>
                          patch({
                            techStack: it.techStack.filter((_, i) => i !== idx),
                          })
                        }
                        className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  type="text"
                  value={techDraft}
                  onChange={(e) => setTechDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      commitTech();
                    }
                  }}
                  onBlur={() => {
                    if (techDraft.trim()) commitTech();
                  }}
                  placeholder="+ Add tech (Enter or comma)..."
                  className="w-full h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div
                className="pt-2 border-t space-y-2"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center justify-between">
                  <FieldLabel>Links ({it.links.length})</FieldLabel>
                  <button
                    type="button"
                    onClick={() =>
                      patch({
                        links: [
                          ...it.links,
                          { id: dossierUid("lnk"), label: "", url: "" },
                        ],
                      })
                    }
                    className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--accent-soft)]"
                    style={{ color: "var(--accent)" }}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add link</span>
                  </button>
                </div>
                {it.links.map((lnk) => (
                  <div key={lnk.id} className="flex items-center gap-2">
                    <div className="w-24 shrink-0">
                      <DraftInput
                        value={lnk.label}
                        delayMs={260}
                        placeholder="Label"
                        onCommit={(label) =>
                          patch({
                            links: it.links.map((l) =>
                              l.id === lnk.id ? { ...l, label } : l,
                            ),
                          })
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <DraftInput
                        value={lnk.url}
                        delayMs={260}
                        placeholder="https://..."
                        onCommit={(url) =>
                          patch({
                            links: it.links.map((l) =>
                              l.id === lnk.id ? { ...l, url } : l,
                            ),
                          })
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        patch({ links: it.links.filter((l) => l.id !== lnk.id) })
                      }
                      className="h-7 w-7 rounded inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div
                className="pt-2 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <InlineBulletsEditor
                  bullets={it.bullets}
                  onChange={(bullets) => patch({ bullets })}
                />
              </div>
            </>
          );
        })()}

        {section.kind === "custom" && (
          <DraftCustomItemEditor
            item={item as ResumeCustomItem}
            section={section}
            onCommit={(next) => onSaveItem(section.id, next)}
          />
        )}
      </div>
    </div>
  );
};

/**
 * Borderless list editor for Summary, Experience, Education, Projects, Custom.
 */
const InlineSectionListEditor: React.FC<{
  section: ResumeSection;
  onUpdateSection: ResumeV2ContentEditorProps["onUpdateSection"];
  onDeleteSection: (id: string) => void;
  onReorderItems: ResumeV2ContentEditorProps["onReorderItems"];
  onSelectItem: (itemId: string) => void;
  onAddNew: () => void;
  onOpenSlotPicker: ResumeV2ContentEditorProps["onOpenSlotPicker"];
  onToggleItemHidden: (sectionId: string, itemId: string) => void;
  onDuplicateItem: (sectionId: string, itemId: string) => void;
  onDeleteItem: (sectionId: string, itemId: string) => void;
  onToggleItemBioLink: (sectionId: string, itemId: string) => void;
  onSaveItemToBio: (sectionId: string, itemId: string) => void;
}> = ({
  section,
  onUpdateSection,
  onDeleteSection,
  onReorderItems,
  onSelectItem,
  onAddNew,
  onOpenSlotPicker,
  onToggleItemHidden,
  onDuplicateItem,
  onDeleteItem,
  onToggleItemBioLink,
  onSaveItemToBio,
}) => {
  const fromBioBtnRef = useRef<HTMLButtonElement>(null);

  const dnd = useBioListDnd({
    enabled: section.items.length > 1,
    onReorderRow: (draggedId, targetId, pos) => {
      onReorderItems(section.id, draggedId, targetId, pos);
    },
  });

  const moveItem = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= section.items.length) return;
    onUpdateSection(section.id, (sec) => ({
      ...sec,
      items: moveArrayItem(sec.items, idx, targetIdx),
    }));
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Section Header */}
      <div
        className="shrink-0 h-12 px-3 border-b flex items-center justify-between gap-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex-1 min-w-0">
          <DraftInput
            value={section.title}
            delayMs={260}
            ariaLabel="Section title"
            onCommit={(title) =>
              onUpdateSection(section.id, (s) => ({
                ...s,
                title: title.trim() || s.title,
              }))
            }
            className="h-8 px-1.5 border-transparent hover:border-[var(--border-subtle)] focus:border-[var(--accent)] text-sm font-semibold bg-transparent"
            style={{ backgroundColor: "transparent" }}
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            ref={fromBioBtnRef}
            type="button"
            onClick={() => {
              const rect = fromBioBtnRef.current?.getBoundingClientRect();
              onOpenSlotPicker(
                getSlotTargetForSection(section),
                section.id,
                rect ?? null,
              );
            }}
            className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0 transition-colors"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Sparkles className="w-3 h-3" style={{ color: "var(--accent)" }} />
            <span>From Bio</span>
          </button>

          <button
            type="button"
            onClick={onAddNew}
            className="h-7 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3 h-3" />
            <span>New</span>
          </button>

          <OverflowMenu ariaLabel="Section actions">
            {(close) => (
              <>
                <MenuRow
                  icon={
                    section.hidden ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )
                  }
                  label={section.hidden ? "Show section" : "Hide section"}
                  onClick={() => {
                    onUpdateSection(section.id, (s) => ({
                      ...s,
                      hidden: !s.hidden,
                    }));
                    close();
                  }}
                />
                <MenuRow
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  label="Delete section"
                  danger
                  onClick={() => {
                    onDeleteSection(section.id);
                    close();
                  }}
                />
              </>
            )}
          </OverflowMenu>
        </div>
      </div>

      {/* Borderless rows with subtle hover dividers */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {section.hidden && (
          <div
            className="px-4 py-2 border-b text-[11px] flex items-center justify-between gap-2"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <span>This section is hidden from the resume.</span>
            <button
              type="button"
              onClick={() =>
                onUpdateSection(section.id, (s) => ({ ...s, hidden: false }))
              }
              className="font-medium cursor-pointer hover:underline"
              style={{ color: "var(--accent)" }}
            >
              Show
            </button>
          </div>
        )}

        {section.items.length === 0 ? (
          <div className="px-5 py-12 text-center space-y-3">
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              No items in {section.title} yet.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onAddNew}
                className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Entry</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const rect = fromBioBtnRef.current?.getBoundingClientRect();
                  onOpenSlotPicker(
                    getSlotTargetForSection(section),
                    section.id,
                    rect ?? null,
                  );
                }}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Pull from Bio
              </button>
            </div>
          </div>
        ) : (
          <div
            className="divide-y"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {section.items.map((item, idx) => {
              const { title, subtitle } = getItemSummaryLine(section.kind, item);
              const isHidden = "hidden" in item && Boolean(item.hidden);
              const hasBioSource =
                "bioSourceId" in item && Boolean(item.bioSourceId);
              const isLinked =
                "linkWithBio" in item && Boolean(item.linkWithBio);
              const dropIndicator =
                dnd.dropTarget?.kind === "row" &&
                dnd.dropTarget.targetId === item.id
                  ? dnd.dropTarget.position
                  : null;

              return (
                <div
                  key={item.id}
                  ref={(el) => dnd.registerRowRef(item.id, el)}
                  onClick={() => onSelectItem(item.id)}
                  className="group relative flex items-center gap-2 px-3 py-3 cursor-pointer hover:bg-[var(--bg-surface-hover)]/70 transition-colors"
                  style={{ opacity: isHidden ? 0.55 : 1 }}
                >
                  {dropIndicator === "before" && (
                    <span
                      className="absolute left-3 right-3 top-0 h-[2px] rounded-full"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}
                  {dropIndicator === "after" && (
                    <span
                      className="absolute left-3 right-3 bottom-0 h-[2px] rounded-full"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}

                  {section.items.length > 1 && (
                    <button
                      type="button"
                      onPointerDown={(e) => dnd.startDrag({ id: item.id, label: title }, e)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label="Drag to reorder"
                      className="p-0.5 rounded cursor-grab active:cursor-grabbing opacity-40 group-hover:opacity-90 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="text-xs font-medium truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {title}
                      </span>
                      {hasBioSource && isLinked && (
                        <Link2
                          className="w-3 h-3 shrink-0"
                          style={{ color: "var(--accent)" }}
                          aria-label="Linked to Bio"
                        />
                      )}
                      {isHidden && (
                        <span
                          className="text-[10px] shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Hidden
                        </span>
                      )}
                    </div>
                    <div
                      className="text-[11px] truncate mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {subtitle}
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <OverflowMenu ariaLabel="Item actions">
                      {(close) => (
                        <>
                          <MenuRow
                            icon={<ChevronRight className="w-3.5 h-3.5" />}
                            label="Edit item"
                            onClick={() => {
                              onSelectItem(item.id);
                              close();
                            }}
                          />
                          <MenuRow
                            icon={
                              isHidden ? (
                                <Eye className="w-3.5 h-3.5" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5" />
                              )
                            }
                            label={isHidden ? "Show on resume" : "Hide on resume"}
                            onClick={() => {
                              onToggleItemHidden(section.id, item.id);
                              close();
                            }}
                          />
                          <MenuRow
                            icon={<Copy className="w-3.5 h-3.5" />}
                            label="Duplicate"
                            onClick={() => {
                              onDuplicateItem(section.id, item.id);
                              close();
                            }}
                          />
                          {hasBioSource ? (
                            <MenuRow
                              icon={
                                isLinked ? (
                                  <Unlink2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Link2 className="w-3.5 h-3.5" />
                                )
                              }
                              label={isLinked ? "Unlink from Bio" : "Relink with Bio"}
                              onClick={() => {
                                onToggleItemBioLink(section.id, item.id);
                                close();
                              }}
                            />
                          ) : (
                            <MenuRow
                              icon={<Sparkles className="w-3.5 h-3.5" />}
                              label="Save to Bio"
                              onClick={() => {
                                onSaveItemToBio(section.id, item.id);
                                close();
                              }}
                            />
                          )}
                          <MenuRow
                            icon={<ArrowUp className="w-3.5 h-3.5" />}
                            label="Move up"
                            disabled={idx === 0}
                            onClick={() => {
                              moveItem(idx, -1);
                              close();
                            }}
                          />
                          <MenuRow
                            icon={<ArrowDown className="w-3.5 h-3.5" />}
                            label="Move down"
                            disabled={idx === section.items.length - 1}
                            onClick={() => {
                              moveItem(idx, 1);
                              close();
                            }}
                          />
                          <MenuRow
                            icon={<Trash2 className="w-3.5 h-3.5" />}
                            label="Delete"
                            danger
                            onClick={() => {
                              onDeleteItem(section.id, item.id);
                              close();
                            }}
                          />
                        </>
                      )}
                    </OverflowMenu>
                    <ChevronRight
                      className="w-3.5 h-3.5 opacity-30 group-hover:opacity-80 transition-opacity"
                      style={{ color: "var(--text-muted)" }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {dnd.dragGhost}
    </div>
  );
};

/**
 * Unified Resume V2 Content Editor:
 * - Slim vertical section rail (Header + sections + Add)
 * - Single focused section editor with borderless rows & inline drill-in editing
 */
export const ResumeV2ContentEditor: React.FC<ResumeV2ContentEditorProps> = ({
  resume,
  focusedSectionId,
  onFocusSectionChange,
  onPatchHeader,
  onUpdateSection,
  onDeleteSection,
  onReorderItems,
  onSaveItem,
  onAddBlankItem,
  onToggleItemHidden,
  onDuplicateItem,
  onDeleteItem,
  onToggleItemBioLink,
  onSaveItemToBio,
  onOpenSlotPicker,
  onOpenBioSkillsDrawer,
  onOpenAddSection,
  onToast,
}) => {
  const [activeKey, setActiveKey] = useState<string>(
    () => focusedSectionId ?? "header",
  );
  const [drilledItemId, setDrilledItemId] = useState<string | null>(null);
  const addBtnRef = useRef<HTMLButtonElement>(null);

  // Sync when user clicks a section on the live resume paper or adds a section
  useEffect(() => {
    if (
      focusedSectionId &&
      resume.sections.some((s) => s.id === focusedSectionId)
    ) {
      setActiveKey((prev) => {
        if (prev !== focusedSectionId) setDrilledItemId(null);
        return focusedSectionId;
      });
    }
  }, [focusedSectionId, resume.sections]);

  // Fallback to header if the active section was deleted
  const activeSection = useMemo(() => {
    if (activeKey === "header") return null;
    return resume.sections.find((s) => s.id === activeKey) ?? null;
  }, [activeKey, resume.sections]);

  useEffect(() => {
    if (activeKey !== "header" && !activeSection) {
      setActiveKey("header");
      setDrilledItemId(null);
    }
  }, [activeKey, activeSection]);

  const drilledItem = useMemo(() => {
    if (!activeSection || !drilledItemId) return null;
    return activeSection.items.find((it) => it.id === drilledItemId) ?? null;
  }, [activeSection, drilledItemId]);

  const selectRailKey = useCallback(
    (key: string) => {
      setActiveKey(key);
      setDrilledItemId(null);
      onFocusSectionChange?.(key === "header" ? null : key);
    },
    [onFocusSectionChange],
  );

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      {/* Slim Vertical Section Rail */}
      <nav
        aria-label="Resume sections"
        className="w-[70px] shrink-0 border-r flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex-1 min-h-0 overflow-y-auto py-1.5 space-y-0.5">
          {/* Header Rail Item */}
          <button
            type="button"
            onClick={() => selectRailKey("header")}
            title="Header & Contact"
            className="relative w-full py-2 px-1 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor:
                activeKey === "header" ? "var(--bg-canvas)" : "transparent",
              color:
                activeKey === "header"
                  ? "var(--accent)"
                  : "var(--text-muted)",
            }}
          >
            {activeKey === "header" && (
              <span
                className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full"
                style={{ backgroundColor: "var(--accent)" }}
              />
            )}
            <User className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-medium leading-none truncate max-w-full">
              Header
            </span>
          </button>

          <div
            className="mx-3 my-1 h-px"
            style={{ backgroundColor: "var(--border-subtle)" }}
          />

          {resume.sections.map((sec) => {
            const Icon = getSectionIcon(sec.kind);
            const active = activeKey === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => selectRailKey(sec.id)}
                title={sec.title}
                className="relative w-full py-2 px-1 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: active ? "var(--bg-canvas)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-muted)",
                  opacity: sec.hidden ? 0.5 : 1,
                }}
              >
                {active && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[10px] font-medium leading-none truncate max-w-full">
                  {shortRailLabel(sec.title, sec.kind)}
                </span>
              </button>
            );
          })}
        </div>

        {/* + Add Section */}
        <div
          className="shrink-0 p-1.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            ref={addBtnRef}
            type="button"
            onClick={() => {
              const rect = addBtnRef.current?.getBoundingClientRect();
              onOpenAddSection(rect ?? null);
            }}
            title="Add section"
            className="w-full py-2 px-1 rounded-md flex flex-col items-center justify-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
            style={{ color: "var(--text-secondary)" }}
          >
            <Plus className="w-4 h-4" />
            <span className="text-[10px] font-medium leading-none">Add</span>
          </button>
        </div>
      </nav>

      {/* Single Focused Section Editor */}
      <div
        className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        {!activeSection ? (
          <InlineHeaderEditor
            resume={resume}
            onPatchHeader={onPatchHeader}
            onOpenSlotPicker={onOpenSlotPicker}
            onToast={onToast}
          />
        ) : activeSection.kind === "skills" ? (
          <InlineSkillsEditor
            section={activeSection}
            onUpdateSection={onUpdateSection}
            onDeleteSection={onDeleteSection}
            onOpenBioSkillsDrawer={onOpenBioSkillsDrawer}
          />
        ) : drilledItem ? (
          <InlineItemDrillInEditor
            section={activeSection}
            item={drilledItem}
            onBack={() => setDrilledItemId(null)}
            onSaveItem={onSaveItem}
            onToggleHidden={() =>
              onToggleItemHidden(activeSection.id, drilledItem.id)
            }
            onToggleBioLink={() =>
              onToggleItemBioLink(activeSection.id, drilledItem.id)
            }
            onSaveToBio={() => onSaveItemToBio(activeSection.id, drilledItem.id)}
            onDelete={() => {
              onDeleteItem(activeSection.id, drilledItem.id);
              setDrilledItemId(null);
            }}
          />
        ) : (
          <InlineSectionListEditor
            section={activeSection}
            onUpdateSection={onUpdateSection}
            onDeleteSection={onDeleteSection}
            onReorderItems={onReorderItems}
            onSelectItem={(itemId) => setDrilledItemId(itemId)}
            onAddNew={() => {
              const newId = onAddBlankItem(activeSection);
              setDrilledItemId(newId);
            }}
            onOpenSlotPicker={onOpenSlotPicker}
            onToggleItemHidden={onToggleItemHidden}
            onDuplicateItem={onDuplicateItem}
            onDeleteItem={onDeleteItem}
            onToggleItemBioLink={onToggleItemBioLink}
            onSaveItemToBio={onSaveItemToBio}
          />
        )}
      </div>
    </div>
  );
};
