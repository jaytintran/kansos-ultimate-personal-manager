import React, { useState } from "react";
import {
  CheckSquare,
  Columns2,
  Download,
  FolderInput,
  MessageSquare,
  NotebookPen,
  PanelTop,
  Star,
  Trash2,
} from "lucide-react";
import type { AiChatRecord } from "../../types/aiVault";
import { AI_PLATFORM_META, formatAiChatDate } from "./aiVaultUiUtils";
import { BottomSheet } from "../ui/BottomSheet";

export interface AiVaultMobileActionSheetProps {
  chat: AiChatRecord | null;
  folderName: string | null;
  isSelected: boolean;
  onClose: () => void;
  onOpenChat: (chat: AiChatRecord) => void;
  onOpenInNewTab: (chat: AiChatRecord) => void;
  onOpenInSplit: (chat: AiChatRecord) => void;
  onToggleStar: (chat: AiChatRecord) => void;
  onMoveChat: (chat: AiChatRecord) => void;
  onSendToNote: (chat: AiChatRecord) => void;
  onExportMarkdown: (chat: AiChatRecord) => void;
  onToggleSelect: (chat: AiChatRecord) => void;
  onDeleteChat: (chat: AiChatRecord) => void;
}

export const AiVaultMobileActionSheet: React.FC<
  AiVaultMobileActionSheetProps
> = ({
  chat,
  folderName,
  isSelected,
  onClose,
  onOpenChat,
  onOpenInNewTab,
  onOpenInSplit,
  onToggleStar,
  onMoveChat,
  onSendToNote,
  onExportMarkdown,
  onToggleSelect,
  onDeleteChat,
}) => {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const handleClose = () => {
    setConfirmingDelete(false);
    onClose();
  };

  if (!chat) return null;

  const platform = AI_PLATFORM_META[chat.platform] || AI_PLATFORM_META.other;
  const displayDate = formatAiChatDate(chat.chatDate || chat.updatedAt);

  const metaParts: string[] = [
    chat.model || platform.label,
    folderName || "Unfiled",
    `${chat.turnCount} ${chat.turnCount === 1 ? "turn" : "turns"}`,
  ];
  if (displayDate) metaParts.push(displayDate);

  const rowCls =
    "w-full min-h-[44px] px-4 py-2.5 flex items-center gap-3 text-left text-sm font-medium transition-colors active:bg-[var(--bg-surface-hover)] hover:bg-[var(--bg-surface-hover)] cursor-pointer";

  return (
    <BottomSheet
      isOpen={Boolean(chat)}
      onClose={handleClose}
      ariaLabel={`Actions for ${chat.title || "Untitled AI Chat"}`}
      hideHeader
    >
      <div
        className="px-4 pt-1.5 pb-3.5 border-b flex items-center gap-3"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className="w-10 h-10 rounded-xl border flex flex-col items-center justify-center shrink-0 gap-0.5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: platform.dotColor }}
          />
          <span
            className="text-[9px] font-semibold leading-none"
            style={{ color: "var(--text-secondary)" }}
          >
            {platform.shortLabel}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <h2
            className="font-display text-sm font-semibold line-clamp-2 leading-snug"
            style={{ color: "var(--text-primary)" }}
          >
            {chat.title || "Untitled AI Chat"}
          </h2>
          <p
            className="text-xs truncate mt-0.5 tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {metaParts.join(" · ")}
          </p>
        </div>
      </div>

      <div className="py-1.5 pb-4">
        <button
          type="button"
          onClick={() => {
            onOpenChat(chat);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <MessageSquare
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span>Open Chat</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenInNewTab(chat);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <PanelTop
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-secondary)" }}
          />
          <span>Open in New Tab</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenInSplit(chat);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <Columns2
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-secondary)" }}
          />
          <span>Open in Split View</span>
        </button>

        <div
          className="my-1.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        />

        <button
          type="button"
          onClick={() => {
            onToggleStar(chat);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <Star
            className={`w-4 h-4 shrink-0 ${
              chat.favorite ? "fill-amber-400 text-amber-400" : ""
            }`}
            style={{
              color: chat.favorite ? undefined : "var(--text-secondary)",
            }}
          />
          <span>{chat.favorite ? "Unstar" : "Star Chat"}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            handleClose();
            onMoveChat(chat);
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <FolderInput
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span>Move to Folder...</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSendToNote(chat);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <NotebookPen
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-secondary)" }}
          />
          <span>Send to Note</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onExportMarkdown(chat);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <Download
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-secondary)" }}
          />
          <span>Export Markdown (.md)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onToggleSelect(chat);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <CheckSquare
            className="w-4 h-4 shrink-0"
            style={{
              color: isSelected ? "var(--accent)" : "var(--text-secondary)",
            }}
          />
          <span>{isSelected ? "Deselect" : "Select"}</span>
        </button>

        <div
          className="my-1.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        />

        {confirmingDelete ? (
          <div className="px-4 py-2 flex items-center justify-between gap-2">
            <span
              className="text-xs font-medium"
              style={{ color: "var(--danger)" }}
            >
              Delete chat permanently?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="h-9 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteChat(chat);
                  handleClose();
                }}
                className="h-9 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--danger)",
                  color: "#ffffff",
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className={rowCls}
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>Delete Chat</span>
          </button>
        )}
      </div>
    </BottomSheet>
  );
};
