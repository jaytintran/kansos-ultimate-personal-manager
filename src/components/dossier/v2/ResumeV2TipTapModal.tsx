import React, { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Copy,
  Eye,
  EyeOff,
  Italic,
  Link2,
  List,
  ListOrdered,
  Plus,
  RemoveFormatting,
  Strikethrough,
  Trash2,
  X,
} from "lucide-react";
import type {
  ResumeCustomItem,
  ResumeExperienceItem,
  ResumeProjectItem,
  ResumeSection,
  ResumeSectionItem,
  ResumeSkillItem,
  ResumeSummaryItem,
} from "../../../types/dossier";
import { getCustomFieldLabels } from "../../../lib/dossierCustomPresets";
import { dossierUid } from "../../../lib/dossierUtils";
import { BACK_PRIORITY, useBackHandler } from "../../../utils/androidBackNav";
import { BioSyncStatusChip } from "../DossierUi";
import { CustomItemEditor } from "../CustomItemEditor";
import {
  htmlToPlainText,
  plainTextToHtml,
  sanitizeResumeHtml,
} from "./v2FontsAndCss";

interface ResumeV2TipTapModalProps {
  open: boolean;
  section: ResumeSection | null;
  item: ResumeSectionItem | null;
  onClose: () => void;
  onSaveItem: (updated: ResumeSectionItem) => void;
  onToggleLinkWithBio?: (itemId: string) => void;
  onSaveToBio?: (itemId: string) => void;
  onDuplicateItem: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
}

function deriveInitialHtml(
  section: ResumeSection,
  item: ResumeSectionItem,
): string {
  if (section.kind === "summary") {
    const s = item as ResumeSummaryItem;
    return s.richHtml || plainTextToHtml(s.text);
  }
  if (section.kind === "experience" || section.kind === "education") {
    const e = item as ResumeExperienceItem;
    if (e.richHtml) return e.richHtml;
    const summaryHtml = e.summary ? plainTextToHtml(e.summary) : "";
    const bullets = e.bullets.filter((b) => !b.hidden && b.text.trim());
    const bulletHtml =
      bullets.length > 0
        ? `<ul>${bullets
            .map(
              (b) =>
                `<li><p>${b.text
                  .replace(/&/g, "&amp;")
                  .replace(/</g, "&lt;")
                  .replace(/>/g, "&gt;")}</p></li>`,
            )
            .join("")}</ul>`
        : "";
    return `${summaryHtml}${bulletHtml}`;
  }
  if (section.kind === "projects") {
    const p = item as ResumeProjectItem;
    if (p.richHtml) return p.richHtml;
    const summaryHtml = p.summary ? plainTextToHtml(p.summary) : "";
    const bullets = p.bullets.filter((b) => !b.hidden && b.text.trim());
    const bulletHtml =
      bullets.length > 0
        ? `<ul>${bullets
            .map(
              (b) =>
                `<li><p>${b.text
                  .replace(/&/g, "&amp;")
                  .replace(/</g, "&lt;")
                  .replace(/>/g, "&gt;")}</p></li>`,
            )
            .join("")}</ul>`
        : "";
    return `${summaryHtml}${bulletHtml}`;
  }
  if (section.kind === "custom") {
    const c = item as ResumeCustomItem;
    if (c.richHtml) return c.richHtml;
    if (c.structure === "prose") return plainTextToHtml(c.body ?? "");
    if (c.structure === "entries") {
      const bullets = (c.bullets ?? []).filter((b) => !b.hidden && b.text.trim());
      if (bullets.length > 0) {
        return `<ul>${bullets
          .map(
            (b) =>
              `<li><p>${b.text
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")}</p></li>`,
          )
          .join("")}</ul>`;
      }
    }
  }
  return "";
}

export const ResumeV2TipTapModal: React.FC<ResumeV2TipTapModalProps> = ({
  open,
  section,
  item,
  onClose,
  onSaveItem,
  onToggleLinkWithBio,
  onSaveToBio,
  onDuplicateItem,
  onDeleteItem,
}) => {
  const [draft, setDraft] = useState<ResumeSectionItem | null>(null);
  const [richHtml, setRichHtml] = useState("");
  const [linkPromptOpen, setLinkPromptOpen] = useState(false);
  const [linkUrlDraft, setLinkUrlDraft] = useState("");
  const [techDraft, setTechDraft] = useState("");

  useBackHandler(open, BACK_PRIORITY.MODAL, onClose);

  const showTipTap =
    section !== null &&
    section.kind !== "skills" &&
    !(
      section.kind === "custom" &&
      ((draft as ResumeCustomItem | null)?.structure === "tags" ||
        (draft as ResumeCustomItem | null)?.structure === "kv")
    );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        blockquote: false,
        horizontalRule: false,
        link: {
          openOnClick: false,
          HTMLAttributes: {
            rel: "noopener noreferrer",
            target: "_blank",
            class: "underline text-[var(--accent)]",
          },
        },
      }),
      Placeholder.configure({
        placeholder:
          "Write highlights, bullet points, or rich summary copy (Cmd/Ctrl+B, lists, links)...",
      }),
    ],
    content: richHtml,
    onUpdate: ({ editor: ed }) => {
      setRichHtml(ed.getHTML());
    },
    editorProps: {
      attributes: {
        class:
          "prose prose-sm max-w-none focus:outline-none min-h-[150px] px-3 py-2.5 text-xs leading-relaxed",
      },
    },
  });

  useEffect(() => {
    if (!open || !section || !item) return;
    const cloned = JSON.parse(JSON.stringify(item)) as ResumeSectionItem;
    setDraft(cloned);
    const initHtml = deriveInitialHtml(section, cloned);
    setRichHtml(initHtml);
    setLinkPromptOpen(false);
    setLinkUrlDraft("");
    setTechDraft("");
    if (editor) {
      editor.commands.setContent(initHtml || "");
    }
  }, [open, section, item, editor]);

  if (!open || !section || !draft) return null;

  const isHidden = Boolean("hidden" in draft && draft.hidden);
  const hasBioSource = Boolean("bioSourceId" in draft && draft.bioSourceId);
  const isLinked = Boolean("linkWithBio" in draft && draft.linkWithBio);

  const handleSaveAndClose = () => {
    const cleanHtml = sanitizeResumeHtml(richHtml);
    let updated: ResumeSectionItem = { ...draft };

    if (section.kind === "summary") {
      updated = {
        ...(draft as ResumeSummaryItem),
        richHtml: cleanHtml || undefined,
        text: htmlToPlainText(cleanHtml) || (draft as ResumeSummaryItem).text,
      };
    } else if (section.kind === "experience" || section.kind === "education") {
      const e = draft as ResumeExperienceItem;
      const doc =
        typeof DOMParser !== "undefined"
          ? new DOMParser().parseFromString(cleanHtml, "text/html")
          : null;
      const liTexts = doc
        ? Array.from(doc.querySelectorAll("li"))
            .map((el) => (el.textContent || "").trim())
            .filter(Boolean)
        : [];
      const pTexts = doc
        ? Array.from(doc.body.children)
            .filter((el) => el.tagName === "P")
            .map((el) => (el.textContent || "").trim())
            .filter(Boolean)
        : [];
      updated = {
        ...e,
        richHtml: cleanHtml || undefined,
        summary: pTexts.length > 0 ? pTexts.join("\n") : e.summary,
        bullets:
          liTexts.length > 0
            ? liTexts.map((txt, idx) => ({
                id: e.bullets[idx]?.id ?? dossierUid("rb"),
                text: txt,
                hidden: false,
              }))
            : e.bullets,
      };
    } else if (section.kind === "projects") {
      const p = draft as ResumeProjectItem;
      const doc =
        typeof DOMParser !== "undefined"
          ? new DOMParser().parseFromString(cleanHtml, "text/html")
          : null;
      const liTexts = doc
        ? Array.from(doc.querySelectorAll("li"))
            .map((el) => (el.textContent || "").trim())
            .filter(Boolean)
        : [];
      const pTexts = doc
        ? Array.from(doc.body.children)
            .filter((el) => el.tagName === "P")
            .map((el) => (el.textContent || "").trim())
            .filter(Boolean)
        : [];
      updated = {
        ...p,
        richHtml: cleanHtml || undefined,
        summary: pTexts.length > 0 ? pTexts.join("\n") : p.summary,
        bullets:
          liTexts.length > 0
            ? liTexts.map((txt, idx) => ({
                id: p.bullets[idx]?.id ?? dossierUid("rb"),
                text: txt,
                hidden: false,
              }))
            : p.bullets,
      };
    } else if (section.kind === "custom") {
      const c = draft as ResumeCustomItem;
      if (c.structure === "prose") {
        updated = {
          ...c,
          richHtml: cleanHtml || undefined,
          body: htmlToPlainText(cleanHtml) || c.body,
        };
      } else if (c.structure === "entries") {
        const doc =
          typeof DOMParser !== "undefined"
            ? new DOMParser().parseFromString(cleanHtml, "text/html")
            : null;
        const liTexts = doc
          ? Array.from(doc.querySelectorAll("li"))
              .map((el) => (el.textContent || "").trim())
              .filter(Boolean)
          : [];
        updated = {
          ...c,
          richHtml: cleanHtml || undefined,
          bullets:
            liTexts.length > 0
              ? liTexts.map((txt, idx) => ({
                  id: c.bullets?.[idx]?.id ?? dossierUid("rb"),
                  text: txt,
                  hidden: false,
                }))
              : c.bullets,
        };
      }
    }

    onSaveItem(updated);
    onClose();
  };

  const applyLink = () => {
    if (!editor) return;
    const trimmed = linkUrlDraft.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
    } else {
      const normalized = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      editor.chain().focus().setLink({ href: normalized }).run();
    }
    setLinkPromptOpen(false);
    setLinkUrlDraft("");
  };

  const renderStructuredFields = () => {
    if (section.kind === "summary") {
      const s = draft as ResumeSummaryItem;
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Label / Angle
            </label>
            <input
              type="text"
              value={s.titleTag}
              onChange={(e) =>
                setDraft({ ...s, titleTag: e.target.value })
              }
              placeholder="e.g. Executive Pitch"
              className="w-full h-9 px-3 rounded-lg border text-xs font-medium focus:outline-none focus:border-[var(--accent)]"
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
              Target Role
            </label>
            <input
              type="text"
              value={s.targetRole}
              onChange={(e) =>
                setDraft({ ...s, targetRole: e.target.value })
              }
              placeholder="e.g. Staff Frontend Engineer"
              className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
        </div>
      );
    }

    if (section.kind === "experience" || section.kind === "education") {
      const e = draft as ResumeExperienceItem;
      const isEdu = section.kind === "education";
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                className="block text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                {isEdu ? "Degree / Program" : "Role / Title"}
              </label>
              <input
                type="text"
                value={e.title}
                onChange={(ev) => setDraft({ ...e, title: ev.target.value })}
                placeholder={isEdu ? "B.S. Computer Science" : "Senior Engineer"}
                className="w-full h-9 px-3 rounded-lg border text-xs font-semibold focus:outline-none focus:border-[var(--accent)]"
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
                {isEdu ? "Institution" : "Company / Organization"}
              </label>
              <input
                type="text"
                value={e.organization}
                onChange={(ev) =>
                  setDraft({ ...e, organization: ev.target.value })
                }
                placeholder={isEdu ? "Stanford University" : "Acme Corp"}
                className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                className="block text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Location
              </label>
              <input
                type="text"
                value={e.location}
                onChange={(ev) => setDraft({ ...e, location: ev.target.value })}
                placeholder="San Francisco, CA"
                className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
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
                Start Date
              </label>
              <input
                type="text"
                value={e.startDate}
                onChange={(ev) => setDraft({ ...e, startDate: ev.target.value })}
                placeholder="Jan 2022"
                className="w-full h-9 px-3 rounded-lg border text-xs tabular-nums focus:outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  End Date
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(e.current)}
                    onChange={(ev) =>
                      setDraft({ ...e, current: ev.target.checked })
                    }
                    className="accent-[var(--accent)]"
                  />
                  <span>Current</span>
                </label>
              </div>
              <input
                type="text"
                disabled={Boolean(e.current)}
                value={e.current ? "Present" : e.endDate}
                onChange={(ev) => setDraft({ ...e, endDate: ev.target.value })}
                placeholder="Dec 2024"
                className="w-full h-9 px-3 rounded-lg border text-xs tabular-nums focus:outline-none focus:border-[var(--accent)] disabled:opacity-55"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
          </div>
        </div>
      );
    }

    if (section.kind === "projects") {
      const p = draft as ResumeProjectItem;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1 sm:col-span-1">
              <label
                className="block text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Project Name
              </label>
              <input
                type="text"
                value={p.name}
                onChange={(ev) => setDraft({ ...p, name: ev.target.value })}
                placeholder="Kanso Workspace"
                className="w-full h-9 px-3 rounded-lg border text-xs font-semibold focus:outline-none focus:border-[var(--accent)]"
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
                Role / Context
              </label>
              <input
                type="text"
                value={p.roleOrContext}
                onChange={(ev) =>
                  setDraft({ ...p, roleOrContext: ev.target.value })
                }
                placeholder="Creator & Architect"
                className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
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
                Timeframe
              </label>
              <input
                type="text"
                value={p.timeframe}
                onChange={(ev) =>
                  setDraft({ ...p, timeframe: ev.target.value })
                }
                placeholder="2024 – Present"
                className="w-full h-9 px-3 rounded-lg border text-xs tabular-nums focus:outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Tech Stack
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {p.techStack.map((tech, idx) => (
                <span
                  key={`${tech}-${idx}`}
                  className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1.5 rounded-md border text-xs"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span>{tech}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...p,
                        techStack: p.techStack.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={techDraft}
                onChange={(ev) => setTechDraft(ev.target.value)}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === ",") {
                    ev.preventDefault();
                    const v = techDraft.trim().replace(/,$/, "");
                    if (v && !p.techStack.includes(v)) {
                      setDraft({ ...p, techStack: [...p.techStack, v] });
                    }
                    setTechDraft("");
                  }
                }}
                placeholder="+ Add tech (Enter)"
                className="h-7 px-2.5 rounded-md border text-xs bg-transparent focus:outline-none w-36"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
          </div>
        </div>
      );
    }

    if (section.kind === "skills") {
      const sk = draft as ResumeSkillItem;
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                className="block text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Skill Name
              </label>
              <input
                type="text"
                value={sk.name}
                onChange={(ev) => setDraft({ ...sk, name: ev.target.value })}
                className="w-full h-9 px-3 rounded-lg border text-xs font-medium focus:outline-none focus:border-[var(--accent)]"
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
                Category
              </label>
              <input
                type="text"
                value={sk.category ?? ""}
                onChange={(ev) =>
                  setDraft({ ...sk, category: ev.target.value })
                }
                placeholder="e.g. Languages & Frameworks"
                className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Proficiency Level (1 – 5)
            </label>
            <div className="flex items-center gap-1.5">
              {([1, 2, 3, 4, 5] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDraft({ ...sk, level: lvl })}
                  className="h-8 px-3 rounded-lg border text-xs font-medium tabular-nums cursor-pointer"
                  style={{
                    backgroundColor:
                      (sk.level ?? 4) === lvl
                        ? "var(--accent-soft)"
                        : "var(--bg-canvas)",
                    borderColor:
                      (sk.level ?? 4) === lvl
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      (sk.level ?? 4) === lvl
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    const c = draft as ResumeCustomItem;
    const fields = getCustomFieldLabels(section.customPresetId, section.title);
    return (
      <CustomItemEditor
        value={{
          structure: c.structure,
          title: c.title,
          subtitle: c.subtitle,
          dates: c.dates,
          bullets: c.bullets,
          groupName: c.groupName,
          tagNames: c.tagNames,
          heading: c.heading,
          body: c.body,
          label: c.label,
          value: c.value,
          detail: c.detail,
        }}
        fields={fields}
        onChange={(patch) => setDraft({ ...c, ...patch })}
        renderBulletsOverride={
          c.structure === "entries"
            ? () => (
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Edit bullet points & rich highlights in the TipTap editor below.
                </div>
              )
            : undefined
        }
      />
    );
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={`Edit ${section.title} item`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90dvh] rounded-xl border flex flex-col overflow-hidden shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="min-w-0 flex items-center gap-2">
            <h3 className="text-sm font-semibold truncate">
              Edit {section.title} Entry
            </h3>
            {section.kind !== "skills" && (
              <BioSyncStatusChip
                hasBioSource={hasBioSource}
                linked={isLinked}
                onToggleLink={() => {
                  onToggleLinkWithBio?.(draft.id);
                  if ("linkWithBio" in draft) {
                    setDraft({
                      ...draft,
                      linkWithBio: !draft.linkWithBio,
                    } as ResumeSectionItem);
                  }
                }}
                onSaveToBio={() => onSaveToBio?.(draft.id)}
              />
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                setDraft({ ...draft, hidden: !isHidden } as ResumeSectionItem)
              }
              className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: isHidden
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: isHidden
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: isHidden ? "var(--accent)" : "var(--text-secondary)",
              }}
              title={isHidden ? "Show item on resume" : "Hide item from resume"}
            >
              {isHidden ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              <span>{isHidden ? "Hidden" : "Visible"}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{ color: "var(--text-muted)" }}
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {renderStructuredFields()}

          {showTipTap && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Rich Summary & Bullet Points (TipTap)
                </label>
                <span
                  className="text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  Supports bold, italic, links & nested lists
                </span>
              </div>

              <div
                className="rounded-xl border overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {/* Formatting Toolbar */}
                <div
                  className="px-2 py-1.5 border-b flex flex-wrap items-center gap-1"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {[
                    {
                      label: "Bold",
                      icon: Bold,
                      active: editor?.isActive("bold"),
                      onClick: () => editor?.chain().focus().toggleBold().run(),
                    },
                    {
                      label: "Italic",
                      icon: Italic,
                      active: editor?.isActive("italic"),
                      onClick: () =>
                        editor?.chain().focus().toggleItalic().run(),
                    },
                    {
                      label: "Strikethrough",
                      icon: Strikethrough,
                      active: editor?.isActive("strike"),
                      onClick: () =>
                        editor?.chain().focus().toggleStrike().run(),
                    },
                    {
                      label: "Bullet List",
                      icon: List,
                      active: editor?.isActive("bulletList"),
                      onClick: () =>
                        editor?.chain().focus().toggleBulletList().run(),
                    },
                    {
                      label: "Numbered List",
                      icon: ListOrdered,
                      active: editor?.isActive("orderedList"),
                      onClick: () =>
                        editor?.chain().focus().toggleOrderedList().run(),
                    },
                  ].map((btn) => {
                    const Icon = btn.icon;
                    return (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={btn.onClick}
                        className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer transition-colors"
                        style={{
                          backgroundColor: btn.active
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: btn.active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                        title={btn.label}
                        aria-label={btn.label}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      const prevHref =
                        (editor?.getAttributes("link").href as string) || "";
                      setLinkUrlDraft(prevHref);
                      setLinkPromptOpen((v) => !v);
                    }}
                    className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer transition-colors"
                    style={{
                      backgroundColor: editor?.isActive("link")
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: editor?.isActive("link")
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                    title="Add / Edit Link"
                    aria-label="Add or edit link"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      editor?.chain().focus().unsetAllMarks().clearNodes().run()
                    }
                    className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ color: "var(--text-muted)" }}
                    title="Clear formatting"
                    aria-label="Clear formatting"
                  >
                    <RemoveFormatting className="w-3.5 h-3.5" />
                  </button>
                </div>

                {linkPromptOpen && (
                  <div
                    className="px-2.5 py-2 border-b flex items-center gap-2"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <input
                      type="url"
                      value={linkUrlDraft}
                      onChange={(e) => setLinkUrlDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          applyLink();
                        }
                      }}
                      placeholder="https://example.com"
                      className="flex-1 h-7 px-2.5 rounded-md border text-xs bg-transparent focus:outline-none"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                    <button
                      type="button"
                      onClick={applyLink}
                      className="h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Apply
                    </button>
                  </div>
                )}

                <div className="resume-v2-tiptap-editor">
                  <EditorContent editor={editor} />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onDuplicateItem(draft.id);
                onClose();
              }}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteItem(draft.id);
                onClose();
              }}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--danger)",
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveAndClose}
              className="h-8 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5 rotate-45 hidden" />
              <span>Save Changes</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
