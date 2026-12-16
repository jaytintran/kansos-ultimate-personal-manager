import React from "react";
import {
  Award,
  ExternalLink,
  ImageOff,
  MoreVertical,
  Star,
} from "lucide-react";
import type {
  ContextMenuRecord,
  EvidenceCardFieldVisibility,
} from "../../types";
import {
  formatIdentityDisplayLabel,
  useResolvedProofImageSrc,
} from "../../utils/achievementEvidence";
import { formatSourceUrlDisplay, normalizeSafeExternalUrl } from "../../utils/audioCoverUrl";
import { formatShortDate, formatTime } from "../../utils/date";
import { openExternalUrlSafely } from "../../utils/listBookLinks";
import type { AchievementRowItem } from "./achievementTypes";

interface EvidenceCardProps {
  row: AchievementRowItem;
  visibility: EvidenceCardFieldVisibility;
  timeFormat: "12h" | "24h";
  isSelected?: boolean;
  showCoreProofStarAlways?: boolean;
  onClick: () => void;
  onContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
}

export const EvidenceCard: React.FC<EvidenceCardProps> = ({
  row,
  visibility,
  timeFormat,
  isSelected = false,
  showCoreProofStarAlways = false,
  onClick,
  onContextMenu,
}) => {
  const showImage = Boolean(visibility.image && row.proofImageUrl);
  const resolvedImageSrc = useResolvedProofImageSrc(
    showImage ? row.proofImageUrl : null,
  );
  const [imgLoadFailed, setImgLoadFailed] = React.useState(false);
  React.useEffect(() => {
    setImgLoadFailed(false);
  }, [resolvedImageSrc]);

  const safeProofUrl =
    visibility.sourceUrl && row.proofUrl
      ? normalizeSafeExternalUrl(row.proofUrl)
      : null;

  const showTakeaway = Boolean(visibility.takeaway && row.proofTakeaway);
  const showNotes = Boolean(visibility.notesPreview && row.notePreview);
  const showIdentitiesOrTags = Boolean(
    visibility.identitiesAndTags &&
      (row.identities.length > 0 || row.tags.length > 0),
  );
  const showSourceAndTime = Boolean(visibility.sourceAndTime);

  const hasAboveFooterContent =
    showTakeaway || showNotes || Boolean(safeProofUrl);

  return (
    <article
      data-search-target-id={
        row.record.kind === "list_item"
          ? row.record.item.id
          : row.record.kind === "entry"
            ? row.record.entry.id
            : row.id
      }
      onClick={onClick}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(row.record, e);
      }}
      className={`group relative rounded-xl border transition-colors cursor-pointer overflow-hidden ${
        isSelected
          ? "bg-[var(--accent-soft)]"
          : "hover:bg-[var(--bg-surface-subtle)]"
      }`}
      style={{
        backgroundColor: isSelected
          ? "var(--accent-soft)"
          : row.coreProof
            ? "color-mix(in srgb, var(--warning) 4%, var(--bg-surface))"
            : "var(--bg-surface)",
        borderColor: isSelected
          ? "var(--accent)"
          : row.coreProof
            ? "color-mix(in srgb, var(--warning) 42%, var(--border-subtle))"
            : "var(--border-subtle)",
      }}
    >
      {showImage && (
        <div
          className="w-full overflow-hidden border-b"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface-subtle)",
          }}
        >
          {resolvedImageSrc && !imgLoadFailed ? (
            <img
              src={resolvedImageSrc}
              alt={row.title}
              referrerPolicy="no-referrer"
              onError={() => setImgLoadFailed(true)}
              className="w-full max-h-56 object-cover block"
            />
          ) : (
            <div
              className="h-28 w-full flex items-center justify-center gap-1.5 text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              <ImageOff className="w-3.5 h-3.5 opacity-60" />
              <span>Proof media</span>
            </div>
          )}
        </div>
      )}

      <div className="p-3.5 flex flex-col gap-2">
        {/* Title Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            {(row.coreProof || showCoreProofStarAlways) && (
              <Star
                className="w-3.5 h-3.5 mt-0.5 shrink-0"
                style={{ color: "var(--warning)" }}
                fill={row.coreProof ? "currentColor" : "none"}
              />
            )}
            <h3
              className="text-sm font-semibold leading-snug break-words"
              style={{ color: "var(--text-primary)" }}
            >
              {row.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onContextMenu(row.record, e);
            }}
            aria-label="Achievement actions"
            className="h-6 w-6 -mr-1 -mt-0.5 flex items-center justify-center rounded-md sm:opacity-0 sm:group-hover:opacity-100 shrink-0 transition-opacity hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Takeaway ("What this proved") */}
        {showTakeaway && (
          <p
            className="text-xs leading-relaxed flex items-start gap-1.5"
            style={{ color: "var(--text-secondary)" }}
          >
            <Award
              className="w-3.5 h-3.5 mt-0.5 shrink-0"
              style={{ color: "var(--warning)" }}
            />
            <span>{row.proofTakeaway}</span>
          </p>
        )}

        {/* Notes Preview */}
        {showNotes && (
          <p
            className="text-xs leading-relaxed line-clamp-3"
            style={{ color: "var(--text-muted)" }}
          >
            {row.notePreview}
          </p>
        )}

        {/* Source URL */}
        {safeProofUrl && (
          <div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openExternalUrlSafely(safeProofUrl);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline max-w-full cursor-pointer"
              style={{ color: "var(--accent)" }}
              title={safeProofUrl}
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {formatSourceUrlDisplay(safeProofUrl)}
              </span>
            </button>
          </div>
        )}

        {/* Metadata Footer (Identities / Tags + Source & Timestamp) */}
        {(showIdentitiesOrTags || showSourceAndTime) && (
          <div className={`${hasAboveFooterContent ? "pt-1 " : ""}space-y-1`}>
            {showIdentitiesOrTags && (
              <div
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono"
                style={{ color: "var(--text-secondary)" }}
              >
                {row.identities.map((idKey) => (
                  <span key={`id-${idKey}`} className="font-semibold">
                    {formatIdentityDisplayLabel(idKey)}
                  </span>
                ))}
                {row.tags
                  .filter(
                    (t) =>
                      !row.identities.includes(t.toLowerCase().replace(/\s+/g, "-")),
                  )
                  .map((tag) => (
                    <span key={`tag-${tag}`} style={{ color: "var(--text-muted)" }}>
                      #{tag}
                    </span>
                  ))}
              </div>
            )}

            {showSourceAndTime && (
              <div
                className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                <span>{row.sourceLabel}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {formatShortDate(row.dayKey)}{" "}
                  {formatTime(row.achievedAt, timeFormat)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
