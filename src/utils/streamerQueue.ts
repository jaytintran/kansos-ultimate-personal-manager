import type { StackSlot, StreamItem, StreamPreset } from "../types";

export function makeQueueSlotId(prefix = "slot"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function isQueueSlot(slot: Partial<StackSlot> | null | undefined): boolean {
  return Boolean(slot && Array.isArray(slot.queueStreamIds) && slot.queueStreamIds.length >= 1);
}

export function getSlotQueueStreamIds(slot: StackSlot): string[] {
  if (Array.isArray(slot.queueStreamIds) && slot.queueStreamIds.length >= 1) {
    return slot.queueStreamIds;
  }
  return slot.streamId ? [slot.streamId] : [];
}

export function clampQueueIndex(slot: StackSlot, index?: number): number {
  const ids = getSlotQueueStreamIds(slot);
  if (ids.length === 0) return 0;
  const candidate =
    typeof index === "number" && Number.isFinite(index)
      ? Math.floor(index)
      : typeof slot.activeQueueIndex === "number" &&
          Number.isFinite(slot.activeQueueIndex)
        ? Math.floor(slot.activeQueueIndex)
        : 0;
  return Math.max(0, Math.min(ids.length - 1, candidate));
}

export function getActiveQueueStreamId(slot: StackSlot): string {
  const ids = getSlotQueueStreamIds(slot);
  if (ids.length === 0) return slot.streamId;
  return ids[clampQueueIndex(slot)];
}

export function getQueueDisplayTitle(
  slot: StackSlot,
  activeStream?: StreamItem | null,
): string {
  const custom = slot.queueLabel?.trim();
  if (custom) return custom;
  const count = getSlotQueueStreamIds(slot).length;
  if (count <= 1 && activeStream) {
    return activeStream.customLabel || activeStream.title || "Queue";
  }
  return `Queue (${count})`;
}

/**
 * Resolves the next index when advancing a queue slot.
 * Returns { nextIndex, wrappedLoop }.
 */
export function resolveNextQueueIndex(
  slot: StackSlot,
  currentIndex?: number,
): { nextIndex: number; wrappedLoop: boolean } {
  const ids = getSlotQueueStreamIds(slot);
  const len = ids.length;
  if (len <= 1) return { nextIndex: 0, wrappedLoop: true };
  const cur = clampQueueIndex(slot, currentIndex);

  if (slot.shuffle) {
    let pick = cur;
    for (let attempt = 0; attempt < 8 && pick === cur; attempt++) {
      pick = Math.floor(Math.random() * len);
    }
    if (pick === cur) pick = (cur + 1) % len;
    return { nextIndex: pick, wrappedLoop: pick < cur };
  }

  if (cur + 1 >= len) {
    return { nextIndex: 0, wrappedLoop: true };
  }
  return { nextIndex: cur + 1, wrappedLoop: false };
}

export function resolvePrevQueueIndex(
  slot: StackSlot,
  currentIndex?: number,
): number {
  const ids = getSlotQueueStreamIds(slot);
  const len = ids.length;
  if (len <= 1) return 0;
  const cur = clampQueueIndex(slot, currentIndex);
  return (cur - 1 + len) % len;
}

/**
 * Deduplicate an ordered list of stream IDs while keeping first occurrence.
 * Allows duplicates only if caller passes allowDuplicates = true.
 */
export function dedupeStreamIds(
  ids: string[],
  allowDuplicates = false,
): string[] {
  const clean = ids.filter((id) => typeof id === "string" && id.trim().length > 0);
  if (allowDuplicates) return clean;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of clean) {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export function getPresetRawSlots(preset: StreamPreset): StackSlot[] {
  if (Array.isArray(preset.slots) && preset.slots.length > 0) {
    return preset.slots;
  }
  return (preset.streamIds ?? []).map((sid, idx) => ({
    slotId: `${preset.id}-s-${idx}`,
    streamId: sid,
    volume: 100,
    muted: false,
    loopMode: "infinite" as const,
    loopCount: 1,
    playbackRate: 1,
  }));
}

export function presetContainsQueueSlots(preset: StreamPreset): boolean {
  return getPresetRawSlots(preset).some((sl) => isQueueSlot(sl));
}

export function extractPresetNestedStrategy(
  preset: StreamPreset,
  mode: "keep" | "skip" | "flatten",
  validStreamIds?: Set<string>,
): StackSlot[] {
  const isValid = (id: string) => !validStreamIds || validStreamIds.has(id);
  const rawSlots = getPresetRawSlots(preset);

  if (mode === "keep") {
    const out: StackSlot[] = [];
    for (const sl of rawSlots) {
      if (isQueueSlot(sl)) {
        const qIds = (sl.queueStreamIds ?? []).filter(isValid);
        if (qIds.length === 0) continue;
        const safeIdx = Math.max(0, Math.min(qIds.length - 1, sl.activeQueueIndex ?? 0));
        out.push({
          slotId: makeQueueSlotId("slot"),
          streamId: qIds[safeIdx],
          queueStreamIds: qIds,
          queueLabel: sl.queueLabel,
          activeQueueIndex: safeIdx,
          shuffle: Boolean(sl.shuffle),
          volume: sl.volume ?? 100,
          muted: Boolean(sl.muted),
          loopMode: sl.loopMode === "count" ? "count" : "infinite",
          loopCount: Math.max(1, sl.loopCount ?? 10),
          playbackRate: sl.playbackRate ?? 1,
        });
      } else if (isValid(sl.streamId)) {
        out.push({
          slotId: makeQueueSlotId("slot"),
          streamId: sl.streamId,
          volume: sl.volume ?? 100,
          muted: Boolean(sl.muted),
          loopMode: sl.loopMode === "count" ? "count" : "infinite",
          loopCount: Math.max(1, sl.loopCount ?? 10),
          playbackRate: sl.playbackRate ?? 1,
        });
      }
    }
    return out;
  }

  // "skip" or "flatten" both return a single Queue Folder Card wrapping the selected stream IDs
  const collected: string[] = [];
  for (const sl of rawSlots) {
    if (isQueueSlot(sl)) {
      if (mode === "skip") continue;
      for (const sid of sl.queueStreamIds ?? []) {
        if (isValid(sid)) collected.push(sid);
      }
    } else if (isValid(sl.streamId)) {
      collected.push(sl.streamId);
    }
  }
  const uniqueIds = dedupeStreamIds(collected);
  if (uniqueIds.length === 0) return [];
  return [
    {
      slotId: makeQueueSlotId("slot"),
      streamId: uniqueIds[0],
      queueStreamIds: uniqueIds,
      queueLabel: preset.name,
      activeQueueIndex: 0,
      shuffle: false,
      volume: 100,
      muted: false,
      loopMode: "infinite",
      loopCount: 10,
      playbackRate: 1,
    },
  ];
}

export function buildQueueSlotFromStreams(
  streamIds: string[],
  options?: {
    label?: string;
    volume?: number;
    muted?: boolean;
    loopMode?: "infinite" | "count";
    loopCount?: number;
    playbackRate?: number;
    shuffle?: boolean;
    slotId?: string;
  },
): StackSlot | null {
  const cleanIds = dedupeStreamIds(streamIds);
  if (cleanIds.length === 0) return null;
  return {
    slotId: options?.slotId ?? makeQueueSlotId("slot"),
    streamId: cleanIds[0],
    queueStreamIds: cleanIds,
    queueLabel: options?.label,
    activeQueueIndex: 0,
    shuffle: Boolean(options?.shuffle),
    volume: options?.volume ?? 100,
    muted: Boolean(options?.muted),
    loopMode: options?.loopMode ?? "infinite",
    loopCount: Math.max(1, options?.loopCount ?? 10),
    playbackRate: options?.playbackRate ?? 1,
  };
}

export function mergeSlotIntoTargetSlot(
  slots: StackSlot[],
  sourceSlotId: string,
  targetSlotId: string,
): { nextSlots: StackSlot[]; targetSlot: StackSlot; addedCount: number } | null {
  if (sourceSlotId === targetSlotId) return null;
  const source = slots.find((s) => s.slotId === sourceSlotId);
  const target = slots.find((s) => s.slotId === targetSlotId);
  if (!source || !target) return null;

  const targetIds = getSlotQueueStreamIds(target);
  const sourceIds = getSlotQueueStreamIds(source);
  const existingSet = new Set(targetIds);
  const additions = sourceIds.filter((id) => !existingSet.has(id));
  const mergedIds = [...targetIds, ...additions];
  const activeIdx = clampQueueIndex(target);
  const mergedSlot: StackSlot = {
    ...target,
    streamId: mergedIds[activeIdx] ?? mergedIds[0],
    queueStreamIds: mergedIds,
    activeQueueIndex: activeIdx,
    queueLabel: target.queueLabel || (isQueueSlot(target) ? target.queueLabel : undefined),
    loopMode: isQueueSlot(target) ? target.loopMode : "infinite",
    shuffle: isQueueSlot(target) ? Boolean(target.shuffle) : false,
  };

  const nextSlots = slots
    .filter((s) => s.slotId !== sourceSlotId)
    .map((s) => (s.slotId === targetSlotId ? mergedSlot : s));

  return { nextSlots, targetSlot: mergedSlot, addedCount: additions.length };
}

export function appendStreamIdToTargetSlot(
  slots: StackSlot[],
  streamId: string,
  targetSlotId: string,
): { nextSlots: StackSlot[]; targetSlot: StackSlot; added: boolean } | null {
  const target = slots.find((s) => s.slotId === targetSlotId);
  if (!target) return null;
  const targetIds = getSlotQueueStreamIds(target);
  if (targetIds.includes(streamId)) {
    return { nextSlots: slots, targetSlot: target, added: false };
  }
  const mergedIds = [...targetIds, streamId];
  const activeIdx = clampQueueIndex(target);
  const mergedSlot: StackSlot = {
    ...target,
    streamId: mergedIds[activeIdx] ?? mergedIds[0],
    queueStreamIds: mergedIds,
    activeQueueIndex: activeIdx,
    loopMode: isQueueSlot(target) ? target.loopMode : "infinite",
    shuffle: isQueueSlot(target) ? Boolean(target.shuffle) : false,
  };
  return {
    nextSlots: slots.map((s) => (s.slotId === targetSlotId ? mergedSlot : s)),
    targetSlot: mergedSlot,
    added: true,
  };
}

export function unwrapQueueSlot(
  slots: StackSlot[],
  slotId: string,
): StackSlot[] {
  const idx = slots.findIndex((s) => s.slotId === slotId);
  if (idx < 0) return slots;
  const target = slots[idx];
  const ids = getSlotQueueStreamIds(target);
  if (ids.length === 0) return slots;
  const expanded: StackSlot[] = ids.map((sid) => ({
    slotId: makeQueueSlotId("slot"),
    streamId: sid,
    volume: target.volume,
    muted: target.muted,
    loopMode: "infinite",
    loopCount: target.loopCount,
    playbackRate: target.playbackRate ?? 1,
  }));
  const next = [...slots];
  next.splice(idx, 1, ...expanded);
  return next;
}

export interface DuplicatePlaylistMatch {
  preset: StreamPreset;
  reason: "name" | "tracks" | "both";
}

function normalizedTrackSignature(ids: string[]): string {
  return [...dedupeStreamIds(ids)].sort().join("|");
}

/**
 * Finds existing playlists matching by name (case-insensitive) or identical track set.
 */
export function findDuplicatePlaylists(
  queueName: string,
  queueStreamIds: string[],
  presets: StreamPreset[],
): DuplicatePlaylistMatch[] {
  const targetName = queueName.trim().toLowerCase();
  const targetSig = normalizedTrackSignature(queueStreamIds);
  const matches: DuplicatePlaylistMatch[] = [];

  for (const preset of presets) {
    const presetName = preset.name.trim().toLowerCase();
    const presetFlatIds: string[] = [];
    for (const sl of getPresetRawSlots(preset)) {
      if (isQueueSlot(sl)) presetFlatIds.push(...(sl.queueStreamIds ?? []));
      else if (sl.streamId) presetFlatIds.push(sl.streamId);
    }
    const presetSig = normalizedTrackSignature(presetFlatIds);
    const nameMatch = Boolean(targetName) && presetName === targetName;
    const tracksMatch = Boolean(targetSig) && presetSig === targetSig;
    if (nameMatch || tracksMatch) {
      matches.push({
        preset,
        reason: nameMatch && tracksMatch ? "both" : nameMatch ? "name" : "tracks",
      });
    }
  }
  return matches;
}
