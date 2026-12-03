import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Check,
  Copy,
  HelpCircle,
  X,
} from "lucide-react";
import { CLOUDFLARE_R2_WORKER_TEMPLATE } from "../lib/bookSync";

export interface R2SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const R2SetupGuideModal: React.FC<R2SetupGuideModalProps> = ({
  open,
  onClose,
}) => {
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedCors, setCopiedCors] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const corsJson = useMemo(() => {
    const currentOrigin =
      typeof window !== "undefined" &&
      window.location?.origin &&
      window.location.origin !== "null"
        ? window.location.origin
        : "https://your-app.vercel.app";

    const origins = Array.from(
      new Set([
        currentOrigin,
        "http://localhost:3000",
        "http://localhost:5173",
      ]),
    );

    return JSON.stringify(
      [
        {
          AllowedOrigins: origins,
          AllowedMethods: ["GET", "PUT", "HEAD"],
          AllowedHeaders: ["*"],
          ExposeHeaders: ["ETag"],
          MaxAgeSeconds: 86400,
        },
      ],
      null,
      2,
    );
  }, []);

  if (!open || typeof document === "undefined") return null;

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(CLOUDFLARE_R2_WORKER_TEMPLATE);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // Clipboard access denied
    }
  };

  const handleCopyCors = async () => {
    try {
      await navigator.clipboard.writeText(corsJson);
      setCopiedCors(true);
      window.setTimeout(() => setCopiedCors(false), 2000);
    } catch {
      // Clipboard access denied
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-stretch sm:items-center justify-center sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="Cloudflare R2 Sync Step-by-Step Setup Guide"
    >
      <div
        className="hidden sm:block fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full h-dvh sm:h-auto sm:max-w-2xl sm:max-h-[88dvh] rounded-none sm:rounded-2xl border-0 sm:border overflow-hidden flex flex-col pt-safe pb-safe sm:pt-0 sm:pb-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <HelpCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold truncate">
                Cloudflare R2 Sync Setup Guide
              </h2>
              <p
                className="text-[11px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                Free setup with Direct-to-R2 + Multipart uploads (no custom domain needed)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] shrink-0 cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close R2 setup guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Steps */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5 text-xs leading-relaxed">
          {/* Step 1 */}
          <div
            className="p-3.5 rounded-xl border space-y-1.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="w-5 h-5 rounded-md text-[11px] font-bold inline-flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                1
              </span>
              <h3 className="font-semibold text-[var(--text-primary)]">
                Create an R2 Bucket
              </h3>
            </div>
            <p className="pl-7" style={{ color: "var(--text-secondary)" }}>
              In the <span className="font-medium text-[var(--text-primary)]">Cloudflare Dashboard</span>, go to{" "}
              <span className="font-medium text-[var(--text-primary)]">R2 Object Storage → Create bucket</span>{" "}
              (for example, <code className="font-mono">kanso-books</code>) and finish creation. Remember this exact bucket name for Step 4.
            </p>
          </div>

          {/* Step 2 */}
          <div
            className="p-3.5 rounded-xl border space-y-2"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-5 h-5 rounded-md text-[11px] font-bold inline-flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  2
                </span>
                <h3 className="font-semibold text-[var(--text-primary)]">
                  Create &amp; Deploy the Cloudflare Worker
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyScript()}
                className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              >
                {copiedScript ? (
                  <>
                    <Check className="w-3 h-3" style={{ color: "var(--accent)" }} />
                    <span>Copied Script</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Script</span>
                  </>
                )}
              </button>
            </div>
            <p className="pl-7" style={{ color: "var(--text-secondary)" }}>
              Go to <span className="font-medium text-[var(--text-primary)]">Compute (Workers) → Workers &amp; Pages → Create</span>, start with{" "}
              <span className="font-medium text-[var(--text-primary)]">Hello World!</span>, click{" "}
              <span className="font-medium text-[var(--text-primary)]">Deploy</span>, then open{" "}
              <span className="font-medium text-[var(--text-primary)]">Edit code</span>. Replace the entire file with the copied Worker script and click{" "}
              <span className="font-medium text-[var(--text-primary)]">Deploy</span>.
            </p>
          </div>

          {/* Step 3 */}
          <div
            className="p-3.5 rounded-xl border space-y-2"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="w-5 h-5 rounded-md text-[11px] font-bold inline-flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                3
              </span>
              <h3 className="font-semibold text-[var(--text-primary)]">
                Bind Your Bucket &amp; Add Your Bearer Secret
              </h3>
            </div>
            <ul
              className="pl-11 space-y-1.5 list-disc"
              style={{ color: "var(--text-secondary)" }}
            >
              <li>
                Open your Worker&apos;s{" "}
                <span className="font-medium text-[var(--text-primary)]">Settings → Bindings → Add → R2 Bucket</span>. Set Variable name to{" "}
                <code className="font-mono text-[var(--text-primary)]">BOOKS_BUCKET</code>, pick your bucket, and save.
              </li>
              <li>
                Open{" "}
                <span className="font-medium text-[var(--text-primary)]">Settings → Variables and Secrets → Add → Secret</span>. Set Variable name to{" "}
                <code className="font-mono text-[var(--text-primary)]">AUTH_TOKEN</code>, enter a strong passphrase you choose, and save.
              </li>
            </ul>
          </div>

          {/* Step 4 */}
          <div
            className="p-3.5 rounded-xl border space-y-2.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="w-5 h-5 rounded-md text-[11px] font-bold inline-flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                4
              </span>
              <h3 className="font-semibold text-[var(--text-primary)]">
                Enable Fast Direct-to-R2 + Multipart Uploads ($0)
              </h3>
            </div>
            <p className="pl-7" style={{ color: "var(--text-secondary)" }}>
              This bypasses <code className="font-mono">*.workers.dev</code> throttling by uploading book chunks directly from your browser to R2:
            </p>
            <ol
              className="pl-11 space-y-2 list-decimal"
              style={{ color: "var(--text-secondary)" }}
            >
              <li>
                In <span className="font-medium text-[var(--text-primary)]">R2 Object Storage → Overview</span>, copy your{" "}
                <span className="font-medium text-[var(--text-primary)]">Account ID</span> from the right sidebar, then click{" "}
                <span className="font-medium text-[var(--text-primary)]">Manage R2 API Tokens → Create API token</span> with{" "}
                <span className="font-medium text-[var(--text-primary)]">Object Read &amp; Write</span> permission for your bucket. Copy the{" "}
                <span className="font-medium text-[var(--text-primary)]">Access Key ID</span> and{" "}
                <span className="font-medium text-[var(--text-primary)]">Secret Access Key</span>.
              </li>
              <li>
                In your Worker&apos;s{" "}
                <span className="font-medium text-[var(--text-primary)]">Settings → Variables and Secrets</span>, add these 4 entries and click{" "}
                <span className="font-medium text-[var(--text-primary)]">Deploy</span>:
                <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                  <div
                    className="px-2.5 py-1.5 rounded-lg border"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="font-mono font-semibold text-[var(--text-primary)]">
                      R2_ACCOUNT_ID
                    </div>
                    <div style={{ color: "var(--text-muted)" }}>
                      32-char hex Account ID only
                    </div>
                  </div>
                  <div
                    className="px-2.5 py-1.5 rounded-lg border"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="font-mono font-semibold text-[var(--text-primary)]">
                      R2_BUCKET_NAME
                    </div>
                    <div style={{ color: "var(--text-muted)" }}>
                      Actual bucket name (not BOOKS_BUCKET)
                    </div>
                  </div>
                  <div
                    className="px-2.5 py-1.5 rounded-lg border"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="font-mono font-semibold text-[var(--text-primary)]">
                      R2_ACCESS_KEY_ID
                    </div>
                    <div style={{ color: "var(--text-muted)" }}>
                      Secret from your R2 API token
                    </div>
                  </div>
                  <div
                    className="px-2.5 py-1.5 rounded-lg border"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="font-mono font-semibold text-[var(--text-primary)]">
                      R2_SECRET_ACCESS_KEY
                    </div>
                    <div style={{ color: "var(--text-muted)" }}>
                      Secret from your R2 API token
                    </div>
                  </div>
                </div>
              </li>
              <li>
                Open your R2 bucket →{" "}
                <span className="font-medium text-[var(--text-primary)]">Settings → CORS Policy</span> →{" "}
                <span className="font-medium text-[var(--text-primary)]">Add / Edit</span>, paste this policy (pre-filled with your current origin), and click{" "}
                <span className="font-medium text-[var(--text-primary)]">Save</span>:
                <div className="mt-1.5 relative">
                  <button
                    type="button"
                    onClick={() => void handleCopyCors()}
                    className="absolute top-2 right-2 h-6 px-2 rounded-md border text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-strong)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {copiedCors ? (
                      <>
                        <Check className="w-3 h-3" style={{ color: "var(--accent)" }} />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy JSON</span>
                      </>
                    )}
                  </button>
                  <pre
                    className="p-2.5 pr-24 rounded-lg border text-[10px] font-mono overflow-x-auto leading-relaxed"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {corsJson}
                  </pre>
                </div>
              </li>
            </ol>
          </div>

          {/* Step 5 */}
          <div
            className="p-3.5 rounded-xl border space-y-1.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="w-5 h-5 rounded-md text-[11px] font-bold inline-flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                5
              </span>
              <h3 className="font-semibold text-[var(--text-primary)]">
                Connect &amp; Verify in Kanso
              </h3>
            </div>
            <p className="pl-7" style={{ color: "var(--text-secondary)" }}>
              Paste your Worker URL (e.g.{" "}
              <code className="font-mono">https://kanso.yourname.workers.dev</code>) and{" "}
              <code className="font-mono">AUTH_TOKEN</code> into Settings on each device, then click{" "}
              <span className="font-medium text-[var(--text-primary)]">Test</span> to confirm{" "}
              <span className="font-medium text-[var(--text-primary)]">Direct-to-R2 active</span>. Use{" "}
              <span className="font-medium text-[var(--text-primary)]">Push Now / Push Books</span> on your main device and{" "}
              <span className="font-medium text-[var(--text-primary)]">Instant Pull / Pull Books</span> on your other devices.
            </p>
          </div>

          {/* Quick Tips */}
          <div
            className="p-3 rounded-xl border flex items-start gap-2.5 text-[11px]"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <AlertTriangle
              className="w-4 h-4 shrink-0 mt-0.5"
              style={{ color: "var(--accent)" }}
            />
            <div className="space-y-0.5">
              <div className="font-semibold text-[var(--text-primary)]">
                Common Gotchas
              </div>
              <p>
                Ensure <code className="font-mono">AllowedOrigins</code> has no trailing slash,{" "}
                <code className="font-mono">ExposeHeaders</code> includes{" "}
                <code className="font-mono">&quot;ETag&quot;</code> for multipart chunks, and{" "}
                <code className="font-mono">R2_BUCKET_NAME</code> matches the bucket name in R2 (not{" "}
                <code className="font-mono">BOOKS_BUCKET</code>).
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-4 sm:px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => void handleCopyScript()}
            className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
            }}
          >
            {copiedScript ? (
              <>
                <Check className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                <span>Worker Script Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Worker Script</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-lg text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
