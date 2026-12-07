import React from "react";
import { GripVertical, Link2, Plus, Unlink } from "lucide-react";
import type { DossierActiveDrag } from "./useDossierDnd";

/**
 * Compact bordered button matching Lists & Notes workspace toolbars (`h-8`, subtle 1px border).
 */
export interface DossierToolbarBtnProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "primary" | "ghost" | "danger";
  size?: "sm" | "md";
  active?: boolean;
}

export const DossierToolbarBtn: React.FC<DossierToolbarBtnProps> = ({
  variant = "default",
  size = "md",
  active = false,
  className = "",
  style,
  children,
  ...rest
}) => {
  const heightCls = size === "sm" ? "h-7 px-2" : "h-8 px-2.5";

  let bg = "var(--bg-surface)";
  let border = "var(--border-subtle)";
  let color = "var(--text-primary)";

  if (variant === "primary") {
    bg = "var(--accent)";
    border = "var(--accent)";
    color = "var(--accent-fg)";
  } else if (variant === "danger") {
    bg = "var(--bg-surface)";
    border = "var(--danger)";
    color = "var(--danger)";
  } else if (variant === "ghost") {
    bg = active ? "var(--accent-soft)" : "transparent";
    border = "transparent";
    color = active ? "var(--accent)" : "var(--text-secondary)";
  } else if (active) {
    bg = "var(--accent-soft)";
    border = "var(--accent)";
    color = "var(--accent)";
  }

  return (
    <button
      type="button"
      {...rest}
      className={`${heightCls} rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-45 disabled:pointer-events-none cursor-pointer whitespace-nowrap shrink-0 ${className}`}
      style={{
        backgroundColor: bg,
        borderColor: border,
        color,
        ...style,
      }}
    >
      {children}
    </button>
  );
};

/**
 * Crisp horizontal accent insertion indicator matching other Kanso views.
 */
export const DossierInsertionLine: React.FC<{
  position: "before" | "after" | null;
  orientation?: "horizontal" | "vertical";
}> = ({ position, orientation = "horizontal" }) => {
  if (!position) return null;
  if (orientation === "vertical") {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 bottom-0 z-20 flex flex-col items-center ${
          position === "before" ? "-left-[5px]" : "-right-[5px]"
        }`}
      >
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0 -mt-0.5"
          style={{ backgroundColor: "var(--accent)" }}
        />
        <span
          className="flex-1 w-[2px] rounded-full"
          style={{ backgroundColor: "var(--accent)" }}
        />
      </div>
    );
  }
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute left-1 right-1 z-20 flex items-center ${
        position === "before" ? "-top-[5px]" : "-bottom-[5px]"
      }`}
    >
      <span
        className="w-2 h-2 rounded-full shrink-0 -ml-0.5"
        style={{ backgroundColor: "var(--accent)" }}
      />
      <span
        className="flex-1 h-[2px] rounded-full"
        style={{ backgroundColor: "var(--accent)" }}
      />
    </div>
  );
};

/**
 * Floating drag indicator following cursor/finger cleanly without browser screenshot ghosts.
 */
export const DossierDragFloatingPill: React.FC<{
  activeDrag: DossierActiveDrag | null;
}> = ({ activeDrag }) => {
  if (!activeDrag) return null;
  return (
    <div
      aria-hidden="true"
      className="fixed z-[90] pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium max-w-[240px]"
      style={{
        left: `${activeDrag.pointerX + 12}px`,
        top: `${activeDrag.pointerY + 12}px`,
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent)",
        color: "var(--text-primary)",
        boxShadow: "var(--shadow-popover)",
      }}
    >
      <GripVertical
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--accent)" }}
      />
      <span className="truncate">{activeDrag.item.label || "Moving item"}</span>
    </div>
  );
};

/**
 * Clean icon-chip status for Linked / Local sync state, or Save to Bio for manual items.
 */
export const BioSyncStatusChip: React.FC<{
  hasBioSource: boolean;
  linked: boolean;
  onToggleLink: () => void;
  onSaveToBio: () => void;
}> = ({ hasBioSource, linked, onToggleLink, onSaveToBio }) => {
  if (hasBioSource) {
    return (
      <button
        type="button"
        onClick={onToggleLink}
        className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
        style={{
          backgroundColor: linked ? "var(--accent-soft)" : "var(--bg-surface)",
          borderColor: linked ? "var(--accent)" : "var(--border-subtle)",
          color: linked ? "var(--accent)" : "var(--text-muted)",
        }}
        title={
          linked
            ? "2-way sync with Bio is active — click to switch to Local only"
            : "Local resume copy — click to enable 2-way Bio sync"
        }
      >
        {linked ? (
          <Link2 className="w-3 h-3 shrink-0" />
        ) : (
          <Unlink className="w-3 h-3 shrink-0" />
        )}
        <span>{linked ? "Linked" : "Local"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onSaveToBio}
      className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 hover:bg-[var(--bg-surface-hover)]"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-secondary)",
      }}
      title="Save this manual entry into Bio View"
    >
      <Plus className="w-3 h-3 shrink-0" />
      <span>Save to Bio</span>
    </button>
  );
};
