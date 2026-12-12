export type WorkspaceTabView = "notes" | "lists" | "ai-vault";

export interface WorkspaceTabIcon {
  kind: "home" | "view" | "emoji";
  view?: WorkspaceTabView;
  emoji?: string;
}

export interface WorkspaceHistoryEntry {
  view: WorkspaceTabView;
  entityId: string | null;
  scopeKey?: string | null;
  title: string;
  isHomePicker: boolean;
}

export interface NotesTabViewState {
  scope?: { kind: string; notebookId?: string; spaceId?: string };
  drilledParentId?: string | null;
  pinnedScopeKeys?: string[];
  openTabIds?: string[];
  activeTabId?: string | null;
  previewTabKey?: string | null;
  previewAnchorKey?: string | null;
  splitNoteId?: string | null;
  search?: string;
  selectedTag?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  connOpenDesktop?: boolean;
  inspectorTab?: "outline" | "connections";
  mainScrollTop?: number;
}

export interface ListsTabViewState {
  scope?: { kind: "list"; listId: string } | { kind: "smart"; status: string };
  statusFilter?: string;
  tagFilter?: string;
  subTab?: string;
  selectedItemId?: string | null;
  pinnedScopeKeys?: string[];
  openTabIds?: string[];
  activeTabKey?: string | null;
  splitItemId?: string | null;
  collapsedGroups?: Record<string, boolean>;
  search?: string;
  sublistFilter?: string;
  mainScrollTop?: number;
}

export interface AiVaultTabViewState {
  scope?: {
    kind: string;
    folderId?: string;
    modelName?: string;
    topic?: string;
    tag?: string;
  };
  searchQuery?: string;
  searchScope?: string;
  platformFilter?: string;
  onlyWithCode?: boolean;
  onlyAnnotated?: boolean;
  pinnedScopeKeys?: string[];
  openTabIds?: string[];
  activeTabKey?: string | null;
  previewTabKey?: string | null;
  previewAnchorKey?: string | null;
  splitChatId?: string | null;
  expandedFolders?: Record<string, boolean>;
  previewChatId?: string | null;
  mainScrollTop?: number;
}

export interface WorkspaceTabViewState {
  notes?: NotesTabViewState;
  lists?: ListsTabViewState;
  aiVault?: AiVaultTabViewState;
}

export interface WorkspaceTab {
  id: string;
  activeView: WorkspaceTabView;
  entityId: string | null;
  scopeKey?: string | null;
  isHomePicker: boolean;
  title: string;
  icon: WorkspaceTabIcon;
  historyStack: WorkspaceHistoryEntry[];
  historyIndex: number;
  isPinned: boolean;
  viewState: WorkspaceTabViewState;
}

export interface ViewTabPool {
  tabs: WorkspaceTab[];
  activeTabId: string;
}

export type WorkspaceTabSessions = Record<WorkspaceTabView, ViewTabPool>;

export interface WorkspaceTabJumpRequest {
  view: WorkspaceTabView;
  entityId: string | null;
  scopeKey?: string | null;
  returnToRoot?: boolean;
  nonce: number;
}

export interface ViewTabSessionBridge {
  tabId: string;
  isActive: boolean;
  isPinned: boolean;
  externalJumpRequest: WorkspaceTabJumpRequest | null;
  initialViewState?: WorkspaceTabViewState;
  onReportActiveEntity: (payload: {
    entityId: string | null;
    scopeKey?: string | null;
    title: string;
    icon?: WorkspaceTabIcon;
    pushHistory?: boolean;
  }) => void;
  onSyncViewState: (patch: WorkspaceTabViewState) => void;
  onInterceptOpenLink: (payload: {
    view: WorkspaceTabView;
    entityId: string | null;
    scopeKey?: string | null;
    title: string;
    icon?: WorkspaceTabIcon;
    newTab: boolean;
    activate?: boolean;
  }) => boolean;
}
