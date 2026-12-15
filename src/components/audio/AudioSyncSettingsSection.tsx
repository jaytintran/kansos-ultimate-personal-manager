import {
  AlertTriangle,
  Check,
  CloudDownload,
  CloudUpload,
  Eye,
  EyeOff,
  FolderOpen,
  Headphones,
  Loader2,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { useAudioSync } from "../../context/AudioSyncContext";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import {
  resolveAudioWorkerConfig,
  testR2AudioSyncConnection,
  type AndroidAudioPullTarget,
} from "../../lib/audioSync";
import {
  isAndroidCapacitor,
  pickAndroidAudioFolder,
} from "../../utils/androidSaf";
import { AudioSyncProgressBanner } from "./AudioSyncProgressBanner";

export interface AudioSyncSettingsSectionProps {
  hideWorkerConfig?: boolean;
}

export const AudioSyncSettingsSection: React.FC<
  AudioSyncSettingsSectionProps
> = ({ hideWorkerConfig = false }) => {
  const {
    audioSyncConfig,
    isConfigured,
    isGistDisabled,
    updateAudioSyncConfig,
    syncBusy,
    syncError,
    lastSyncSummary,
    pushAudio,
    pullAudio,
    clearSyncError,
  } = useAudioSync();
  const isOnline = useOnlineStatus();

  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [pickingFolder, setPickingFolder] = useState(false);

  const isAndroidApp = useMemo(() => isAndroidCapacitor(), []);
  const effectiveConfig = useMemo(
    () => resolveAudioWorkerConfig(audioSyncConfig),
    [audioSyncConfig],
  );
  const usingSharedWorker =
    !audioSyncConfig.workerUrl.trim() && Boolean(effectiveConfig.workerUrl);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    clearSyncError();
    try {
      const info = await testR2AudioSyncConnection(audioSyncConfig);
      setTestResult({
        ok: true,
        message: `Connected · ${info.directR2 ? "Direct-to-R2 + Multipart active" : "Worker-proxied mode"} · ${info.fileCount} ${info.fileCount === 1 ? "audio file" : "audio files"} in R2${info.hasAudioSnapshot ? " · metadata snapshot found" : ""}`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message:
          err instanceof Error ? err.message : "Failed to reach Worker.",
      });
    } finally {
      setTesting(false);
    }
  };

  const handlePickAndroidFolder = async () => {
    setPickingFolder(true);
    try {
      const picked = await pickAndroidAudioFolder();
      if (!picked.cancelled && picked.uri) {
        updateAudioSyncConfig({
          androidPullTarget: "android-uri",
          androidPullFolderUri: picked.uri,
          androidPullFolderName: picked.name || "Selected Device Folder",
        });
      }
    } finally {
      setPickingFolder(false);
    }
  };

  const gistTooltip =
    "Disabled while GitHub Gist Sync is active. Switch Workspace Sync provider to Cloudflare R2 to push or pull audio files.";

  return (
    <div
      className="pt-5 border-t space-y-4"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Headphones
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span className="text-sm font-semibold">
              Audio Sync (Cloudflare R2)
            </span>
          </div>
          <p
            className="text-xs mt-1 leading-relaxed"
            style={{ color: "var(--text-muted)" }}
          >
            {hideWorkerConfig
              ? "Manual Push & Pull for local audio files, artwork covers, folders, playlists, and mix presets using your shared Cloudflare R2 Worker above."
              : "Manual Push & Pull for local audio files, artwork covers, folders, playlists, and mix presets via your Cloudflare R2 Worker."}
          </p>
        </div>
      </div>

      {isGistDisabled && (
        <div
          className="p-3 rounded-xl border text-xs flex items-start gap-2"
          style={{
            backgroundColor:
              "color-mix(in srgb, var(--warning) 10%, transparent)",
            borderColor:
              "color-mix(in srgb, var(--warning) 45%, var(--border-subtle))",
            color: "var(--warning)",
          }}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Audio R2 Push &amp; Pull is disabled because GitHub Gist Sync is
            currently active. Switch Workspace Sync above to Cloudflare R2 to
            sync audio files.
          </span>
        </div>
      )}

      {/* Worker URL & Token Override / Status (reuses Book/Workspace R2 Worker by default) */}
      {!hideWorkerConfig && (
        <div
          className="p-3.5 rounded-xl border space-y-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {usingSharedWorker && (
            <div
              className="text-[11px] leading-snug"
              style={{ color: "var(--accent)" }}
            >
              Using your configured Cloudflare R2 Worker URL and Bearer Token
              automatically. Leave blank below to keep sharing it, or enter an
              audio-specific override.
            </div>
          )}
          <div className="space-y-1">
            <label
              htmlFor="audio-sync-worker-url"
              className="text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Cloudflare Worker Endpoint URL (Optional Override)
            </label>
            <input
              id="audio-sync-worker-url"
              type="url"
              value={audioSyncConfig.workerUrl}
              onChange={(e) => {
                setTestResult(null);
                clearSyncError();
                updateAudioSyncConfig({ workerUrl: e.target.value });
              }}
              placeholder={
                effectiveConfig.workerUrl ||
                "https://kanso-media.yourname.workers.dev"
              }
              className="w-full h-9 px-3 rounded-lg border text-xs font-mono"
              style={{
                backgroundColor: "var(--bg-input)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="audio-sync-worker-token"
              className="text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Worker Bearer Token (Optional Override)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="audio-sync-worker-token"
                type={showToken ? "text" : "password"}
                value={audioSyncConfig.token}
                onChange={(e) => {
                  setTestResult(null);
                  clearSyncError();
                  updateAudioSyncConfig({ token: e.target.value });
                }}
                placeholder={
                  usingSharedWorker ? "Using shared token" : "AUTH_TOKEN secret"
                }
                className="flex-1 h-9 px-3 rounded-lg border text-xs font-mono"
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                aria-label={
                  showToken ? "Hide bearer token" : "Show bearer token"
                }
                className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {showToken ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                disabled={!isConfigured || testing || Boolean(syncBusy)}
                onClick={() => void handleTestConnection()}
                className="h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${testing ? "animate-spin" : ""}`}
                />
                <span>{testing ? "Testing…" : "Test"}</span>
              </button>
            </div>
          </div>

          {testResult && (
            <div
              className="text-xs px-2.5 py-1.5 rounded-lg border flex items-center gap-2"
              style={{
                backgroundColor: testResult.ok
                  ? "var(--accent-soft)"
                  : "color-mix(in srgb, var(--danger) 10%, transparent)",
                borderColor: testResult.ok ? "var(--accent)" : "var(--danger)",
                color: testResult.ok ? "var(--accent)" : "var(--danger)",
              }}
            >
              {testResult.ok ? (
                <Check className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>
      )}

      {/* Opt-in Toggle: Sync Audio Metadata, Covers, Folders, Playlists & Mix Presets */}
      <div
        className="p-3.5 rounded-xl border flex items-center justify-between gap-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold">
            Sync metadata, folders, playlists, covers &amp; presets via R2
          </div>
          <div
            className="text-[11px] leading-snug mt-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            Keeps Audio tracks, folders, playlists, mix presets, artwork covers,
            and resume positions synced across devices via R2.
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={audioSyncConfig.syncMetadata}
          aria-label="Toggle Audio metadata sync via R2"
          onClick={() =>
            updateAudioSyncConfig({
              syncMetadata: !audioSyncConfig.syncMetadata,
            })
          }
          className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
          style={{
            backgroundColor: audioSyncConfig.syncMetadata
              ? "var(--accent)"
              : "var(--border-strong)",
            justifyContent: audioSyncConfig.syncMetadata
              ? "flex-end"
              : "flex-start",
          }}
        >
          <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
        </button>
      </div>

      {/* Android Pull Destination Preference */}
      {isAndroidApp && (
        <div
          className="p-3.5 rounded-xl border space-y-2.5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div>
            <div className="text-xs font-semibold">
              Pull Destination on Android
            </div>
            <div
              className="text-[11px] mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              Where pulled audio files are saved on this Android device.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                {
                  id: "ask",
                  label: "Ask Each Pull",
                  desc: "Choose every time",
                },
                {
                  id: "indexeddb",
                  label: "In-App Storage",
                  desc: "Private IndexedDB",
                },
                {
                  id: "android-uri",
                  label: "Device Folder",
                  desc: "Android SAF link",
                },
              ] as Array<{
                id: AndroidAudioPullTarget;
                label: string;
                desc: string;
              }>
            ).map((opt) => {
              const selected = audioSyncConfig.androidPullTarget === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateAudioSyncConfig({ androidPullTarget: opt.id })
                  }
                  className="p-2.5 rounded-xl border text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? "var(--accent-soft)"
                      : "var(--bg-canvas)",
                    borderColor: selected
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  <div
                    className="text-xs font-semibold"
                    style={{
                      color: selected
                        ? "var(--accent)"
                        : "var(--text-primary)",
                    }}
                  >
                    {opt.label}
                  </div>
                  <div
                    className="text-[11px] mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>

          {audioSyncConfig.androidPullTarget === "android-uri" && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span
                className="text-[11px] truncate"
                style={{ color: "var(--text-secondary)" }}
              >
                {audioSyncConfig.androidPullFolderUri
                  ? `Folder: ${audioSyncConfig.androidPullFolderName || "Selected folder"}`
                  : "No device folder selected"}
              </span>
              <button
                type="button"
                disabled={pickingFolder}
                onClick={() => void handlePickAndroidFolder()}
                className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>
                  {pickingFolder
                    ? "Opening…"
                    : audioSyncConfig.androidPullFolderUri
                      ? "Change Folder"
                      : "Choose Folder"}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Manual Push Audio / Pull Audio Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!isConfigured || Boolean(syncBusy) || isGistDisabled}
          onClick={() => void pushAudio()}
          title={
            isGistDisabled
              ? gistTooltip
              : !isOnline
                ? "Offline — internet connection required to push audio"
                : isConfigured
                  ? "Push Audio tracks, covers, folders & playlists to Cloudflare R2"
                  : "Configure Cloudflare R2 Worker first"
          }
          className="h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-contrast)",
          }}
        >
          {syncBusy === "push" ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <CloudUpload className="w-3.5 h-3.5" />
          )}
          <span>{syncBusy === "push" ? "Pushing Audio…" : "Push Audio"}</span>
          {!isOnline && syncBusy !== "push" && (
            <WifiOff className="w-3 h-3 shrink-0 opacity-90" aria-label="Offline" />
          )}
        </button>

        <button
          type="button"
          disabled={!isConfigured || Boolean(syncBusy) || isGistDisabled}
          onClick={() => void pullAudio()}
          title={
            isGistDisabled
              ? gistTooltip
              : !isOnline
                ? "Offline — internet connection required to pull audio"
                : isConfigured
                  ? "Pull Audio tracks, covers, folders & playlists from Cloudflare R2"
                  : "Configure Cloudflare R2 Worker first"
          }
          className="h-9 px-4 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
          }}
        >
          {syncBusy === "pull" ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <CloudDownload className="w-3.5 h-3.5" />
          )}
          <span>{syncBusy === "pull" ? "Pulling Audio…" : "Pull Audio"}</span>
          {!isOnline && syncBusy !== "pull" && (
            <WifiOff className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400" aria-label="Offline" />
          )}
        </button>
      </div>

      {/* Live Progress Bar & Cancel */}
      <AudioSyncProgressBanner />

      {/* Error / Summary / Timestamps */}
      {syncError && (
        <div
          className="p-2.5 rounded-lg border text-xs flex items-start gap-2"
          style={{
            backgroundColor:
              "color-mix(in srgb, var(--danger) 10%, transparent)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{syncError}</span>
        </div>
      )}

      {!syncError && lastSyncSummary && (
        <div
          className="text-xs font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {lastSyncSummary}
        </div>
      )}

      {(audioSyncConfig.lastPushedAt || audioSyncConfig.lastPulledAt) && (
        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums"
          style={{ color: "var(--text-muted)" }}
        >
          {audioSyncConfig.lastPushedAt && (
            <span>
              Last pushed:{" "}
              {new Date(audioSyncConfig.lastPushedAt).toLocaleString()}
            </span>
          )}
          {audioSyncConfig.lastPulledAt && (
            <span>
              Last pulled:{" "}
              {new Date(audioSyncConfig.lastPulledAt).toLocaleString()}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
