import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  FolderOpen,
  FolderTree,
  Library,
  ListChecks,
  Pin,
  Plus,
  X,
} from "lucide-react";
import type { Entry, NoteNotebook, NoteSpace } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { BottomSheet } from "../ui/BottomSheet";

export const NOTEBOOK_TAB_PREFIX = "nb:";
export const SPACE_TAB_PREFIX = "sp:";
export const SMART_VIEW_TAB_PREFIX = "sv:";

export type SmartViewKind =
  | "all"
  | "notebooks"
  | "timeline"
  | "book_notes"
  | "list_notes"
  | "unfiled"
  | "archive";

export function makeNotebookTabKey(notebookId: string): string {
  return `${NOTEBOOK_TAB_PREFIX}${notebookId}`;
}

export function parseNotebookTabKey(tabKey: string | null): string | null {
  if (!tabKey || !tabKey.startsWith(NOTEBOOK_TAB_PREFIX)) return null;
  const id = tabKey.slice(NOTEBOOK_TAB_PREFIX.length);
  return id || null;
}

export function makeSpaceTabKey(spaceId: string): string {
  return `${SPACE_TAB_PREFIX}${spaceId}`;
}

export function parseSpaceTabKey(tabKey: string | null): string | null {
  if (!tabKey || !tabKey.startsWith(SPACE_TAB_PREFIX)) return null;
  const id = tabKey.slice(SPACE_TAB_PREFIX.length);
  return id || null;
}

export function makeSmartViewTabKey(kind: SmartViewKind): string {
  return `${SMART_VIEW_TAB_PREFIX}${kind}`;
}

export function parseSmartViewTabKey(tabKey: string | null): SmartViewKind | null {
  if (!tabKey || !tabKey.startsWith(SMART_VIEW_TAB_PREFIX)) return null;
  const kind = tabKey.slice(SMART_VIEW_TAB_PREFIX.length);
  if (
    kind === "all" ||
    kind === "notebooks" ||
    kind === "timeline" ||
    kind === "book_notes" ||
    kind === "list_notes" ||
    kind === "unfiled" ||
    kind === "archive"
  ) {
    return kind;
  }
  return null;
}

export function isScopeTabKey(tabKey: string | null): boolean {
  return Boolean(
    parseNotebookTabKey(tabKey) ||
      parseSpaceTabKey(tabKey) ||
      parseSmartViewTabKey(tabKey),
  );
}

const SMART_VIEW_META: Record<
  SmartViewKind,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  all: { label: "All Notes", icon: BookOpen },
  notebooks: { label: "Notebooks", icon: FolderTree },
  timeline: { label: "Timeline", icon: CalendarDays },
  book_notes: { label: "Book Notes", icon: Library },
  list_notes: { label: "From Lists", icon: ListChecks },
  unfiled: { label: "Unfiled", icon: FolderOpen },
  archive: { label: "Archive", icon: Archive },
};

const LEGACY_EMOJI_ICON_MAP: Record<string, string> = {
  "📚": "BookOpen",
  "🌿": "Leaf",
  "✍️": "PenLine",
  "📓": "NotebookPen",
  "📝": "FileText",
};

function resolveNotebookIconName(rawIcon?: string): string {
  if (!rawIcon) return "BookOpen";
  return LEGACY_EMOJI_ICON_MAP[rawIcon] || rawIcon;
}

export interface PinnedScopeItem {
  tabKey: string;
  kind: "notebook" | "space" | "smart";
  label: string;
  notebook?: NoteNotebook;
  space?: NoteSpace;
  smartKind?: SmartViewKind;
}

interface NotesTabStripProps {
  pinnedScopeKeys: string[];
  notebookMap: Map<string, NoteNotebook>;
  spaceMap?: Map<string, NoteSpace>;
  openNotes: Entry[];
  activeTabKey: string | null; // null = Notes Browser; "nb:<id>" / "sp:<id>" / "sv:<kind>" = scope tab; "<noteId>" = note tab
  previewTabKey?: string | null;
  previewNote?: Entry | null;
  previewAnchorKey?: string | null;
  splitNoteId?: string | null;
  isWorkspaceActive?: boolean;
  onSelectWorkspace?: () => void;
  onSelectTab: (tabKey: string) => void;
  onPromotePreviewTab?: (tabKey: string) => void;
  onCloseTab: (tabKey: string) => void;
  onCloseOtherNoteTabs: (keepNoteId: string) => void;
  onCloseAllTabs: () => void;
  onReorderNoteTabs: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  onCreateNoteTab: () => void;
  onToggleSplitNote?: (noteId: string) => void;
  onDropNoteToNotebook?: (
    noteId: string | string[],
    notebookId: string | null,
  ) => void;
  onDropNoteToSpace?: (
    noteId: string | string[],
    spaceId: string,
  ) => void;
}

type OrderedTabItem =
  | {
      kind: "scope";
      tabKey: string;
      scope: PinnedScopeItem;
      isPreview: boolean;
    }
  | {
      kind: "note";
      tabKey: string;
      note: Entry;
      isPreview: boolean;
    };

const TAB_DRAG_MIME = "application/x-kanso-note-tab-id";

export const NotesTabStrip: React.FC<NotesTabStripProps> = ({
  pinnedScopeKeys,
  notebookMap,
  spaceMap,
  openNotes,
  activeTabKey,
  previewTabKey = null,
  previewNote = null,
  previewAnchorKey = null,
  splitNoteId = null,
  isWorkspaceActive = false,
  onSelectWorkspace,
  onSelectTab,
  onPromotePreviewTab,
  onCloseTab,
  onCloseOtherNoteTabs,
  onCloseAllTabs,
  onReorderNoteTabs,
  onCreateNoteTab,
  onToggleSplitNote,
  onDropNoteToNotebook,
  onDropNoteToSpace,
}) => {
  const pinnedScopes: PinnedScopeItem[] = React.useMemo(() => {
    const items: PinnedScopeItem[] = [];
    for (const key of pinnedScopeKeys) {
      const nbId = parseNotebookTabKey(key);
      if (nbId) {
        const nb = notebookMap.get(nbId);
        if (nb) {
          items.push({
            tabKey: key,
            kind: "notebook",
            label: nb.name,
            notebook: nb,
          });
        }
        continue;
      }
      const spId = parseSpaceTabKey(key);
      if (spId) {
        const sp = spaceMap?.get(spId);
        if (sp) {
          items.push({
            tabKey: key,
            kind: "space",
            label: sp.name,
            space: sp,
          });
        }
        continue;
      }
      const svKind = parseSmartViewTabKey(key);
      if (svKind) {
        items.push({
          tabKey: key,
          kind: "smart",
          label: SMART_VIEW_META[svKind].label,
          smartKind: svKind,
        });
      }
    }
    return items;
  }, [pinnedScopeKeys, notebookMap, spaceMap]);

  const orderedTabs: OrderedTabItem[] = React.useMemo(() => {
    const scopeTabs: OrderedTabItem[] = pinnedScopes.map((scopeItem) => ({
      kind: "scope",
      tabKey: scopeItem.tabKey,
      scope: scopeItem,
      isPreview: false,
    }));
    const noteTabs: OrderedTabItem[] = openNotes.map((note) => ({
      kind: "note",
      tabKey: note.id,
      note,
      isPreview: false,
    }));

    const permanentItems: OrderedTabItem[] = [...scopeTabs, ...noteTabs];

    let previewItem: OrderedTabItem | null = null;
    if (previewTabKey) {
      const alreadyPermanent = permanentItems.some(
        (it) => it.tabKey === previewTabKey,
      );
      if (!alreadyPermanent) {
        const nbId = parseNotebookTabKey(previewTabKey);
        const spId = parseSpaceTabKey(previewTabKey);
        if (nbId) {
          const nb = notebookMap.get(nbId);
          if (nb) {
            previewItem = {
              kind: "scope",
              tabKey: previewTabKey,
              scope: {
                tabKey: previewTabKey,
                kind: "notebook",
                label: nb.name,
                notebook: nb,
              },
              isPreview: true,
            };
          }
        } else if (spId) {
          const sp = spaceMap?.get(spId);
          if (sp) {
            previewItem = {
              kind: "scope",
              tabKey: previewTabKey,
              scope: {
                tabKey: previewTabKey,
                kind: "space",
                label: sp.name,
                space: sp,
              },
              isPreview: true,
            };
          }
        } else {
          const svKind = parseSmartViewTabKey(previewTabKey);
          if (svKind) {
            previewItem = {
              kind: "scope",
              tabKey: previewTabKey,
              scope: {
                tabKey: previewTabKey,
                kind: "smart",
                label: SMART_VIEW_META[svKind].label,
                smartKind: svKind,
              },
              isPreview: true,
            };
          } else if (previewNote && previewNote.id === previewTabKey) {
            previewItem = {
              kind: "note",
              tabKey: previewNote.id,
              note: previewNote,
              isPreview: true,
            };
          }
        }
      }
    }

    if (!previewItem) return permanentItems;

    const anchorIdx = previewAnchorKey
      ? permanentItems.findIndex((it) => it.tabKey === previewAnchorKey)
      : -1;
    const insertIdx = anchorIdx >= 0 ? anchorIdx + 1 : scopeTabs.length;
    return [
      ...permanentItems.slice(0, insertIdx),
      previewItem,
      ...permanentItems.slice(insertIdx),
    ];
  }, [pinnedScopes, openNotes, previewTabKey, previewNote, previewAnchorKey, notebookMap, spaceMap]);

  const hasAnyTabs = orderedTabs.length > 0;
  const totalTabCount = orderedTabs.length;

  const activeDragTabIdRef = useRef<string | null>(null);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    tabId: string;
    position: "before" | "after";
  } | null>(null);
  const [noteDropTabKey, setNoteDropTabKey] = useState<string | null>(null);

  const [contextMenu, setContextMenu] = useState<
    | { kind: "note"; noteId: string; x: number; y: number }
    | { kind: "scope"; tabKey: string; label: string; x: number; y: number }
    | null
  >(null);
  const [tabsMenuOpen, setTabsMenuOpen] = useState(false);

  useBackHandler(tabsMenuOpen, BACK_PRIORITY.POPOVER, () => {
    setTabsMenuOpen(false);
  });

  const menuRef = useRef<HTMLDivElement | null>(null);
  const tabsMenuRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollerRef.current;
    if (!el) return;
    let rafId = 0;
    const scheduleUpdate = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateScrollState();
      });
    };
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scheduleUpdate)
        : null;
    ro?.observe(el);
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [updateScrollState, totalTabCount]);

  const scrollTabsBy = (delta: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: "smooth" });
  };

  const clearDragState = useCallback(() => {
    activeDragTabIdRef.current = null;
    setDraggingTabId(null);
    setDropTarget(null);
    setNoteDropTabKey(null);
  }, []);

  // Scroll newly activated tab into view smoothly
  useEffect(() => {
    if (!activeTabKey) return;
    const el = tabRefs.current.get(activeTabKey);
    if (el) {
      el.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [activeTabKey]);

  // Dismiss tab context menu & open-tabs popover on outside click or Escape
  useEffect(() => {
    if (!contextMenu && !tabsMenuOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (tabsMenuRef.current?.contains(target)) return;
      setContextMenu(null);
      setTabsMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setContextMenu(null);
        setTabsMenuOpen(false);
      }
    };
    const handleWindowBlur = () => {
      setContextMenu(null);
      setTabsMenuOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [contextMenu, tabsMenuOpen]);

  useEffect(() => {
    window.addEventListener("dragend", clearDragState);
    window.addEventListener("drop", clearDragState);
    return () => {
      window.removeEventListener("dragend", clearDragState);
      window.removeEventListener("drop", clearDragState);
    };
  }, [clearDragState]);

  const openContextMenuAt = (
    e: React.MouseEvent,
    payload:
      | { kind: "note"; noteId: string }
      | { kind: "scope"; tabKey: string; label: string },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 204;
    const menuHeight = 160;
    const x =
      typeof window !== "undefined"
        ? Math.min(e.clientX, window.innerWidth - menuWidth - 8)
        : e.clientX;
    const y =
      typeof window !== "undefined"
        ? Math.min(e.clientY, window.innerHeight - menuHeight - 8)
        : e.clientY;
    setContextMenu({
      ...payload,
      x: Math.max(8, x),
      y: Math.max(8, y),
    });
  };

  return (
    <>
      <div
        role="tablist"
        aria-label="Open notes"
        className={`border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] select-none shrink-0 ${
          hasAnyTabs ? "block" : "lg:hidden"
        }`}
      >
        <div className="h-10 lg:h-9 px-2 flex items-end gap-1">
          {/* Left Scroll Overflow Arrow */}
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollTabsBy(-180)}
              title="Scroll tabs left"
              aria-label="Scroll tabs left"
              className="h-8 w-6 lg:h-7 lg:w-6 mb-0.5 rounded-md inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Horizontal Tab Scroller */}
          <div
            ref={scrollerRef}
            onScroll={updateScrollState}
            className="flex-1 min-w-0 h-full px-1 flex items-end gap-1 overflow-x-auto no-scrollbar"
          >
            {/* Mobile-Only First Tab: Workspace Tree View (preserved) */}
            {onSelectWorkspace && (
              <button
                type="button"
                role="tab"
                aria-selected={isWorkspaceActive}
                title="Workspace"
                onClick={onSelectWorkspace}
                className={`lg:hidden h-9 px-3 rounded-t-md inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-t border-x ${
                  isWorkspaceActive
                    ? "bg-[var(--bg-canvas)] text-[var(--text-primary)] border-[var(--border-subtle)] -mb-px"
                    : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                }`}
              >
                <FolderTree
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isWorkspaceActive
                      ? "text-[var(--accent)]"
                      : "text-[var(--text-muted)]"
                  }`}
                />
                <span>Workspace</span>
              </button>
            )}

            {/* Ordered Scope & Note Tabs (including shared Preview Tab) */}
            {orderedTabs.map((entry, idx) => {
              const showScopeNoteDivider =
                idx > 0 &&
                orderedTabs[idx - 1].kind === "scope" &&
                entry.kind === "note";

              if (entry.kind === "scope") {
                const item = entry.scope;
                const isPreview = entry.isPreview;
                const isActive = !isWorkspaceActive && activeTabKey === item.tabKey;
                const SmartIcon =
                  item.kind === "smart" && item.smartKind
                    ? SMART_VIEW_META[item.smartKind].icon
                    : null;
                const nbIconName =
                  item.kind === "notebook"
                    ? resolveNotebookIconName(item.notebook?.icon)
                    : item.kind === "space"
                      ? resolveNotebookIconName(item.space?.icon || "LayoutGrid")
                      : null;

                const isNoteDropHover = noteDropTabKey === item.tabKey;
                const canAcceptNoteDrop =
                  (Boolean(onDropNoteToNotebook) &&
                    ((item.kind === "notebook" && Boolean(item.notebook)) ||
                      (item.kind === "smart" && item.smartKind === "unfiled"))) ||
                  (Boolean(onDropNoteToSpace) &&
                    item.kind === "space" &&
                    Boolean(item.space));

                return (
                  <React.Fragment key={item.tabKey}>
                    {showScopeNoteDivider && (
                      <div className="h-4 w-px bg-[var(--border-subtle)] self-center mx-0.5 shrink-0" />
                    )}
                    <div
                      ref={(el) => {
                        if (el) tabRefs.current.set(item.tabKey, el);
                        else tabRefs.current.delete(item.tabKey);
                      }}
                      role="tab"
                      aria-selected={isActive}
                      onDragOver={(e) => {
                        if (!canAcceptNoteDrop) return;
                        if (
                          !e.dataTransfer.types.includes(
                            "application/x-kanso-note-id",
                          ) &&
                          !e.dataTransfer.types.includes(
                            "application/x-kanso-note-ids",
                          )
                        ) {
                          return;
                        }
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setNoteDropTabKey(item.tabKey);
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setNoteDropTabKey((prev) =>
                            prev === item.tabKey ? null : prev,
                          );
                        }
                      }}
                      onDrop={(e) => {
                        if (!canAcceptNoteDrop) return;
                        if (
                          !e.dataTransfer.types.includes(
                            "application/x-kanso-note-id",
                          ) &&
                          !e.dataTransfer.types.includes(
                            "application/x-kanso-note-ids",
                          )
                        ) {
                          return;
                        }
                        let noteIds: string[] = [];
                        const rawMulti = e.dataTransfer.getData(
                          "application/x-kanso-note-ids",
                        );
                        if (rawMulti) {
                          try {
                            const parsed = JSON.parse(rawMulti);
                            if (Array.isArray(parsed)) {
                              noteIds = parsed.filter(
                                (id): id is string =>
                                  typeof id === "string" && id.length > 0,
                              );
                            }
                          } catch {
                            // Ignore malformed JSON
                          }
                        }
                        if (noteIds.length === 0) {
                          const single = e.dataTransfer.getData(
                            "application/x-kanso-note-id",
                          );
                          if (single) noteIds = [single];
                        }
                        clearDragState();
                        if (noteIds.length === 0) return;
                        const payload =
                          noteIds.length === 1 ? noteIds[0] : noteIds;
                        e.preventDefault();
                        if (item.kind === "notebook" && item.notebook) {
                          onDropNoteToNotebook?.(payload, item.notebook.id);
                        } else if (item.kind === "space" && item.space) {
                          onDropNoteToSpace?.(payload, item.space.id);
                        } else if (
                          item.kind === "smart" &&
                          item.smartKind === "unfiled"
                        ) {
                          onDropNoteToNotebook?.(payload, null);
                        }
                      }}
                      onContextMenu={(e) =>
                        openContextMenuAt(e, {
                          kind: "scope",
                          tabKey: item.tabKey,
                          label: item.label,
                        })
                      }
                      onMouseDown={(e) => {
                        if (e.button === 1) {
                          e.preventDefault();
                          onCloseTab(item.tabKey);
                        }
                      }}
                      className={`relative group h-9 lg:h-8 max-w-[180px] min-w-[100px] pl-2.5 pr-1.5 rounded-t-md inline-flex items-center gap-1.5 text-xs transition-colors shrink-0 border-t border-x ${
                        isNoteDropHover
                          ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)] ring-1 ring-inset ring-[var(--accent)] font-medium"
                          : isActive
                            ? `bg-[var(--bg-canvas)] text-[var(--text-primary)] ${
                                isPreview ? "font-normal" : "font-medium"
                              } border-[var(--border-subtle)] -mb-px`
                            : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                      }`}
                    >
                      {!isPreview && (
                        <span
                          aria-hidden="true"
                          title={`Pinned ${
                            item.kind === "smart"
                              ? "view"
                              : item.kind === "space"
                                ? "space"
                                : "notebook"
                          }`}
                          className="pointer-events-none absolute -top-[3px] -right-[3px] z-10 w-3.5 h-3.5 rounded-full border flex items-center justify-center shadow-xs"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--accent)",
                          }}
                        >
                          <Pin className="w-2 h-2 rotate-45" />
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (isActive && isPreview) {
                            onPromotePreviewTab?.(item.tabKey);
                            return;
                          }
                          onSelectTab(item.tabKey);
                        }}
                        onDoubleClick={() => {
                          if (isPreview) onPromotePreviewTab?.(item.tabKey);
                        }}
                        title={
                          isPreview
                            ? `Preview: ${item.label} (Click again to keep open)`
                            : `Pinned ${
                                item.kind === "smart"
                                  ? "view"
                                  : item.kind === "space"
                                    ? "space"
                                    : "notebook"
                              }: ${item.label}`
                        }
                        className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                      >
                        {SmartIcon ? (
                          <SmartIcon
                            className={`w-3 h-3 shrink-0 ${
                              isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                            }`}
                          />
                        ) : (
                          <DynamicIcon
                            name={nbIconName || "BookOpen"}
                            className={`w-3 h-3 shrink-0 ${
                              isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                            }`}
                          />
                        )}
                        <span
                          className={`truncate ${isPreview ? "italic font-normal" : ""}`}
                        >
                          {item.label}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCloseTab(item.tabKey);
                        }}
                        aria-label={isPreview ? `Close ${item.label}` : `Unpin ${item.label}`}
                        className={`p-1 lg:p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity ${
                          isActive
                            ? "opacity-85 hover:opacity-100"
                            : "opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </React.Fragment>
                );
              }

              const note = entry.note;
              const isPreview = entry.isPreview;
              const isActive = !isWorkspaceActive && activeTabKey === note.id;
              const isSplit = !isWorkspaceActive && !isPreview && splitNoteId === note.id;
              const isBeingDragged = draggingTabId === note.id;
              const isTarget = !isPreview && dropTarget?.tabId === note.id;
              const label = note.title?.trim() || "Untitled Note";

              return (
                <React.Fragment key={note.id}>
                  {showScopeNoteDivider && (
                    <div className="h-4 w-px bg-[var(--border-subtle)] self-center mx-0.5 shrink-0" />
                  )}
                  <div
                    ref={(el) => {
                      if (el) tabRefs.current.set(note.id, el);
                      else tabRefs.current.delete(note.id);
                    }}
                    role="tab"
                    aria-selected={isActive}
                    draggable={!isPreview}
                    onDragStart={(e) => {
                      if (isPreview) return;
                      e.dataTransfer.setData(TAB_DRAG_MIME, note.id);
                      e.dataTransfer.effectAllowed = "move";
                      activeDragTabIdRef.current = note.id;
                      setDraggingTabId(note.id);
                    }}
                    onDragEnd={clearDragState}
                    onDragOver={(e) => {
                      if (isPreview) return;
                      if (!e.dataTransfer.types.includes(TAB_DRAG_MIME)) return;
                      if (activeDragTabIdRef.current === note.id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position: "before" | "after" =
                        e.clientX < rect.left + rect.width / 2 ? "before" : "after";
                      setDropTarget((prev) =>
                        prev?.tabId === note.id && prev.position === position
                          ? prev
                          : { tabId: note.id, position },
                      );
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setDropTarget((prev) =>
                          prev?.tabId === note.id ? null : prev,
                        );
                      }
                    }}
                    onDrop={(e) => {
                      if (isPreview) return;
                      if (!e.dataTransfer.types.includes(TAB_DRAG_MIME)) return;
                      const draggedId =
                        e.dataTransfer.getData(TAB_DRAG_MIME) ||
                        activeDragTabIdRef.current;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position: "before" | "after" =
                        e.clientX < rect.left + rect.width / 2 ? "before" : "after";
                      clearDragState();
                      if (!draggedId || draggedId === note.id) return;
                      e.preventDefault();
                      onReorderNoteTabs(draggedId, note.id, position);
                    }}
                    onContextMenu={(e) =>
                      openContextMenuAt(e, { kind: "note", noteId: note.id })
                    }
                    onMouseDown={(e) => {
                      if (e.button === 1) {
                        e.preventDefault();
                        onCloseTab(note.id);
                      }
                    }}
                    className={`relative group h-9 lg:h-8 max-w-[200px] sm:max-w-[220px] min-w-[116px] sm:min-w-[120px] pl-2.5 pr-1.5 rounded-t-md inline-flex items-center gap-1.5 text-xs transition-colors shrink-0 border-t border-x ${
                      isBeingDragged ? "opacity-45" : ""
                    } ${
                      isActive
                        ? `bg-[var(--bg-canvas)] text-[var(--text-primary)] ${
                            isPreview ? "font-normal" : "font-medium"
                          } border-[var(--border-subtle)] -mb-px`
                        : isSplit
                          ? "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] font-medium border-[var(--border-subtle)] -mb-px"
                          : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                    }`}
                  >
                    {isTarget && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[var(--accent)] z-20 ${
                          dropTarget.position === "before" ? "left-0" : "right-0"
                        }`}
                      />
                    )}

                    {note.pinned && (
                      <span
                        aria-hidden="true"
                        title="Pinned note"
                        className="pointer-events-none absolute -top-[3px] -right-[3px] z-10 w-3.5 h-3.5 rounded-full border flex items-center justify-center shadow-xs"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--accent)",
                        }}
                      >
                        <Pin className="w-2 h-2 rotate-45" />
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (isActive && isPreview) {
                          onPromotePreviewTab?.(note.id);
                          return;
                        }
                        onSelectTab(note.id);
                      }}
                      onDoubleClick={() => {
                        if (isPreview) onPromotePreviewTab?.(note.id);
                      }}
                      title={
                        isPreview
                          ? `Preview: ${label} (Click again to keep open)`
                          : isSplit
                            ? `${label} (Split Pane)`
                            : label
                      }
                      className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                    >
                      {isSplit ? (
                        <Columns2 className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                      ) : (
                        <NotePageIcon
                          icon={note.icon}
                          className={`w-3 h-3 shrink-0 ${
                            isActive
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-muted)]"
                          }`}
                        />
                      )}
                      <span
                        className={`truncate ${isPreview ? "italic font-normal" : ""}`}
                      >
                        {label}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(note.id);
                      }}
                      aria-label={`Close ${label}`}
                      className={`h-7 w-7 sm:h-auto sm:w-auto flex items-center justify-center sm:p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity ${
                        isActive || isSplit
                          ? "opacity-85 hover:opacity-100"
                          : "opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                      }`}
                    >
                      <X className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                    </button>
                  </div>
                </React.Fragment>
              );
            })}

            {/* New Note Tab (+) button on strip */}
            <button
              type="button"
              onClick={onCreateNoteTab}
              title="New note tab"
              aria-label="New note tab"
              className="h-9 w-9 sm:h-7 sm:w-7 mb-0.5 ml-0.5 rounded-md inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>

          {/* Right Scroll Overflow Arrow + Open Tabs Dropdown Menu */}
          <div className="flex items-center gap-0.5 mb-0.5 shrink-0">
            {canScrollRight && (
              <button
                type="button"
                onClick={() => scrollTabsBy(180)}
                title="Scroll tabs right"
                aria-label="Scroll tabs right"
                className="h-8 w-6 lg:h-7 lg:w-6 rounded-md inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}

            {totalTabCount > 0 && (
              <div ref={tabsMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setTabsMenuOpen((o) => !o)}
                  title="Open tabs menu"
                  aria-label="Open tabs menu"
                  aria-expanded={tabsMenuOpen}
                  className={`h-9 sm:h-7 px-2.5 sm:px-1.5 rounded-md inline-flex items-center gap-1 text-xs sm:text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                    tabsMenuOpen
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  }`}
                >
                  <span>{totalTabCount}</span>
                  <ChevronDown className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                </button>

                {tabsMenuOpen && (
                  <>
                    {/* Mobile Full-Height Vertical Tab Switcher Sheet */}
                    <div className="sm:hidden">
                      <BottomSheet
                        isOpen={tabsMenuOpen}
                        onClose={() => setTabsMenuOpen(false)}
                        title={`Open Tabs (${totalTabCount})`}
                        ariaLabel="Open note tabs switcher"
                        maxHeightClass="max-h-[88dvh]"
                        headerActions={
                          openNotes.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setTabsMenuOpen(false);
                                onCloseAllTabs();
                              }}
                              className="h-9 px-2.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Close all
                            </button>
                          ) : undefined
                        }
                        footer={
                          <div className="p-3">
                            <button
                              type="button"
                              onClick={() => {
                                setTabsMenuOpen(false);
                                onCreateNoteTab();
                              }}
                              className="w-full h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                              style={{
                                backgroundColor: "var(--accent)",
                                color: "var(--accent-fg)",
                              }}
                            >
                              <Plus className="w-4 h-4" />
                              <span>New Note Tab</span>
                            </button>
                          </div>
                        }
                      >
                        <div className="p-2.5 space-y-1 text-sm">
                          {orderedTabs.map((entry) => {
                            if (entry.kind === "scope") {
                              const item = entry.scope;
                              const isPreview = entry.isPreview;
                              const isActive =
                                !isWorkspaceActive && activeTabKey === item.tabKey;
                              const SmartIcon =
                                item.kind === "smart" && item.smartKind
                                  ? SMART_VIEW_META[item.smartKind].icon
                                  : null;
                              const nbIconName =
                                item.kind === "notebook"
                                  ? resolveNotebookIconName(item.notebook?.icon)
                                  : item.kind === "space"
                                    ? resolveNotebookIconName(item.space?.icon || "LayoutGrid")
                                    : null;
                              return (
                                <div
                                  key={item.tabKey}
                                  className="flex items-center gap-2 rounded-xl px-3 min-h-[46px] transition-colors"
                                  style={{
                                    backgroundColor: isActive
                                      ? "var(--accent-soft)"
                                      : "var(--bg-surface)",
                                  }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTabsMenuOpen(false);
                                      onSelectTab(item.tabKey);
                                    }}
                                    className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2.5 text-left cursor-pointer"
                                    style={{
                                      color: isActive
                                        ? "var(--accent)"
                                        : "var(--text-primary)",
                                    }}
                                  >
                                    {!isPreview ? (
                                      <Pin className="w-4 h-4 shrink-0 opacity-75" />
                                    ) : SmartIcon ? (
                                      <SmartIcon className="w-4 h-4 shrink-0 opacity-80" />
                                    ) : (
                                      <DynamicIcon
                                        name={nbIconName || "BookOpen"}
                                        className="w-4 h-4 shrink-0 opacity-80"
                                      />
                                    )}
                                    <span
                                      className={`truncate ${
                                        isPreview ? "italic font-normal" : "font-medium"
                                      }`}
                                    >
                                      {item.label}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onCloseTab(item.tabKey)}
                                    aria-label={
                                      isPreview
                                        ? `Close ${item.label}`
                                        : `Unpin ${item.label}`
                                    }
                                    className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            }

                            const note = entry.note;
                            const isPreview = entry.isPreview;
                            const isActive =
                              !isWorkspaceActive && activeTabKey === note.id;
                            const isSplit =
                              !isWorkspaceActive && !isPreview && splitNoteId === note.id;
                            const label = note.title?.trim() || "Untitled Note";
                            return (
                              <div
                                key={note.id}
                                className="flex items-center gap-2 rounded-xl px-3 min-h-[46px] transition-colors"
                                style={{
                                  backgroundColor: isActive
                                    ? "var(--accent-soft)"
                                    : "var(--bg-surface)",
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTabsMenuOpen(false);
                                    onSelectTab(note.id);
                                  }}
                                  className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2.5 text-left cursor-pointer"
                                  style={{
                                    color: isActive
                                      ? "var(--accent)"
                                      : "var(--text-primary)",
                                  }}
                                >
                                  <NotePageIcon
                                    icon={note.icon}
                                    className="w-4 h-4 shrink-0 opacity-80"
                                  />
                                  <span
                                    className={`truncate ${
                                      isPreview ? "italic font-normal" : "font-medium"
                                    }`}
                                  >
                                    {label}
                                  </span>
                                  {isSplit && (
                                    <span
                                      className="text-[11px] font-mono shrink-0"
                                      style={{ color: "var(--accent)" }}
                                    >
                                      Split
                                    </span>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onCloseTab(note.id)}
                                  aria-label={`Close ${label}`}
                                  className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </BottomSheet>
                    </div>

                    {/* Desktop Dropdown */}
                    <div
                      role="menu"
                      aria-label="All open tabs"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                      className="hidden sm:block absolute right-0 top-full mt-1 z-50 w-64 max-h-80 overflow-y-auto rounded-xl border p-1.5 text-xs space-y-0.5"
                    >
                    <div
                      className="px-2 py-1 flex items-center justify-between text-[11px] font-semibold border-b mb-1"
                      style={{
                        color: "var(--text-muted)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <span>Open Tabs ({totalTabCount})</span>
                      {openNotes.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTabsMenuOpen(false);
                            onCloseAllTabs();
                          }}
                          className="font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Close all
                        </button>
                      )}
                    </div>

                    {orderedTabs.map((entry) => {
                      if (entry.kind === "scope") {
                        const item = entry.scope;
                        const isPreview = entry.isPreview;
                        const isActive =
                          !isWorkspaceActive && activeTabKey === item.tabKey;
                        const SmartIcon =
                          item.kind === "smart" && item.smartKind
                            ? SMART_VIEW_META[item.smartKind].icon
                            : null;
                        const nbIconName =
                          item.kind === "notebook"
                            ? resolveNotebookIconName(item.notebook?.icon)
                            : item.kind === "space"
                              ? resolveNotebookIconName(item.space?.icon || "LayoutGrid")
                              : null;
                        return (
                          <div
                            key={item.tabKey}
                            className="group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: isActive
                                ? "var(--accent-soft)"
                                : "transparent",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setTabsMenuOpen(false);
                                onSelectTab(item.tabKey);
                              }}
                              className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                              style={{
                                color: isActive
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {!isPreview ? (
                                <Pin className="w-3 h-3 shrink-0 opacity-75" />
                              ) : SmartIcon ? (
                                <SmartIcon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                              ) : (
                                <DynamicIcon
                                  name={nbIconName || "BookOpen"}
                                  className="w-3.5 h-3.5 shrink-0 opacity-80"
                                />
                              )}
                              <span
                                className={`truncate ${
                                  isPreview ? "italic font-normal" : "font-medium"
                                }`}
                              >
                                {item.label}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onCloseTab(item.tabKey)}
                              aria-label={
                                isPreview
                                  ? `Close ${item.label}`
                                  : `Unpin ${item.label}`
                              }
                              className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      }

                      const note = entry.note;
                      const isPreview = entry.isPreview;
                      const isActive =
                        !isWorkspaceActive && activeTabKey === note.id;
                      const isSplit =
                        !isWorkspaceActive && !isPreview && splitNoteId === note.id;
                      const label = note.title?.trim() || "Untitled Note";
                      return (
                        <div
                          key={note.id}
                          className="group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            backgroundColor: isActive
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setTabsMenuOpen(false);
                              onSelectTab(note.id);
                            }}
                            className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                            style={{
                              color: isActive
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            <NotePageIcon
                              icon={note.icon}
                              className="w-3.5 h-3.5 shrink-0 opacity-80"
                            />
                            <span
                              className={`truncate ${
                                isPreview ? "italic font-normal" : ""
                              }`}
                            >
                              {label}
                            </span>
                            {isSplit && (
                              <span
                                className="text-[10px] font-mono shrink-0"
                                style={{ color: "var(--accent)" }}
                              >
                                Split
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onCloseTab(note.id)}
                            aria-label={`Close ${label}`}
                            className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right-Click Tab Context Menu */}
      {contextMenu && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Tab actions"
          style={{
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
          className="fixed z-50 min-w-[196px] rounded-xl border p-1.5 text-xs"
        >
          {contextMenu.kind === "note" ? (
            <>
              {previewTabKey === contextMenu.noteId && onPromotePreviewTab && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const targetId = contextMenu.noteId;
                    setContextMenu(null);
                    onPromotePreviewTab(targetId);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Pin className="w-3.5 h-3.5 opacity-75" />
                  <span>Keep Tab Open</span>
                </button>
              )}

              {onToggleSplitNote &&
                openNotes.length >= 2 &&
                previewTabKey !== contextMenu.noteId &&
                activeTabKey !== contextMenu.noteId && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const targetId = contextMenu.noteId;
                      setContextMenu(null);
                      onToggleSplitNote(targetId);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Columns2 className="w-3.5 h-3.5 opacity-75" />
                    <span>
                      {splitNoteId === contextMenu.noteId
                        ? "Close Split View"
                        : "Open in Split View"}
                    </span>
                  </button>
                )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const targetId = contextMenu.noteId;
                  setContextMenu(null);
                  onCloseTab(targetId);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <span>Close Tab</span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={openNotes.length <= 1}
                onClick={() => {
                  const targetId = contextMenu.noteId;
                  setContextMenu(null);
                  onCloseOtherNoteTabs(targetId);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <span>Close Others</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  onCloseAllTabs();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <span>Close All Note Tabs</span>
              </button>
            </>
          ) : (
            <>
              {previewTabKey === contextMenu.tabKey && onPromotePreviewTab ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const targetKey = contextMenu.tabKey;
                      setContextMenu(null);
                      onPromotePreviewTab(targetKey);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pin className="w-3.5 h-3.5 opacity-75" />
                    <span>Keep Tab Open</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const targetKey = contextMenu.tabKey;
                      setContextMenu(null);
                      onCloseTab(targetKey);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span>Close Tab</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const targetKey = contextMenu.tabKey;
                    setContextMenu(null);
                    onCloseTab(targetKey);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <span>Unpin "{contextMenu.label}" Tab</span>
                </button>
              )}

              {openNotes.length > 0 && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    onCloseAllTabs();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <span>Close All Note Tabs</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
};
