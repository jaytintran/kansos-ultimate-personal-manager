import React, { useEffect, useState } from "react";
import { WifiOff, X } from "lucide-react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (isOnline) {
      setDismissed(false);
    }
  }, [isOnline]);

  if (isOnline || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-3 lg:top-auto lg:bottom-4 lg:left-4 z-[75] flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "color-mix(in srgb, var(--warning, #d97706) 45%, var(--border-strong))",
        color: "var(--text-primary)",
        boxShadow: "var(--shadow-popover)",
      }}
    >
      <WifiOff
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--warning, #d97706)" }}
      />
      <span>Offline Mode — Cached app &amp; local data</span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss offline notice"
        className="ml-0.5 h-7 w-7 sm:h-5 sm:w-5 -mr-1 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer"
        style={{ color: "var(--text-muted)" }}
      >
        <X className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
      </button>
    </div>
  );
};
