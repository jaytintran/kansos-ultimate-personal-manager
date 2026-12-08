import React, { useMemo, useRef, useState } from "react";
import {
  Briefcase,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileText,
  FolderGit2,
  GraduationCap,
  GripVertical,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  User,
  Wrench,
  X,
} from "lucide-react";
import type {
  DossierResume,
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
import type { BioSlotAnchorRect, BioSlotTarget } from "../BioSlotPicker";
import { useDossierDnd } from "../useDossierDnd";
import { DossierDragFloatingPill, DossierInsertionLine } from "../DossierUi";
import { HeaderPhotoControl } from "../HeaderPhotoControl";

interface ResumeV2LeftSidebarProps {
  resume: DossierResume;
  focusedSectionId?: string | null;
  onPatchHeader: (patch: Partial<DossierResume["header"]>) => void;
  onToast?: (msg: string, tone?: "success" | "error" | "neutral") => void;
  onOpenSlotPicker: (
    target: BioSlotTarget,
    sectionId: string | null,
    anchor?: BioSlotAnchorRect,
  ) => void;
  onOpenAddSection: (anchor?: BioSlotAnchorRect) => void;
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
  onOpenItemModal: (sectionId: string, itemId: string) => void;
  onAddBlankItem: (section: ResumeSection) => void;
  onToggleItemHidden: (sectionId: string, itemId: string) => void;
  onDuplicateItem: (sectionId: string, itemId: string) => void;
  onDeleteItem: (sectionId: string, itemId: string) => void;
}

function getKindIcon(kind: ResumeSectionKind) {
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

function getItemSummary(
  kind: ResumeSectionKind,
  item: ResumeSectionItem,
): { title: string; subtitle: string } {
  if (kind === "summary") {
    const s = item as ResumeSummaryItem;
    return {
      title: s.titleTag || "Summary",
      subtitle: s.targetRole || s.text.slice(0, 60) || "Click to edit copy",
    };
  }
  if (kind === "experience" || kind === "education") {
    const e = item as ResumeExperienceItem;
    const dates = [e.startDate, e.current ? "Present" : e.endDate]
      .filter(Boolean)
      .join(" – ");
    return {
      title: e.title || e.organization || "Untitled Entry",
      subtitle: [e.organization, dates].filter(Boolean).join(" · "),
    };
  }
  if (kind === "projects") {
    const p = item as ResumeProjectItem;
    return {
      title: p.name || "Untitled Project",
      subtitle: [p.roleOrContext, p.timeframe].filter(Boolean).join(" · "),
    };
  }
  if (kind === "skills") {
    const sk = item as ResumeSkillItem;
    return {
      title: sk.name || "Skill",
      subtitle: sk.category || "General",
    };
  }
  const c = item as ResumeCustomItem;
  if (c.structure === "entries") {
    return {
      title: c.title || "Timeline Entry",
      subtitle: [c.subtitle, c.dates].filter(Boolean).join(" · "),
    };
  }
  if (c.structure === "tags") {
    return {
      title: c.groupName || "Tag Group",
      subtitle: (c.tagNames ?? []).join(", ") || "No tags yet",
    };
  }
  if (c.structure === "prose") {
    return {
      title: c.heading || "Freeform Note",
      subtitle: (c.body || "").slice(0, 60) || "Click to write",
    };
  }
  return {
    title: c.label || "Key-Value Item",
    subtitle: [c.value, c.detail].filter(Boolean).join(" · "),
  };
}

export const ResumeV2LeftSidebar: React.FC<ResumeV2LeftSidebarProps> = ({
  resume,
  focusedSectionId,
  onPatchHeader,
  onOpenSlotPicker,
  onOpenAddSection,
  onUpdateSection,
  onDeleteSection,
  onReorderItems,
  onOpenItemModal,
  onAddBlankItem,
  onToggleItemHidden,
  onDuplicateItem,
  onDeleteItem,
  onToast,
}) => {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [editingTitleSecId, setEditingTitleSecId] = useState<string | null>(
    null,
  );
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const toggleCollapsed = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const scrollToSection = (id: string) => {
    setCollapsedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    const el = sectionRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const dnd = useDossierDnd({
    onCommitDrop: (dragItem, target) => {
      if (target.type !== "item") return;
      if (dragItem.containerId !== target.containerId) return;
      onReorderItems(
        dragItem.containerId,
        dragItem.id,
        target.targetId,
        target.position,
      );
    },
  });

  useMemo(() => {
    for (const sec of resume.sections) {
      dnd.setContainerAxis(sec.id, "vertical");
      dnd.setContainerOrder(
        sec.id,
        sec.items.map((it) => it.id),
      );
    }
  }, [resume.sections, dnd]);

  const toRect = (el: HTMLElement): BioSlotAnchorRect => {
    const r = el.getBoundingClientRect();
    return {
      top: r.top,
      bottom: r.bottom,
      left: r.left,
      right: r.right,
      width: r.width,
      height: r.height,
    };
  };

  return (
    <aside
      className="w-full lg:w-[380px] shrink-0 border-r flex min-h-0 overflow-hidden"
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Far-left Icon Rail */}
      <nav
        className="w-11 shrink-0 border-r py-2 flex flex-col items-center gap-1 overflow-y-auto no-scrollbar"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
        aria-label="Resume sections quick jump"
      >
        <button
          type="button"
          onClick={() => scrollToSection("__basics__")}
          className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
          style={{
            color:
              focusedSectionId === "__basics__"
                ? "var(--accent)"
                : "var(--text-secondary)",
          }}
          title="Basics & Contact"
          aria-label="Jump to Basics"
        >
          <User className="w-4 h-4" />
        </button>

        <div
          className="w-5 h-px my-0.5"
          style={{ backgroundColor: "var(--border-subtle)" }}
        />

        {resume.sections.map((sec) => {
          const Icon = getKindIcon(sec.kind);
          const active = focusedSectionId === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
                opacity: sec.hidden ? 0.45 : 1,
              }}
              title={sec.title}
              aria-label={`Jump to ${sec.title}`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}

        <div className="mt-auto pt-2">
          <button
            type="button"
            onClick={(e) => onOpenAddSection(toRect(e.currentTarget))}
            className="w-8 h-8 rounded-lg border border-dashed flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{
              borderColor: "var(--border-strong)",
              color: "var(--accent)",
            }}
            title="Add Section"
            aria-label="Add Custom Section"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </nav>

      {/* Scrollable Section Forms */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-w-0 overflow-y-auto p-3 space-y-3"
      >
        {/* Basics / Header Panel */}
        <section
          ref={(el) => {
            sectionRefs.current["__basics__"] = el;
          }}
          className="rounded-xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="px-3 py-2.5 flex items-center justify-between gap-2 border-b"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => toggleCollapsed("__basics__")}
              className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer min-w-0"
            >
              {collapsedIds.has("__basics__") ? (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
              <User
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span>Basics</span>
            </button>

            <button
              type="button"
              onClick={(e) =>
                onOpenSlotPicker(
                  { kind: "header" },
                  null,
                  toRect(e.currentTarget),
                )
              }
              className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
            >
              <Sparkles className="w-3 h-3" />
              <span>Slot Bio</span>
            </button>
          </div>

          {!collapsedIds.has("__basics__") && (
            <div className="p-3 space-y-2.5">
              <HeaderPhotoControl
                mode="resume"
                compact
                photoUrl={resume.header.photoUrl}
                showPhoto={resume.header.showPhoto}
                photoShape={resume.header.photoShape}
                photoSize={resume.header.photoSize}
                photoPosition={resume.header.photoPosition}
                onChange={onPatchHeader}
                onToast={onToast}
              />

              <div className="space-y-1">
                <label
                  className="block text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Full Name
                </label>
                <input
                  type="text"
                  value={resume.header.fullName}
                  onChange={(e) => onPatchHeader({ fullName: e.target.value })}
                  placeholder="Alex Rivera"
                  className="w-full h-8 px-2.5 rounded-lg border text-xs font-medium focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>

              <div className="space-y-1">
                <label
                  className="block text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Headline
                </label>
                <input
                  type="text"
                  value={resume.header.headline}
                  onChange={(e) => onPatchHeader({ headline: e.target.value })}
                  placeholder="Staff Product Designer"
                  className="w-full h-8 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label
                    className="block text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Email
                  </label>
                  <input
                    type="email"
                    value={resume.header.email}
                    onChange={(e) => onPatchHeader({ email: e.target.value })}
                    placeholder="alex@example.com"
                    className="w-full h-8 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label
                    className="block text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Phone
                  </label>
                  <input
                    type="text"
                    value={resume.header.phone}
                    onChange={(e) => onPatchHeader({ phone: e.target.value })}
                    placeholder="+1 (555) 012-3456"
                    className="w-full h-8 px-2.5 rounded-lg border text-xs tabular-nums focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label
                    className="block text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Location
                  </label>
                  <input
                    type="text"
                    value={resume.header.location}
                    onChange={(e) =>
                      onPatchHeader({ location: e.target.value })
                    }
                    placeholder="San Francisco, CA"
                    className="w-full h-8 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label
                    className="block text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Website
                  </label>
                  <input
                    type="text"
                    value={resume.header.website}
                    onChange={(e) => onPatchHeader({ website: e.target.value })}
                    placeholder="https://alex.dev"
                    className="w-full h-8 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </div>
              </div>

              {/* Extra Links */}
              <div className="space-y-1.5 pt-1">
                <div
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Links ({resume.header.links.length})
                </div>
                {resume.header.links.map((lnk) => (
                  <div key={lnk.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={lnk.label}
                      onChange={(e) =>
                        onPatchHeader({
                          links: resume.header.links.map((x) =>
                            x.id === lnk.id
                              ? { ...x, label: e.target.value }
                              : x,
                          ),
                        })
                      }
                      placeholder="GitHub"
                      className="w-20 h-7 px-2 rounded-md border text-[11px] focus:outline-none"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                    <input
                      type="text"
                      value={lnk.url}
                      onChange={(e) =>
                        onPatchHeader({
                          links: resume.header.links.map((x) =>
                            x.id === lnk.id ? { ...x, url: e.target.value } : x,
                          ),
                        })
                      }
                      placeholder="https://github.com/..."
                      className="flex-1 min-w-0 h-7 px-2 rounded-md border text-[11px] focus:outline-none"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onPatchHeader({
                          links: resume.header.links.filter(
                            (x) => x.id !== lnk.id,
                          ),
                        })
                      }
                      className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Remove link"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newLinkLabel}
                    onChange={(e) => setNewLinkLabel(e.target.value)}
                    placeholder="Label"
                    className="w-20 h-7 px-2 rounded-md border text-[11px] focus:outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <input
                    type="text"
                    value={newLinkUrl}
                    onChange={(e) => setNewLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 min-w-0 h-7 px-2 rounded-md border text-[11px] focus:outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newLinkUrl.trim()) return;
                      onPatchHeader({
                        links: [
                          ...resume.header.links,
                          {
                            id: dossierUid("lnk"),
                            label: newLinkLabel.trim() || "Link",
                            url: newLinkUrl.trim(),
                          },
                        ],
                      });
                      setNewLinkLabel("");
                      setNewLinkUrl("");
                    }}
                    className="h-7 px-2 rounded-md border text-[11px] font-medium cursor-pointer shrink-0"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Dynamic Sections */}
        {resume.sections.map((sec) => {
          const Icon = getKindIcon(sec.kind);
          const isCollapsed = collapsedIds.has(sec.id);
          const isEditingTitle = editingTitleSecId === sec.id;
          const cols =
            sec.columns ??
            sec.customConfig?.columns ??
            sec.skillsConfig?.columns ??
            1;

          return (
            <section
              key={sec.id}
              ref={(el) => {
                sectionRefs.current[sec.id] = el;
              }}
              className="rounded-xl border overflow-hidden"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor:
                  focusedSectionId === sec.id
                    ? "var(--accent)"
                    : "var(--border-subtle)",
              }}
            >
              {/* Section Panel Header */}
              <div
                className="px-3 py-2 border-b flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => toggleCollapsed(sec.id)}
                    className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                    aria-label={isCollapsed ? "Expand section" : "Collapse section"}
                  >
                    {isCollapsed ? (
                      <ChevronRight className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <Icon
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  {isEditingTitle ? (
                    <input
                      type="text"
                      autoFocus
                      value={sec.title}
                      onChange={(e) =>
                        onUpdateSection(sec.id, (prev) => ({
                          ...prev,
                          title: e.target.value,
                        }))
                      }
                      onBlur={() => setEditingTitleSecId(null)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === "Escape") {
                          setEditingTitleSecId(null);
                        }
                      }}
                      className="flex-1 min-w-0 h-6 px-1.5 rounded border text-xs font-semibold bg-transparent focus:outline-none"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--accent)",
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingTitleSecId(sec.id)}
                      className="text-xs font-semibold truncate text-left hover:underline cursor-text min-w-0"
                      title="Click to rename section"
                    >
                      {sec.title}
                    </button>
                  )}
                  <span
                    className="text-[11px] tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    ({sec.items.length})
                  </span>
                </div>

                {/* Visibility + Column Count + Delete */}
                <div className="flex items-center gap-1 shrink-0">
                  <select
                    value={cols}
                    onChange={(e) => {
                      const nextCols = Number(e.target.value) as 1 | 2 | 3 | 4;
                      onUpdateSection(sec.id, (prev) => ({
                        ...prev,
                        columns: nextCols,
                        customConfig: prev.customConfig
                          ? { ...prev.customConfig, columns: nextCols }
                          : undefined,
                        skillsConfig: prev.skillsConfig
                          ? { ...prev.skillsConfig, columns: nextCols }
                          : undefined,
                      }));
                    }}
                    className="h-6 px-1 rounded border text-[10px] font-medium tabular-nums cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                    title="Item grid columns (1 to 4)"
                    aria-label="Columns"
                  >
                    <option value={1}>1 col</option>
                    <option value={2}>2 col</option>
                    <option value={3}>3 col</option>
                    <option value={4}>4 col</option>
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSection(sec.id, (prev) => ({
                        ...prev,
                        hidden: !prev.hidden,
                      }))
                    }
                    className="h-6 w-6 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      color: sec.hidden
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                    title={sec.hidden ? "Show section" : "Hide section"}
                    aria-label={sec.hidden ? "Show section" : "Hide section"}
                  >
                    {sec.hidden ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteSection(sec.id)}
                    className="h-6 w-6 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ color: "var(--text-muted)" }}
                    title="Delete section"
                    aria-label="Delete section"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {!isCollapsed && (
                <div className="p-2.5 space-y-2">
                  {/* Action Strip */}
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={(e) =>
                        onOpenSlotPicker(
                          {
                            kind: sec.kind,
                            bioCustomSectionId: sec.bioCustomSectionId,
                          },
                          sec.id,
                          toRect(e.currentTarget),
                        )
                      }
                      className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--accent)",
                      }}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Slot from Bio</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onAddBlankItem(sec)}
                      className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{sec.kind === "skills" ? "Add Skill" : "Add Item"}</span>
                    </button>
                  </div>

                  {/* Draggable Item Cards (or grouped category cards for Skills) */}
                  <div
                    ref={(el) => dnd.registerContainerRef(sec.id, el)}
                    className="space-y-1.5"
                  >
                    {sec.items.length === 0 ? (
                      <div
                        className="py-4 px-3 rounded-lg border border-dashed text-center text-[11px]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        {sec.kind === "skills"
                          ? "No skills yet — slot role tracks or categories from Bio, or add a skill."
                          : "No entries yet — slot from Bio or add a blank item."}
                      </div>
                    ) : sec.kind === "skills" ? (
                      (() => {
                        const skillItems = sec.items as ResumeSkillItem[];
                        const bucketMap = new Map<string, ResumeSkillItem[]>();
                        const canonByLower = new Map<string, string>();
                        const registerCat = (raw: string) => {
                          const clean = raw.trim() || "General";
                          const lower = clean.toLowerCase();
                          if (!canonByLower.has(lower)) {
                            canonByLower.set(lower, clean);
                            bucketMap.set(clean, []);
                          }
                          return canonByLower.get(lower)!;
                        };
                        for (const orderedName of sec.skillsConfig?.categoryOrder ?? []) {
                          registerCat(orderedName);
                        }
                        for (const sk of skillItems) {
                          const cat = registerCat(sk.category || "General");
                          bucketMap.get(cat)!.push(sk);
                        }
                        const hiddenCatSet = new Set(
                          (sec.skillsConfig?.hiddenCategories ?? []).map((c) =>
                            c.trim().toLowerCase(),
                          ),
                        );

                        return Array.from(bucketMap.entries())
                          .filter(([, list]) => list.length > 0)
                          .map(([catName, list]) => {
                            const isCatHidden = hiddenCatSet.has(
                              catName.toLowerCase(),
                            );
                            const visibleCount = list.filter(
                              (sk) => !sk.hidden,
                            ).length;
                            return (
                              <div
                                key={catName}
                                className="rounded-lg border p-2 space-y-1.5"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  borderColor: "var(--border-subtle)",
                                  opacity: isCatHidden ? 0.55 : 1,
                                }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-[11px] font-semibold truncate">
                                      {catName}
                                    </span>
                                    <span
                                      className="text-[10px] tabular-nums shrink-0"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {visibleCount}/{list.length}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const lower = catName.toLowerCase();
                                        const current =
                                          sec.skillsConfig?.hiddenCategories ??
                                          [];
                                        const nextHidden = isCatHidden
                                          ? current.filter(
                                              (c) =>
                                                c.trim().toLowerCase() !==
                                                lower,
                                            )
                                          : [...current, catName];
                                        onUpdateSection(sec.id, (prev) => ({
                                          ...prev,
                                          skillsConfig: {
                                            ...(prev.skillsConfig ?? {}),
                                            hiddenCategories: nextHidden,
                                          },
                                        }));
                                      }}
                                      className="h-5 w-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                                      style={{
                                        color: isCatHidden
                                          ? "var(--accent)"
                                          : "var(--text-muted)",
                                      }}
                                      title={
                                        isCatHidden
                                          ? `Show "${catName}" category`
                                          : `Hide "${catName}" category`
                                      }
                                    >
                                      {isCatHidden ? (
                                        <EyeOff className="w-3 h-3" />
                                      ) : (
                                        <Eye className="w-3 h-3" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const lower = catName.toLowerCase();
                                        onUpdateSection(sec.id, (prev) => ({
                                          ...prev,
                                          skillsConfig: prev.skillsConfig
                                            ? {
                                                ...prev.skillsConfig,
                                                categoryOrder: (
                                                  prev.skillsConfig
                                                    .categoryOrder ?? []
                                                ).filter(
                                                  (c) =>
                                                    c.trim().toLowerCase() !==
                                                    lower,
                                                ),
                                                hiddenCategories: (
                                                  prev.skillsConfig
                                                    .hiddenCategories ?? []
                                                ).filter(
                                                  (c) =>
                                                    c.trim().toLowerCase() !==
                                                    lower,
                                                ),
                                              }
                                            : undefined,
                                          items: prev.items.filter((raw) => {
                                            const sk = raw as ResumeSkillItem;
                                            const c =
                                              (sk.category || "General").trim() ||
                                              "General";
                                            return c.toLowerCase() !== lower;
                                          }),
                                        }));
                                      }}
                                      className="h-5 w-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                                      style={{ color: "var(--text-muted)" }}
                                      title={`Remove "${catName}" category`}
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>

                                <div className="flex flex-wrap gap-1">
                                  {list.map((sk) => (
                                    <div
                                      key={sk.id}
                                      className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded border text-[11px]"
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                        opacity: sk.hidden ? 0.45 : 1,
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenItemModal(sec.id, sk.id)
                                        }
                                        className={`cursor-pointer font-medium text-left hover:underline ${sk.hidden ? "line-through" : ""}`}
                                        title="Click to edit skill"
                                      >
                                        {sk.name || "Skill"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onToggleItemHidden(sec.id, sk.id)
                                        }
                                        className="p-0.5 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                                        style={{
                                          color: sk.hidden
                                            ? "var(--accent)"
                                            : "var(--text-muted)",
                                        }}
                                        title={
                                          sk.hidden
                                            ? "Show skill"
                                            : "Hide skill"
                                        }
                                      >
                                        {sk.hidden ? (
                                          <EyeOff className="w-2.5 h-2.5" />
                                        ) : (
                                          <Eye className="w-2.5 h-2.5" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onDeleteItem(sec.id, sk.id)
                                        }
                                        className="p-0.5 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                                        style={{ color: "var(--text-muted)" }}
                                        aria-label={`Remove ${sk.name}`}
                                      >
                                        <X className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          });
                      })()
                    ) : (
                      sec.items.map((item) => {
                        const summary = getItemSummary(sec.kind, item);
                        const itemHidden = Boolean(
                          "hidden" in item && item.hidden,
                        );
                        const isDragging = dnd.activeDrag?.item.id === item.id;
                        const insertionPos =
                          dnd.dropTarget?.type === "item" &&
                          dnd.dropTarget.containerId === sec.id &&
                          dnd.dropTarget.targetId === item.id
                            ? dnd.dropTarget.position
                            : null;

                        return (
                          <div
                            key={item.id}
                            ref={(el) => dnd.registerItemRef(sec.id, item.id, el)}
                            onClick={() => onOpenItemModal(sec.id, item.id)}
                            className="relative rounded-lg border p-2 flex items-center gap-2 cursor-pointer transition-colors hover:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                              opacity: isDragging
                                ? 0.35
                                : itemHidden
                                  ? 0.55
                                  : 1,
                            }}
                          >
                            <DossierInsertionLine position={insertionPos} />

                            <button
                              type="button"
                              onClick={(e) => e.stopPropagation()}
                              {...dnd.getGripProps({
                                id: item.id,
                                containerId: sec.id,
                                kind: "item",
                                label: summary.title,
                              })}
                              className="p-1 rounded cursor-grab active:cursor-grabbing shrink-0"
                              style={{ color: "var(--text-muted)" }}
                              title="Drag to reorder"
                              aria-label="Drag to reorder"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold truncate">
                                {summary.title}
                              </div>
                              {summary.subtitle && (
                                <div
                                  className="text-[11px] truncate"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {summary.subtitle}
                                </div>
                              )}
                            </div>

                            <div
                              className="flex items-center gap-0.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  onToggleItemHidden(sec.id, item.id)
                                }
                                className="h-6 w-6 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                                style={{
                                  color: itemHidden
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                                }}
                                title={itemHidden ? "Show item" : "Hide item"}
                              >
                                {itemHidden ? (
                                  <EyeOff className="w-3 h-3" />
                                ) : (
                                  <Eye className="w-3 h-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDuplicateItem(sec.id, item.id)}
                                className="h-6 w-6 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                                style={{ color: "var(--text-muted)" }}
                                title="Duplicate item"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteItem(sec.id, item.id)}
                                className="h-6 w-6 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                                style={{ color: "var(--text-muted)" }}
                                title="Delete item"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </section>
          );
        })}

        <button
          type="button"
          onClick={(e) => onOpenAddSection(toRect(e.currentTarget))}
          className="w-full h-9 rounded-xl border border-dashed text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
          style={{
            borderColor: "var(--border-strong)",
            color: "var(--accent)",
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Section</span>
        </button>
      </div>

      <DossierDragFloatingPill activeDrag={dnd.activeDrag} />
    </aside>
  );
};
