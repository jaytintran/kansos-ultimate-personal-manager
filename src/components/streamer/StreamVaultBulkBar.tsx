import React from "react";
import {
  Folder,
  Hash,
  Layers,
  Play,
  SlidersHorizontal,
  Star,
  Tag,
  Trash2,
  Tv,
} from "lucide-react";
import { BulkBarButton, UnifiedBulkBar } from "../shared/UnifiedBulkBar";

interface StreamVaultBulkBarProps {
  selectedCount: number;
  totalVisibleCount: number;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onOpenBulkEditAll?: () => void;
  onOpenBulkChannel?: () => void;
  onOpenBulkTopic: () => void;
  onOpenBulkTags: () => void;
  onOpenBulkFolders: () => void;
  onBulkFavorite: () => void;
  onOpenBulkRating: () => void;
  onBulkLoadToGrid: () => void;
  onBulkStackToTab?: () => void;
  onBulkDelete: () => void;
  onCloseBulkMode: () => void;
}

export const StreamVaultBulkBar: React.FC<StreamVaultBulkBarProps> = ({
  selectedCount,
  totalVisibleCount,
  onSelectAll,
  onClearSelection,
  onOpenBulkEditAll,
  onOpenBulkChannel,
  onOpenBulkTopic,
  onOpenBulkTags,
  onOpenBulkFolders,
  onBulkFavorite,
  onOpenBulkRating,
  onBulkLoadToGrid,
  onBulkStackToTab,
  onBulkDelete,
  onCloseBulkMode,
}) => {
  if (selectedCount === 0) return null;

  return (
    <UnifiedBulkBar
      positionMode="fixed"
      bottomClassName="bottom-3 md:bottom-5"
      maxWidthClassName="max-w-5xl"
      selectedCount={selectedCount}
      totalVisibleCount={totalVisibleCount}
      onSelectAll={onSelectAll}
      onClearSelection={onClearSelection}
      onExitMode={onCloseBulkMode}
      itemLabel={selectedCount === 1 ? "stream" : "streams"}
      ariaLabel="Bulk stream selection actions"
      actions={
        <>
          <BulkBarButton
            variant="primary"
            icon={<Play className="w-3 h-3 fill-current" />}
            onClick={onBulkLoadToGrid}
            title="Load selected streams into a new Live Grid"
          >
            Load Grid
          </BulkBarButton>

          {onBulkStackToTab && (
            <BulkBarButton
              variant="active"
              icon={<Layers className="w-3.5 h-3.5" />}
              onClick={onBulkStackToTab}
              title="Stack selected streams onto active Streamer tab"
            >
              Stack to Tab
            </BulkBarButton>
          )}

          {onOpenBulkEditAll && (
            <BulkBarButton
              icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
              onClick={onOpenBulkEditAll}
              title="Edit all properties for selected streams"
            >
              Edit All
            </BulkBarButton>
          )}

          {onOpenBulkChannel && (
            <BulkBarButton
              icon={<Tv className="w-3.5 h-3.5" />}
              onClick={onOpenBulkChannel}
              title="Change Channel"
            >
              Channel
            </BulkBarButton>
          )}

          <BulkBarButton
            icon={<Tag className="w-3.5 h-3.5" />}
            onClick={onOpenBulkTopic}
            title="Edit Topic / Theme"
          >
            Topic
          </BulkBarButton>

          <BulkBarButton
            icon={<Hash className="w-3.5 h-3.5" />}
            onClick={onOpenBulkTags}
            title="Add / Remove / Replace Tags"
          >
            Tags
          </BulkBarButton>

          <BulkBarButton
            icon={<Folder className="w-3.5 h-3.5" />}
            onClick={onOpenBulkFolders}
            title="Assign Folders"
          >
            Folders
          </BulkBarButton>

          <BulkBarButton
            icon={<Star className="w-3.5 h-3.5 fill-current" style={{ color: "var(--warning)" }} />}
            onClick={onBulkFavorite}
            title="Favorite / Unfavorite"
          >
            Favorite
          </BulkBarButton>

          <BulkBarButton
            icon={<Star className="w-3.5 h-3.5" />}
            onClick={onOpenBulkRating}
            title="Set Rating"
          >
            Rating
          </BulkBarButton>

          <BulkBarButton
            variant="danger"
            icon={<Trash2 className="w-3.5 h-3.5" />}
            onClick={onBulkDelete}
            title="Delete selected streams"
          >
            Delete
          </BulkBarButton>
        </>
      }
    />
  );
};
