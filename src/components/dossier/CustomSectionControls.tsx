import React, { useState } from "react";
import {
  BookmarkPlus,
  Calendar,
  Columns2,
  Copy,
  List,
  Plus,
  SlidersHorizontal,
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
  const [displayOpen, setDisplayOpen] = useState(false);
  const [quickPrimary, setQuickPrimary] = useState("");
  const [quickSecondary, setQuickSecondary] = useState("");

  const structure = sec.customStructure ?? "entries";
  const cfg = sec.customConfig ?? {};
  const layout: ResumeCustomDisplayLayout = cfg.layout ?? "list";
  const columns = cfg.columns ?? 1;
  const separator: ResumeSkillSeparator = cfg.separator ?? "comma";
  const showDates = cfg.showDates ?? true;
  const showSubtitles = cfg.showSubtitles ?? true;
  const showBullets = cfg.showBullets ?? true;

  const fields = getCustomFieldLabels(sec.customPresetId, sec.title);

  const patchConfig = (patch: Partial<ResumeCustomSectionConfig>) => {
    onUpdateSection((prev) => ({
      ...prev,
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
    if (!p && !s) return;

    if (structure === "tags") {
      const tokens = p
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      if (tokens.length === 0) return;

      onUpdateSection((prev) => {
        const items = [...(prev.items as ResumeCustomItem[])];
        const firstTagsIdx = items.findIndex((it) => it.structure === "tags");
        if (firstTagsIdx >= 0) {
          const target = items[firstTagsIdx];
          const existing = new Set(
            (target.tagNames ?? []).map((t) => t.toLowerCase()),
          );
          const merged = [
            ...(target.tagNames ?? []),
            ...tokens.filter((t) => !existing.has(t.toLowerCase())),
          ];
          items[firstTagsIdx] = { ...target, tagNames: merged };
          return { ...prev, items };
        }
        const created: ResumeCustomItem = {
          id: dossierUid("rit"),
          linkWithBio: false,
          structure: "tags",
          groupName: sec.customPresetId === "hobbies" ? "Interests" : sec.title,
          tagNames: tokens,
        };
        onQuickCreatedItem?.(created.id);
        return { ...prev, items: [...items, created] };
      });
      setQuickPrimary("");
      return;
    }

    if (structure === "kv") {
      const created: ResumeCustomItem = {
        id: dossierUid("rit"),
        linkWithBio: false,
        structure: "kv",
        label: p,
        value: s,
        detail: "",
      };
      onUpdateSection((prev) => ({ ...prev, items: [...prev.items, created] }));
      onQuickCreatedItem?.(created.id);
      setQuickPrimary("");
      setQuickSecondary("");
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
      return;
    }

    const created: ResumeCustomItem = {
      id: dossierUid("rit"),
      linkWithBio: false,
      structure: "entries",
      title: p,
      subtitle: s,
      dates: "",
      bullets: [],
    };
    onUpdateSection((prev) => ({ ...prev, items: [...prev.items, created] }));
    onQuickCreatedItem?.(created.id);
    setQuickPrimary("");
    setQuickSecondary("");
  };

  return (
    <div
      className="rounded-lg border p-3 space-y-2.5"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Quick-Add Inline Bar */}
      <form
        onSubmit={handleQuickAdd}
        className="flex flex-wrap sm:flex-nowrap items-center gap-1.5"
      >
        <input
          type="text"
          value={quickPrimary}
          onChange={(e) => setQuickPrimary(e.target.value)}
          placeholder={fields.quickAddPrimaryPlaceholder}
          className="flex-1 min-w-[140px] h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        />
        {structure !== "tags" && (
          <input
            type="text"
            value={quickSecondary}
            onChange={(e) => setQuickSecondary(e.target.value)}
            placeholder={fields.quickAddSecondaryPlaceholder || "Detail"}
            className="w-full sm:w-36 h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          />
        )}
        <button
          type="submit"
          className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add</span>
        </button>
      </form>

      {/* Behavior & Structure Row */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Structure Switcher (lossless conversion) */}
          <div
            className="inline-flex items-center rounded-lg border p-0.5"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
            title="Switch entry format without losing existing text"
          >
            {BLANK_CUSTOM_STRUCTURES.map((st) => {
              const active = structure === st.structure;
              const shortLabel =
                st.structure === "entries"
                  ? "Timeline"
                  : st.structure === "tags"
                    ? "Tags"
                    : st.structure === "kv"
                      ? "Pairs"
                      : "Note";
              return (
                <button
                  key={st.structure}
                  type="button"
                  onClick={() => handleSwitchStructure(st.structure)}
                  className="h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active
                      ? "var(--bg-surface)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-muted)",
                    boxShadow: active
                      ? "0 1px 2px rgba(0,0,0,0.06)"
                      : "none",
                  }}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>

          {twoColumn && (
            <DossierToolbarBtn
              size="sm"
              active={sec.column === "side"}
              onClick={() =>
                onUpdateSection((prev) => ({
                  ...prev,
                  column: prev.column === "side" ? "main" : "side",
                }))
              }
              title="Move section between Main and Sidebar columns"
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>{sec.column === "side" ? "Sidebar" : "Main Col"}</span>
            </DossierToolbarBtn>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <DossierToolbarBtn
            size="sm"
            active={displayOpen}
            onClick={() => setDisplayOpen((v) => !v)}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Display: {layout}</span>
          </DossierToolbarBtn>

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
            <span className="hidden sm:inline">Duplicate</span>
          </DossierToolbarBtn>
        </div>
      </div>

      {/* Collapsible Display & Paper Layout Strip */}
      {displayOpen && (
        <div
          className="pt-2.5 border-t space-y-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="space-y-1">
            <div
              className="text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              Paper Layout
            </div>
            <div className="grid grid-cols-5 gap-1">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* 2-Column Grid Toggle */}
            <div className="space-y-1">
              <div
                className="text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                Columns
              </div>
              <div className="grid grid-cols-2 gap-1">
                {([1, 2] as const).map((colCount) => {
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
                      {colCount === 1 ? "1 Column" : "2 Columns"}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Inline Item Separator */}
            <div className="space-y-1">
              <div
                className="text-[11px]"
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
    </div>
  );
};
