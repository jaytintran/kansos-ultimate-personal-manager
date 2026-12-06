import { useEffect, useRef } from "react";

export const BACK_PRIORITY = {
  VIEW_HISTORY: 10,
  SUBSCREEN: 50,
  SHEET: 80,
  MODAL: 100,
  CONFIRM: 120,
  POPOVER: 140,
} as const;

type BackHandlerFn = () => boolean | void;

interface BackHandlerEntry {
  id: number;
  priority: number;
  order: number;
  handler: BackHandlerFn;
}

let nextId = 1;
let nextOrder = 1;
const entries = new Map<number, BackHandlerEntry>();
let listenerInitialized = false;

export function triggerInAppBack(): boolean {
  if (entries.size === 0) return false;
  const sorted = Array.from(entries.values()).sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.order - a.order;
  });

  for (const entry of sorted) {
    try {
      const result = entry.handler();
      if (result !== false) {
        return true;
      }
    } catch {
      // Continue unwinding if a handler throws
    }
  }
  return false;
}

export function ensureAndroidBackListener(): void {
  if (listenerInitialized || typeof window === "undefined") return;
  listenerInitialized = true;
  window.addEventListener("kanso:android-back", () => {
    triggerInAppBack();
  });
}

export function registerBackHandler(
  priority: number,
  handler: BackHandlerFn,
): () => void {
  ensureAndroidBackListener();
  const id = nextId++;
  const order = nextOrder++;
  entries.set(id, { id, priority, order, handler });
  return () => {
    entries.delete(id);
  };
}

/**
 * Registers a LIFO back-navigation handler while `enabled` is true.
 * Returning `false` from `handler` falls through to lower-priority layers.
 */
export function useBackHandler(
  enabled: boolean,
  priority: number,
  handler: BackHandlerFn,
): void {
  const handlerRef = useRef<BackHandlerFn>(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!enabled) return;
    return registerBackHandler(priority, () => handlerRef.current());
  }, [enabled, priority]);
}
