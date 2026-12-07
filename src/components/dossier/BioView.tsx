import React, { useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  GripVertical,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  BioCustomEntryItem,
  BioCustomKvItem,
  BioCustomProseItem,
  BioCustomSection,
  BioCustomStructure,
  BioCustomTagItem,
  BioHeaderProfile,
  BioProjectItem,
  BioSkillGroup,
  BioSummaryItem,
  BioTimelineEntry,
  BioTimelineEntryKind,
  DossierBio,
  DossierResume,
} from "../../types/dossier";
import {
  cloneDossierSafe,
  dossierUid,
  getBioItemResumeUsage,
  propagateBioHeaderToResumes,
  propagateBioItemToResumes,
  sortTimelineEntriesChronologically,
} from "../../lib/dossierUtils";
import { bioToMarkdown, parseBioImportPayload, triggerDownloadText } from "../../lib/dossierExport";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

interface BioViewProps {
  bio: DossierBio;
  resumes: DossierResume[];
  onCommit: (nextBio: DossierBio, nextResumes?: DossierResume[]) => void;
  onOpenResume: (resumeId: string) => void;
  onToast: (text: string, tone?: "neutral" | "success" | "error") => void;
}

function moveArrayItem<T>(arr: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= arr.length || to >= arr.length || from === to) {
    return arr;
  }
  const next = [...arr];
  const [picked] = next.splice(from, 1);
  next.splice(to, 0, picked);
  return next;
}

const UsageBadgePopover: React.FC<{
  bioId: string;
  resumes: DossierResume[];
  onOpenResume: (id: string) => void;
}> = ({ bioId, resumes, onOpenResume }) => {
  const [open, setOpen] = useState(false);
  const usage = useMemo(() => getBioItemResumeUsage(bioId, resumes), [bioId, resumes]);
  if (usage.length === 0) return null;

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-xs font-medium hover:underline cursor-pointer tabular-nums whitespace-nowrap"
        style={{ color: "var(--accent)" }}
      >
        Used in {usage.length} {usage.length === 1 ? "resume" : "resumes"}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div
            className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-lg border p-2 shadow-lg space-y-1"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="px-2 py-1 text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
              Resumes using this item
            </div>
            {usage.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenResume(u.id);
                }}
                className="w-full text-left px-2 py-1.5 rounded-md flex items-center justify-between gap-2 hover:opacity-85 cursor-pointer"
                style={{ backgroundColor: "var(--bg-canvas)" }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{u.title}</div>
                  {u.targetRole && (
                    <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                      {u.targetRole}
                    </div>
                  )}
                </div>
                <span className="text-[11px] shrink-0" style={{ color: u.linked ? "var(--accent)" : "var(--text-muted)" }}>
                  {u.linked ? "Linked" : "Local"}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const BioView: React.FC<BioViewProps> = ({
  bio,
  resumes,
  onCommit,
  onOpenResume,
  onToast,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [activeTimelineTab, setActiveTimelineTab] = useState<string>("all");
  const [newTrackTitle, setNewTrackTitle] = useState("");
  const [addingTrack, setAddingTrack] = useState(false);

  // Quick-add states
  const [qaHeaderLabel, setQaHeaderLabel] = useState("");
  const [qaHeaderName, setQaHeaderName] = useState("");
  const [qaHeaderHeadline, setQaHeaderHeadline] = useState("");

  const [qaSumTag, setQaSumTag] = useState("");
  const [qaSumRole, setQaSumRole] = useState("");
  const [qaSumText, setQaSumText] = useState("");

  const [qaTlKind, setQaTlKind] = useState<BioTimelineEntryKind>("experience");
  const [qaTlTitle, setQaTlTitle] = useState("");
  const [qaTlOrg, setQaTlOrg] = useState("");
  const [qaTlDates, setQaTlDates] = useState("");

  const [qaProjName, setQaProjName] = useState("");
  const [qaProjTime, setQaProjTime] = useState("");
  const [qaProjSummary, setQaProjSummary] = useState("");

  const [qaSkillCat, setQaSkillCat] = useState("");
  const [qaSkillTokens, setQaSkillTokens] = useState("");
  const [skillInputs, setSkillInputs] = useState<Record<string, string>>({});

  const [qaCustomTitle, setQaCustomTitle] = useState("");
  const [qaCustomStructure, setQaCustomStructure] = useState<BioCustomStructure>("entries");

  // Import/Export modal
  const [ioModalOpen, setIoModalOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");

  // Dragging index tracking per section
  const [dragItem, setDragItem] = useState<{ section: string; index: number } | null>(null);

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useBackHandler(ioModalOpen, BACK_PRIORITY.MODAL, () => setIoModalOpen(false));

  const scrollToSection = (id: string) => {
    const el = sectionRefs.current[id];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const q = searchQuery.trim().toLowerCase();

  const updateBioAndPropagate = (nextBio: DossierBio, changedBioId?: string) => {
    const nextResumes = changedBioId
      ? propagateBioItemToResumes(nextBio, changedBioId, resumes)
      : undefined;
    onCommit(nextBio, nextResumes);
  };

  // Filtered Views
  const visibleHeaders = useMemo(() => {
    return bio.headers.filter((h) => {
      if (pinnedOnly && !h.pinned) return false;
      if (!q) return true;
      return (
        h.label.toLowerCase().includes(q) ||
        h.fullName.toLowerCase().includes(q) ||
        h.headline.toLowerCase().includes(q) ||
        h.email.toLowerCase().includes(q)
      );
    });
  }, [bio.headers, pinnedOnly, q]);

  const visibleSummaries = useMemo(() => {
    return bio.summaries.filter((s) => {
      if (pinnedOnly && !s.pinned) return false;
      if (!q) return true;
      return (
        s.titleTag.toLowerCase().includes(q) ||
        s.targetRole.toLowerCase().includes(q) ||
        s.text.toLowerCase().includes(q)
      );
    });
  }, [bio.summaries, pinnedOnly, q]);

  const visibleTimeline = useMemo(() => {
    const filtered = bio.timelineEntries.filter((e) => {
      if (activeTimelineTab !== "all" && e.trackId !== activeTimelineTab) return false;
      if (pinnedOnly && !e.pinned) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.organization.toLowerCase().includes(q) ||
        e.bullets.some((b) => b.text.toLowerCase().includes(q))
      );
    });
    return activeTimelineTab === "all"
      ? sortTimelineEntriesChronologically(filtered)
      : filtered;
  }, [bio.timelineEntries, activeTimelineTab, pinnedOnly, q]);

  const visibleProjects = useMemo(() => {
    return bio.projects.filter((p) => {
      if (pinnedOnly && !p.pinned) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.techStack.some((t) => t.toLowerCase().includes(q)) ||
        p.bullets.some((b) => b.text.toLowerCase().includes(q))
      );
    });
  }, [bio.projects, pinnedOnly, q]);

  const visibleSkillGroups = useMemo(() => {
    return bio.skillGroups.filter((g) => {
      if (pinnedOnly && !g.pinned) return false;
      if (!q) return true;
      return (
        g.category.toLowerCase().includes(q) ||
        g.skills.some((s) => s.name.toLowerCase().includes(q))
      );
    });
  }, [bio.skillGroups, pinnedOnly, q]);

  const jumpLinks = [
    { id: "headers", label: "Headers", count: bio.headers.length },
    { id: "summaries", label: "Summaries", count: bio.summaries.length },
    { id: "timeline", label: "Timeline", count: bio.timelineEntries.length },
    { id: "projects", label: "Projects", count: bio.projects.length },
    { id: "skills", label: "Skills", count: bio.skillGroups.length },
    ...bio.customSections.map((cs) => ({
      id: `custom-${cs.id}`,
      label: cs.title,
      count:
        cs.structure === "entries"
          ? cs.entries.length
          : cs.structure === "tags"
            ? cs.tags.length
            : cs.structure === "prose"
              ? cs.prose.length
              : cs.kv.length,
    })),
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* Sticky Jump Rail (Left Sidebar on Desktop, Horizontal Strip on Mobile) */}
      <aside
        className="shrink-0 lg:w-56 border-b lg:border-b-0 lg:border-r flex lg:flex-col overflow-x-auto lg:overflow-y-auto"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="p-2 lg:p-3 flex lg:flex-col gap-1 lg:gap-0.5 min-w-max lg:min-w-0">
          {jumpLinks.map((lnk) => (
            <button
              key={lnk.id}
              type="button"
              onClick={() => scrollToSection(lnk.id)}
              className="px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
            >
              <span className="truncate">{lnk.label}</span>
              <span className="tabular-nums text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lnk.count}
              </span>
            </button>
          ))}
        </div>

        <div
          className="hidden lg:flex flex-col gap-2 p-3 mt-auto border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={() => setIoModalOpen(true)}
            className="min-h-[36px] px-3 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>Import / Export Bio</span>
          </button>
        </div>
      </aside>

      {/* Main Scrollable Dossier Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 lg:px-8 lg:py-6">
        <div className="max-w-4xl mx-auto space-y-10 pb-16">
          {/* Search & Quick Filter Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="flex-1 min-w-[200px] flex items-center gap-2 px-3 py-2 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search className="w-4 h-4 shrink-0" style={{ color: "var(--text-muted)" }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter across all bio headers, roles, projects, and skills..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setPinnedOnly((v) => !v)}
              className="min-h-[38px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: pinnedOnly ? "var(--accent)" : "var(--bg-surface)",
                borderColor: pinnedOnly ? "var(--accent)" : "var(--border-subtle)",
                color: pinnedOnly ? "var(--accent-fg)" : "var(--text-secondary)",
              }}
            >
              <Star className={`w-3.5 h-3.5 ${pinnedOnly ? "fill-current" : ""}`} />
              <span>Starred Only</span>
            </button>

            <button
              type="button"
              onClick={() => setIoModalOpen(true)}
              className="lg:hidden min-h-[38px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>Import / Export</span>
            </button>
          </div>

          {/* ================================================================
              1. PERSONAL HEADERS
              ================================================================ */}
          <section
            ref={(el) => {
              sectionRefs.current["headers"] = el;
            }}
            className="space-y-4"
          >
            <div className="flex items-baseline justify-between gap-2 border-b pb-2" style={{ borderColor: "var(--border-subtle)" }}>
              <div>
                <h2 className="text-base font-semibold tracking-tight">Personal Headers</h2>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Multiple contact header profiles ready to slot into any resume
                </p>
              </div>
              <span className="text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                {visibleHeaders.length}
              </span>
            </div>

            {/* Inline Quick-Add Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!qaHeaderName.trim() && !qaHeaderLabel.trim()) return;
                const now = new Date().toISOString();
                const created: BioHeaderProfile = {
                  id: dossierUid("hdr"),
                  label: qaHeaderLabel.trim() || "New Header",
                  fullName: qaHeaderName.trim() || "Full Name",
                  headline: qaHeaderHeadline.trim(),
                  email: "",
                  phone: "",
                  location: "",
                  website: "",
                  links: [],
                  updatedAt: now,
                };
                updateBioAndPropagate({ ...bio, headers: [created, ...bio.headers] });
                setQaHeaderLabel("");
                setQaHeaderName("");
                setQaHeaderHeadline("");
                onToast("Added personal header to Bio", "success");
              }}
              className="p-2.5 rounded-lg border flex flex-wrap items-center gap-2"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <input
                type="text"
                value={qaHeaderLabel}
                onChange={(e) => setQaHeaderLabel(e.target.value)}
                placeholder="Profile label (e.g. Tech Lead)"
                className="w-40 px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <input
                type="text"
                value={qaHeaderName}
                onChange={(e) => setQaHeaderName(e.target.value)}
                placeholder="Full name"
                className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <input
                type="text"
                value={qaHeaderHeadline}
                onChange={(e) => setQaHeaderHeadline(e.target.value)}
                placeholder="Headline (optional)"
                className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <button
                type="submit"
                className="min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleHeaders.map((hdr, idx) => {
                const patchHeader = (patch: Partial<BioHeaderProfile>) => {
                  const updated: BioHeaderProfile = {
                    ...hdr,
                    ...patch,
                    updatedAt: new Date().toISOString(),
                  };
                  const nextBio: DossierBio = {
                    ...bio,
                    headers: bio.headers.map((x) => (x.id === hdr.id ? updated : x)),
                  };
                  onCommit(nextBio, propagateBioHeaderToResumes(updated, resumes));
                };

                return (
                  <div
                    key={hdr.id}
                    draggable
                    onDragStart={() => setDragItem({ section: "headers", index: idx })}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!dragItem || dragItem.section !== "headers") return;
                      updateBioAndPropagate({
                        ...bio,
                        headers: moveArrayItem(bio.headers, dragItem.index, idx),
                      });
                      setDragItem(null);
                    }}
                    className="p-3.5 rounded-xl border space-y-2.5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <GripVertical className="w-3.5 h-3.5 shrink-0 cursor-grab" style={{ color: "var(--text-muted)" }} />
                        <input
                          type="text"
                          value={hdr.label}
                          onChange={(e) => patchHeader({ label: e.target.value })}
                          placeholder="Profile label"
                          className="text-xs font-semibold bg-transparent focus:outline-none min-w-0 flex-1"
                        />
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <UsageBadgePopover bioId={hdr.id} resumes={resumes} onOpenResume={onOpenResume} />
                        <button
                          type="button"
                          onClick={() => patchHeader({ pinned: !hdr.pinned })}
                          className="p-1.5 rounded hover:opacity-80 cursor-pointer"
                          style={{ color: hdr.pinned ? "var(--accent)" : "var(--text-muted)" }}
                          title={hdr.pinned ? "Unstar" : "Star for quick slotting"}
                        >
                          <Star className={`w-3.5 h-3.5 ${hdr.pinned ? "fill-current" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              headers: moveArrayItem(bio.headers, idx, idx - 1),
                            })
                          }
                          disabled={idx === 0}
                          className="p-1 rounded disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          title="Move up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              headers: moveArrayItem(bio.headers, idx, idx + 1),
                            })
                          }
                          disabled={idx === visibleHeaders.length - 1}
                          className="p-1 rounded disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          title="Move down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              headers: bio.headers.filter((x) => x.id !== hdr.id),
                            })
                          }
                          className="p-1.5 rounded hover:opacity-80 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          title="Delete header"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <input
                        type="text"
                        value={hdr.fullName}
                        onChange={(e) => patchHeader({ fullName: e.target.value })}
                        placeholder="Full name"
                        className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="text"
                        value={hdr.headline}
                        onChange={(e) => patchHeader({ headline: e.target.value })}
                        placeholder="Headline"
                        className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="email"
                        value={hdr.email}
                        onChange={(e) => patchHeader({ email: e.target.value })}
                        placeholder="Email"
                        className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="text"
                        value={hdr.phone}
                        onChange={(e) => patchHeader({ phone: e.target.value })}
                        placeholder="Phone"
                        className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="text"
                        value={hdr.location}
                        onChange={(e) => patchHeader({ location: e.target.value })}
                        placeholder="Location"
                        className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="text"
                        value={hdr.website}
                        onChange={(e) => patchHeader({ website: e.target.value })}
                        placeholder="Website"
                        className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                    </div>

                    {/* Links */}
                    <div className="space-y-1.5 pt-1">
                      {hdr.links.map((lnk) => (
                        <div key={lnk.id} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={lnk.label}
                            onChange={(e) =>
                              patchHeader({
                                links: hdr.links.map((x) =>
                                  x.id === lnk.id ? { ...x, label: e.target.value } : x,
                                ),
                              })
                            }
                            placeholder="Label"
                            className="w-24 px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <input
                            type="text"
                            value={lnk.url}
                            onChange={(e) =>
                              patchHeader({
                                links: hdr.links.map((x) =>
                                  x.id === lnk.id ? { ...x, url: e.target.value } : x,
                                ),
                              })
                            }
                            placeholder="https://..."
                            className="flex-1 px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchHeader({
                                links: hdr.links.filter((x) => x.id !== lnk.id),
                              })
                            }
                            className="p-1 cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          patchHeader({
                            links: [...hdr.links, { id: dossierUid("lnk"), label: "", url: "" }],
                          })
                        }
                        className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add link</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ================================================================
              2. SUMMARIES
              ================================================================ */}
          <section
            ref={(el) => {
              sectionRefs.current["summaries"] = el;
            }}
            className="space-y-4"
          >
            <div className="flex items-baseline justify-between gap-2 border-b pb-2" style={{ borderColor: "var(--border-subtle)" }}>
              <div>
                <h2 className="text-base font-semibold tracking-tight">Summaries</h2>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Role-tailored pitches with title tags and target roles
                </p>
              </div>
              <span className="text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                {visibleSummaries.length}
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!qaSumText.trim() && !qaSumTag.trim()) return;
                const created: BioSummaryItem = {
                  id: dossierUid("sum"),
                  titleTag: qaSumTag.trim() || "Summary",
                  targetRole: qaSumRole.trim(),
                  text: qaSumText.trim(),
                  updatedAt: new Date().toISOString(),
                };
                updateBioAndPropagate({ ...bio, summaries: [created, ...bio.summaries] });
                setQaSumTag("");
                setQaSumRole("");
                setQaSumText("");
                onToast("Added summary to Bio", "success");
              }}
              className="p-3 rounded-lg border space-y-2"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={qaSumTag}
                  onChange={(e) => setQaSumTag(e.target.value)}
                  placeholder="Title tag (e.g. Systems Focus)"
                  className="flex-1 min-w-[150px] px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <input
                  type="text"
                  value={qaSumRole}
                  onChange={(e) => setQaSumRole(e.target.value)}
                  placeholder="Target role (e.g. Staff Frontend)"
                  className="flex-1 min-w-[150px] px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </div>
              <div className="flex gap-2 items-end">
                <textarea
                  rows={2}
                  value={qaSumText}
                  onChange={(e) => setQaSumText(e.target.value)}
                  placeholder="Write a concise career summary..."
                  className="flex-1 px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none resize-y"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <button
                  type="submit"
                  className="min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </form>

            <div className="space-y-3">
              {visibleSummaries.map((sum, idx) => {
                const patchSum = (patch: Partial<BioSummaryItem>) => {
                  const nextBio: DossierBio = {
                    ...bio,
                    summaries: bio.summaries.map((x) =>
                      x.id === sum.id ? { ...x, ...patch, updatedAt: new Date().toISOString() } : x,
                    ),
                  };
                  updateBioAndPropagate(nextBio, sum.id);
                };
                return (
                  <div
                    key={sum.id}
                    draggable
                    onDragStart={() => setDragItem({ section: "summaries", index: idx })}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!dragItem || dragItem.section !== "summaries") return;
                      updateBioAndPropagate({
                        ...bio,
                        summaries: moveArrayItem(bio.summaries, dragItem.index, idx),
                      });
                      setDragItem(null);
                    }}
                    className="p-3.5 rounded-xl border space-y-2"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                        <GripVertical className="w-3.5 h-3.5 shrink-0 cursor-grab" style={{ color: "var(--text-muted)" }} />
                        <input
                          type="text"
                          value={sum.titleTag}
                          onChange={(e) => patchSum({ titleTag: e.target.value })}
                          placeholder="Title tag"
                          className="text-xs font-semibold bg-transparent focus:outline-none w-36"
                        />
                        <span style={{ color: "var(--text-muted)" }}>·</span>
                        <input
                          type="text"
                          value={sum.targetRole}
                          onChange={(e) => patchSum({ targetRole: e.target.value })}
                          placeholder="Target role"
                          className="text-xs bg-transparent focus:outline-none flex-1 min-w-[120px]"
                          style={{ color: "var(--text-secondary)" }}
                        />
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <UsageBadgePopover bioId={sum.id} resumes={resumes} onOpenResume={onOpenResume} />
                        <button
                          type="button"
                          onClick={() => patchSum({ pinned: !sum.pinned })}
                          className="p-1.5 rounded cursor-pointer"
                          style={{ color: sum.pinned ? "var(--accent)" : "var(--text-muted)" }}
                          title="Star"
                        >
                          <Star className={`w-3.5 h-3.5 ${sum.pinned ? "fill-current" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              summaries: moveArrayItem(bio.summaries, idx, idx - 1),
                            })
                          }
                          disabled={idx === 0}
                          className="p-1 rounded disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              summaries: moveArrayItem(bio.summaries, idx, idx + 1),
                            })
                          }
                          disabled={idx === visibleSummaries.length - 1}
                          className="p-1 rounded disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              summaries: bio.summaries.filter((x) => x.id !== sum.id),
                            })
                          }
                          className="p-1.5 rounded cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={sum.text}
                      onChange={(e) => patchSum({ text: e.target.value })}
                      className="w-full px-2.5 py-2 rounded border text-xs bg-transparent focus:outline-none leading-relaxed resize-y"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* ================================================================
              3. CHRONOLOGICAL TIMELINE (EXPERIENCE & EDUCATION)
              ================================================================ */}
          <section
            ref={(el) => {
              sectionRefs.current["timeline"] = el;
            }}
            className="space-y-4"
          >
            <div className="flex items-baseline justify-between gap-2 border-b pb-2" style={{ borderColor: "var(--border-subtle)" }}>
              <div>
                <h2 className="text-base font-semibold tracking-tight">Experience & Education Timeline</h2>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Organize separate career or study tracks and view them combined chronologically
                </p>
              </div>
              <span className="text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                {visibleTimeline.length}
              </span>
            </div>

            {/* Horizontal Tabs Strip for Multi Separate Timelines */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveTimelineTab("all")}
                className="min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border"
                style={{
                  backgroundColor: activeTimelineTab === "all" ? "var(--accent)" : "var(--bg-surface)",
                  borderColor: activeTimelineTab === "all" ? "var(--accent)" : "var(--border-subtle)",
                  color: activeTimelineTab === "all" ? "var(--accent-fg)" : "var(--text-secondary)",
                }}
              >
                All
              </button>
              {bio.timelineTracks.map((tr) => (
                <div key={tr.id} className="inline-flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTimelineTab(tr.id)}
                    className="min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border inline-flex items-center gap-1.5"
                    style={{
                      backgroundColor: activeTimelineTab === tr.id ? "var(--accent)" : "var(--bg-surface)",
                      borderColor: activeTimelineTab === tr.id ? "var(--accent)" : "var(--border-subtle)",
                      color: activeTimelineTab === tr.id ? "var(--accent-fg)" : "var(--text-secondary)",
                    }}
                  >
                    <span>{tr.label}</span>
                  </button>
                </div>
              ))}
              {addingTrack ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newTrackTitle.trim()) {
                      setAddingTrack(false);
                      return;
                    }
                    const newTrack = { id: dossierUid("trk"), label: newTrackTitle.trim() };
                    updateBioAndPropagate({
                      ...bio,
                      timelineTracks: [...bio.timelineTracks, newTrack],
                    });
                    setActiveTimelineTab(newTrack.id);
                    setNewTrackTitle("");
                    setAddingTrack(false);
                  }}
                  className="inline-flex items-center gap-1 shrink-0"
                >
                  <input
                    type="text"
                    value={newTrackTitle}
                    onChange={(e) => setNewTrackTitle(e.target.value)}
                    placeholder="Timeline name..."
                    autoFocus
                    className="w-32 px-2 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <button
                    type="submit"
                    className="min-h-[32px] px-2.5 rounded-lg text-xs font-medium cursor-pointer"
                    style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingTrack(false)}
                    className="p-1 cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingTrack(true)}
                  className="min-h-[34px] px-2.5 rounded-lg border border-dashed text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Timeline</span>
                </button>
              )}
            </div>

            {/* Quick Add Bar for Timeline Entry */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!qaTlTitle.trim() && !qaTlOrg.trim()) return;
                const [start = "", end = ""] = qaTlDates.split(/[-–]/).map((s) => s.trim());
                const trackId =
                  activeTimelineTab !== "all"
                    ? activeTimelineTab
                    : qaTlKind === "education"
                      ? bio.timelineTracks.find((t) => t.id === "track-education")?.id ??
                        bio.timelineTracks[0]?.id ??
                        "track-education"
                      : bio.timelineTracks[0]?.id ?? "track-tech";
                const created: BioTimelineEntry = {
                  id: dossierUid("tl"),
                  kind: qaTlKind,
                  trackId,
                  title: qaTlTitle.trim() || (qaTlKind === "education" ? "Degree" : "Role Title"),
                  organization: qaTlOrg.trim(),
                  location: "",
                  startDate: start,
                  endDate: end,
                  current: end.toLowerCase() === "present",
                  summary: "",
                  bullets: [],
                  tags: [],
                  updatedAt: new Date().toISOString(),
                };
                updateBioAndPropagate({
                  ...bio,
                  timelineEntries: [created, ...bio.timelineEntries],
                });
                setQaTlTitle("");
                setQaTlOrg("");
                setQaTlDates("");
                onToast("Added timeline entry to Bio", "success");
              }}
              className="p-2.5 rounded-lg border flex flex-wrap items-center gap-2"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <select
                value={qaTlKind}
                onChange={(e) => setQaTlKind(e.target.value as BioTimelineEntryKind)}
                className="px-2 py-1.5 rounded border text-xs bg-transparent focus:outline-none cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <option value="experience">Experience</option>
                <option value="education">Education</option>
              </select>
              <input
                type="text"
                value={qaTlTitle}
                onChange={(e) => setQaTlTitle(e.target.value)}
                placeholder={qaTlKind === "education" ? "Degree / Program" : "Role / Title"}
                className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <input
                type="text"
                value={qaTlOrg}
                onChange={(e) => setQaTlOrg(e.target.value)}
                placeholder={qaTlKind === "education" ? "Institution" : "Company / Org"}
                className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <input
                type="text"
                value={qaTlDates}
                onChange={(e) => setQaTlDates(e.target.value)}
                placeholder="2022-04 - Present"
                className="w-36 px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <button
                type="submit"
                className="min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>

            {/* Timeline Cards Spine */}
            <div className="relative pl-5 space-y-3">
              <div
                className="absolute left-1.5 top-2 bottom-2 w-px"
                style={{ backgroundColor: "var(--border-subtle)" }}
                aria-hidden="true"
              />
              {visibleTimeline.map((entry, idx) => {
                const patchEntry = (patch: Partial<BioTimelineEntry>) => {
                  const nextBio: DossierBio = {
                    ...bio,
                    timelineEntries: bio.timelineEntries.map((x) =>
                      x.id === entry.id
                        ? { ...x, ...patch, updatedAt: new Date().toISOString() }
                        : x,
                    ),
                  };
                  updateBioAndPropagate(nextBio, entry.id);
                };
                return (
                  <div
                    key={entry.id}
                    draggable
                    onDragStart={() => setDragItem({ section: "timeline", index: idx })}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!dragItem || dragItem.section !== "timeline") return;
                      updateBioAndPropagate({
                        ...bio,
                        timelineEntries: moveArrayItem(bio.timelineEntries, dragItem.index, idx),
                      });
                      setDragItem(null);
                    }}
                    className="relative p-3.5 rounded-xl border space-y-2.5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {/* Spine marker */}
                    <span
                      className="absolute -left-[18px] top-5 w-2 h-2 rounded-full border"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--text-secondary)",
                      }}
                      aria-hidden="true"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <GripVertical className="w-3.5 h-3.5 shrink-0 cursor-grab" style={{ color: "var(--text-muted)" }} />
                        <select
                          value={entry.kind}
                          onChange={(e) => patchEntry({ kind: e.target.value as BioTimelineEntryKind })}
                          className="text-xs font-medium bg-transparent focus:outline-none cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          <option value="experience">Experience</option>
                          <option value="education">Education</option>
                        </select>
                        <span style={{ color: "var(--text-muted)" }}>·</span>
                        <select
                          value={entry.trackId}
                          onChange={(e) => patchEntry({ trackId: e.target.value })}
                          className="text-xs bg-transparent focus:outline-none cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {bio.timelineTracks.map((tr) => (
                            <option key={tr.id} value={tr.id}>
                              {tr.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <UsageBadgePopover bioId={entry.id} resumes={resumes} onOpenResume={onOpenResume} />
                        <button
                          type="button"
                          onClick={() => patchEntry({ pinned: !entry.pinned })}
                          className="p-1.5 rounded cursor-pointer"
                          style={{ color: entry.pinned ? "var(--accent)" : "var(--text-muted)" }}
                        >
                          <Star className={`w-3.5 h-3.5 ${entry.pinned ? "fill-current" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              timelineEntries: moveArrayItem(bio.timelineEntries, idx, idx - 1),
                            })
                          }
                          disabled={idx === 0}
                          className="p-1 rounded disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              timelineEntries: moveArrayItem(bio.timelineEntries, idx, idx + 1),
                            })
                          }
                          disabled={idx === visibleTimeline.length - 1}
                          className="p-1 rounded disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              timelineEntries: bio.timelineEntries.filter((x) => x.id !== entry.id),
                            })
                          }
                          className="p-1.5 rounded cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                      <input
                        type="text"
                        value={entry.title}
                        onChange={(e) => patchEntry({ title: e.target.value })}
                        placeholder="Title / Degree"
                        className="px-2.5 py-1.5 rounded border font-medium bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="text"
                        value={entry.organization}
                        onChange={(e) => patchEntry({ organization: e.target.value })}
                        placeholder="Company / School"
                        className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="text"
                        value={entry.location}
                        onChange={(e) => patchEntry({ location: e.target.value })}
                        placeholder="Location"
                        className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={entry.startDate}
                          onChange={(e) => patchEntry({ startDate: e.target.value })}
                          placeholder="Start"
                          className="w-1/2 px-2 py-1.5 rounded border bg-transparent focus:outline-none tabular-nums"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                        <input
                          type="text"
                          value={entry.current ? "Present" : entry.endDate}
                          onChange={(e) =>
                            patchEntry({
                              endDate: e.target.value,
                              current: e.target.value.toLowerCase() === "present",
                            })
                          }
                          placeholder="End"
                          className="w-1/2 px-2 py-1.5 rounded border bg-transparent focus:outline-none tabular-nums"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                      </div>
                    </div>

                    {/* Optional Summary & Bullets */}
                    <input
                      type="text"
                      value={entry.summary ?? ""}
                      onChange={(e) => patchEntry({ summary: e.target.value })}
                      placeholder="Optional 1-line summary or coursework..."
                      className="w-full px-2.5 py-1 rounded border text-xs bg-transparent focus:outline-none"
                      style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                    />

                    <div className="space-y-1.5 pt-1">
                      {entry.bullets.map((bul, bIdx) => (
                        <div key={bul.id} className="flex items-start gap-1.5">
                          <span className="mt-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
                            •
                          </span>
                          <input
                            type="text"
                            value={bul.text}
                            onChange={(e) =>
                              patchEntry({
                                bullets: entry.bullets.map((b) =>
                                  b.id === bul.id ? { ...b, text: e.target.value } : b,
                                ),
                              })
                            }
                            placeholder="Achievement or responsibility bullet..."
                            className="flex-1 px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchEntry({
                                bullets: moveArrayItem(entry.bullets, bIdx, bIdx - 1),
                              })
                            }
                            disabled={bIdx === 0}
                            className="p-1 disabled:opacity-30 cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchEntry({
                                bullets: entry.bullets.filter((b) => b.id !== bul.id),
                              })
                            }
                            className="p-1 cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          patchEntry({
                            bullets: [...entry.bullets, { id: dossierUid("bb"), text: "" }],
                          })
                        }
                        className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add bullet</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ================================================================
              4. PROJECTS
              ================================================================ */}
          <section
            ref={(el) => {
              sectionRefs.current["projects"] = el;
            }}
            className="space-y-4"
          >
            <div className="flex items-baseline justify-between gap-2 border-b pb-2" style={{ borderColor: "var(--border-subtle)" }}>
              <div>
                <h2 className="text-base font-semibold tracking-tight">Projects</h2>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Links, tech stack tags, and impact bullets
                </p>
              </div>
              <span className="text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                {visibleProjects.length}
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!qaProjName.trim()) return;
                const created: BioProjectItem = {
                  id: dossierUid("prj"),
                  name: qaProjName.trim(),
                  roleOrContext: "",
                  timeframe: qaProjTime.trim(),
                  summary: qaProjSummary.trim(),
                  links: [],
                  techStack: [],
                  bullets: [],
                  updatedAt: new Date().toISOString(),
                };
                updateBioAndPropagate({ ...bio, projects: [created, ...bio.projects] });
                setQaProjName("");
                setQaProjTime("");
                setQaProjSummary("");
                onToast("Added project to Bio", "success");
              }}
              className="p-2.5 rounded-lg border flex flex-wrap items-center gap-2"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <input
                type="text"
                value={qaProjName}
                onChange={(e) => setQaProjName(e.target.value)}
                placeholder="Project name"
                className="w-44 px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <input
                type="text"
                value={qaProjTime}
                onChange={(e) => setQaProjTime(e.target.value)}
                placeholder="Year / Dates"
                className="w-28 px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <input
                type="text"
                value={qaProjSummary}
                onChange={(e) => setQaProjSummary(e.target.value)}
                placeholder="1-line summary..."
                className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <button
                type="submit"
                className="min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>

            <div className="space-y-3">
              {visibleProjects.map((proj, idx) => {
                const patchProj = (patch: Partial<BioProjectItem>) => {
                  const nextBio: DossierBio = {
                    ...bio,
                    projects: bio.projects.map((x) =>
                      x.id === proj.id ? { ...x, ...patch, updatedAt: new Date().toISOString() } : x,
                    ),
                  };
                  updateBioAndPropagate(nextBio, proj.id);
                };
                return (
                  <div
                    key={proj.id}
                    draggable
                    onDragStart={() => setDragItem({ section: "projects", index: idx })}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!dragItem || dragItem.section !== "projects") return;
                      updateBioAndPropagate({
                        ...bio,
                        projects: moveArrayItem(bio.projects, dragItem.index, idx),
                      });
                      setDragItem(null);
                    }}
                    className="p-3.5 rounded-xl border space-y-2.5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                        <GripVertical className="w-3.5 h-3.5 shrink-0 cursor-grab" style={{ color: "var(--text-muted)" }} />
                        <input
                          type="text"
                          value={proj.name}
                          onChange={(e) => patchProj({ name: e.target.value })}
                          placeholder="Project Name"
                          className="text-sm font-semibold bg-transparent focus:outline-none min-w-0 flex-1"
                        />
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <UsageBadgePopover bioId={proj.id} resumes={resumes} onOpenResume={onOpenResume} />
                        <button
                          type="button"
                          onClick={() => patchProj({ pinned: !proj.pinned })}
                          className="p-1.5 rounded cursor-pointer"
                          style={{ color: proj.pinned ? "var(--accent)" : "var(--text-muted)" }}
                        >
                          <Star className={`w-3.5 h-3.5 ${proj.pinned ? "fill-current" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              projects: moveArrayItem(bio.projects, idx, idx - 1),
                            })
                          }
                          disabled={idx === 0}
                          className="p-1 rounded disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              projects: moveArrayItem(bio.projects, idx, idx + 1),
                            })
                          }
                          disabled={idx === visibleProjects.length - 1}
                          className="p-1 rounded disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              projects: bio.projects.filter((x) => x.id !== proj.id),
                            })
                          }
                          className="p-1.5 rounded cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <input
                        type="text"
                        value={proj.roleOrContext}
                        onChange={(e) => patchProj({ roleOrContext: e.target.value })}
                        placeholder="Role or context"
                        className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="text"
                        value={proj.timeframe}
                        onChange={(e) => patchProj({ timeframe: e.target.value })}
                        placeholder="Timeframe"
                        className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                    </div>

                    <input
                      type="text"
                      value={proj.summary}
                      onChange={(e) => patchProj({ summary: e.target.value })}
                      placeholder="Concise project summary..."
                      className="w-full px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />

                    {/* Tech stack input */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                        Stack:
                      </span>
                      {proj.techStack.map((tag, tIdx) => (
                        <button
                          key={`${tag}-${tIdx}`}
                          type="button"
                          onClick={() =>
                            patchProj({ techStack: proj.techStack.filter((_, i) => i !== tIdx) })
                          }
                          className="px-2 py-0.5 rounded border text-[11px] inline-flex items-center gap-1 cursor-pointer hover:opacity-75"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                          title="Remove tag"
                        >
                          <span>{tag}</span>
                          <X className="w-2.5 h-2.5" />
                        </button>
                      ))}
                      <input
                        type="text"
                        placeholder="+ Add tech (Enter)"
                        className="px-2 py-0.5 rounded border text-[11px] bg-transparent focus:outline-none w-32"
                        style={{ borderColor: "var(--border-subtle)" }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === ",") {
                            e.preventDefault();
                            const val = e.currentTarget.value.trim().replace(/,$/, "");
                            if (val && !proj.techStack.includes(val)) {
                              patchProj({ techStack: [...proj.techStack, val] });
                            }
                            e.currentTarget.value = "";
                          }
                        }}
                      />
                    </div>

                    {/* Links */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {proj.links.map((lnk) => (
                        <div key={lnk.id} className="flex items-center gap-1">
                          <input
                            type="text"
                            value={lnk.label}
                            onChange={(e) =>
                              patchProj({
                                links: proj.links.map((l) =>
                                  l.id === lnk.id ? { ...l, label: e.target.value } : l,
                                ),
                              })
                            }
                            placeholder="GitHub"
                            className="w-20 px-2 py-1 rounded border text-[11px] bg-transparent focus:outline-none"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <input
                            type="text"
                            value={lnk.url}
                            onChange={(e) =>
                              patchProj({
                                links: proj.links.map((l) =>
                                  l.id === lnk.id ? { ...l, url: e.target.value } : l,
                                ),
                              })
                            }
                            placeholder="https://..."
                            className="w-40 px-2 py-1 rounded border text-[11px] bg-transparent focus:outline-none"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          {lnk.url && (
                            <a
                              href={lnk.url}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              patchProj({ links: proj.links.filter((l) => l.id !== lnk.id) })
                            }
                            className="p-1 cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          patchProj({
                            links: [...proj.links, { id: dossierUid("pl"), label: "Link", url: "" }],
                          })
                        }
                        className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add link</span>
                      </button>
                    </div>

                    {/* Impact Bullets */}
                    <div className="space-y-1.5">
                      {proj.bullets.map((bul) => (
                        <div key={bul.id} className="flex items-center gap-1.5">
                          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                            •
                          </span>
                          <input
                            type="text"
                            value={bul.text}
                            onChange={(e) =>
                              patchProj({
                                bullets: proj.bullets.map((b) =>
                                  b.id === bul.id ? { ...b, text: e.target.value } : b,
                                ),
                              })
                            }
                            placeholder="Impact bullet..."
                            className="flex-1 px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchProj({ bullets: proj.bullets.filter((b) => b.id !== bul.id) })
                            }
                            className="p-1 cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          patchProj({
                            bullets: [...proj.bullets, { id: dossierUid("pb"), text: "" }],
                          })
                        }
                        className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add bullet</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ================================================================
              5. SKILLS (CATEGORIZED GROUPS WITH INDIVIDUAL CLICKABLE TAGS)
              ================================================================ */}
          <section
            ref={(el) => {
              sectionRefs.current["skills"] = el;
            }}
            className="space-y-4"
          >
            <div className="flex items-baseline justify-between gap-2 border-b pb-2" style={{ borderColor: "var(--border-subtle)" }}>
              <div>
                <h2 className="text-base font-semibold tracking-tight">Skills</h2>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Categorized skill groups—each skill slots individually into any resume
                </p>
              </div>
              <span className="text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                {visibleSkillGroups.reduce((acc, g) => acc + g.skills.length, 0)} skills
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!qaSkillCat.trim()) return;
                const tokens = qaSkillTokens
                  .split(/[,;]+/)
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((name) => ({ id: dossierUid("sk"), name }));
                const created: BioSkillGroup = {
                  id: dossierUid("skg"),
                  category: qaSkillCat.trim(),
                  skills: tokens,
                  updatedAt: new Date().toISOString(),
                };
                updateBioAndPropagate({ ...bio, skillGroups: [...bio.skillGroups, created] });
                setQaSkillCat("");
                setQaSkillTokens("");
                onToast("Added skill group to Bio", "success");
              }}
              className="p-2.5 rounded-lg border flex flex-wrap items-center gap-2"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <input
                type="text"
                value={qaSkillCat}
                onChange={(e) => setQaSkillCat(e.target.value)}
                placeholder="Category (e.g. Cloud & DevOps)"
                className="w-48 px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <input
                type="text"
                value={qaSkillTokens}
                onChange={(e) => setQaSkillTokens(e.target.value)}
                placeholder="Comma-separated skills (e.g. Docker, AWS, Terraform)"
                className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <button
                type="submit"
                className="min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Group</span>
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleSkillGroups.map((grp, idx) => {
                const addSkillToGroup = () => {
                  const raw = (skillInputs[grp.id] || "").trim();
                  if (!raw) return;
                  const newTokens = raw
                    .split(/[,;]+/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((name) => ({ id: dossierUid("sk"), name }));
                  const nextBio: DossierBio = {
                    ...bio,
                    skillGroups: bio.skillGroups.map((g) =>
                      g.id === grp.id
                        ? { ...g, skills: [...g.skills, ...newTokens], updatedAt: new Date().toISOString() }
                        : g,
                    ),
                  };
                  updateBioAndPropagate(nextBio);
                  setSkillInputs((p) => ({ ...p, [grp.id]: "" }));
                };

                return (
                  <div
                    key={grp.id}
                    draggable
                    onDragStart={() => setDragItem({ section: "skills", index: idx })}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!dragItem || dragItem.section !== "skills") return;
                      updateBioAndPropagate({
                        ...bio,
                        skillGroups: moveArrayItem(bio.skillGroups, dragItem.index, idx),
                      });
                      setDragItem(null);
                    }}
                    className="p-3.5 rounded-xl border space-y-2.5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 shrink-0 cursor-grab" style={{ color: "var(--text-muted)" }} />
                        <input
                          type="text"
                          value={grp.category}
                          onChange={(e) => {
                            const nextBio: DossierBio = {
                              ...bio,
                              skillGroups: bio.skillGroups.map((g) =>
                                g.id === grp.id
                                  ? { ...g, category: e.target.value, updatedAt: new Date().toISOString() }
                                  : g,
                              ),
                            };
                            onCommit(nextBio);
                          }}
                          className="text-xs font-semibold bg-transparent focus:outline-none min-w-0 flex-1"
                        />
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              skillGroups: bio.skillGroups.map((g) =>
                                g.id === grp.id ? { ...g, pinned: !g.pinned } : g,
                              ),
                            })
                          }
                          className="p-1 cursor-pointer"
                          style={{ color: grp.pinned ? "var(--accent)" : "var(--text-muted)" }}
                        >
                          <Star className={`w-3.5 h-3.5 ${grp.pinned ? "fill-current" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBioAndPropagate({
                              ...bio,
                              skillGroups: bio.skillGroups.filter((g) => g.id !== grp.id),
                            })
                          }
                          className="p-1 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {grp.skills.map((tok) => (
                        <div
                          key={tok.id}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <input
                            type="text"
                            value={tok.name}
                            onChange={(e) => {
                              const nextBio: DossierBio = {
                                ...bio,
                                skillGroups: bio.skillGroups.map((g) =>
                                  g.id === grp.id
                                    ? {
                                        ...g,
                                        skills: g.skills.map((s) =>
                                          s.id === tok.id ? { ...s, name: e.target.value } : s,
                                        ),
                                      }
                                    : g,
                                ),
                              };
                              updateBioAndPropagate(nextBio, tok.id);
                            }}
                            style={{ width: `${Math.max(4, tok.name.length + 1)}ch` }}
                            className="bg-transparent text-xs focus:outline-none max-w-[160px]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateBioAndPropagate({
                                ...bio,
                                skillGroups: bio.skillGroups.map((g) =>
                                  g.id === grp.id
                                    ? { ...g, skills: g.skills.filter((s) => s.id !== tok.id) }
                                    : g,
                                ),
                              })
                            }
                            className="opacity-60 hover:opacity-100 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={skillInputs[grp.id] || ""}
                        onChange={(e) =>
                          setSkillInputs((p) => ({ ...p, [grp.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addSkillToGroup();
                          }
                        }}
                        placeholder="Add skill + Enter..."
                        className="flex-1 px-2.5 py-1 rounded border text-xs bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <button
                        type="button"
                        onClick={addSkillToGroup}
                        className="min-h-[28px] px-2.5 rounded border text-xs font-medium cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        Add
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ================================================================
              6. CUSTOM SECTIONS (4 FIELD STRUCTURES)
              ================================================================ */}
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: "var(--border-subtle)" }}>
              <div>
                <h2 className="text-base font-semibold tracking-tight">Custom Sections</h2>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Create custom sections formatted as Entries, Tag Groups, Prose, or Key-Value Pairs
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!qaCustomTitle.trim()) return;
                  const created: BioCustomSection = {
                    id: dossierUid("csec"),
                    title: qaCustomTitle.trim(),
                    structure: qaCustomStructure,
                    entries: [],
                    tags: [],
                    prose: [],
                    kv: [],
                    updatedAt: new Date().toISOString(),
                  };
                  updateBioAndPropagate({
                    ...bio,
                    customSections: [...bio.customSections, created],
                  });
                  setQaCustomTitle("");
                  onToast("Created custom Bio section", "success");
                }}
                className="flex flex-wrap items-center gap-1.5"
              >
                <input
                  type="text"
                  value={qaCustomTitle}
                  onChange={(e) => setQaCustomTitle(e.target.value)}
                  placeholder="New section title..."
                  className="w-40 px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <select
                  value={qaCustomStructure}
                  onChange={(e) => setQaCustomStructure(e.target.value as BioCustomStructure)}
                  className="px-2 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <option value="entries">Entry Cards</option>
                  <option value="tags">Tag Groups</option>
                  <option value="prose">Freeform Text</option>
                  <option value="kv">Key-Value Pairs</option>
                </select>
                <button
                  type="submit"
                  className="min-h-[32px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Section</span>
                </button>
              </form>
            </div>

            {bio.customSections.map((cs) => (
              <CustomBioSectionBlock
                key={cs.id}
                section={cs}
                resumes={resumes}
                pinnedOnly={pinnedOnly}
                innerRef={(el) => {
                  sectionRefs.current[`custom-${cs.id}`] = el;
                }}
                onOpenResume={onOpenResume}
                onUpdateSection={(nextSec, changedBioId) => {
                  const nextBio: DossierBio = {
                    ...bio,
                    customSections: bio.customSections.map((x) =>
                      x.id === cs.id ? nextSec : x,
                    ),
                  };
                  updateBioAndPropagate(nextBio, changedBioId);
                }}
                onDeleteSection={() => {
                  updateBioAndPropagate({
                    ...bio,
                    customSections: bio.customSections.filter((x) => x.id !== cs.id),
                  });
                }}
              />
            ))}
          </section>
        </div>
      </div>

      {/* Import / Export Modal */}
      {ioModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.4)" }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIoModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg rounded-xl border p-5 space-y-4 shadow-xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Import / Export Career Bio</h3>
              <button
                type="button"
                onClick={() => setIoModalOpen(false)}
                className="p-1 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerDownloadText(
                    "kanso-bio.json",
                    JSON.stringify({ dossierBio: bio }, null, 2),
                    "application/json",
                  );
                  onToast("Exported Bio JSON", "success");
                }}
                className="min-h-[36px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Bio JSON</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerDownloadText("kanso-bio.md", bioToMarkdown(bio), "text/markdown");
                  onToast("Exported Bio Markdown", "success");
                }}
                className="min-h-[36px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Markdown</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(bioToMarkdown(bio));
                  onToast("Copied Bio Markdown", "success");
                }}
                className="min-h-[36px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Markdown</span>
              </button>
            </div>

            <div className="space-y-2 border-t pt-3" style={{ borderColor: "var(--border-subtle)" }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium">Paste Bio JSON or Markdown to Import</span>
                <label
                  className="text-xs font-medium cursor-pointer hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  Choose file
                  <input
                    type="file"
                    accept=".json,.md,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void file.text().then((txt) => setImportText(txt));
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={6}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Paste JSON or Markdown headings (## Summaries, ## Experience, ## Projects, ## Skills)..."
                className="w-full px-3 py-2 rounded-lg border text-xs bg-transparent focus:outline-none font-mono"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setImportMode("merge")}
                    className="px-2.5 py-1 rounded border cursor-pointer"
                    style={{
                      backgroundColor: importMode === "merge" ? "var(--accent)" : "transparent",
                      borderColor: importMode === "merge" ? "var(--accent)" : "var(--border-subtle)",
                      color: importMode === "merge" ? "var(--accent-fg)" : "var(--text-secondary)",
                    }}
                  >
                    Merge with Bio
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode("replace")}
                    className="px-2.5 py-1 rounded border cursor-pointer"
                    style={{
                      backgroundColor: importMode === "replace" ? "var(--accent)" : "transparent",
                      borderColor: importMode === "replace" ? "var(--accent)" : "var(--border-subtle)",
                      color: importMode === "replace" ? "var(--accent-fg)" : "var(--text-secondary)",
                    }}
                  >
                    Replace Bio
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const parsed = parseBioImportPayload(importText);
                    if (!parsed) {
                      onToast("Could not parse Bio payload", "error");
                      return;
                    }
                    if (importMode === "replace") {
                      onCommit(parsed);
                    } else {
                      onCommit({
                        headers: [...parsed.headers, ...bio.headers],
                        summaries: [...parsed.summaries, ...bio.summaries],
                        timelineTracks: bio.timelineTracks,
                        timelineEntries: [...parsed.timelineEntries, ...bio.timelineEntries],
                        projects: [...parsed.projects, ...bio.projects],
                        skillGroups: [...bio.skillGroups, ...parsed.skillGroups],
                        customSections: [...bio.customSections, ...parsed.customSections],
                      });
                    }
                    setImportText("");
                    setIoModalOpen(false);
                    onToast("Imported Bio items", "success");
                  }}
                  className="min-h-[36px] px-4 rounded-lg text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  Import
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const CustomBioSectionBlock: React.FC<{
  section: BioCustomSection;
  resumes: DossierResume[];
  pinnedOnly: boolean;
  innerRef: (el: HTMLElement | null) => void;
  onOpenResume: (id: string) => void;
  onUpdateSection: (next: BioCustomSection, changedId?: string) => void;
  onDeleteSection: () => void;
}> = ({
  section,
  resumes,
  pinnedOnly,
  innerRef,
  onOpenResume,
  onUpdateSection,
  onDeleteSection,
}) => {
  const [f1, setF1] = useState("");
  const [f2, setF2] = useState("");
  const [f3, setF3] = useState("");

  const addQuickItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f1.trim() && !f2.trim()) return;
    const now = new Date().toISOString();
    const copy = cloneDossierSafe(section);
    copy.updatedAt = now;

    if (copy.structure === "entries") {
      copy.entries.unshift({
        id: dossierUid("ce"),
        title: f1.trim() || "Untitled",
        subtitle: f2.trim(),
        dates: f3.trim(),
        bullets: [],
        updatedAt: now,
      });
    } else if (copy.structure === "tags") {
      copy.tags.unshift({
        id: dossierUid("ct"),
        groupName: f1.trim() || "Group",
        items: f2
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name) => ({ id: dossierUid("tag"), name })),
        updatedAt: now,
      });
    } else if (copy.structure === "prose") {
      copy.prose.unshift({
        id: dossierUid("cp"),
        heading: f1.trim(),
        body: f2.trim(),
        updatedAt: now,
      });
    } else {
      copy.kv.unshift({
        id: dossierUid("ck"),
        label: f1.trim(),
        value: f2.trim(),
        detail: f3.trim(),
        updatedAt: now,
      });
    }

    onUpdateSection(copy);
    setF1("");
    setF2("");
    setF3("");
  };

  return (
    <div
      ref={innerRef}
      className="p-4 rounded-xl border space-y-3"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <input
            type="text"
            value={section.title}
            onChange={(e) => onUpdateSection({ ...section, title: e.target.value })}
            className="text-sm font-semibold bg-transparent focus:outline-none min-w-0 flex-1"
          />
          <span className="text-xs shrink-0" style={{ color: "var(--text-muted)" }}>
            {section.structure === "entries"
              ? "Entries"
              : section.structure === "tags"
                ? "Tag Groups"
                : section.structure === "prose"
                  ? "Prose"
                  : "Key-Value"}
          </span>
        </div>
        <button
          type="button"
          onClick={onDeleteSection}
          className="p-1.5 rounded cursor-pointer"
          style={{ color: "var(--text-muted)" }}
          title="Delete custom section"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Inline quick-add tailored to structure */}
      <form onSubmit={addQuickItem} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={f1}
          onChange={(e) => setF1(e.target.value)}
          placeholder={
            section.structure === "entries"
              ? "Title"
              : section.structure === "tags"
                ? "Group name"
                : section.structure === "prose"
                  ? "Heading (optional)"
                  : "Label (e.g. AWS Certified)"
          }
          className="flex-1 min-w-[130px] px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
          style={{ borderColor: "var(--border-subtle)" }}
        />
        <input
          type="text"
          value={f2}
          onChange={(e) => setF2(e.target.value)}
          placeholder={
            section.structure === "entries"
              ? "Subtitle"
              : section.structure === "tags"
                ? "Comma-separated tags"
                : section.structure === "prose"
                  ? "Paragraph text"
                  : "Value (e.g. Solutions Architect)"
          }
          className="flex-1 min-w-[150px] px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
          style={{ borderColor: "var(--border-subtle)" }}
        />
        {(section.structure === "entries" || section.structure === "kv") && (
          <input
            type="text"
            value={f3}
            onChange={(e) => setF3(e.target.value)}
            placeholder={section.structure === "entries" ? "Dates" : "Detail (optional)"}
            className="w-32 px-2.5 py-1.5 rounded border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)" }}
          />
        )}
        <button
          type="submit"
          className="min-h-[32px] px-3 rounded-lg text-xs font-medium cursor-pointer"
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
        >
          Add
        </button>
      </form>

      {/* Items */}
      <div className="space-y-2">
        {section.structure === "entries" &&
          section.entries
            .filter((e) => !pinnedOnly || e.pinned)
            .map((e: BioCustomEntryItem) => {
              const patchItem = (patch: Partial<BioCustomEntryItem>) => {
                onUpdateSection(
                  {
                    ...section,
                    entries: section.entries.map((x) =>
                      x.id === e.id ? { ...x, ...patch, updatedAt: new Date().toISOString() } : x,
                    ),
                  },
                  e.id,
                );
              };
              return (
                <div
                  key={e.id}
                  className="p-2.5 rounded-lg border space-y-2"
                  style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5 flex-1">
                      <input
                        type="text"
                        value={e.title}
                        onChange={(ev) => patchItem({ title: ev.target.value })}
                        placeholder="Title"
                        className="px-2 py-1 rounded border text-xs font-medium bg-transparent focus:outline-none flex-1 min-w-[120px]"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="text"
                        value={e.subtitle}
                        onChange={(ev) => patchItem({ subtitle: ev.target.value })}
                        placeholder="Subtitle"
                        className="px-2 py-1 rounded border text-xs bg-transparent focus:outline-none flex-1 min-w-[120px]"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="text"
                        value={e.dates}
                        onChange={(ev) => patchItem({ dates: ev.target.value })}
                        placeholder="Dates"
                        className="px-2 py-1 rounded border text-xs bg-transparent focus:outline-none w-28"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <UsageBadgePopover bioId={e.id} resumes={resumes} onOpenResume={onOpenResume} />
                      <button
                        type="button"
                        onClick={() => patchItem({ pinned: !e.pinned })}
                        className="p-1 cursor-pointer"
                        style={{ color: e.pinned ? "var(--accent)" : "var(--text-muted)" }}
                      >
                        <Star className={`w-3.5 h-3.5 ${e.pinned ? "fill-current" : ""}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSection({
                            ...section,
                            entries: section.entries.filter((x) => x.id !== e.id),
                          })
                        }
                        className="p-1 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {e.bullets.map((b) => (
                    <div key={b.id} className="flex items-center gap-1.5 pl-2">
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        •
                      </span>
                      <input
                        type="text"
                        value={b.text}
                        onChange={(ev) =>
                          patchItem({
                            bullets: e.bullets.map((x) =>
                              x.id === b.id ? { ...x, text: ev.target.value } : x,
                            ),
                          })
                        }
                        className="flex-1 px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          patchItem({ bullets: e.bullets.filter((x) => x.id !== b.id) })
                        }
                        className="p-1 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      patchItem({ bullets: [...e.bullets, { id: dossierUid("cb"), text: "" }] })
                    }
                    className="text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add bullet</span>
                  </button>
                </div>
              );
            })}

        {section.structure === "tags" &&
          section.tags
            .filter((t) => !pinnedOnly || t.pinned)
            .map((t: BioCustomTagItem) => {
              const patchItem = (patch: Partial<BioCustomTagItem>) => {
                onUpdateSection(
                  {
                    ...section,
                    tags: section.tags.map((x) =>
                      x.id === t.id ? { ...x, ...patch, updatedAt: new Date().toISOString() } : x,
                    ),
                  },
                  t.id,
                );
              };
              return (
                <div
                  key={t.id}
                  className="p-2.5 rounded-lg border space-y-2"
                  style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={t.groupName}
                      onChange={(ev) => patchItem({ groupName: ev.target.value })}
                      className="text-xs font-semibold bg-transparent focus:outline-none flex-1"
                    />
                    <div className="flex items-center gap-1">
                      <UsageBadgePopover bioId={t.id} resumes={resumes} onOpenResume={onOpenResume} />
                      <button
                        type="button"
                        onClick={() => patchItem({ pinned: !t.pinned })}
                        className="p-1 cursor-pointer"
                        style={{ color: t.pinned ? "var(--accent)" : "var(--text-muted)" }}
                      >
                        <Star className={`w-3.5 h-3.5 ${t.pinned ? "fill-current" : ""}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSection({
                            ...section,
                            tags: section.tags.filter((x) => x.id !== t.id),
                          })
                        }
                        className="p-1 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {t.items.map((tok) => (
                      <button
                        key={tok.id}
                        type="button"
                        onClick={() =>
                          patchItem({ items: t.items.filter((x) => x.id !== tok.id) })
                        }
                        className="px-2 py-0.5 rounded border text-xs inline-flex items-center gap-1 cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <span>{tok.name}</span>
                        <X className="w-2.5 h-2.5" />
                      </button>
                    ))}
                    <input
                      type="text"
                      placeholder="+ Tag + Enter"
                      className="px-2 py-0.5 rounded border text-xs bg-transparent focus:outline-none w-28"
                      style={{ borderColor: "var(--border-subtle)" }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          const val = e.currentTarget.value.trim().replace(/,$/, "");
                          if (val) {
                            patchItem({ items: [...t.items, { id: dossierUid("tag"), name: val }] });
                          }
                          e.currentTarget.value = "";
                        }
                      }}
                    />
                  </div>
                </div>
              );
            })}

        {section.structure === "prose" &&
          section.prose
            .filter((p) => !pinnedOnly || p.pinned)
            .map((p: BioCustomProseItem) => {
              const patchItem = (patch: Partial<BioCustomProseItem>) => {
                onUpdateSection(
                  {
                    ...section,
                    prose: section.prose.map((x) =>
                      x.id === p.id ? { ...x, ...patch, updatedAt: new Date().toISOString() } : x,
                    ),
                  },
                  p.id,
                );
              };
              return (
                <div
                  key={p.id}
                  className="p-2.5 rounded-lg border space-y-1.5"
                  style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={p.heading}
                      onChange={(ev) => patchItem({ heading: ev.target.value })}
                      placeholder="Heading"
                      className="text-xs font-semibold bg-transparent focus:outline-none flex-1"
                    />
                    <div className="flex items-center gap-1">
                      <UsageBadgePopover bioId={p.id} resumes={resumes} onOpenResume={onOpenResume} />
                      <button
                        type="button"
                        onClick={() => patchItem({ pinned: !p.pinned })}
                        className="p-1 cursor-pointer"
                        style={{ color: p.pinned ? "var(--accent)" : "var(--text-muted)" }}
                      >
                        <Star className={`w-3.5 h-3.5 ${p.pinned ? "fill-current" : ""}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSection({
                            ...section,
                            prose: section.prose.filter((x) => x.id !== p.id),
                          })
                        }
                        className="p-1 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    value={p.body}
                    onChange={(ev) => patchItem({ body: ev.target.value })}
                    className="w-full px-2 py-1.5 rounded border text-xs bg-transparent focus:outline-none resize-y"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                </div>
              );
            })}

        {section.structure === "kv" &&
          section.kv
            .filter((k) => !pinnedOnly || k.pinned)
            .map((k: BioCustomKvItem) => {
              const patchItem = (patch: Partial<BioCustomKvItem>) => {
                onUpdateSection(
                  {
                    ...section,
                    kv: section.kv.map((x) =>
                      x.id === k.id ? { ...x, ...patch, updatedAt: new Date().toISOString() } : x,
                    ),
                  },
                  k.id,
                );
              };
              return (
                <div
                  key={k.id}
                  className="p-2.5 rounded-lg border flex flex-wrap items-center gap-2"
                  style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
                >
                  <input
                    type="text"
                    value={k.label}
                    onChange={(ev) => patchItem({ label: ev.target.value })}
                    placeholder="Label"
                    className="w-36 px-2 py-1 rounded border text-xs font-medium bg-transparent focus:outline-none"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <input
                    type="text"
                    value={k.value}
                    onChange={(ev) => patchItem({ value: ev.target.value })}
                    placeholder="Value"
                    className="flex-1 min-w-[140px] px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <input
                    type="text"
                    value={k.detail ?? ""}
                    onChange={(ev) => patchItem({ detail: ev.target.value })}
                    placeholder="Detail"
                    className="w-36 px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <div className="flex items-center gap-1 ml-auto">
                    <UsageBadgePopover bioId={k.id} resumes={resumes} onOpenResume={onOpenResume} />
                    <button
                      type="button"
                      onClick={() => patchItem({ pinned: !k.pinned })}
                      className="p-1 cursor-pointer"
                      style={{ color: k.pinned ? "var(--accent)" : "var(--text-muted)" }}
                    >
                      <Star className={`w-3.5 h-3.5 ${k.pinned ? "fill-current" : ""}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSection({
                          ...section,
                          kv: section.kv.filter((x) => x.id !== k.id),
                        })
                      }
                      className="p-1 cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
      </div>
    </div>
  );
};
