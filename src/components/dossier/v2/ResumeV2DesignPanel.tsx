import React, { useMemo, useState } from "react";
import {
  Code2,
  GripVertical,
  LayoutTemplate,
  Palette,
  Plus,
  RotateCcw,
  Trash2,
  Type,
} from "lucide-react";
import type {
  DossierResume,
  ResumeV2Metadata,
  ResumeV2TemplateId,
} from "../../../types/dossier";
import { ensureResumeV2Metadata } from "../../../lib/dossierUtils";
import { useDossierDnd } from "../useDossierDnd";
import { DossierDragFloatingPill, DossierInsertionLine } from "../DossierUi";
import {
  RESUME_V2_TEMPLATES,
  ResumeV2TemplateThumbnail,
} from "./ResumeV2Templates";
import {
  ensureGoogleFontLoaded,
  RESUME_V2_FONTS,
  RESUME_V2_THEME_SWATCHES,
} from "./v2FontsAndCss";

type DesignSubTab = "theme" | "layout" | "css";

interface ResumeV2DesignPanelProps {
  resume: DossierResume;
  onSelectTemplate: (templateId: ResumeV2TemplateId) => void;
  onUpdateV2: (updater: (prev: ResumeV2Metadata) => ResumeV2Metadata) => void;
  onUpdateLayout: (nextLayout: string[][][]) => void;
  onResetLayout: () => void;
}

export const ResumeV2DesignPanel: React.FC<ResumeV2DesignPanelProps> = ({
  resume,
  onSelectTemplate,
  onUpdateV2,
  onUpdateLayout,
  onResetLayout,
}) => {
  const v2 = useMemo(() => ensureResumeV2Metadata(resume), [resume]);
  const [subTab, setSubTab] = useState<DesignSubTab>("theme");
  const [advancedCssEnabled, setAdvancedCssEnabled] = useState(
    () => Boolean(v2.customCss?.trim()),
  );

  const sectionMap = useMemo(
    () => new Map(resume.sections.map((s) => [s.id, s])),
    [resume.sections],
  );

  const layoutDnd = useDossierDnd({
    acceptDrop: (_drag, targetContainerId) =>
      targetContainerId.startsWith("v2col:"),
    onCommitDrop: (dragItem, target) => {
      const parseCol = (cid: string): [number, number] | null => {
        const m = cid.match(/^v2col:(\d+):(\d+)$/);
        if (!m) return null;
        return [Number(m[1]), Number(m[2])];
      };
      const targetCoords = parseCol(target.containerId);
      if (!targetCoords) return;

      const nextLayout = v2.layout.map((page) => [
        [...(page[0] ?? [])],
        [...(page[1] ?? [])],
      ]);

      for (const page of nextLayout) {
        page[0] = page[0].filter((id) => id !== dragItem.id);
        page[1] = page[1].filter((id) => id !== dragItem.id);
      }

      const [tPage, tCol] = targetCoords;
      if (!nextLayout[tPage]) return;
      const destArr = nextLayout[tPage][tCol];
      if (!destArr) return;

      if (target.type === "container") {
        destArr.push(dragItem.id);
      } else {
        const idx = destArr.indexOf(target.targetId);
        if (idx < 0) destArr.push(dragItem.id);
        else destArr.splice(target.position === "before" ? idx : idx + 1, 0, dragItem.id);
      }

      onUpdateLayout(nextLayout);
    },
  });

  useMemo(() => {
    v2.layout.forEach((pageCols, pageIdx) => {
      [0, 1].forEach((colIdx) => {
        const cid = `v2col:${pageIdx}:${colIdx}`;
        layoutDnd.setContainerAxis(cid, "vertical");
        layoutDnd.setContainerOrder(cid, pageCols[colIdx] ?? []);
      });
    });
  }, [v2.layout, layoutDnd]);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Sub-tabs: Theme | Layout | CSS */}
      <div
        className="shrink-0 px-3 pt-2 border-b flex items-center gap-1"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        {(
          [
            { id: "theme", label: "Theme" },
            { id: "layout", label: "Layout" },
            { id: "css", label: "CSS" },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className="h-8 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer"
              style={{
                borderColor: active ? "var(--accent)" : "transparent",
                color: active ? "var(--text-primary)" : "var(--text-muted)",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Sub-tab body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-6">
        {subTab === "theme" && (
          <>
            {/* Templates */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <LayoutTemplate
                  className="w-3.5 h-3.5"
                  style={{ color: "var(--accent)" }}
                />
                <span>Templates</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {RESUME_V2_TEMPLATES.map((tpl) => {
                  const active = v2.template === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onSelectTemplate(tpl.id)}
                      className="text-left rounded-xl border p-2 space-y-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      }}
                    >
                      <ResumeV2TemplateThumbnail
                        tpl={tpl}
                        active={active}
                        primaryColor={v2.theme.primary}
                      />
                      <div>
                        <div
                          className="text-xs font-semibold truncate"
                          style={{
                            color: active
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          {tpl.name}
                        </div>
                        <div
                          className="text-[10px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {tpl.tagline}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Colors */}
            <section
              className="pt-5 border-t space-y-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Palette
                  className="w-3.5 h-3.5"
                  style={{ color: "var(--accent)" }}
                />
                <span>Colors</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {RESUME_V2_THEME_SWATCHES.map((hex) => {
                  const active =
                    v2.theme.primary.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        onUpdateV2((prev) => ({
                          ...prev,
                          theme: { ...prev.theme, primary: hex },
                        }))
                      }
                      className="w-6 h-6 rounded-md border cursor-pointer transition-transform hover:scale-105"
                      style={{
                        backgroundColor: hex,
                        borderColor: active ? "#ffffff" : "rgba(0,0,0,0.18)",
                        boxShadow: active ? `0 0 0 2px ${hex}` : "none",
                      }}
                      title={hex}
                      aria-label={`Select accent ${hex}`}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: "primary", label: "Accent" },
                    { key: "text", label: "Text" },
                    { key: "background", label: "Paper" },
                  ] as const
                ).map(({ key, label }) => (
                  <label key={key} className="space-y-1 block cursor-pointer">
                    <span
                      className="block text-[10px] font-medium"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {label}
                    </span>
                    <div
                      className="h-8 px-1.5 rounded-lg border flex items-center gap-1.5"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <input
                        type="color"
                        value={v2.theme[key]}
                        onChange={(e) =>
                          onUpdateV2((prev) => ({
                            ...prev,
                            theme: { ...prev.theme, [key]: e.target.value },
                          }))
                        }
                        className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                      />
                      <span className="text-[10px] font-mono truncate">
                        {v2.theme[key]}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            </section>

            {/* Typography & Page */}
            <section
              className="pt-5 border-t space-y-3.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Type
                  className="w-3.5 h-3.5"
                  style={{ color: "var(--accent)" }}
                />
                <span>Typography &amp; Page</span>
              </div>

              <div className="space-y-1">
                <label
                  className="block text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Font Family
                </label>
                <select
                  value={v2.typography.fontFamily}
                  onChange={(e) => {
                    const family = e.target.value;
                    ensureGoogleFontLoaded(family);
                    onUpdateV2((prev) => ({
                      ...prev,
                      typography: { ...prev.typography, fontFamily: family },
                    }));
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border text-xs cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {RESUME_V2_FONTS.map((f) => (
                    <option key={f.family} value={f.family}>
                      {f.label} ({f.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: "var(--text-muted)" }}>Font Size</span>
                  <span className="font-semibold tabular-nums">
                    {v2.typography.fontSizePt}pt
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={14}
                  step={0.5}
                  value={v2.typography.fontSizePt}
                  onChange={(e) =>
                    onUpdateV2((prev) => ({
                      ...prev,
                      typography: {
                        ...prev.typography,
                        fontSizePt: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: "var(--text-muted)" }}>Line Height</span>
                  <span className="font-semibold tabular-nums">
                    {v2.typography.lineHeight.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={1.15}
                  max={1.85}
                  step={0.05}
                  value={v2.typography.lineHeight}
                  onChange={(e) =>
                    onUpdateV2((prev) => ({
                      ...prev,
                      typography: {
                        ...prev.typography,
                        lineHeight: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: "var(--text-muted)" }}>Page Margin</span>
                  <span className="font-semibold tabular-nums">
                    {v2.marginMm} mm
                  </span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={26}
                  step={1}
                  value={v2.marginMm}
                  onChange={(e) =>
                    onUpdateV2((prev) => ({
                      ...prev,
                      marginMm: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                {(
                  [
                    { id: "a4", label: "A4 (210×297)" },
                    { id: "letter", label: "Letter (8.5×11)" },
                  ] as const
                ).map((opt) => {
                  const active = v2.pageFormat === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateV2((prev) => ({ ...prev, pageFormat: opt.id }))
                      }
                      className="h-8 px-2 rounded-lg border text-[11px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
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

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={v2.typography.hideIcons}
                    onChange={(e) =>
                      onUpdateV2((prev) => ({
                        ...prev,
                        typography: {
                          ...prev.typography,
                          hideIcons: e.target.checked,
                        },
                      }))
                    }
                    className="accent-[var(--accent)]"
                  />
                  <span>Hide Icons</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={v2.typography.underlineLinks}
                    onChange={(e) =>
                      onUpdateV2((prev) => ({
                        ...prev,
                        typography: {
                          ...prev.typography,
                          underlineLinks: e.target.checked,
                        },
                      }))
                    }
                    className="accent-[var(--accent)]"
                  />
                  <span>Underline Links</span>
                </label>
              </div>
            </section>
          </>
        )}

        {subTab === "layout" && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold">Page Column Layout</div>
                <p
                  className="text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  Drag sections between Main and Sidebar or across pages.
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onResetLayout}
                  className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateLayout([...v2.layout, [[], []]])}
                  className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--accent)",
                  }}
                >
                  <Plus className="w-3 h-3" />
                  <span>Page</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {v2.layout.map((pageCols, pageIdx) => (
                <div
                  key={pageIdx}
                  className="rounded-xl border p-3 space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-semibold tabular-nums"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Page {pageIdx + 1}
                    </span>
                    {v2.layout.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const removed = v2.layout[pageIdx];
                          const remaining = v2.layout.filter(
                            (_, i) => i !== pageIdx,
                          );
                          remaining[0][0] = [
                            ...(remaining[0][0] ?? []),
                            ...(removed[0] ?? []),
                          ];
                          remaining[0][1] = [
                            ...(remaining[0][1] ?? []),
                            ...(removed[1] ?? []),
                          ];
                          onUpdateLayout(remaining);
                        }}
                        className="h-6 w-6 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{ color: "var(--text-muted)" }}
                        title="Remove page"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { colIdx: 0, label: "Main" },
                        { colIdx: 1, label: "Sidebar" },
                      ] as const
                    ).map(({ colIdx, label }) => {
                      const containerId = `v2col:${pageIdx}:${colIdx}`;
                      const secIds = pageCols[colIdx] ?? [];
                      const isHot =
                        layoutDnd.dropTarget?.type === "container" &&
                        layoutDnd.dropTarget.containerId === containerId;

                      return (
                        <div
                          key={colIdx}
                          ref={(el) =>
                            layoutDnd.registerContainerRef(containerId, el)
                          }
                          className="rounded-lg border p-1.5 min-h-[84px] flex flex-col gap-1 transition-colors"
                          style={{
                            backgroundColor: isHot
                              ? "var(--accent-soft)"
                              : "var(--bg-canvas)",
                            borderColor: isHot
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                          }}
                        >
                          <div
                            className="text-[10px] font-semibold uppercase tracking-wider px-1"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {label}
                          </div>

                          {secIds.length === 0 ? (
                            <div
                              className="flex-1 flex items-center justify-center text-[10px] italic"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Drop here
                            </div>
                          ) : (
                            secIds.map((secId) => {
                              const sec = sectionMap.get(secId);
                              if (!sec) return null;
                              const isDragging =
                                layoutDnd.activeDrag?.item.id === sec.id;
                              const insertionPos =
                                layoutDnd.dropTarget?.type === "item" &&
                                layoutDnd.dropTarget.containerId ===
                                  containerId &&
                                layoutDnd.dropTarget.targetId === sec.id
                                  ? layoutDnd.dropTarget.position
                                  : null;
                              return (
                                <div
                                  key={sec.id}
                                  ref={(el) =>
                                    layoutDnd.registerItemRef(
                                      containerId,
                                      sec.id,
                                      el,
                                    )
                                  }
                                  {...layoutDnd.getGripProps({
                                    id: sec.id,
                                    containerId,
                                    kind: "v2-layout-sec",
                                    label: sec.title,
                                  })}
                                  className="relative px-2 py-1.5 rounded-md border text-[11px] font-medium flex items-center gap-1 cursor-grab active:cursor-grabbing select-none"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                    opacity: isDragging
                                      ? 0.35
                                      : sec.hidden
                                        ? 0.5
                                        : 1,
                                  }}
                                >
                                  <DossierInsertionLine
                                    position={insertionPos}
                                  />
                                  <GripVertical
                                    className="w-3 h-3 shrink-0"
                                    style={{ color: "var(--text-muted)" }}
                                  />
                                  <span className="truncate">{sec.title}</span>
                                </div>
                              );
                            })
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {subTab === "css" && (
          <section className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Code2
                    className="w-3.5 h-3.5"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>Advanced Custom CSS</span>
                </div>
                <p
                  className="text-[11px] leading-relaxed"
                  style={{ color: "var(--text-muted)" }}
                >
                  Fine-tune typography, rules, or spacing safely scoped under{" "}
                  <code>.resume-artboard[data-resume-id]</code>.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={advancedCssEnabled}
                onClick={() => setAdvancedCssEnabled((v) => !v)}
                className="relative w-9 h-5 rounded-full transition-colors cursor-pointer shrink-0 mt-0.5"
                style={{
                  backgroundColor: advancedCssEnabled
                    ? "var(--accent)"
                    : "var(--border-strong)",
                }}
              >
                <span
                  className="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform"
                  style={{
                    left: advancedCssEnabled ? "18px" : "2px",
                  }}
                />
              </button>
            </div>

            {advancedCssEnabled ? (
              <div className="space-y-2">
                <textarea
                  rows={12}
                  value={v2.customCss}
                  onChange={(e) =>
                    onUpdateV2((prev) => ({
                      ...prev,
                      customCss: e.target.value,
                    }))
                  }
                  placeholder={`.resume-v2-section-heading {\n  letter-spacing: 0.12em;\n}`}
                  className="w-full p-3 rounded-xl border font-mono text-[11px] leading-relaxed focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                {v2.customCss && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateV2((prev) => ({ ...prev, customCss: "" }))
                    }
                    className="text-xs cursor-pointer hover:opacity-80"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Clear custom CSS
                  </button>
                )}
              </div>
            ) : (
              <div
                className="rounded-xl border border-dashed p-4 text-xs leading-relaxed"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                Custom CSS is hidden to keep the editor calm. Toggle Advanced
                on if you want to override template styles directly.
              </div>
            )}
          </section>
        )}
      </div>

      <DossierDragFloatingPill activeDrag={layoutDnd.activeDrag} />
    </div>
  );
};
