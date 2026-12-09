import React, { useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  variant?: "sidebar" | "rail" | "mobile";
  onRailHover?: (
    e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
    label: string,
    sublabel?: string,
  ) => void;
  onRailLeave?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = "sidebar",
  onRailHover,
  onRailLeave,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === "rail" ? (
        <button
          type="button"
          onClick={handleClick}
          onMouseEnter={(e) =>
            onRailHover?.(e, "Install App", "Use offline anytime")
          }
          onFocus={(e) =>
            onRailHover?.(e, "Install App", "Use offline anytime")
          }
          onMouseLeave={onRailLeave}
          onBlur={onRailLeave}
          aria-label="Install Kanso App"
          className="w-11 h-10 flex items-center justify-center rounded-xl border transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "color-mix(in srgb, var(--accent) 45%, var(--border-subtle))",
            color: "var(--accent)",
          }}
        >
          <Download className="w-4 h-4" />
        </button>
      ) : variant === "mobile" ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[56px] py-3 px-4 rounded-xl border flex items-center justify-between gap-3 transition-colors active:scale-[0.99] cursor-pointer"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "color-mix(in srgb, var(--accent) 45%, var(--border-subtle))",
            color: "var(--text-primary)",
          }}
        >
          <span className="flex items-center gap-3 min-w-0">
            <span
              className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              {isIOS ? (
                <Smartphone className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </span>
            <span className="text-left min-w-0">
              <span className="block text-sm font-semibold leading-tight">
                {isIOS ? "Install on iPhone / iPad" : "Install App"}
              </span>
              <span
                className="block text-xs mt-0.5 truncate"
                style={{ color: "var(--text-secondary)" }}
              >
                Launch standalone & work offline
              </span>
            </span>
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-semibold transition-colors hover:opacity-95 cursor-pointer"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "color-mix(in srgb, var(--accent) 45%, var(--border-subtle))",
            color: "var(--accent)",
          }}
        >
          <span className="flex items-center gap-2">
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Install App</span>
          </span>
          <span className="text-[11px] font-normal opacity-80">Offline</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
            className="w-full max-w-sm rounded-2xl border p-5 space-y-4"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
              color: "var(--text-primary)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold">
                Install on iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close instructions"
                className="h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              className="space-y-2.5 text-xs leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              <p className="flex items-center gap-2">
                <span className="font-mono font-semibold text-[var(--accent)]">
                  1.
                </span>
                <span>
                  Tap the <Share className="inline w-3.5 h-3.5 mx-0.5" />{" "}
                  <strong>Share</strong> button in Safari&apos;s toolbar.
                </span>
              </p>
              <p className="flex items-center gap-2">
                <span className="font-mono font-semibold text-[var(--accent)]">
                  2.
                </span>
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full h-9 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};
