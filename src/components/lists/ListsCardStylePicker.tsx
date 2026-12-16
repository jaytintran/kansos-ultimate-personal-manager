import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Palette } from "lucide-react";

export type ListsCardStyle = "editorial" | "gallery" | "bento" | "quiet";

export interface ListsCardStyleMeta {
  id: ListsCardStyle;
  label: string;
  tagline: string;
}

export const LISTS_CARD_STYLE_OPTIONS: ListsCardStyleMeta[] = [
  {
    id: "editorial",
    label: "Editorial Index",
    tagline: "Adaptive cover & clean metadata",
  },
  {
    id: "gallery",
    label: "Visual Cover",
    tagline: "Poster header & showcase grid",
  },
  {
    id: "bento",
    label: "Compact Tile",
    tagline: "Left content & right square cover",
  },
  {
    id: "quiet",
    label: "Quiet Focus",
    tagline: "Airy editorial with quiet controls",
  },
];

export function normalizeListsCardStyle(raw: unknown): ListsCardStyle {
  if (
    raw === "editorial" ||
    raw === "gallery" ||
    raw === "bento" ||
    raw === "quiet"
  ) {
    return raw;
  }
  return "editorial";
}

const StyleMiniature: React.FC<{
  styleId: ListsCardStyle;
  active: boolean;
}> = ({ styleId, active }) => {
  const accentLine = active ? "var(--accent)" : "var(--border-strong)";
  const mutedLine = active
    ? "color-mix(in srgb, var(--accent) 45%, transparent)"
    : "var(--border-subtle)";
  const mediaFill = active
    ? "color-mix(in srgb, var(--accent) 16%, transparent)"
    : "var(--bg-surface-subtle)";

  if (styleId === "editorial") {
    return (
      <div
        className="w-full h-11 rounded-md border p-1.5 flex flex-col justify-between"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: active ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: accentLine }}
            />
            <span
              className="h-1 w-6 rounded-full"
              style={{ backgroundColor: mutedLine }}
            />
          </div>
          <span
            className="h-1 w-3 rounded-full"
            style={{ backgroundColor: mutedLine }}
          />
        </div>
        <div className="space-y-1">
          <div
            className="h-1.5 w-4/5 rounded-full"
            style={{ backgroundColor: accentLine }}
          />
          <div
            className="h-1 w-3/5 rounded-full"
            style={{ backgroundColor: mutedLine }}
          />
        </div>
        <div
          className="pt-1 border-t flex items-center gap-1"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span
            className="h-1 w-4 rounded-full"
            style={{ backgroundColor: mutedLine }}
          />
          <span
            className="h-1 w-3 rounded-full"
            style={{ backgroundColor: mutedLine }}
          />
        </div>
      </div>
    );
  }

  if (styleId === "gallery") {
    return (
      <div
        className="w-full h-11 rounded-md border overflow-hidden flex flex-col"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: active ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        <div
          className="h-5 w-full border-b flex items-center px-1.5"
          style={{
            backgroundColor: mediaFill,
            borderColor: "var(--border-subtle)",
          }}
        >
          <span
            className="h-1 w-5 rounded-full"
            style={{ backgroundColor: accentLine }}
          />
        </div>
        <div className="p-1.5 flex-1 flex flex-col justify-between">
          <div
            className="h-1.5 w-3/4 rounded-full"
            style={{ backgroundColor: accentLine }}
          />
          <div
            className="h-1 w-1/2 rounded-full"
            style={{ backgroundColor: mutedLine }}
          />
        </div>
      </div>
    );
  }

  if (styleId === "bento") {
    return (
      <div
        className="w-full h-11 rounded-md border p-1.5 flex items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: active ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        <div className="flex-1 min-w-0 space-y-1.5">
          <div
            className="h-1.5 w-full rounded-full"
            style={{ backgroundColor: accentLine }}
          />
          <div
            className="h-1 w-2/3 rounded-full"
            style={{ backgroundColor: mutedLine }}
          />
        </div>
        <div
          className="w-7 h-7 rounded border border-dashed shrink-0 flex items-center justify-center"
          style={{
            backgroundColor: mediaFill,
            borderColor: accentLine,
          }}
        >
          <span
            className="w-2 h-2 rounded-full opacity-70"
            style={{ backgroundColor: accentLine }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full h-11 rounded-md border p-2.5 flex flex-col justify-between"
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-1.5">
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0 opacity-65"
          style={{ backgroundColor: accentLine }}
        />
        <span
          className="h-1.5 w-3/4 rounded-full"
          style={{ backgroundColor: accentLine }}
        />
      </div>
      <div
        className="h-1 w-1/2 rounded-full opacity-75"
        style={{ backgroundColor: mutedLine }}
      />
    </div>
  );
};

interface ListsCardStylePickerProps {
  value: ListsCardStyle;
  onChange: (next: ListsCardStyle) => void;
  compact?: boolean;
}

export const ListsCardStylePicker: React.FC<ListsCardStylePickerProps> = ({
  value,
  onChange,
  compact = false,
}) => {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {LISTS_CARD_STYLE_OPTIONS.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            className={`text-left rounded-xl border transition-colors cursor-pointer ${
              compact ? "p-2 space-y-1.5" : "p-2.5 space-y-2"
            }`}
            style={{
              backgroundColor: active
                ? "var(--accent-soft)"
                : "var(--bg-surface)",
              borderColor: active ? "var(--accent)" : "var(--border-subtle)",
            }}
          >
            <StyleMiniature styleId={opt.id} active={active} />
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span
                  className="text-[11px] font-semibold truncate"
                  style={{
                    color: active ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  {opt.label}
                </span>
                {active && (
                  <Check
                    className="w-3 h-3 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                )}
              </div>
              {!compact && (
                <div
                  className="text-[10px] leading-tight truncate mt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  {opt.tagline}
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
};

interface ListsCardStyleMenuProps {
  value: ListsCardStyle;
  onChange: (next: ListsCardStyle) => void;
}

export const ListsCardStyleMenu: React.FC<ListsCardStyleMenuProps> = ({
  value,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const currentMeta =
    LISTS_CARD_STYLE_OPTIONS.find((o) => o.id === value) ??
    LISTS_CARD_STYLE_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Choose card design preset"
        className="h-9 lg:h-8 px-2.5 rounded-xl lg:rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap shrink-0"
        style={{
          backgroundColor: open ? "var(--accent-soft)" : "var(--bg-surface)",
          borderColor: open ? "var(--accent)" : "var(--border-subtle)",
          color: open ? "var(--accent)" : "var(--text-secondary)",
        }}
      >
        <Palette className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{currentMeta.label}</span>
        <span className="sm:hidden">Style</span>
        <ChevronDown className="w-3 h-3 opacity-65 shrink-0" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Card design style"
            className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 bottom-3 sm:bottom-auto sm:top-9 z-40 sm:w-[320px] rounded-2xl border p-3 space-y-2.5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-xs font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Card Design
              </span>
              <span
                className="text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                Live preview
              </span>
            </div>
            <ListsCardStylePicker
              value={value}
              onChange={(next) => {
                onChange(next);
                setOpen(false);
              }}
            />
          </div>
        </>
      )}
    </div>
  );
};
