import React, { useState } from "react";
import {
  BookmarkPlus,
  Calendar,
  Columns2,
  Copy,
  List,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
} from "lucide-react";
import type {
  BioCustomStructure,
  ResumeCustomDisplayLayout,
  ResumeCustomItem,
  ResumeCustomSectionConfig,
  ResumeSection,
  ResumeSkillSeparator,
} from "../../types/dossier";
import {
  BLANK_CUSTOM_STRUCTURES,
  convertCustomItemStructure,
  getCustomFieldLabels,
} from "../../lib/dossierCustomPresets";
import { dossierUid } from "../../lib/dossierUtils";
import { DossierToolbarBtn } from "./DossierUi";

type CustomToolbarTab = "quick-add" | "format" | "actions";

interface CustomSectionControlsProps {
  sec: ResumeSection;
  twoColumn: boolean;
  onUpdateSection: (updater: (sec: ResumeSection) => ResumeSection) => void;
  onSaveSectionToBio: () => void;
  onDuplicateSection: () => void;
  onQuickCreatedItem?: (itemId: string) => void;
}

export const CustomSectionControls: React.FC<CustomSectionControlsProps> = ({
  sec,
  twoColumn,
  onUpdateSection,
  onSaveSectionToBio,
  onDuplicateSection,
  onQuickCreatedItem,
}) => {
  const [activeTab, setActiveTab] = useState<CustomToolbarTab>("quick-add");
  const [quickPrimary, setQuickPrimary] = useState("");
  const [quickSecondary, setQuickSecondary] = useState("");
  const [quickTertiary, setQuickTertiary] = useState("");

  const structure = sec.customStructure ?? "entries";
  const cfg = sec.customConfig ?? {};
  const layout: ResumeCustomDisplayLayout = cfg.layout ?? "list";
  const columns = sec.columns ?? cfg.columns ?? 1;
  const separator: ResumeSkillSeparator = cfg.separator ?? "comma";
  const showDates = cfg.showDates ?? true;
  const showSubtitles = cfg.showSubtitles ?? true;
  const showBullets = cfg.showBullets ?? true;

  const fields = getCustomFieldLabels(sec.customPresetId, sec.title);

  const patchConfig = (patch: Partial<ResumeCustomSectionConfig>) => {
    onUpdateSection((prev) => ({
      ...prev,
      columns: patch.columns ?? prev.columns,
      customConfig: {
        ...(prev.customConfig ?? {}),
        ...patch,
      },
    }));
  };

  const handleSwitchStructure = (nextStructure: BioCustomStructure) => {
    if (nextStructure === structure) return;
    onUpdateSection((prev) => ({
      ...prev,
      customStructure: nextStructure,
      items: prev.items.map((raw) =>
        convertCustomItemStructure(raw as ResumeCustomItem, nextStructure),
      ),
    }));
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const p = quickPrimary.trim();
    const s = quickSecondary.trim();
    const t = quickTertiary.trim();
    if (!p && !s && !t) return;

    if (structure === "tags") {
      const tokens = (s || p)
        .split(/[,;]+/)
        .map((tok) => tok.trim())
        .filter(Boolean);
      const groupName = s ? p : "";
      if (tokens.length === 0 && !groupName) return;

      onUpdateSection((prev) => {
        const items = [...(prev.items as ResumeCustomItem[])];
        const firstTagsIdx = !groupName
          ? items.findIndex((it) => it.structure === "tags")
          : items.findIndex(
              (it) =>
                it.structure === "tags" &&
                (it.groupName ?? "").trim().toLowerCase() ===
                  groupName.toLowerCase(),
            );
        if (firstTagsIdx >= 0) {
          const target = items[firstTagsIdx];
          const existing = new Set(
            (target.tagNames ?? []).map((tok) => tok.toLowerCase()),
          );
          const merged = [
            ...(target.tagNames ?? []),
            ...tokens.filter((tok) => !existing.has(tok.toLowerCase())),
          ];
          items[firstTagsIdx] = { ...target, tagNames: merged };
          return { ...prev, items };
        }
        const created: ResumeCustomItem = {
          id: dossierUid("rit"),
          linkWithBio: false,
          structure: "tags",
          groupName:
            groupName ||
            (sec.customPresetId === "hobbies" ? "Interests" : sec.title),
          tagNames: tokens,
        };
        onQuickCreatedItem?.(created.id);
        return { ...prev, items: [...items, created] };
      });
      setQuickPrimary("");
      setQuickSecondary("");
      setQuickTertiary("");
      return;
    }

    if (structure === "kv") {
      const created: ResumeCustomItem = {
        id: dossierUid("rit"),
        linkWithBio: false,
        structure: "kv",
        label: p,
        value: s,
        detail: t,
      };
      onUpdateSection((prev) => ({ ...prev, items: [...prev.items, created] }));
      onQuickCreatedItem?.(created.id);
      setQuickPrimary("");
      setQuickSecondary("");
      setQuickTertiary("");
      return;
    }

    if (structure === "prose") {
      const created: ResumeCustomItem = {
        id: dossierUid("rit"),
        linkWithBio: false,
        structure: "prose",
        heading: p,
        body: s,
      };
      onUpdateSection((prev) => ({ ...prev, items: [...prev.items, created] }));
      onQuickCreatedItem?.(created.id);
      setQuickPrimary("");
      setQuickSecondary("");
      setQuickTertiary("");
      return;
    }

    const created: ResumeCustomItem = {
      id: dossierUid("rit"),
      linkWithBio: false,
      structure: "entries",
      title: p,
      subtitle: s,
      dates: t,
      bullets: [],
    };
    onUpdateSection((prev) => ({ ...prev, items: [...prev.items, created] }));
    onQuickCreatedItem?.(created.id);
    setQuickPrimary("");
    setQuickSecondary("");
    setQuickTertiary("");
  };

  const primaryInputLabel =
    structure === "entries"
      ? fields.primaryLabel
      : structure === "tags"
        ? "Group Name (optional)"
        : structure === "kv"
          ? "Label"
          : "Heading";

  const secondaryInputLabel =
    structure === "entries"
      ? fields.secondaryLabel
      : structure === "tags"
        ? "Tags (comma-separated)"
        : structure === "kv"
          ? "Value"
          : "Body Text";

  return (
    <div
      className="rounded-xl border overflow-hidden"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Clean Tabbed Toolbar Header */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="inline-flex items-center rounded-lg border p-0.5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              { id: "quick-add", label: "Quick Add", icon: Plus },
              { id: "format", label: "Format & Layout", icon: SlidersHorizontal },
              { id: "actions", label: "Bio & Actions", icon: Sparkles },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px]" style={{ color: "var(--text-muted)" }}>
          <span>
            Format:{" "}
            <strong style={{ color: "var(--text-primary)" }}>
              {structure === "entries"
                ? "Timeline"
                : structure === "tags"
                  ? "Tag Chips"
                  : structure === "kv"
                    ? "Key-Value"
                    : "Freeform Note"}
            </strong>
          </span>
          {twoColumn && (
            <button
              type="button"
              onClick={() =>
                onUpdateSection((prev) => ({
                  ...prev,
                  column: prev.column === "side" ? "main" : "side",
                }))
              }
              className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title="Move section between Main and Sidebar columns"
            >
              <Columns2 className="w-3 h-3" />
              <span>{sec.column === "side" ? "Sidebar" : "Main Col"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab Body */}
      <div className="p-3">
        {activeTab === "quick-add" && (
          <form onSubmit={handleQuickAdd} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label
                  className="block text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  {primaryInputLabel}
                </label>
                <input
                  type="text"
                  value={quickPrimary}
                  onChange={(e) => setQuickPrimary(e.target.value)}
                  placeholder={fields.quickAddPrimaryPlaceholder}
                  className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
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
                  {secondaryInputLabel}
                </label>
                <input
                  type="text"
                  value={quickSecondary}
                  onChange={(e) => setQuickSecondary(e.target.value)}
                  placeholder={
                    structure === "tags"
                      ? "e.g. Figma, Linear, Notion"
                      : fields.quickAddSecondaryPlaceholder || "Value or context..."
                  }
                  className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>
            </div>

            {(structure === "entries" || structure === "kv") && (
              <div className="space-y-1">
                <label
                  className="block text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  {structure === "entries" ? fields.tertiaryLabel : "Detail (optional)"}
                </label>
                <input
                  type="text"
                  value={quickTertiary}
                  onChange={(e) => setQuickTertiary(e.target.value)}
                  placeholder={
                    fields.tertiaryPlaceholder ||
                    (structure === "entries" ? "e.g. 2024 – Present" : "Extra context...")
                  }
                  className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Entry</span>
              </button>
            </div>
          </form>
        )}

        {activeTab === "format" && (
          <div className="space-y-3">
            {/* Structure Switcher (lossless conversion) */}
            <div className="space-y-1.5">
              <div
                className="text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Entry Structure (preserves existing text)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {BLANK_CUSTOM_STRUCTURES.map((st) => {
                  const active = structure === st.structure;
                  const shortLabel =
                    st.structure === "entries"
                      ? "Timeline"
                      : st.structure === "tags"
                        ? "Tag Chips"
                        : st.structure === "kv"
                          ? "Key-Value"
                          : "Freeform Note";
                  return (
                    <button
                      key={st.structure}
                      type="button"
                      onClick={() => handleSwitchStructure(st.structure)}
                      className="h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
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
                      {shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paper Layout */}
            <div className="space-y-1.5">
              <div
                className="text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Paper Layout
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {(
                  [
                    { id: "list", label: "List" },
                    { id: "grid", label: "Grid" },
                    { id: "chips", label: "Chips" },
                    { id: "table", label: "Table" },
                    { id: "prose", label: "Prose" },
                  ] as const
                ).map((opt) => {
                  const active = layout === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        patchConfig({
                          layout: opt.id,
                          columns:
                            opt.id === "grid" && columns === 1 ? 2 : columns,
                        })
                      }
                      className="h-7 px-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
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
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* 1-4 Column Selector */}
              <div className="space-y-1">
                <div
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Grid Columns
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {([1, 2, 3, 4] as const).map((colCount) => {
                    const active = columns === colCount;
                    return (
                      <button
                        key={colCount}
                        type="button"
                        onClick={() => patchConfig({ columns: colCount })}
                        className="h-7 px-2 rounded-md border text-[11px] font-medium cursor-pointer tabular-nums"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-canvas)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {colCount} Col
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Inline Item Separator */}
              <div className="space-y-1">
                <div
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Inline Separator
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: "comma", label: ", Comma" },
                      { id: "dot", label: "· Dot" },
                      { id: "pipe", label: "| Pipe" },
                      { id: "slash", label: "/ Slash" },
                    ] as const
                  ).map((opt) => {
                    const active = separator === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => patchConfig({ separator: opt.id })}
                        className="h-7 px-1.5 rounded-md border text-[11px] font-medium cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-canvas)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Field Visibility Toggles */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => patchConfig({ showDates: !showDates })}
                className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: showDates
                    ? "var(--accent-soft)"
                    : "var(--bg-canvas)",
                  borderColor: showDates
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: showDates ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Calendar className="w-3 h-3" />
                <span>Dates / Detail: {showDates ? "On" : "Off"}</span>
              </button>

              <button
                type="button"
                onClick={() => patchConfig({ showSubtitles: !showSubtitles })}
                className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: showSubtitles
                    ? "var(--accent-soft)"
                    : "var(--bg-canvas)",
                  borderColor: showSubtitles
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: showSubtitles
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <Subtitles className="w-3 h-3" />
                <span>Subtitles / Values: {showSubtitles ? "On" : "Off"}</span>
              </button>

              {structure === "entries" && (
                <button
                  type="button"
                  onClick={() => patchConfig({ showBullets: !showBullets })}
                  className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: showBullets
                      ? "var(--accent-soft)"
                      : "var(--bg-canvas)",
                    borderColor: showBullets
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: showBullets
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  <List className="w-3 h-3" />
                  <span>Bullets: {showBullets ? "On" : "Off"}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === "actions" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs" style={{ color: "var(--text-muted)" }}>
              Save custom entries into your reusable Career Bio or duplicate this section.
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <DossierToolbarBtn
                size="sm"
                onClick={onSaveSectionToBio}
                title="Save this section and its items into Bio View"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save to Bio</span>
              </DossierToolbarBtn>

              <DossierToolbarBtn
                size="sm"
                onClick={onDuplicateSection}
                title="Duplicate this custom section"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate Section</span>
              </DossierToolbarBtn>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
