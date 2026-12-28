import { FolderOpen, FolderPlus, RefreshCw, Trash2 } from "lucide-react";
import React from "react";
import { formatRelativeDate } from "../../lib/formatters";
import type { AndroidLinkedFolder } from "../../utils/androidSaf";
import { BottomSheet } from "../ui/BottomSheet";

interface AudioAndroidFolderManagerModalProps {
  isOpen: boolean;
  folders: AndroidLinkedFolder[];
  isScanning: boolean;
  onClose: () => void;
  onAddFolder: () => void;
  onScanFolder: (uri: string) => void;
  onScanAll: () => void;
  onRemoveFolder: (uri: string) => void;
}

export const AudioAndroidFolderManagerModal: React.FC<
  AudioAndroidFolderManagerModalProps
> = ({
  isOpen,
  folders,
  isScanning,
  onClose,
  onAddFolder,
  onScanFolder,
  onScanAll,
  onRemoveFolder,
}) => {
  if (!isOpen) return null;

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      responsiveModal
      maxWidthClass="sm:max-w-lg"
      maxHeightClass="max-h-[85dvh]"
      title="Linked Audio Folders"
      subtitle="Scan Android Music, Podcasts, or Downloads folders for audio files without duplicating them."
      ariaLabel="Linked Android audio folders"
      footer={
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={isScanning}
            onClick={onAddFolder}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Link Folder</span>
          </button>

          {folders.length > 0 && (
            <button
              type="button"
              disabled={isScanning}
              onClick={onScanAll}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isScanning ? "animate-spin" : ""}`}
              />
              <span>{isScanning ? "Scanning…" : "Rescan All"}</span>
            </button>
          )}
        </div>
      }
    >
      <div className="p-5 space-y-3">
          {folders.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] space-y-2.5">
              <FolderOpen className="w-6 h-6 text-[var(--text-muted)] mx-auto" />
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No audio folders linked yet
              </p>
              <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
                Link your Music or Podcasts folder once so Kanso can index and
                re-scan tracks directly from your device.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] overflow-hidden">
              {folders.map((folder) => (
                <div
                  key={folder.uri}
                  className="p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {folder.name}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)] font-mono tabular-nums truncate">
                      {folder.lastScannedAt
                        ? `Scanned ${formatRelativeDate(folder.lastScannedAt)}`
                        : "Not scanned yet"}
                      {typeof folder.lastFoundCount === "number"
                        ? ` · ${folder.lastFoundCount} track${folder.lastFoundCount === 1 ? "" : "s"}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => onScanFolder(folder.uri)}
                      title="Rescan folder"
                      aria-label={`Rescan ${folder.name}`}
                      className="min-w-[44px] min-h-[44px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isScanning ? "animate-spin" : ""}`}
                      />
                      <span className="hidden sm:inline">Scan</span>
                    </button>
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => onRemoveFolder(folder.uri)}
                      title="Unlink folder (keeps tracks)"
                      aria-label={`Unlink ${folder.name}`}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--danger)] disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
      </div>
    </BottomSheet>
  );
};
