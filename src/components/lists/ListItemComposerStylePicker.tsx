import React, { useState } from "react";
import {
  Check,
  Maximize2,
  Monitor,
  PanelRight,
  PlusCircle,
  Smartphone,
  Square,
  Zap,
} from "lucide-react";
import {
  DESKTOP_NEW_LIST_ITEM_OPTIONS,
  DesktopNewListItemUiMode,
  ListItemComposerPreferences,
  MOBILE_NEW_LIST_ITEM_OPTIONS,
  MobileNewListItemUiMode,
} from "../../lib/listItemComposerPrefs";

interface ListItemComposerStylePickerProps {
  prefs: ListItemComposerPreferences;
  onChangePrefs: (next: ListItemComposerPreferences) => void;
  defaultScope?: "desktop" | "mobile";
  compact?: boolean;
}

function getDesktopIcon(id: DesktopNewListItemUiMode) {
  switch (id) {
    case "quick-bar":
      return Zap;
    case "modal":
      return Square;
    case "drawer":
      return PanelRight;
    case "full-tab":
      return Maximize2;
    case "instant":
      return PlusCircle;
  }
}

function getMobileIcon(id: MobileNewListItemUiMode) {
  switch (id) {
    case "sheet":
      return PanelRight;
    case "quick-dock":
      return Zap;
    case "modal":
      return Square;
    case "full-tab":
      return Maximize2;
    case "instant":
      return PlusCircle;
  }
}

export const ListItemComposerStylePicker: React.FC<
  ListItemComposerStylePickerProps
> = ({ prefs, onChangePrefs, defaultScope = "desktop", compact = false }) => {
  const [scope, setScope] = useState<"desktop" | "mobile">(defaultScope);

  const renderOptions = () => {
    const items =
      scope === "desktop"
        ? DESKTOP_NEW_LIST_ITEM_OPTIONS.map((opt) => ({
            ...opt,
            icon: getDesktopIcon(opt.id),
            active: prefs.desktopMode === opt.id,
            onSelect: () => onChangePrefs({ ...prefs, desktopMode: opt.id }),
          }))
        : MOBILE_NEW_LIST_ITEM_OPTIONS.map((opt) => ({
            ...opt,
            icon: getMobileIcon(opt.id),
            active: prefs.mobileMode === opt.id,
            onSelect: () => onChangePrefs({ ...prefs, mobileMode: opt.id }),
          }));

    return items.map((opt) => {
      const Icon = opt.icon;
      return (
        <button
          key={opt.id}
          type="button"
          onClick={opt.onSelect}
          className={`w-full text-left rounded-xl border transition-colors flex items-start gap-2.5 cursor-pointer ${
            compact ? "p-2.5" : "p-3"
          }`}
          style={{
            backgroundColor: opt.active
              ? "var(--accent-soft)"
              : "var(--bg-surface)",
            borderColor: opt.active ? "var(--accent)" : "var(--border-subtle)",
          }}
        >
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
            style={{
              backgroundColor: opt.active
                ? "var(--accent)"
                : "var(--bg-surface-subtle)",
              color: opt.active ? "var(--accent-fg)" : "var(--text-muted)",
            }}
          >
            <Icon className="w-3.5 h-3.5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-xs font-semibold truncate"
                style={{
                  color: opt.active ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                {opt.label}
              </span>
              {opt.active && (
                <Check
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              )}
            </div>
            <p
              className="text-[11px] leading-snug mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              {opt.description}
            </p>
          </div>
        </button>
      );
    });
  };

  return (
    <div className={compact ? "space-y-2.5" : "space-y-3"}>
      {/* Platform Tab Switcher */}
      <div
        className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
        role="tablist"
        aria-label="Choose platform for New List Item UI"
      >
        <button
          type="button"
          role="tab"
          aria-selected={scope === "desktop"}
          onClick={() => setScope("desktop")}
          className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          style={{
            backgroundColor:
              scope === "desktop" ? "var(--bg-surface)" : "transparent",
            color:
              scope === "desktop" ? "var(--accent)" : "var(--text-secondary)",
            boxShadow:
              scope === "desktop" ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
          }}
        >
          <Monitor className="w-3.5 h-3.5 shrink-0" />
          <span>Desktop UI</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={scope === "mobile"}
          onClick={() => setScope("mobile")}
          className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          style={{
            backgroundColor:
              scope === "mobile" ? "var(--bg-surface)" : "transparent",
            color:
              scope === "mobile" ? "var(--accent)" : "var(--text-secondary)",
            boxShadow:
              scope === "mobile" ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
          }}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>Mobile UI</span>
        </button>
      </div>

      {/* Options List */}
      <div className="space-y-1.5">{renderOptions()}</div>

      {/* Default Keep Adding Toggle */}
      <div
        className="flex items-center justify-between gap-3 pt-2.5 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold">Keep Adding by Default</div>
          <div
            className="text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            Stay open after saving to batch-add items or bookmarks quickly.
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.keepAdding}
          aria-label="Toggle keep adding by default"
          onClick={() =>
            onChangePrefs({ ...prefs, keepAdding: !prefs.keepAdding })
          }
          className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
          style={{
            backgroundColor: prefs.keepAdding
              ? "var(--accent)"
              : "var(--border-strong)",
            justifyContent: prefs.keepAdding ? "flex-end" : "flex-start",
          }}
        >
          <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
        </button>
      </div>
    </div>
  );
};
