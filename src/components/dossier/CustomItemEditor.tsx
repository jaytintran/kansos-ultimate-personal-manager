import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Plus, X } from "lucide-react";
import type { BioCustomStructure, ResumeBulletItem } from "../../types/dossier";
import type { CustomPresetFieldLabels } from "../../lib/dossierCustomPresets";
import { dossierUid } from "../../lib/dossierUtils";

const GuidedAutoTextarea: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minRows?: number;
}> = ({ value, onChange, placeholder, minRows = 3 }) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  const syncHeight = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minRows * 22)}px`;
  };

  useLayoutEffect(() => {
    syncHeight();
  }, [value, minRows]);

  useEffect(() => {
    window.addEventListener("resize", syncHeight);
    return () => window.removeEventListener("resize", syncHeight);
  }, []);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full px-3 py-2 rounded-lg border text-xs leading-relaxed resize-none overflow-hidden focus:outline-none focus:border-[var(--accent)]"
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: "var(--border-subtle)",
      }}
    />
  );
};

export interface CustomItemEditorValue {
  structure: BioCustomStructure;
  // entries
  title?: string;
  subtitle?: string;
  dates?: string;
  bullets?: ResumeBulletItem[];
  // tags
  groupName?: string;
  tagNames?: string[];
  // prose
  heading?: string;
  body?: string;
  // kv
  label?: string;
  value?: string;
  detail?: string;
}

interface CustomItemEditorProps {
  value: CustomItemEditorValue;
  fields: CustomPresetFieldLabels;
  onChange: (patch: Partial<CustomItemEditorValue>) => void;
  /** Optional custom bullets renderer (e.g. ResumeCockpit bullet hide/reorder) */
  renderBulletsOverride?: () => React.ReactNode;
}

export const CustomItemEditor: React.FC<CustomItemEditorProps> = ({
  value,
  fields,
  onChange,
  renderBulletsOverride,
}) => {
  const [tagDraft, setTagDraft] = useState("");

  if (value.structure === "entries") {
    const bullets = value.bullets ?? [];
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              {fields.primaryLabel || "Title"}
            </label>
            <input
              type="text"
              value={value.title ?? ""}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder={fields.primaryPlaceholder || "Entry title..."}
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
              {fields.secondaryLabel || "Organization / Subtitle"}
            </label>
            <input
              type="text"
              value={value.subtitle ?? ""}
              onChange={(e) => onChange({ subtitle: e.target.value })}
              placeholder={fields.secondaryPlaceholder || "Context or issuer..."}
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
            {fields.tertiaryLabel || "Dates"}
          </label>
          <input
            type="text"
            value={value.dates ?? ""}
            onChange={(e) => onChange({ dates: e.target.value })}
            placeholder={fields.tertiaryPlaceholder || "e.g. 2024 – Present"}
            className="w-full h-9 px-3 rounded-lg border text-xs tabular-nums focus:outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>

        {renderBulletsOverride ? (
          renderBulletsOverride()
        ) : (
          <div className="space-y-1.5">
            <div
              className="text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Detail Bullets
            </div>
            <div className="space-y-1.5">
              {bullets.map((b) => (
                <div key={b.id} className="flex items-center gap-2">
                  <span
                    className="text-xs shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    •
                  </span>
                  <input
                    type="text"
                    value={b.text}
                    onChange={(ev) =>
                      onChange({
                        bullets: bullets.map((x) =>
                          x.id === b.id ? { ...x, text: ev.target.value } : x,
                        ),
                      })
                    }
                    placeholder={fields.bulletPlaceholder || "Achievement or detail..."}
                    className="flex-1 h-8 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        bullets: bullets.filter((x) => x.id !== b.id),
                      })
                    }
                    className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                    title="Remove bullet"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  onChange({
                    bullets: [
                      ...bullets,
                      { id: dossierUid("rb"), text: "", hidden: false },
                    ],
                  })
                }
                className="h-8 px-2.5 rounded-lg border border-dashed text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Bullet</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (value.structure === "tags") {
    const tags = value.tagNames ?? [];
    const commitTagDraft = (raw: string) => {
      const tokens = raw
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (tokens.length === 0) return;
      const existingLower = new Set(tags.map((t) => t.toLowerCase()));
      const additions = tokens.filter((t) => !existingLower.has(t.toLowerCase()));
      if (additions.length > 0) {
        onChange({ tagNames: [...tags, ...additions] });
      }
      setTagDraft("");
    };

    const moveTag = (idx: number, delta: -1 | 1) => {
      const target = idx + delta;
      if (target < 0 || target >= tags.length) return;
      const next = [...tags];
      const [picked] = next.splice(idx, 1);
      next.splice(target, 0, picked);
      onChange({ tagNames: next });
    };

    return (
      <div
        className="rounded-lg border overflow-hidden"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Two-column table header */}
        <div
          className="grid grid-cols-1 md:grid-cols-[200px_1fr] border-b text-[11px] font-medium"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <div className="px-3 py-1.5 md:border-r" style={{ borderColor: "var(--border-subtle)" }}>
            {fields.primaryLabel || "Group Name"}
          </div>
          <div className="px-3 py-1.5">
            {fields.secondaryLabel || "Tag Chips"}
          </div>
        </div>

        {/* Two-column table row */}
        <div className="grid grid-cols-1 md:grid-cols-[200px_1fr]">
          <div
            className="p-2.5 md:border-r flex items-start"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <input
              type="text"
              value={value.groupName ?? ""}
              onChange={(e) => onChange({ groupName: e.target.value })}
              placeholder={fields.primaryPlaceholder || "Group name..."}
              className="w-full h-9 px-2.5 rounded-lg border text-xs font-medium focus:outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          <div className="p-2.5 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {tags.map((tag, idx) => (
                <span
                  key={`${tag}-${idx}`}
                  className="inline-flex items-center gap-1 h-7 pl-2 pr-1 rounded-md border text-xs"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span>{tag}</span>
                  {tags.length > 1 && (
                    <span className="inline-flex items-center">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTag(idx, -1)}
                        className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 cursor-pointer"
                        title="Move left"
                        aria-label={`Move ${tag} left`}
                      >
                        <ArrowLeft className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === tags.length - 1}
                        onClick={() => moveTag(idx, 1)}
                        className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 cursor-pointer"
                        title="Move right"
                        aria-label={`Move ${tag} right`}
                      >
                        <ArrowRight className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ tagNames: tags.filter((_, i) => i !== idx) })
                    }
                    className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    title="Remove chip"
                    aria-label={`Remove ${tag}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}

              <div className="inline-flex items-center gap-1 flex-1 min-w-[170px]">
                <input
                  type="text"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      commitTagDraft(tagDraft);
                    }
                  }}
                  onBlur={() => {
                    if (tagDraft.trim()) commitTagDraft(tagDraft);
                  }}
                  placeholder="+ Add chip (Enter or comma)..."
                  className="flex-1 h-7 px-2.5 rounded-md border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                {tagDraft.trim() && (
                  <button
                    type="button"
                    onClick={() => commitTagDraft(tagDraft)}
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
          </div>
        </div>
      </div>
    );
  }

  if (value.structure === "prose") {
    return (
      <div className="space-y-3">
        <div className="space-y-1">
          <label
            className="block text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            {fields.primaryLabel || "Heading"}
          </label>
          <input
            type="text"
            value={value.heading ?? ""}
            onChange={(e) => onChange({ heading: e.target.value })}
            placeholder={fields.primaryPlaceholder || "Section subheading (optional)..."}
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
            {fields.secondaryLabel || "Body"}
          </label>
          <GuidedAutoTextarea
            value={value.body ?? ""}
            onChange={(body) => onChange({ body })}
            placeholder={
              fields.secondaryPlaceholder ||
              "Write open paragraph text, statement, or notes..."
            }
            minRows={4}
          />
        </div>
      </div>
    );
  }

  // kv: Stacked full-width inputs with explicit field labels
  return (
    <div className="space-y-2.5">
      <div className="space-y-1">
        <label
          className="block text-[11px] font-medium"
          style={{ color: "var(--text-muted)" }}
        >
          {fields.primaryLabel || "Label"}
        </label>
        <input
          type="text"
          value={value.label ?? ""}
          onChange={(e) => onChange({ label: e.target.value })}
          placeholder={fields.primaryPlaceholder || "e.g. Spanish, Clearance, Reference Name..."}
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
          {fields.secondaryLabel || "Value"}
        </label>
        <input
          type="text"
          value={value.value ?? ""}
          onChange={(e) => onChange({ value: e.target.value })}
          placeholder={fields.secondaryPlaceholder || "e.g. Native / Fluent (C1)..."}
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
          {fields.tertiaryLabel || "Detail (optional)"}
        </label>
        <input
          type="text"
          value={value.detail ?? ""}
          onChange={(e) => onChange({ detail: e.target.value })}
          placeholder={fields.tertiaryPlaceholder || "Additional context or note..."}
          className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>
    </div>
  );
};
