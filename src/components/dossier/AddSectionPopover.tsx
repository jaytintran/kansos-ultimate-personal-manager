import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  Briefcase,
  FileCheck2,
  FileText,
  FolderGit2,
  GraduationCap,
  HeartHandshake,
  Languages,
  Lightbulb,
  Mic,
  Plus,
  Search,
  Sparkles,
  Users,
  Wrench,
  X,
} from "lucide-react";
import type {
  BioCustomStructure,
  ResumeCustomPresetId,
  ResumeSectionKind,
} from "../../types/dossier";
import {
  BLANK_CUSTOM_STRUCTURES,
  CORE_SECTION_CATALOG,
  CUSTOM_SECTION_PRESETS,
  type CoreSectionCatalogItem,
  type CustomSectionPresetMeta,
} from "../../lib/dossierCustomPresets";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import type { BioSlotAnchorRect } from "./BioSlotPicker";

interface AddSectionPopoverProps {
  open: boolean;
  anchorRect?: BioSlotAnchorRect | null;
  twoColumn: boolean;
  onClose: () => void;
  onSelectPreset: (preset: CustomSectionPresetMeta) => void;
  onSelectCoreSection: (core: CoreSectionCatalogItem) => void;
  onCreateBlankCustom: (title: string, structure: BioCustomStructure) => void;
}

type CatalogFilter = "all" | "presets" | "core" | "custom";

function getPresetIcon(id: ResumeCustomPresetId) {
  switch (id) {
    case "certifications":
      return FileCheck2;
    case "awards":
      return Award;
    case "languages":
      return Languages;
    case "volunteer":
      return HeartHandshake;
    case "publications":
      return BookOpen;
    case "patents":
      return Lightbulb;
    case "speaking":
      return Mic;
    case "hobbies":
      return Sparkles;
    case "references":
      return Users;
    default:
      return FileText;
  }
}

function getCoreIcon(kind: Exclude<ResumeSectionKind, "custom">) {
  switch (kind) {
    case "summary":
      return FileText;
    case "experience":
      return Briefcase;
    case "projects":
      return FolderGit2;
    case "education":
      return GraduationCap;
    case "skills":
      return Wrench;
  }
}

function getStructureShortLabel(s: BioCustomStructure): string {
  if (s === "entries") return "Timeline";
  if (s === "tags") return "Tags";
  if (s === "kv") return "Pairs";
  return "Note";
}

export const AddSectionPopover: React.FC<AddSectionPopoverProps> = ({
  open,
  anchorRect,
  onClose,
  onSelectPreset,
  onSelectCoreSection,
  onCreateBlankCustom,
}) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CatalogFilter>("all");
  const [customTitle, setCustomTitle] = useState("");
  const [customStructure, setCustomStructure] =
    useState<BioCustomStructure>("entries");
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1280,
    h: typeof window !== "undefined" ? window.innerHeight : 800,
  }));
  const searchRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(open, BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setFilter("all");
    setCustomTitle("");
    setCustomStructure("entries");
    const updateVp = () =>
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    updateVp();
    window.addEventListener("resize", updateVp);
    const t = window.setTimeout(() => searchRef.current?.focus(), 40);
    return () => {
      window.removeEventListener("resize", updateVp);
      window.clearTimeout(t);
    };
  }, [open]);

  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CUSTOM_SECTION_PRESETS;
    return CUSTOM_SECTION_PRESETS.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q),
    );
  }, [query]);

  const filteredCore = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CORE_SECTION_CATALOG;
    return CORE_SECTION_CATALOG.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q),
    );
  }, [query]);

  if (!open) return null;

  const isDesktopPopover = Boolean(anchorRect && viewport.w >= 768);
  const popoverStyle: React.CSSProperties | undefined = isDesktopPopover
    ? (() => {
        const popW = Math.min(540, viewport.w - 32);
        const popMaxH = Math.min(560, viewport.h - 32);
        // Open upwards if anchored near bottom of rail, or to the right of the rail
        let left = anchorRect!.left;
        if (left + popW > viewport.w - 16) {
          left = Math.max(16, viewport.w - popW - 16);
        }
        left = Math.max(16, left);
        let top = anchorRect!.top - popMaxH - 8;
        if (top < 16) {
          top = Math.min(viewport.h - popMaxH - 16, anchorRect!.bottom + 8);
          top = Math.max(16, top);
        }
        return {
          position: "fixed",
          left: `${left}px`,
          top: `${top}px`,
          width: `${popW}px`,
          maxHeight: `${popMaxH}px`,
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        };
      })()
    : undefined;

  const showPresets = filter === "all" || filter === "presets";
  const showCore = filter === "all" || filter === "core";
  const showCustomBuilder = filter === "all" || filter === "custom";

  return (
    <div
      className={`fixed inset-0 z-[75] ${
        isDesktopPopover
          ? ""
          : "bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Add resume section"
        onClick={(e) => e.stopPropagation()}
        style={
          isDesktopPopover
            ? popoverStyle
            : {
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }
        }
        className={
          isDesktopPopover
            ? "rounded-xl border flex flex-col overflow-hidden"
            : "w-full sm:max-w-lg max-h-[85dvh] rounded-t-2xl sm:rounded-xl border flex flex-col overflow-hidden shadow-2xl"
        }
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">Add Section</h3>
            <p
              className="text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              Pick a ready-made section preset, add another core block, or
              build a custom layout.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search + Filter Bar */}
        <div
          className="px-4 py-2.5 border-b space-y-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <label
            className="flex items-center gap-2 px-2.5 h-8 rounded-lg border text-xs"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter presets (e.g. Awards, Languages, Hobbies)..."
              className="w-full bg-transparent focus:outline-none min-w-0"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="p-0.5 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </label>

          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: "all", label: "All" },
                { id: "presets", label: "Presets" },
                { id: "core", label: "Core Sections" },
                { id: "custom", label: "Blank Custom" },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className="h-7 px-2.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-canvas)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Catalog Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {showPresets && filteredPresets.length > 0 && (
            <div className="space-y-2">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Predefined Presets
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {filteredPresets.map((preset) => {
                  const Icon = getPresetIcon(preset.id);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onSelectPreset(preset);
                        onClose();
                      }}
                      className="text-left p-2.5 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <span
                        className="w-7 h-7 rounded-md border flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--accent)",
                        }}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold truncate">
                            {preset.title}
                          </span>
                          <span
                            className="text-[10px] shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {getStructureShortLabel(preset.structure)}
                          </span>
                        </div>
                        <p
                          className="text-[11px] line-clamp-1 mt-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {preset.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {showCore && filteredCore.length > 0 && (
            <div className="space-y-2">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Add Core Section
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {filteredCore.map((core) => {
                  const Icon = getCoreIcon(core.kind);
                  return (
                    <button
                      key={core.kind}
                      type="button"
                      onClick={() => {
                        onSelectCoreSection(core);
                        onClose();
                      }}
                      className="text-left px-2.5 py-2 rounded-lg border flex items-center gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <Icon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--text-secondary)" }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">
                          {core.title}
                        </div>
                        <div
                          className="text-[11px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {core.description}
                        </div>
                      </div>
                      <Plus
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {showCustomBuilder && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const finalTitle =
                  customTitle.trim() || "Custom Section";
                onCreateBlankCustom(finalTitle, customStructure);
                onClose();
              }}
              className="rounded-lg border p-3.5 space-y-3"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold">
                  Blank Custom Section
                </div>
                <span
                  className="text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  4 flexible structures
                </span>
              </div>

              <div className="space-y-1">
                <label
                  className="block text-[11px] font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Section Heading
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g. Certifications, Languages, Grants, Hobbies..."
                  className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <div
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Choose Entry Layout
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {BLANK_CUSTOM_STRUCTURES.map((st) => {
                    const active = customStructure === st.structure;
                    return (
                      <button
                        key={st.structure}
                        type="button"
                        onClick={() => setCustomStructure(st.structure)}
                        className="text-left p-2.5 rounded-lg border cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className="text-xs font-semibold"
                            style={{
                              color: active
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {st.label}
                          </span>
                          <span
                            className="text-[10px] tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {st.example}
                          </span>
                        </div>
                        <div
                          className="text-[11px] mt-1 leading-snug"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {st.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Section</span>
                </button>
              </div>
            </form>
          )}

          {showPresets &&
            showCore &&
            filteredPresets.length === 0 &&
            filteredCore.length === 0 && (
              <div
                className="py-4 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                No presets match "{query}" — create a blank custom section
                below.
              </div>
            )}
        </div>
      </div>
    </div>
  );
};
