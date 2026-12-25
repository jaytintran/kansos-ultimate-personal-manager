export const STREAM_SLOT_DRAG_MIME = "application/x-kanso-stream-slot-id";
export const STREAM_SLOT_PAYLOAD_MIME = "application/x-kanso-stream-slot-payload";
export const STREAM_VAULT_ITEM_DRAG_MIME = "application/x-kanso-stream-item-id";
export const STREAM_PLAYLIST_DRAG_MIME = "application/x-kanso-stream-playlist-id";

export interface ActiveStreamSlotDrag {
  sourceTabKey: string;
  slotId: string;
  streamId: string;
  title: string;
  isQueue?: boolean;
  queueCount?: number;
}

export interface StreamSlotDropHover {
  targetTabKey: string;
  targetLabel: string;
}

export function isStreamSlotDragEvent(e: {
  dataTransfer?: DataTransfer | null;
}): boolean {
  const types = Array.from(e.dataTransfer?.types ?? []);
  return (
    types.includes(STREAM_SLOT_DRAG_MIME) ||
    types.includes(STREAM_SLOT_PAYLOAD_MIME)
  );
}

export function isVaultStreamDragEvent(e: {
  dataTransfer?: DataTransfer | null;
}): boolean {
  const types = Array.from(e.dataTransfer?.types ?? []);
  return types.includes(STREAM_VAULT_ITEM_DRAG_MIME);
}

let activePlaylistDragId: string | null = null;

export function setActivePlaylistDragId(presetId: string | null): void {
  activePlaylistDragId = presetId;
}

export function getActivePlaylistDragId(): string | null {
  return activePlaylistDragId;
}

export function isPlaylistDragEvent(e: {
  dataTransfer?: DataTransfer | null;
}): boolean {
  const types = Array.from(e.dataTransfer?.types ?? []);
  return types.includes(STREAM_PLAYLIST_DRAG_MIME) || Boolean(activePlaylistDragId);
}

export function isAnyStreamDragEvent(e: {
  dataTransfer?: DataTransfer | null;
}): boolean {
  return (
    isStreamSlotDragEvent(e) ||
    isVaultStreamDragEvent(e) ||
    isPlaylistDragEvent(e)
  );
}

export function readVaultStreamDragId(e: {
  dataTransfer?: DataTransfer | null;
}): string | null {
  const raw = e.dataTransfer?.getData(STREAM_VAULT_ITEM_DRAG_MIME)?.trim();
  return raw || null;
}

export function readPlaylistDragId(e: {
  dataTransfer?: DataTransfer | null;
}): string | null {
  const raw = e.dataTransfer?.getData(STREAM_PLAYLIST_DRAG_MIME)?.trim();
  return raw || activePlaylistDragId || null;
}

export function readStreamSlotDragPayload(
  e: { dataTransfer?: DataTransfer | null },
  fallback: ActiveStreamSlotDrag | null,
): ActiveStreamSlotDrag | null {
  const rawJson = e.dataTransfer?.getData(STREAM_SLOT_PAYLOAD_MIME);
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as Partial<ActiveStreamSlotDrag>;
      if (parsed && parsed.sourceTabKey && parsed.slotId && parsed.streamId) {
        return {
          sourceTabKey: parsed.sourceTabKey,
          slotId: parsed.slotId,
          streamId: parsed.streamId,
          title: parsed.title || "Stream",
        };
      }
    } catch {
      // fall through to fallback
    }
  }
  const slotId = e.dataTransfer?.getData(STREAM_SLOT_DRAG_MIME);
  if (fallback && (!slotId || fallback.slotId === slotId)) {
    return fallback;
  }
  return null;
}
