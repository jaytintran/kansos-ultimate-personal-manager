export type AiPlatform =
  | "chatgpt"
  | "claude"
  | "gemini"
  | "perplexity"
  | "deepseek"
  | "grok"
  | "other";

export type AiTurnRole = "user" | "assistant" | "note";

export type AiMarginAnnotationColor = "amber" | "sage" | "sky" | "rose";

export type AiReadingWidth = "normal" | "wide";

export type AiReadingFont = "sans" | "serif" | "mono";

export interface AiTurnSource {
  id: string;
  title: string;
  url?: string;
  snippet?: string;
}

export interface AiConversationTurn {
  id: string;
  role: AiTurnRole;
  contentHtml: string;
  thinkingText?: string;
  sources?: AiTurnSource[];
  collapsed?: boolean;
  createdAt: string;
}

export interface AiMarginAnnotation {
  id: string;
  turnId: string;
  quoteText: string;
  comment: string;
  color: AiMarginAnnotationColor;
  createdAt: string;
  updatedAt: string;
}

export interface AiChatFolder {
  id: string;
  name: string;
  parentId: string | null;
  icon?: string;
  sortOrder?: number;
  createdAt: string;
}

/**
 * Synced lightweight metadata stored in KansoWorkspace.
 * Heavy turn content, thinking blocks, sources, and margin annotations stay local-first in IndexedDB.
 */
export interface AiChatRecord {
  id: string;
  title: string;
  platform: AiPlatform;
  model: string;
  topic: string;
  folderId: string | null;
  tags: string[];
  favorite: boolean;
  chatDate: string | null; // YYYY-MM-DD or ISO timestamp
  sourceUrl: string;
  turnCount: number;
  previewPrompt: string;
  hasCode: boolean;
  annotationCount: number;
  linkedNoteIds: string[];
  linkedBookIds: string[];
  readingWidth?: AiReadingWidth;
  readingFont?: AiReadingFont;
  sortOrder?: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Local-first full conversation payload stored in IndexedDB (`ai_vault_conversations`).
 */
export interface AiChatBodyRecord {
  chatId: string;
  turns: AiConversationTurn[];
  annotations: AiMarginAnnotation[];
  searchText: string;
  searchPromptText?: string;
  searchReplyText?: string;
  updatedAt: string;
}

export interface AiVaultJumpRequest {
  chatId: string;
  turnId?: string;
  nonce: number;
}

export type AiVaultScope =
  | { kind: "all" }
  | { kind: "favorites" }
  | { kind: "unfiled" }
  | { kind: "topics_hub" }
  | { kind: "tags_hub" }
  | { kind: "models_hub" }
  | { kind: "folder"; folderId: string }
  | { kind: "model"; platform: AiPlatform; modelName: string }
  | { kind: "topic"; topic: string }
  | { kind: "tag"; tag: string }
  | { kind: "custom_smart"; smartViewId: string };

export interface AiVaultContextHandlers {
  openChatTab: (
    chatId: string,
    options?: { newTab?: boolean; activate?: boolean },
  ) => void;
  toggleSplitChat?: (chatId: string) => void;
  appendMarkdown: (chat: AiChatRecord) => void;
  sendChatToNote: (chat: AiChatRecord) => void;
  exportChatMarkdown: (chat: AiChatRecord) => void;
  copyChatMarkdown: (chat: AiChatRecord) => void;
  requestMoveChat?: (chat: AiChatRecord) => void;
  requestDeleteChat: (chat: AiChatRecord) => void;
  selectScope: (scope: AiVaultScope, options?: { newTab?: boolean }) => void;
  createFolder: (parentId: string | null) => void;
  editFolder: (folder: AiChatFolder) => void;
  deleteFolder: (folder: AiChatFolder) => void;
  createBlankChatInFolder: (folderId: string | null) => void;
  renameTopic: (oldTopic: string, newTopic: string) => void;
  removeTopic: (topic: string) => void;
  renameTag: (oldTag: string, newTag: string) => void;
  removeTagGlobally: (tag: string) => void;
  // Turn-level actions inside active AiVaultReader
  copyTurnMarkdown?: (turn: AiConversationTurn) => void;
  toggleEditTurn?: (turnId: string) => void;
  toggleCollapseTurn?: (turnId: string) => void;
  sendTurnToNote?: (chat: AiChatRecord, turn: AiConversationTurn) => void;
  splitTurn?: (turnId: string) => void;
  mergeWithNextTurn?: (turnId: string) => void;
  insertNoteBelowTurn?: (turnId: string) => void;
  moveTurn?: (turnId: string, direction: -1 | 1) => void;
  deleteTurn?: (turnId: string) => void;
}
