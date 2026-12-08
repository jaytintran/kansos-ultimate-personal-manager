import React from "react";
import {
  ChevronDown,
  ChevronRight,
  Crosshair,
  MoreVertical,
  Pin,
  Plus,
} from "lucide-react";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import type { Entry, NoteNotebook } from "../../types";

export interface SidebarPageRowProps {
  note: Entry;
  depth: number;
  isTab: boolean;
  isSearchActive: boolean;
  hasChildren: boolean;
  isExpanded: boolean;
  isActiveOnCanvas: boolean;
  isOpenTab: boolean;
  isPreview: boolean;
  dropMode: "before" | "after" | "nest" | null;
  isRenaming: boolean;
  renamingTitle: string;
  isIconPickerOpen: boolean;
  canRename: boolean;
  canUpdateIcon: boolean;
  activeRowRef?: React.Ref<HTMLDivElement>;
  onToggleExpand: (key: string) => void;
  onMouseEnterRow: (note: Entry, rect: DOMRect) => void;
  onClearHoverPeek: () => void;
  onDragStartRow: (noteId: string, e: React.DragEvent<HTMLDivElement>) => void;
  onDragEndRow: () => void;
  onDragOverRow: (note: Entry, isExpanded: boolean, hasChildren: boolean, e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeaveRow: (noteId: string, e: React.DragEvent<HTMLDivElement>) => void;
  onDropRow: (note: Entry, e: React.DragEvent<HTMLDivElement>) => void;
  onContextMenuRow: (note: Entry, e: React.MouseEvent<HTMLDivElement>) => void;
  onToggleIconPicker: (noteId: string) => void;
  onCloseIconPicker: () => void;
  onUpdateIcon?: (noteId: string, icon: string) => void;
  onRenamingTitleChange: (title: string) => void;
  onCommitRename: (note: Entry) => void;
  onCancelRename: () => void;
  onStartRename: (note: Entry) => void;
  onOpenNoteClick: (noteId: string, newTab: boolean) => void;
  onOpenNoteDoubleClick: (noteId: string) => void;
  onOpenMobileActionMenu: (note: Entry, rect: DOMRect) => void;
}

export const SidebarPageRow = React.memo<SidebarPageRowProps>(
  ({
    note,
    depth,
    isTab,
    isSearchActive,
    hasChildren,
    isExpanded,
    isActiveOnCanvas,
    isOpenTab,
    isPreview,
    dropMode,
    isRenaming,
    renamingTitle,
    isIconPickerOpen,
    canRename,
    canUpdateIcon,
    activeRowRef,
    onToggleExpand,
    onMouseEnterRow,
    onClearHoverPeek,
    onDragStartRow,
    onDragEndRow,
    onDragOverRow,
    onDragLeaveRow,
    onDropRow,
    onContextMenuRow,
    onToggleIconPicker,
    onCloseIconPicker,
    onUpdateIcon,
    onRenamingTitleChange,
    onCommitRename,
    onCancelRename,
    onStartRename,
    onOpenNoteClick,
    onOpenNoteDoubleClick,
    onOpenMobileActionMenu,
  }) => {
    const isSelected = isActiveOnCanvas;
    const isNestHover = dropMode === "nest";

    const selectedPillBorder =
      "inset 0 0 0 1px color-mix(in srgb, var(--accent) 30%, transparent)";
    let rowBoxShadow: string | undefined;
    if (dropMode === "before") {
      rowBoxShadow = isSelected
        ? `inset 0 2px 0 var(--accent), ${selectedPillBorder}`
        : "inset 0 2px 0 var(--accent)";
    } else if (dropMode === "after") {
      rowBoxShadow = isSelected
        ? `inset 0 -2px 0 var(--accent), ${selectedPillBorder}`
        : "inset 0 -2px 0 var(--accent)";
    } else if (isSelected) {
      rowBoxShadow = selectedPillBorder;
    }

    return (
      <div
        ref={activeRowRef}
        draggable={!isTab && !isSearchActive && !isRenaming}
        onMouseEnter={(e) => {
          if (isRenaming) return;
          onMouseEnterRow(note, e.currentTarget.getBoundingClientRect());
        }}
        onMouseLeave={onClearHoverPeek}
        onMouseDown={onClearHoverPeek}
        onDragStart={(e) => onDragStartRow(note.id, e)}
        onDragEnd={onDragEndRow}
        onDragOver={(e) => onDragOverRow(note, isExpanded, hasChildren, e)}
        onDragLeave={(e) => onDragLeaveRow(note.id, e)}
        onDrop={(e) => onDropRow(note, e)}
        onContextMenu={(e) => onContextMenuRow(note, e)}
        style={{
          contentVisibility: "auto",
          containIntrinsicSize: isTab ? "auto 34px" : "auto 28px",
          paddingLeft: `${(isTab ? 10 : 6) + depth * (isTab ? 16 : 13)}px`,
          backgroundColor: isNestHover
            ? "var(--accent-soft)"
            : isSelected
              ? "color-mix(in srgb, var(--accent) 12%, transparent)"
              : "transparent",
          color: isSelected ? "var(--accent)" : "var(--text-secondary)",
          boxShadow: rowBoxShadow,
        }}
        className={`group relative flex items-center gap-1 pr-1.5 rounded-lg ${
          isTab
            ? "py-1.5 text-[13px]"
            : "min-h-[28px] py-0.5 text-[12.5px]"
        } transition-colors hover:bg-[var(--bg-surface-hover)] ${
          isNestHover ? "ring-1 ring-[var(--accent)]" : ""
        }`}
      >
        {!isTab && depth > 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 w-px"
            style={{
              left: `${12 + (depth - 1) * 13}px`,
              backgroundColor: "var(--border-subtle)",
            }}
          />
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (hasChildren) onToggleExpand(`note:${note.id}`);
          }}
          className={`${
            isTab ? "w-5 h-5" : "w-4 h-4"
          } flex items-center justify-center rounded shrink-0 ${
            hasChildren
              ? "hover:bg-[var(--bg-surface)] cursor-pointer opacity-75 hover:opacity-100"
              : "opacity-0 pointer-events-none"
          }`}
          aria-label={isExpanded ? "Collapse sub-pages" : "Expand sub-pages"}
          tabIndex={hasChildren ? 0 : -1}
        >
          {hasChildren &&
            (isExpanded ? (
              <ChevronDown className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
            ) : (
              <ChevronRight className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
            ))}
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-1.5 py-0.5">
          <span
            className="relative shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {canUpdateIcon ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClearHoverPeek();
                  onToggleIconPicker(note.id);
                }}
                title={note.icon ? "Change page icon" : "Add page icon"}
                aria-label={note.icon ? "Change page icon" : "Add page icon"}
                className={`${
                  isTab ? "w-6 h-6" : "w-5 h-5 -ml-0.5"
                } rounded flex items-center justify-center hover:bg-[var(--bg-surface)] transition-colors cursor-pointer`}
              >
                <NotePageIcon
                  icon={note.icon}
                  className={`${isTab ? "w-4 h-4" : "w-3.5 h-3.5"} shrink-0 opacity-90`}
                  style={{
                    color: isSelected
                      ? "var(--accent)"
                      : note.icon
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                />
              </button>
            ) : (
              <NotePageIcon
                icon={note.icon}
                className={`${isTab ? "w-4 h-4" : "w-3.5 h-3.5"} shrink-0 opacity-85`}
                style={{
                  color: isSelected
                    ? "var(--accent)"
                    : note.icon
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              />
            )}
            {canUpdateIcon && onUpdateIcon && (
              <IconPickerPopover
                open={isIconPickerOpen}
                onClose={onCloseIconPicker}
                value={note.icon}
                onChange={(nextIcon) => onUpdateIcon(note.id, nextIcon)}
                onClear={() => onUpdateIcon(note.id, "")}
                allowClear
                clearLabel="Default"
                title="Page Icon"
                align="left"
              />
            )}
          </span>

          {isRenaming ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`relative flex-1 min-w-0 grid items-center ${
                isTab ? "text-[13px]" : "text-[12.5px]"
              } ${isSelected ? "font-semibold" : "font-normal"}`}
            >
              <span
                aria-hidden="true"
                className="truncate invisible pointer-events-none select-none"
              >
                {renamingTitle || "Untitled Note"}
              </span>
              <input
                type="text"
                autoFocus
                value={renamingTitle}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => onRenamingTitleChange(e.target.value)}
                onBlur={() => onCommitRename(note)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onCommitRename(note);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    onCancelRename();
                  }
                }}
                placeholder="Untitled Note"
                aria-label="Note title"
                className={`absolute inset-0 w-full h-full appearance-none bg-transparent border-0 ring-0 focus:ring-0 focus:outline-none focus-visible:outline-none outline-none p-0 m-0 ${
                  isTab ? "text-[13px]" : "text-[12.5px]"
                } ${isSelected ? "font-semibold" : "font-normal"}`}
                style={{
                  color: "var(--text-primary)",
                }}
              />
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={(e) => {
                onClearHoverPeek();
                const newTab = e.ctrlKey || e.metaKey;
                onOpenNoteClick(note.id, newTab);
              }}
              onDoubleClick={(e) => {
                if (isTab) return;
                e.stopPropagation();
                onClearHoverPeek();
                onOpenNoteDoubleClick(note.id);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onClearHoverPeek();
                  const newTab = e.ctrlKey || e.metaKey;
                  onOpenNoteClick(note.id, newTab);
                } else if (e.key === "F2" && canRename) {
                  e.preventDefault();
                  e.stopPropagation();
                  onClearHoverPeek();
                  onStartRename(note);
                }
              }}
              className="flex-1 min-w-0 flex items-center text-left cursor-pointer"
              title={
                isTab
                  ? note.title || "Untitled Note"
                  : canRename
                    ? `${note.title || "Untitled Note"} · Double-click to open in tab · F2 or Right-click to rename`
                    : `${note.title || "Untitled Note"} · Double-click to open in tab`
              }
            >
              <span
                className={`truncate ${
                  isPreview
                    ? "italic font-normal"
                    : isSelected
                      ? "font-semibold"
                      : isOpenTab
                        ? "font-medium"
                        : "font-normal"
                }`}
                style={{
                  color: isSelected
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                }}
              >
                {note.title || "Untitled Note"}
              </span>
            </div>
          )}
        </div>

        {!isTab && (note.pinned || (isOpenTab && !isActiveOnCanvas)) && (
          <div className="flex items-center gap-1 shrink-0">
            {isOpenTab && !isActiveOnCanvas && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: "var(--accent)", opacity: 0.7 }}
                title="Open in tab"
                aria-label="Open in tab"
              />
            )}
            {note.pinned && (
              <Pin
                className="w-3 h-3 shrink-0"
                style={{ color: "var(--accent)" }}
                aria-label="Pinned note"
              />
            )}
          </div>
        )}

        {isTab && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMobileActionMenu(note, e.currentTarget.getBoundingClientRect());
            }}
            title="Page actions"
            aria-label={`Actions for ${note.title || "Untitled Note"}`}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  },
);

export interface SidebarNotebookRowProps {
  nb: NoteNotebook;
  depth: number;
  isTab: boolean;
  isSearchActive: boolean;
  hasBranch: boolean;
  isNbExpanded: boolean;
  isActiveOnCanvas: boolean;
  isPinnedTab: boolean;
  isPreview: boolean;
  isDropHover: boolean;
  dropMode: "before" | "after" | "nest" | null;
  isRenaming: boolean;
  renamingTitle: string;
  isIconPickerOpen: boolean;
  canRename: boolean;
  canUpdateIcon: boolean;
  onToggleExpand: (key: string) => void;
  onDragStartRow: (nb: NoteNotebook, e: React.DragEvent<HTMLDivElement>) => void;
  onDragEndRow: () => void;
  onDragOverRow: (nb: NoteNotebook, isExpanded: boolean, hasBranch: boolean, e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeaveRow: (nbId: string, e: React.DragEvent<HTMLDivElement>) => void;
  onDropRow: (nb: NoteNotebook, e: React.DragEvent<HTMLDivElement>) => void;
  onContextMenuRow: (nb: NoteNotebook, e: React.MouseEvent<HTMLDivElement>) => void;
  onToggleIconPicker: (nbId: string) => void;
  onCloseIconPicker: () => void;
  onUpdateIcon?: (nbId: string, icon: string) => void;
  onRenamingTitleChange: (title: string) => void;
  onCommitRename: (nb: NoteNotebook) => void;
  onCancelRename: () => void;
  onStartRename: (nb: NoteNotebook) => void;
  onSelectNotebookClick: (nbId: string, modKey: boolean) => void;
  onSelectNotebookDoubleClick: (nbId: string) => void;
  onFocusNotebookBranch: (nbId: string) => void;
  onCreateNoteInNotebook: (nbId: string) => void;
  onOpenMobileActionMenu: (nb: NoteNotebook, rect: DOMRect) => void;
}

export const SidebarNotebookRow = React.memo<SidebarNotebookRowProps>(
  ({
    nb,
    depth,
    isTab,
    isSearchActive,
    hasBranch,
    isNbExpanded,
    isActiveOnCanvas,
    isPinnedTab,
    isPreview: _isPreview,
    isDropHover,
    dropMode,
    isRenaming,
    renamingTitle,
    isIconPickerOpen,
    canRename,
    canUpdateIcon,
    onToggleExpand,
    onDragStartRow,
    onDragEndRow,
    onDragOverRow,
    onDragLeaveRow,
    onDropRow,
    onContextMenuRow,
    onToggleIconPicker,
    onCloseIconPicker,
    onUpdateIcon,
    onRenamingTitleChange,
    onCommitRename,
    onCancelRename,
    onStartRename,
    onSelectNotebookClick,
    onSelectNotebookDoubleClick: _onSelectNotebookDoubleClick,
    onFocusNotebookBranch,
    onCreateNoteInNotebook,
    onOpenMobileActionMenu,
  }) => {
    const active = isActiveOnCanvas;
    const selectedPillBorder =
      "inset 0 0 0 1px color-mix(in srgb, var(--accent) 30%, transparent)";
    let nbBoxShadow: string | undefined;
    if (dropMode && dropMode !== "nest") {
      nbBoxShadow =
        dropMode === "before"
          ? active
            ? `inset 0 2px 0 var(--accent), ${selectedPillBorder}`
            : "inset 0 2px 0 var(--accent)"
          : active
            ? `inset 0 -2px 0 var(--accent), ${selectedPillBorder}`
            : "inset 0 -2px 0 var(--accent)";
    } else if (active) {
      nbBoxShadow = selectedPillBorder;
    }

    return (
      <div
        draggable={!isTab && !isSearchActive && !isRenaming}
        onDragStart={(e) => onDragStartRow(nb, e)}
        onDragEnd={onDragEndRow}
        onDragOver={(e) => onDragOverRow(nb, isNbExpanded, hasBranch, e)}
        onDragLeave={(e) => onDragLeaveRow(nb.id, e)}
        onDrop={(e) => onDropRow(nb, e)}
        onContextMenu={(e) => onContextMenuRow(nb, e)}
        className={`group relative flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] rounded-lg ${
          isTab
            ? "pr-2 py-1.5 text-[13px]"
            : "min-h-[28px] pr-1.5 py-0.5 text-[12.5px]"
        } ${
          isDropHover || dropMode === "nest" ? "ring-1 ring-[var(--accent)]" : ""
        }`}
        style={{
          contentVisibility: "auto",
          containIntrinsicSize: isTab ? "auto 34px" : "auto 28px",
          paddingLeft: `${(isTab ? 8 : 6) + depth * (isTab ? 14 : 13)}px`,
          backgroundColor:
            isDropHover || dropMode === "nest"
              ? "var(--accent-soft)"
              : active
                ? "color-mix(in srgb, var(--accent) 12%, transparent)"
                : "transparent",
          color:
            active || isDropHover || dropMode === "nest"
              ? "var(--accent)"
              : "var(--text-secondary)",
          boxShadow: nbBoxShadow,
        }}
      >
        {!isTab && depth > 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 w-px"
            style={{
              left: `${12 + (depth - 1) * 13}px`,
              backgroundColor: "var(--border-subtle)",
            }}
          />
        )}

        <button
          type="button"
          onClick={() => {
            if (hasBranch) onToggleExpand(`nb:${nb.id}`);
          }}
          className={`${
            isTab ? "w-5 h-5" : "w-4 h-4"
          } flex items-center justify-center rounded shrink-0 ${
            hasBranch
              ? "hover:bg-[var(--bg-surface)] cursor-pointer opacity-75"
              : "opacity-0 pointer-events-none"
          }`}
          aria-label={isNbExpanded ? "Collapse notebook" : "Expand notebook"}
          tabIndex={hasBranch ? 0 : -1}
        >
          {hasBranch &&
            (isNbExpanded ? (
              <ChevronDown className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
            ) : (
              <ChevronRight className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
            ))}
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-1.5 py-0.5">
          <span
            className="relative shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {canUpdateIcon ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleIconPicker(nb.id);
                }}
                title="Change notebook icon"
                aria-label={`Change icon for ${nb.name}`}
                className={`${
                  isTab ? "w-6 h-6" : "w-5 h-5 -ml-0.5"
                } rounded flex items-center justify-center hover:bg-[var(--bg-surface)] transition-colors cursor-pointer`}
              >
                <DynamicIcon
                  name={nb.icon || "BookOpen"}
                  className={`${isTab ? "w-4 h-4" : "w-3.5 h-3.5"} shrink-0`}
                  style={{
                    color: active ? "var(--accent)" : undefined,
                  }}
                />
              </button>
            ) : (
              <DynamicIcon
                name={nb.icon || "BookOpen"}
                className={isTab ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0"}
                style={{
                  color: active ? "var(--accent)" : undefined,
                }}
              />
            )}
            {canUpdateIcon && onUpdateIcon && (
              <IconPickerPopover
                open={isIconPickerOpen}
                onClose={onCloseIconPicker}
                value={nb.icon || "BookOpen"}
                onChange={(nextIcon) => onUpdateIcon(nb.id, nextIcon)}
                title="Notebook Icon"
                align="left"
              />
            )}
          </span>

          {isRenaming ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`relative flex-1 min-w-0 grid items-center ${
                isTab ? "text-[13px]" : "text-[12.5px]"
              } ${active ? "font-semibold" : "font-medium"}`}
            >
              <span
                aria-hidden="true"
                className="truncate invisible pointer-events-none select-none"
              >
                {renamingTitle || "Untitled"}
              </span>
              <input
                type="text"
                autoFocus
                value={renamingTitle}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => onRenamingTitleChange(e.target.value)}
                onBlur={() => onCommitRename(nb)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onCommitRename(nb);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    onCancelRename();
                  }
                }}
                placeholder="Untitled"
                aria-label="Notebook title"
                className={`absolute inset-0 w-full h-full appearance-none bg-transparent border-0 ring-0 focus:ring-0 focus:outline-none focus-visible:outline-none outline-none p-0 m-0 ${
                  isTab ? "text-[13px]" : "text-[12.5px]"
                } ${active ? "font-semibold" : "font-medium"}`}
                style={{
                  color: "var(--text-primary)",
                }}
              />
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => onSelectNotebookClick(nb.id, false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectNotebookClick(nb.id, false);
                } else if (e.key === "F2" && canRename) {
                  e.preventDefault();
                  e.stopPropagation();
                  onStartRename(nb);
                }
              }}
              className="flex-1 min-w-0 flex items-center text-left cursor-pointer"
              title={
                isTab
                  ? nb.name
                  : canRename
                    ? `${nb.name} · F2 or Right-click to rename`
                    : nb.name
              }
            >
              <span
                className={`truncate ${active ? "font-semibold" : "font-medium"}`}
                style={{
                  color: active ? "var(--text-primary)" : "var(--text-secondary)",
                }}
              >
                {nb.name}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isTab && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onFocusNotebookBranch(nb.id);
              }}
              title={`Focus ${nb.name} as sidebar root`}
              aria-label={`Focus ${nb.name} in sidebar`}
              className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 w-5 h-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer transition-opacity"
            >
              <Crosshair className="w-3 h-3" />
            </button>
          )}
          {!isTab && isPinnedTab && (
            <span
              className="w-4 flex items-center justify-end shrink-0"
              style={{ color: "var(--accent)" }}
              title="Pinned tab"
            >
              <Pin className="w-3 h-3 shrink-0" />
            </span>
          )}
          {isTab && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateNoteInNotebook(nb.id);
                }}
                title={`New note in ${nb.name}`}
                aria-label={`New note in ${nb.name}`}
                className="h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:opacity-90 cursor-pointer shrink-0"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Plus className="w-3 h-3" />
                <span>New Note</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenMobileActionMenu(nb, e.currentTarget.getBoundingClientRect());
                }}
                title={`More actions for ${nb.name}`}
                aria-label={`More actions for ${nb.name}`}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>
    );
  },
);
