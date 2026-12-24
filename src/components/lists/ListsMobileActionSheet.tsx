import React, { useState } from "react";
import {
  CheckCircle2,
  CheckSquare,
  Circle,
  ExternalLink,
  FileText,
  FolderInput,
  PanelTop,
  Trash2,
} from "lucide-react";
import type { ListCollection, ListItem, ListItemStatus } from "../../types";
import { isReferenceList } from "../../lib/listSpaceUtils";
import { formatShortDate } from "../../utils/date";
import { openExternalUrlSafely } from "../../utils/listBookLinks";
import { getListItemProvider } from "../../utils/listTaxonomy";
import { DynamicIcon } from "../IconLibrary";
import { BottomSheet } from "../ui/BottomSheet";

export interface ListsMobileActionSheetProps {
  item: ListItem | null;
  parentList: ListCollection | null;
  isSelected: boolean;
  onClose: () => void;
  onOpenItem: (item: ListItem) => void;
  onOpenInNewTab: (item: ListItem) => void;
  onChangeStatus: (item: ListItem, status: ListItemStatus) => void;
  onMoveItem: (item: ListItem) => void;
  onToggleSelect: (item: ListItem) => void;
  onDeleteItem: (item: ListItem) => void;
}

export const ListsMobileActionSheet: React.FC<ListsMobileActionSheetProps> = ({
  item,
  parentList,
  isSelected,
  onClose,
  onOpenItem,
  onOpenInNewTab,
  onChangeStatus,
  onMoveItem,
  onToggleSelect,
  onDeleteItem,
}) => {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const handleClose = () => {
    setConfirmingDelete(false);
    onClose();
  };

  if (!item) return null;

  const isReference = isReferenceList(parentList);
  const isDone = !isReference && item.status === "done";
  const updatedLabel = formatShortDate(item.updatedAt || item.createdAt);

  const metaParts: string[] = [];
  if (parentList?.title) metaParts.push(parentList.title);
  const provider = getListItemProvider(item);
  if (provider) metaParts.push(provider);
  if (updatedLabel) metaParts.push(updatedLabel);

  const rowCls =
    "w-full min-h-[44px] px-4 py-2.5 flex items-center gap-3 text-left text-sm font-medium transition-colors active:bg-[var(--bg-surface-hover)] hover:bg-[var(--bg-surface-hover)] cursor-pointer";

  return (
    <BottomSheet
      isOpen={Boolean(item)}
      onClose={handleClose}
      ariaLabel={`Actions for ${item.title || "Untitled Item"}`}
      hideHeader
    >
      {/* Item Preview Header */}
      <div
        className="px-4 pt-1.5 pb-3.5 border-b flex items-center gap-3"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
        >
          <DynamicIcon
            name={parentList?.icon || (isReference ? "FileText" : "ListChecks")}
            className="w-4 h-4"
          />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            className="font-display text-sm font-semibold line-clamp-2 leading-snug"
            style={{ color: "var(--text-primary)" }}
          >
            {item.title || "Untitled Item"}
          </h2>
          {metaParts.length > 0 && (
            <p
              className="text-xs truncate mt-0.5 tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {metaParts.join(" · ")}
            </p>
          )}
        </div>
      </div>

      {/* Action List */}
      <div className="py-1.5 pb-4">
        <button
          type="button"
          onClick={() => {
            onOpenItem(item);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <FileText
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span>Open Item</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenInNewTab(item);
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

        {item.url && (
          <button
            type="button"
            onClick={() => {
              openExternalUrlSafely(item.url!);
              handleClose();
            }}
            className={rowCls}
            style={{ color: "var(--text-primary)" }}
          >
            <ExternalLink
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--text-secondary)" }}
            />
            <span>Open Link</span>
          </button>
        )}

        <div
          className="my-1.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        />

        {!isReference && (
          <button
            type="button"
            onClick={() => {
              onChangeStatus(item, isDone ? "inbox" : "done");
              handleClose();
            }}
            className={rowCls}
            style={{ color: "var(--text-primary)" }}
          >
            {isDone ? (
              <Circle
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--text-secondary)" }}
              />
            ) : (
              <CheckCircle2
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
            )}
            <span>{isDone ? "Mark Incomplete" : "Mark Completed"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            handleClose();
            onMoveItem(item);
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <FolderInput
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span>Move to List…</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onToggleSelect(item);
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
              Delete permanently?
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
                  onDeleteItem(item);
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
            <span>Delete</span>
          </button>
        )}
      </div>
    </BottomSheet>
  );
};
