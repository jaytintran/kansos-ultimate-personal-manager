import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  isWorkspaceTabView,
  useWorkspaceTabs,
} from "../../contexts/WorkspaceTabsContext";
import type { CrossViewBacklink } from "../../lib/crossViewBacklinks";
import type {
  AiVaultJumpRequest,
  BookNoteLink,
  ContextMenuRecord,
  DetailSheetTarget,
  ListItemJumpRequest,
  NoteJumpRequest,
  ViewId,
} from "../../types";
import type { AiVaultContextHandlers } from "../../types/aiVault";
import type {
  ViewTabSessionBridge,
  WorkspaceTab,
  WorkspaceTabIcon,
  WorkspaceTabView,
} from "../../types/workspaceTabs";
import type { TimestampFieldFocus } from "../TimestampsModal";
import { UnifiedNewTabPicker } from "./UnifiedNewTabPicker";
import { WorkspaceTabBar } from "./WorkspaceTabBar";

const NotesView = lazy(() =>
  import("../../views/NotesView").then((m) => ({ default: m.NotesView })),
);
const ListsView = lazy(() =>
  import("../../views/ListsView").then((m) => ({ default: m.ListsView })),
);
const AiVaultView = lazy(() =>
  import("../../views/AiVaultView").then((m) => ({ default: m.AiVaultView })),
);

const TabLoadingFallback: React.FC = () => (
  <div className="flex-1 flex items-center justify-center p-8 text-xs text-[var(--text-muted)]">
    Loading workspace…
  </div>
);

interface WorkspaceTabViewportProps {
  shellActiveView: ViewId;
  isTabbedViewVisible: boolean;
  onSyncShellView: (view: ViewId) => void;
  onOpenDetail: (target: DetailSheetTarget) => void;
  onOpenContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
  onJumpToBookLocation: (bookLink: BookNoteLink) => void;
  onJumpToNote: (noteId: string, opts?: { newTab?: boolean }) => void;
  onJumpToListItem: (listItemId: string, opts?: { newTab?: boolean }) => void;
  onJumpToAiChat: (chatId: string, opts?: { newTab?: boolean }) => void;
  onJumpToCrossViewBacklink: (backlink: CrossViewBacklink) => void;
  onOpenTimestamps: (entryId: string, focus?: TimestampFieldFocus) => void;
  noteJumpRequest: NoteJumpRequest | null;
  listItemJumpRequest: ListItemJumpRequest | null;
  aiVaultJumpRequest: AiVaultJumpRequest | null;
  notesOpenTabHandlerRef: React.MutableRefObject<((noteId: string) => void) | null>;
  notesSelectNoteHandlerRef: React.MutableRefObject<((noteId: string) => void) | null>;
  notesIsSelectedRef: React.MutableRefObject<((noteId: string) => boolean) | null>;
  notesMoveNoteHandlerRef: React.MutableRefObject<((noteId: string) => void) | null>;
  listsOpenTabHandlerRef: React.MutableRefObject<((itemId: string) => void) | null>;
  listsSelectItemHandlerRef: React.MutableRefObject<((itemId: string) => void) | null>;
  listsIsSelectedRef: React.MutableRefObject<((itemId: string) => boolean) | null>;
  aiVaultContextHandlersRef: React.MutableRefObject<AiVaultContextHandlers | null>;
}

export const WorkspaceTabViewport: React.FC<WorkspaceTabViewportProps> = ({
  shellActiveView,
  isTabbedViewVisible,
  onSyncShellView,
  onOpenDetail,
  onOpenContextMenu,
  onJumpToBookLocation,
  onJumpToNote,
  onJumpToListItem,
  onJumpToAiChat,
  onJumpToCrossViewBacklink,
  onOpenTimestamps,
  noteJumpRequest,
  listItemJumpRequest,
  aiVaultJumpRequest,
  notesOpenTabHandlerRef,
  notesSelectNoteHandlerRef,
  notesIsSelectedRef,
  notesMoveNoteHandlerRef,
  listsOpenTabHandlerRef,
  listsSelectItemHandlerRef,
  listsIsSelectedRef,
  aiVaultContextHandlersRef,
}) => {
  const { pushToast } = useWorkspace();
  const {
    allTabs,
    mountedOrder,
    jumpRequestsByTabId,
    getActiveTabForView,
    openNewTab,
    closeTab,
    navigateTab,
    openLinkFromTab,
    syncTabMetadata,
    updateTabViewState,
    goBack,
    goForward,
    issueJumpRequest,
  } = useWorkspaceTabs();

  const lastTabViewRef = useRef<WorkspaceTabView>("notes");
  if (isWorkspaceTabView(shellActiveView)) {
    lastTabViewRef.current = shellActiveView;
  }
  const currentTabView: WorkspaceTabView = isWorkspaceTabView(shellActiveView)
    ? shellActiveView
    : lastTabViewRef.current;

  const activeTabForView = getActiveTabForView(currentTabView);
  const activeTabId = activeTabForView.id;

  const mountedSet = useMemo(() => new Set(mountedOrder), [mountedOrder]);
  const mountedTabs = useMemo(
    () => allTabs.filter((t) => mountedSet.has(t.id)),
    [allTabs, mountedSet],
  );

  const handleSelectTabSideEffects = useCallback(
    (tab: WorkspaceTab) => {
      onSyncShellView(tab.activeView);
    },
    [onSyncShellView],
  );

  const handleClickActiveTabRoot = useCallback(
    (tab: WorkspaceTab) => {
      issueJumpRequest(tab.id, tab.activeView, null, {
        scopeKey: tab.scopeKey ?? null,
        returnToRoot: true,
      });
    },
    [issueJumpRequest],
  );

  // Global keyboard shortcuts for workspace tabs scoped to active view
  useEffect(() => {
    if (!isTabbedViewVisible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      const target = e.target as HTMLElement | null;
      const inEditable = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable),
      );

      if (key === "t" && !e.shiftKey) {
        e.preventDefault();
        openNewTab({
          view: currentTabView,
          isHomePicker: true,
          activate: true,
        });
        return;
      }

      if (key === "w" && !e.shiftKey) {
        e.preventDefault();
        closeTab(activeTabId);
        return;
      }

      if ((e.key === "[" || e.code === "BracketLeft") && !inEditable) {
        e.preventDefault();
        const entry = goBack(activeTabId);
        if (entry) onSyncShellView(entry.view);
        return;
      }

      if ((e.key === "]" || e.code === "BracketRight") && !inEditable) {
        e.preventDefault();
        const entry = goForward(activeTabId);
        if (entry) onSyncShellView(entry.view);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isTabbedViewVisible,
    currentTabView,
    activeTabId,
    openNewTab,
    closeTab,
    goBack,
    goForward,
    onSyncShellView,
  ]);

  const handleOpenFromPicker = useCallback(
    (
      sourceTabId: string,
      payload: {
        view: WorkspaceTabView;
        entityId: string | null;
        scopeKey: string;
        title: string;
        icon: WorkspaceTabIcon;
        newTab: boolean;
      },
    ) => {
      if (payload.newTab) {
        openNewTab({
          view: payload.view,
          entityId: payload.entityId,
          scopeKey: payload.scopeKey,
          title: payload.title,
          icon: payload.icon,
          isHomePicker: false,
          activate: false,
          afterTabId: sourceTabId,
        });
        pushToast("Opened in new tab", "neutral");
        return;
      }

      navigateTab(sourceTabId, {
        view: payload.view,
        entityId: payload.entityId,
        scopeKey: payload.scopeKey,
        title: payload.title,
        icon: payload.icon,
        isHomePicker: false,
      });
      issueJumpRequest(sourceTabId, payload.view, payload.entityId, {
        scopeKey: payload.scopeKey,
      });
      onSyncShellView(payload.view);
    },
    [openNewTab, navigateTab, issueJumpRequest, onSyncShellView, pushToast],
  );

  return (
    <div
      className={
        isTabbedViewVisible
          ? "flex-1 min-h-0 h-full lg:h-dvh w-full flex flex-col overflow-hidden"
          : "hidden"
      }
      aria-hidden={!isTabbedViewVisible}
    >
      {isTabbedViewVisible && (
        <WorkspaceTabBar
          activeView={currentTabView}
          onSelectTabSideEffects={handleSelectTabSideEffects}
          onClickActiveTabRoot={handleClickActiveTabRoot}
        />
      )}

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
        <Suspense fallback={<TabLoadingFallback />}>
          {mountedTabs.map((tab) => {
            const isTabActive =
              isTabbedViewVisible &&
              tab.activeView === currentTabView &&
              tab.id === activeTabId;

            const bridge: ViewTabSessionBridge = {
              tabId: tab.id,
              isActive: isTabActive,
              isPinned: tab.isPinned,
              externalJumpRequest: jumpRequestsByTabId[tab.id] ?? null,
              initialViewState: tab.viewState,
              onReportActiveEntity: (payload) => {
                syncTabMetadata(tab.id, {
                  entityId: payload.entityId,
                  scopeKey: payload.scopeKey,
                  title: payload.title,
                  icon: payload.icon,
                  view: tab.activeView,
                  isHomePicker: false,
                  pushHistory: payload.pushHistory,
                });
              },
              onSyncViewState: (patch) => {
                updateTabViewState(tab.id, patch);
              },
              onInterceptOpenLink: (payload) => {
                const res = openLinkFromTab(tab.id, payload);
                if (res.handledInNewTab && res.targetTab) {
                  if (payload.newTab && payload.activate !== true) {
                    pushToast("Opened in new tab", "neutral");
                  } else if (res.targetTab.activeView) {
                    onSyncShellView(res.targetTab.activeView);
                  }
                  return true;
                }
                return false;
              },
            };

            return (
              <div
                key={tab.id}
                className={
                  isTabActive
                    ? "flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden"
                    : "hidden"
                }
                aria-hidden={!isTabActive}
              >
                {tab.isHomePicker ? (
                  <UnifiedNewTabPicker
                    tab={tab}
                    onOpenDestination={(payload) =>
                      handleOpenFromPicker(tab.id, payload)
                    }
                  />
                ) : tab.activeView === "notes" ? (
                  <NotesView
                    key={`${tab.id}:notes`}
                    tabSession={bridge}
                    onOpenContextMenu={onOpenContextMenu}
                    onJumpToBookLocation={onJumpToBookLocation}
                    onJumpToListItem={onJumpToListItem}
                    onJumpToAiChat={onJumpToAiChat}
                    onJumpToCrossViewBacklink={onJumpToCrossViewBacklink}
                    noteJumpRequest={isTabActive ? noteJumpRequest : null}
                    onOpenTimestamps={onOpenTimestamps}
                    openTabHandlerRef={
                      isTabActive ? notesOpenTabHandlerRef : undefined
                    }
                    selectNoteHandlerRef={
                      isTabActive ? notesSelectNoteHandlerRef : undefined
                    }
                    isSelectedNoteRef={isTabActive ? notesIsSelectedRef : undefined}
                    moveNoteHandlerRef={
                      isTabActive ? notesMoveNoteHandlerRef : undefined
                    }
                  />
                ) : tab.activeView === "lists" ? (
                  <ListsView
                    key={`${tab.id}:lists`}
                    tabSession={bridge}
                    onOpenDetail={onOpenDetail}
                    onOpenContextMenu={onOpenContextMenu}
                    onJumpToBookLocation={onJumpToBookLocation}
                    onJumpToNote={onJumpToNote}
                    listItemJumpRequest={
                      isTabActive ? listItemJumpRequest : null
                    }
                    selectItemHandlerRef={
                      isTabActive ? listsSelectItemHandlerRef : undefined
                    }
                    isSelectedItemRef={isTabActive ? listsIsSelectedRef : undefined}
                    openTabHandlerRef={
                      isTabActive ? listsOpenTabHandlerRef : undefined
                    }
                  />
                ) : (
                  <AiVaultView
                    key={`${tab.id}:ai-vault`}
                    tabSession={bridge}
                    onOpenContextMenu={onOpenContextMenu}
                    contextHandlersRef={
                      isTabActive ? aiVaultContextHandlersRef : undefined
                    }
                    onJumpToNote={onJumpToNote}
                    onJumpToBookLocation={onJumpToBookLocation}
                    aiVaultJumpRequest={isTabActive ? aiVaultJumpRequest : null}
                  />
                )}
              </div>
            );
          })}
        </Suspense>
      </div>
    </div>
  );
};
