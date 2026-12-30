import React, { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Cloud,
  RotateCcw,
  Smartphone,
} from "lucide-react";
import {
  getGroupSyncSummary,
  getItemSyncState,
  loadSyncScopeState,
  resetSyncScopeDefaults,
  saveSyncScopeState,
  setGroupSyncEnabled,
  setItemSyncEnabled,
  subscribeSyncScope,
  SYNC_SCOPE_GROUPS,
  type SyncScopeGroupDescriptor,
  type SyncScopeItemDescriptor,
  type SyncScopeState,
} from "../../lib/syncScope";

interface SyncScopeSettingsPanelProps {
  onToast?: (text: string, tone?: "neutral" | "success" | "error") => void;
}

export const SyncScopeSettingsPanel: React.FC<SyncScopeSettingsPanelProps> = ({
  onToast,
}) => {
  const [state, setState] = useState<SyncScopeState>(loadSyncScopeState);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    appearance: true,
    navigation: true,
  });

  useEffect(() => {
    return subscribeSyncScope(setState);
  }, []);

  const toggleExpand = (groupId: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handlePolicyChange = (policy: "cloud" | "device") => {
    const next = saveSyncScopeState({
      ...state,
      policy,
      updatedAt: new Date().toISOString(),
    });
    setState(next);
    onToast?.(
      policy === "cloud"
        ? "Sync scope rules will sync across devices"
        : "Sync scope rules will stay local to this device",
      "success",
    );
  };

  const handleGroupToggle = (
    group: SyncScopeGroupDescriptor,
    nextSynced: boolean,
  ) => {
    const next = setGroupSyncEnabled(group, nextSynced, state);
    setState(next);
  };

  const handleItemToggle = (
    item: SyncScopeItemDescriptor,
    nextSynced: boolean,
  ) => {
    const next = setItemSyncEnabled(item, nextSynced, state);
    setState(next);
  };

  const handleReset = () => {
    const next = resetSyncScopeDefaults();
    setState(next);
    onToast?.("Restored default Sync vs. Per-Device settings", "success");
  };

  const totalItems = SYNC_SCOPE_GROUPS.reduce((sum, g) => sum + g.items.length, 0);
  const totalSynced = SYNC_SCOPE_GROUPS.reduce(
    (sum, g) => sum + getGroupSyncSummary(g, state).syncedCount,
    0,
  );
  const totalLocal = totalItems - totalSynced;

  return (
    <div className="space-y-4">
      {/* Header & Summary */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <h3
            className="text-sm font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            Sync Scope (Cloud vs. Per-Device)
          </h3>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Choose which settings sync via R2 &amp; GitHub Gist and which stay
            local on each device. Local-only settings never overwrite cloud
            values on push and are ignored on pull.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Defaults</span>
        </button>
      </div>

      {/* Master Policy Card */}
      <div
        className="rounded-xl border p-3.5 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div
              className="text-xs font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Scope Rules Storage
            </div>
            <div
              className="text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {state.policy === "cloud"
                ? "Your local-only list syncs via R2 & Gist so new devices adopt the same rules before pulling."
                : "Each device independently chooses which settings to sync or keep local."}
            </div>
          </div>

          <div
            className="inline-flex rounded-lg border p-0.5 shrink-0"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => handlePolicyChange("cloud")}
              aria-pressed={state.policy === "cloud"}
              className="h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  state.policy === "cloud" ? "var(--bg-surface)" : "transparent",
                color:
                  state.policy === "cloud"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Sync rules</span>
            </button>
            <button
              type="button"
              onClick={() => handlePolicyChange("device")}
              aria-pressed={state.policy === "device"}
              className="h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  state.policy === "device" ? "var(--bg-surface)" : "transparent",
                color:
                  state.policy === "device"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Per device</span>
            </button>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-3 pt-2 border-t text-[11px]"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <span className="inline-flex items-center gap-1">
            <Cloud className="w-3 h-3" style={{ color: "var(--accent)" }} />
            <strong style={{ color: "var(--text-primary)" }}>
              {totalSynced}
            </strong>{" "}
            synced
          </span>
          <span className="inline-flex items-center gap-1">
            <Smartphone className="w-3 h-3" />
            <strong style={{ color: "var(--text-primary)" }}>
              {totalLocal}
            </strong>{" "}
            local per device
          </span>
        </div>
      </div>

      {/* Expandable Groups */}
      <div className="space-y-2">
        {SYNC_SCOPE_GROUPS.map((group) => {
          const summary = getGroupSyncSummary(group, state);
          const isExpanded = Boolean(expandedGroups[group.id]);
          const hasMultiple = group.items.length > 1;
          const groupToggleLabel = summary.allSynced
            ? "Synced"
            : summary.allLocal
              ? "Local"
              : `${summary.syncedCount}/${summary.totalCount} Synced`;

          return (
            <div
              key={group.id}
              className="rounded-xl border overflow-hidden"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => hasMultiple && toggleExpand(group.id)}
                  className={`flex items-center gap-2 min-w-0 flex-1 text-left ${
                    hasMultiple ? "cursor-pointer" : "cursor-default"
                  }`}
                >
                  {hasMultiple ? (
                    isExpanded ? (
                      <ChevronDown
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      />
                    ) : (
                      <ChevronRight
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      />
                    )
                  ) : (
                    <span className="w-4 h-4 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div
                      className="text-xs font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {group.label}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {group.description}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={summary.allSynced}
                  onClick={() => handleGroupToggle(group, !summary.allSynced)}
                  className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor: summary.allSynced
                      ? "var(--accent-soft)"
                      : summary.allLocal
                        ? "var(--bg-surface-subtle)"
                        : "var(--bg-surface)",
                    borderColor: summary.allSynced
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: summary.allSynced
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  {summary.allSynced ? (
                    <Cloud className="w-3 h-3" />
                  ) : (
                    <Smartphone className="w-3 h-3" />
                  )}
                  <span>{groupToggleLabel}</span>
                </button>
              </div>

              {hasMultiple && isExpanded && (
                <div
                  className="border-t divide-y"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-elevated)",
                  }}
                >
                  {group.items.map((item) => {
                    const synced = getItemSyncState(item, state);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-4 py-2"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div className="min-w-0">
                          <div
                            className="text-xs font-medium"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {item.label}
                          </div>
                          <div
                            className="text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {item.description}
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={synced}
                          onClick={() => handleItemToggle(item, !synced)}
                          className="h-6 px-2 rounded-md border text-[10.5px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                          style={{
                            backgroundColor: synced
                              ? "var(--accent-soft)"
                              : "var(--bg-surface-subtle)",
                            borderColor: synced
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: synced
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {synced ? (
                            <>
                              <Cloud className="w-3 h-3" />
                              <span>Cloud</span>
                            </>
                          ) : (
                            <>
                              <Smartphone className="w-3 h-3" />
                              <span>Local</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
