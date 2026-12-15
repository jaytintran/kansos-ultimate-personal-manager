import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  FolderOpen,
  HelpCircle,
  Loader2,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { useBookSync } from "../../context/BookSyncContext";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import {
  CLOUDFLARE_R2_WORKER_TEMPLATE,
  testR2BookSyncConnection,
  type AndroidBookPullTarget,
} from "../../lib/bookSync";
import { isAndroidCapacitor, pickAndroidBookFolder } from "../../utils/androidSaf";
import { BookSyncProgressBanner } from "./BookSyncProgressBanner";
import { R2SetupGuideModal } from "../R2SetupGuideModal";

export interface BookSyncSettingsSectionProps {
  hideWorkerConfig?: boolean;
}

export const BookSyncSettingsSection: React.FC<
  BookSyncSettingsSectionProps
> = ({ hideWorkerConfig = false }) => {
  const {
    bookSyncConfig,
    isConfigured,
    updateBookSyncConfig,
    syncBusy,
    syncError,
    lastSyncSummary,
    pushBooks,
    pullBooks,
    clearSyncError,
  } = useBookSync();
  const isOnline = useOnlineStatus();

  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showTemplate, setShowTemplate] = useState(false);
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const [pickingFolder, setPickingFolder] = useState(false);

  const isAndroidApp = useMemo(() => isAndroidCapacitor(), []);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    clearSyncError();
    try {
      const info = await testR2BookSyncConnection(bookSyncConfig);
      setTestResult({
        ok: true,
        message: `Connected · ${info.directR2 ? "Direct-to-R2 + Multipart active" : "Worker-proxied mode"} · ${info.fileCount} ${info.fileCount === 1 ? "book file" : "book files"} in R2${info.hasLibrarySnapshot ? " · metadata snapshot found" : ""}`,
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

  const handleCopyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(CLOUDFLARE_R2_WORKER_TEMPLATE);
      setCopiedTemplate(true);
      window.setTimeout(() => setCopiedTemplate(false), 2000);
    } catch {
      // Clipboard access denied
    }
  };

  const handlePickAndroidFolder = async () => {
    setPickingFolder(true);
    try {
      const picked = await pickAndroidBookFolder();
      if (!picked.cancelled && picked.uri) {
        updateBookSyncConfig({
          androidPullTarget: "android-uri",
          androidPullFolderUri: picked.uri,
          androidPullFolderName: picked.name || "Selected Device Folder",
        });
      }
    } finally {
      setPickingFolder(false);
    }
  };

  return (
    <div
      className="pt-5 border-t space-y-4"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span className="text-sm font-semibold">
              Book Sync (Cloudflare R2)
            </span>
          </div>
          <p
            className="text-xs mt-1 leading-relaxed"
            style={{ color: "var(--text-muted)" }}
          >
            {hideWorkerConfig
              ? "Manual Push & Pull for EPUB, PDF, and MOBI book files using your shared Cloudflare R2 Worker above (kept separate from Workspace Sync)."
              : "Manual Push & Pull for EPUB, PDF, and MOBI book files via your own Cloudflare R2 Worker. Completely separate from GitHub Gist Sync."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
          }}
        >
          <HelpCircle
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span>R2 Setup Guide</span>
        </button>
      </div>

      {/* Worker URL & Token Inputs */}
      {!hideWorkerConfig && (
      <div
        className="p-3.5 rounded-xl border space-y-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="space-y-1">
          <label
            htmlFor="book-sync-worker-url"
            className="text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Cloudflare Worker Endpoint URL
          </label>
          <input
            id="book-sync-worker-url"
            type="url"
            value={bookSyncConfig.workerUrl}
            onChange={(e) => {
              setTestResult(null);
              clearSyncError();
              updateBookSyncConfig({ workerUrl: e.target.value });
            }}
            placeholder="https://kanso-books.yourname.workers.dev"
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
            htmlFor="book-sync-worker-token"
            className="text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Worker Bearer Token (Device-Local)
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="book-sync-worker-token"
              type={showToken ? "text" : "password"}
              value={bookSyncConfig.token}
              onChange={(e) => {
                setTestResult(null);
                clearSyncError();
                updateBookSyncConfig({ token: e.target.value });
              }}
              placeholder="AUTH_TOKEN secret"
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
              aria-label={showToken ? "Hide bearer token" : "Show bearer token"}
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

      {/* Opt-in Toggle: Sync Library Metadata, Covers, Folders & Annotations via R2 */}
      <div
        className="p-3.5 rounded-xl border flex items-center justify-between gap-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold">
            Sync folders, metadata, covers &amp; annotations via R2
          </div>
          <div
            className="text-[11px] leading-snug mt-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            Keeps Library folders, categories, covers, reading progress,
            bookmarks, and highlights identical across devices using R2 instead
            of GitHub Gist.
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={bookSyncConfig.syncMetadata}
          aria-label="Toggle Library metadata sync via R2"
          onClick={() =>
            updateBookSyncConfig({
              syncMetadata: !bookSyncConfig.syncMetadata,
            })
          }
          className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
          style={{
            backgroundColor: bookSyncConfig.syncMetadata
              ? "var(--accent)"
              : "var(--border-strong)",
            justifyContent: bookSyncConfig.syncMetadata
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
              Where pulled books are saved on this Android device.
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
                id: AndroidBookPullTarget;
                label: string;
                desc: string;
              }>
            ).map((opt) => {
              const selected = bookSyncConfig.androidPullTarget === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateBookSyncConfig({ androidPullTarget: opt.id })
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

          {bookSyncConfig.androidPullTarget === "android-uri" && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span
                className="text-[11px] truncate"
                style={{ color: "var(--text-secondary)" }}
              >
                {bookSyncConfig.androidPullFolderUri
                  ? `Folder: ${bookSyncConfig.androidPullFolderName || "Selected folder"}`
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
                    : bookSyncConfig.androidPullFolderUri
                      ? "Change Folder"
                      : "Choose Folder"}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Manual Push Books / Pull Books Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!isConfigured || Boolean(syncBusy)}
          onClick={() => void pushBooks()}
          title={!isOnline ? "Offline — internet connection required to push books" : undefined}
          className="h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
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
          <span>{syncBusy === "push" ? "Pushing Books…" : "Push Books"}</span>
          {!isOnline && syncBusy !== "push" && (
            <WifiOff className="w-3 h-3 shrink-0 opacity-90" aria-label="Offline" />
          )}
        </button>

        <button
          type="button"
          disabled={!isConfigured || Boolean(syncBusy)}
          onClick={() => void pullBooks()}
          title={!isOnline ? "Offline — internet connection required to pull books" : undefined}
          className="h-9 px-4 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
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
          <span>{syncBusy === "pull" ? "Pulling Books…" : "Pull Books"}</span>
          {!isOnline && syncBusy !== "pull" && (
            <WifiOff className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400" aria-label="Offline" />
          )}
        </button>
      </div>

      {/* Live Progress Bar & Cancel */}
      <BookSyncProgressBanner />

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

      {(bookSyncConfig.lastPushedAt || bookSyncConfig.lastPulledAt) && (
        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums"
          style={{ color: "var(--text-muted)" }}
        >
          {bookSyncConfig.lastPushedAt && (
            <span>
              Last pushed:{" "}
              {new Date(bookSyncConfig.lastPushedAt).toLocaleString()}
            </span>
          )}
          {bookSyncConfig.lastPulledAt && (
            <span>
              Last pulled:{" "}
              {new Date(bookSyncConfig.lastPulledAt).toLocaleString()}
            </span>
          )}
        </div>
      )}

      {/* Collapsible Step-by-Step Setup Guide */}
      {!hideWorkerConfig && (
      <>
      <div
        className="rounded-xl border overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => setShowSetupGuide((v) => !v)}
          aria-expanded={showSetupGuide}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer"
          style={{ color: "var(--text-primary)" }}
        >
          <span className="inline-flex items-center gap-1.5">
            <HelpCircle
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span>Step-by-Step Setup Guide</span>
          </span>
          {showSetupGuide ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>

        {showSetupGuide && (
          <div
            className="px-3.5 pb-3.5 pt-2.5 border-t space-y-2.5 text-[11px] leading-relaxed"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <ol className="space-y-2 list-decimal pl-4">
              <li>
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Create an R2 bucket:
                </span>{" "}
                In the Cloudflare Dashboard, open{" "}
                <span className="font-medium">R2 Object Storage → Create bucket</span>{" "}
                (e.g. <code className="font-mono">kanso-books</code>) and finish creation.
              </li>
              <li>
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Create a Worker:
                </span>{" "}
                Go to{" "}
                <span className="font-medium">Compute (Workers) → Workers &amp; Pages → Create</span>,
                start with <span className="font-medium">Hello World!</span> (e.g.{" "}
                <code className="font-mono">kanso-books</code>), click{" "}
                <span className="font-medium">Deploy</span>, then click{" "}
                <span className="font-medium">Edit code</span>.
              </li>
              <li>
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Deploy the sync script:
                </span>{" "}
                Expand{" "}
                <button
                  type="button"
                  onClick={() => setShowTemplate(true)}
                  className="underline font-medium cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  Cloudflare Worker Setup Template
                </button>{" "}
                below, click <span className="font-medium">Copy Script</span>, paste it over the
                default Worker code, and click <span className="font-medium">Deploy</span>.
              </li>
              <li>
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Bind your R2 bucket:
                </span>{" "}
                Open the Worker&apos;s{" "}
                <span className="font-medium">Settings → Bindings → Add → R2 Bucket</span>. Set
                Variable name to{" "}
                <code className="font-mono">BOOKS_BUCKET</code> (exact match), select your bucket,
                and save.
              </li>
              <li>
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Add your Bearer secret:
                </span>{" "}
                In{" "}
                <span className="font-medium">Settings → Variables and Secrets → Add</span>, choose{" "}
                <span className="font-medium">Secret</span>, set Variable name to{" "}
                <code className="font-mono">AUTH_TOKEN</code> (exact match), enter a strong
                passphrase, and save.
              </li>
              <li>
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Enable Direct-to-R2 Presigned &amp; Multipart Transfers (Recommended, $0):
                </span>{" "}
                In Cloudflare R2 → <span className="font-medium">Manage R2 API Tokens</span>, create an{" "}
                <span className="font-medium">Object Read &amp; Write</span> API token for your bucket. Add 4 variables/secrets to your Worker under{" "}
                <span className="font-medium">Settings → Variables and Secrets</span>:{" "}
                <code className="font-mono">R2_ACCOUNT_ID</code>,{" "}
                <code className="font-mono">R2_BUCKET_NAME</code>,{" "}
                <code className="font-mono">R2_ACCESS_KEY_ID</code>, and{" "}
                <code className="font-mono">R2_SECRET_ACCESS_KEY</code>. Then in your R2 bucket&apos;s{" "}
                <span className="font-medium">Settings → CORS Policy</span>, allow your app origin (e.g.{" "}
                <code className="font-mono">https://your-app.vercel.app</code>) with methods{" "}
                <code className="font-mono">GET, PUT, HEAD</code>, allowed header{" "}
                <code className="font-mono">Content-Type</code>, and exposed header{" "}
                <code className="font-mono">ETag</code>.
              </li>
              <li>
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Connect your devices:
                </span>{" "}
                Copy the Worker URL (e.g.{" "}
                <code className="font-mono">https://kanso-books.yourname.workers.dev</code>) and your{" "}
                <code className="font-mono">AUTH_TOKEN</code> into the inputs above on each device,
                then click <span className="font-medium">Test</span>.
              </li>
              <li>
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Sync your library:
                </span>{" "}
                Optionally turn on{" "}
                <span className="font-medium">
                  Sync folders, metadata, covers &amp; annotations via R2
                </span>
                . Click <span className="font-medium">Push Books</span> on your primary device, then{" "}
                <span className="font-medium">Pull Books</span> on your other device.
              </li>
            </ol>
          </div>
        )}
      </div>

      {/* Collapsible Cloudflare Worker Setup Template */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => setShowTemplate((v) => !v)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer"
          style={{ color: "var(--text-primary)" }}
        >
          <span>Cloudflare Worker Setup Template</span>
          {showTemplate ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>

        {showTemplate && (
          <div
            className="px-3.5 pb-3.5 pt-2 border-t space-y-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <p
                className="text-[11px] leading-relaxed"
                style={{ color: "var(--text-muted)" }}
              >
                Deploy this Worker in Cloudflare, bind your R2 bucket as{" "}
                <code className="font-mono">BOOKS_BUCKET</code>, and add an{" "}
                <code className="font-mono">AUTH_TOKEN</code> secret.
              </p>
              <button
                type="button"
                onClick={() => void handleCopyTemplate()}
                className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              >
                {copiedTemplate ? (
                  <>
                    <Check className="w-3 h-3 text-[var(--accent)]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Script</span>
                  </>
                )}
              </button>
            </div>
            <pre
              className="p-2.5 rounded-lg border text-[10px] font-mono overflow-x-auto max-h-56 leading-relaxed"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              {CLOUDFLARE_R2_WORKER_TEMPLATE}
            </pre>
          </div>
        )}
      </div>
      </>
      )}

      <R2SetupGuideModal
        open={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />
    </div>
  );
};
