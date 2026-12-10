import { Check, FolderOpen, HardDrive, Link2, X } from "lucide-react";
import React, { useState } from "react";
import type { ResolvedAndroidPullDestination } from "../../lib/bookSync";
import {
  pickAndroidAudioFolder,
  pickAndroidBookFolder,
} from "../../utils/androidSaf";

interface AndroidPullDestinationModalProps {
  isOpen: boolean;
  variant?: "books" | "audio";
  bookTitle?: string;
  initialFolderUri?: string;
  initialFolderName?: string;
  onConfirm: (
    destination: ResolvedAndroidPullDestination,
    rememberPreference: boolean,
  ) => void;
  onCancel: () => void;
}

export const AndroidPullDestinationModal: React.FC<
  AndroidPullDestinationModalProps
> = ({
  isOpen,
  variant = "books",
  bookTitle,
  initialFolderUri,
  initialFolderName,
  onConfirm,
  onCancel,
}) => {
  const [folderUri, setFolderUri] = useState(initialFolderUri ?? "");
  const [folderName, setFolderName] = useState(initialFolderName ?? "");
  const [rememberChoice, setRememberChoice] = useState(false);
  const [pickingFolder, setPickingFolder] = useState(false);

  if (!isOpen) return null;

  const isAudio = variant === "audio";
  const pickFolder = isAudio ? pickAndroidAudioFolder : pickAndroidBookFolder;

  const handleChooseAndroidFolder = async () => {
    if (folderUri) {
      onConfirm(
        {
          mode: "android-uri",
          folderUri,
          folderName: folderName || "Device Folder",
        },
        rememberChoice,
      );
      return;
    }

    setPickingFolder(true);
    try {
      const picked = await pickFolder();
      if (!picked.cancelled && picked.uri) {
        const nextName = picked.name || "Selected Device Folder";
        setFolderUri(picked.uri);
        setFolderName(nextName);
        onConfirm(
          {
            mode: "android-uri",
            folderUri: picked.uri,
            folderName: nextName,
          },
          rememberChoice,
        );
      }
    } finally {
      setPickingFolder(false);
    }
  };

  const handleChangeFolder = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setPickingFolder(true);
    try {
      const picked = await pickFolder();
      if (!picked.cancelled && picked.uri) {
        setFolderUri(picked.uri);
        setFolderName(picked.name || "Selected Device Folder");
      }
    } finally {
      setPickingFolder(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          isAudio
            ? "Choose where to save pulled audio on Android"
            : "Choose where to save pulled books on Android"
        }
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl overflow-hidden"
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--border-strong)] mx-auto mt-3" />

        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              {bookTitle
                ? `Save "${bookTitle}" to...`
                : isAudio
                  ? "Save Pulled Audio To..."
                  : "Save Pulled Books To..."}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {isAudio
                ? "Choose where Kanso should store downloaded audio files on this Android device."
                : "Choose where Kanso should store downloaded book files on this Android device."}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel download destination"
            className="min-w-[40px] min-h-[40px] -mr-1.5 -mt-1 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <button
            type="button"
            disabled={pickingFolder}
            onClick={() => onConfirm({ mode: "indexeddb" }, rememberChoice)}
            className="w-full min-h-[68px] p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-left flex items-start gap-3 hover:border-[var(--accent)] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
          >
            <div className="w-9 h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] flex items-center justify-center shrink-0 mt-0.5">
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                In-App Storage (IndexedDB)
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                Stores a private offline copy inside Kanso. Works without
                picking a device folder.
              </p>
            </div>
          </button>

          <div className="w-full rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] p-3.5 space-y-2.5">
            <button
              type="button"
              disabled={pickingFolder}
              onClick={() => void handleChooseAndroidFolder()}
              className="w-full text-left flex items-start gap-3 cursor-pointer disabled:opacity-60"
            >
              <div className="w-9 h-9 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center shrink-0 mt-0.5">
                <Link2 className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    Device Folder (Android SAF)
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--accent)] font-medium shrink-0">
                    {folderUri ? "Ready" : "Pick folder"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                  {isAudio
                    ? "Writes original MP3/FLAC/WAV/OGG files to your chosen folder and links them (0 B in app)."
                    : "Writes original EPUB/PDF/MOBI files to your chosen folder and links them (0 B in app)."}
                </p>
              </div>
            </button>

            <div className="pl-12 flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]/60">
              <span className="text-[11px] text-[var(--text-secondary)] truncate">
                {folderUri
                  ? `Folder: ${folderName || "Selected folder"}`
                  : "No device folder selected yet"}
              </span>
              <button
                type="button"
                disabled={pickingFolder}
                onClick={(e) => void handleChangeFolder(e)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer shrink-0"
              >
                <FolderOpen className="w-3 h-3" />
                <span>
                  {pickingFolder
                    ? "Opening..."
                    : folderUri
                      ? "Change Folder"
                      : "Choose Folder"}
                </span>
              </button>
            </div>
          </div>

          <label className="pt-1 flex items-center gap-2.5 min-h-[44px] cursor-pointer select-none">
            <button
              type="button"
              role="checkbox"
              aria-checked={rememberChoice}
              onClick={() => setRememberChoice((v) => !v)}
              className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                rememberChoice
                  ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]"
                  : "bg-[var(--bg-surface)] border-[var(--border-strong)] text-transparent"
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
            <span className="text-xs text-[var(--text-secondary)]">
              {isAudio
                ? "Remember my choice in Audio Sync settings"
                : "Remember my choice in Book Sync settings"}
            </span>
          </label>
        </div>
      </div>
    </div>
  );
};
