import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  CircleSlash,
  Plus,
  Trash2,
} from "lucide-react";
import { AUTOFOCUS_TYPE_META } from "../../lib/autofocusUtils";
import type { TaskSubtask } from "../../types";

interface TaskChecklistEditorProps {
  subtasks: TaskSubtask[];
  onToggle: (subtaskId: string) => void;
  onAdd: (text: string) => void;
  onUpdate: (subtaskId: string, text: string) => void;
  onDelete: (subtaskId: string) => void;
  onPopOut?: (subtaskId: string, asType: "t" | "i") => void;
  compact?: boolean;
  allowAdd?: boolean;
  addPlaceholder?: string;
}

export const TaskChecklistEditor: React.FC<TaskChecklistEditorProps> = ({
  subtasks,
  onToggle,
  onAdd,
  onUpdate,
  onDelete,
  onPopOut,
  compact = false,
  allowAdd = true,
  addPlaceholder = "Add checklist step...",
}) => {
  const [newText, setNewText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [popMenuId, setPopMenuId] = useState<string | null>(null);
  const popMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!popMenuId) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        popMenuRef.current &&
        !popMenuRef.current.contains(e.target as Node)
      ) {
        setPopMenuId(null);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [popMenuId]);

  const handleAddSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = newText.trim();
    if (!clean) return;
    onAdd(clean);
    setNewText("");
  };

  const commitEdit = (id: string) => {
    const clean = editDraft.trim();
    if (clean) {
      onUpdate(id, clean);
    }
    setEditingId(null);
    setEditDraft("");
  };

  return (
    <div
      className={compact ? "space-y-1" : "space-y-1.5"}
      data-no-af-swipe="true"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {subtasks.map((sub) => {
        const isEditing = editingId === sub.id;
        const isDismissed = Boolean(sub.dismissed);
        return (
          <div
            key={sub.id}
            className={`group/sub flex items-start gap-2 rounded-lg transition-colors ${
              compact ? "px-1.5 py-1" : "px-2 py-1.5"
            } hover:bg-[var(--bg-surface-hover)]/65`}
          >
            <button
              type="button"
              onClick={() => onToggle(sub.id)}
              aria-label={
                sub.done
                  ? `Mark "${sub.text}" incomplete`
                  : `Mark "${sub.text}" complete`
              }
              title={
                isDismissed
                  ? "Dismissed (click to restore & toggle)"
                  : sub.done
                    ? "Mark incomplete"
                    : "Mark done"
              }
              className={`mt-0.5 shrink-0 flex items-center justify-center rounded border transition-colors cursor-pointer ${
                compact ? "h-4 w-4" : "h-[18px] w-[18px]"
              }`}
              style={{
                backgroundColor: sub.done
                  ? "var(--success)"
                  : "transparent",
                borderColor: sub.done
                  ? "var(--success)"
                  : isDismissed
                    ? "var(--border-subtle)"
                    : "var(--border-strong)",
                color: sub.done ? "#fff" : "var(--text-muted)",
              }}
            >
              {sub.done ? (
                <Check className="w-3 h-3 stroke-[2.75]" />
              ) : isDismissed ? (
                <CircleSlash className="w-2.5 h-2.5 opacity-75" />
              ) : null}
            </button>

            <div className="flex-1 min-w-0">
              {isEditing ? (
                <input
                  type="text"
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  onBlur={() => commitEdit(sub.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitEdit(sub.id);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      setEditingId(null);
                      setEditDraft("");
                    }
                  }}
                  autoFocus
                  className="w-full h-6 px-1.5 rounded border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--accent)",
                    color: "var(--text-primary)",
                  }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(sub.id);
                    setEditDraft(sub.text);
                  }}
                  className={`w-full text-left break-words cursor-text ${
                    compact ? "text-xs leading-snug" : "text-[13px] leading-snug"
                  } ${
                    sub.done || isDismissed
                      ? "line-through opacity-60"
                      : ""
                  }`}
                  style={{
                    color:
                      sub.done || isDismissed
                        ? "var(--text-muted)"
                        : "var(--text-primary)",
                  }}
                  title="Click to edit step"
                >
                  {sub.text}
                </button>
              )}
            </div>

            <div className="flex items-center gap-0.5 shrink-0 sm:opacity-65 sm:group-hover/sub:opacity-100 transition-opacity">
              {onPopOut && (
                <div
                  className="relative"
                  ref={popMenuId === sub.id ? popMenuRef : undefined}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setPopMenuId((cur) => (cur === sub.id ? null : sub.id))
                    }
                    className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    title="Pop out to standalone [t] or [i]"
                    aria-label="Pop out checklist step"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  {popMenuId === sub.id && (
                    <div
                      className="absolute right-0 top-full mt-1 w-40 rounded-xl border p-1 z-50 space-y-0.5"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPopMenuId(null);
                          onPopOut(sub.id, "t");
                        }}
                        className="w-full px-2 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--text-primary)" }}
                      >
                        <span
                          className="font-mono font-bold text-[11px]"
                          style={{ color: AUTOFOCUS_TYPE_META.t.accentCss }}
                        >
                          [t]
                        </span>
                        <span>Pop out as Task</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPopMenuId(null);
                          onPopOut(sub.id, "i");
                        }}
                        className="w-full px-2 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--text-primary)" }}
                      >
                        <span
                          className="font-mono font-bold text-[11px]"
                          style={{ color: AUTOFOCUS_TYPE_META.i.accentCss }}
                        >
                          [i]
                        </span>
                        <span>Pop out as Idea</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => onDelete(sub.id)}
                className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                title="Remove checklist step"
                aria-label="Remove checklist step"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        );
      })}

      {allowAdd && (
        <div
          className={`flex items-center gap-1.5 ${
            compact ? "px-1.5 pt-0.5" : "px-2 pt-1"
          }`}
        >
          <Plus
            className="w-3.5 h-3.5 shrink-0 opacity-60"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="text"
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                handleAddSubmit();
              } else if (e.key === "Escape") {
                setNewText("");
                (e.currentTarget as HTMLInputElement).blur();
              }
            }}
            placeholder={addPlaceholder}
            aria-label={addPlaceholder}
            className={`flex-1 min-w-0 bg-transparent outline-none placeholder:opacity-55 ${
              compact ? "h-6 text-xs" : "h-7 text-xs"
            }`}
            style={{ color: "var(--text-primary)" }}
          />
          {newText.trim() && (
            <button
              type="button"
              onClick={() => handleAddSubmit()}
              className="h-6 px-2 rounded-md text-[11px] font-semibold cursor-pointer shrink-0"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Add
            </button>
          )}
        </div>
      )}
    </div>
  );
};
