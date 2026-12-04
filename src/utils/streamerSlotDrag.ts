export const STREAM_SLOT_DRAG_MIME = "application/x-kanso-stream-slot-id";
export const STREAM_SLOT_PAYLOAD_MIME = "application/x-kanso-stream-slot-payload";

export interface ActiveStreamSlotDrag {
  sourceTabKey: string;
  slotId: string;
  streamId: string;
  title: string;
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
