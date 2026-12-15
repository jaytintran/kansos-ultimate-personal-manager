import type { ToastMessage } from "../types";

export type SyncActionKind = "push" | "pull" | "download" | "sync";

export interface FormattedSyncFailure {
  title: string;
  detail: string;
  tone: NonNullable<ToastMessage["tone"]>;
  kind: NonNullable<ToastMessage["kind"]>;
}

export function isDeviceOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function isNetworkFailureError(err: unknown): boolean {
  if (isDeviceOffline()) return true;
  if (!err) return false;
  if (err instanceof TypeError) {
    const msg = err.message.toLowerCase();
    if (
      msg.includes("fetch") ||
      msg.includes("network") ||
      msg.includes("load failed") ||
      msg.includes("internet") ||
      msg.includes("offline")
    ) {
      return true;
    }
  }
  const message =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "";
  const lower = message.toLowerCase();
  return (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    lower.includes("load failed") ||
    lower.includes("internet connection") ||
    lower.includes("err_internet_disconnected") ||
    lower.includes("err_name_not_resolved") ||
    lower.includes("err_network_changed") ||
    lower.includes("offline") ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("econnrefused") ||
    lower.includes("enotfound")
  );
}

function capitalize(word: string): string {
  return word ? word[0].toUpperCase() + word.slice(1) : word;
}

export function formatSyncFailure(params: {
  action: SyncActionKind;
  target: string;
  err?: unknown;
  offlinePrecheck?: boolean;
}): FormattedSyncFailure {
  const { action, target, err, offlinePrecheck } = params;
  const rawMessage =
    err instanceof Error
      ? err.message.trim()
      : typeof err === "string"
        ? err.trim()
        : "";

  if (offlinePrecheck || isDeviceOffline()) {
    return {
      title: "You're offline",
      detail: `Cannot ${action} ${target} without internet. Reconnect to Wi-Fi or mobile data and retry.`,
      tone: "warning",
      kind: "offline",
    };
  }

  if (isNetworkFailureError(err)) {
    return {
      title: "Connection unreachable",
      detail: `Couldn't reach ${target} to ${action}. Check your internet connection and retry.`,
      tone: "warning",
      kind: "offline",
    };
  }

  const lower = rawMessage.toLowerCase();
  if (
    lower.includes("401") ||
    lower.includes("403") ||
    lower.includes("unauthorized") ||
    lower.includes("rejected the token") ||
    lower.includes("bad credentials")
  ) {
    return {
      title: `${capitalize(action)} auth error`,
      detail: rawMessage || `Check your ${target} credentials in Settings → Sync.`,
      tone: "error",
      kind: "sync-error",
    };
  }

  return {
    title: `${capitalize(action)} failed`,
    detail: rawMessage || `Could not complete ${action} with ${target}.`,
    tone: "error",
    kind: "sync-error",
  };
}
