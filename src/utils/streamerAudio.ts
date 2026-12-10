import type { AudioDownloadTargetRef } from "../lib/audioSync";
import { findOrphanedMissingAudioIds } from "../lib/audioFileLoader";
import type { StreamItem } from "../types";
import type { AudioTrackRecord } from "../types/audio";

export function isAudioStreamItem(
  stream: Pick<StreamItem, "sourceType" | "audioTrackId" | "audioFileHash">,
): boolean {
  return (
    stream.sourceType === "audio" ||
    Boolean(stream.audioTrackId || stream.audioFileHash)
  );
}

export function findMatchedAudioTrack(
  stream: StreamItem,
  audioTracks: AudioTrackRecord[],
  trackById?: Map<string, AudioTrackRecord>,
): AudioTrackRecord | null {
  if (!isAudioStreamItem(stream)) return null;
  if (stream.audioTrackId) {
    const direct = trackById
      ? trackById.get(stream.audioTrackId)
      : audioTracks.find((t) => t.id === stream.audioTrackId);
    if (direct) return direct;
  }
  if (stream.audioFileHash) {
    const byHash = audioTracks.find((t) => t.fileHash === stream.audioFileHash);
    if (byHash) return byHash;
  }
  return null;
}

export async function getAvailableAudioTrackIds(
  tracks: AudioTrackRecord[],
): Promise<Set<string>> {
  const available = new Set<string>();
  if (tracks.length === 0) return available;
  const missing = await findOrphanedMissingAudioIds(tracks);
  for (const track of tracks) {
    if (!missing.has(track.id)) {
      available.add(track.id);
    }
  }
  return available;
}

export function buildAudioDownloadTargetForStream(
  stream: StreamItem,
  matchedTrack?: AudioTrackRecord | null,
): AudioDownloadTargetRef {
  const format = matchedTrack?.format || stream.audioFormat || "mp3";
  const title = matchedTrack?.title || stream.customLabel || stream.title;
  const fileName =
    matchedTrack?.fileName ||
    stream.audioFileName ||
    `${stream.title || "track"}.${format}`;
  return {
    id: matchedTrack?.id || stream.audioTrackId || stream.id,
    title,
    fileName,
    fileHash: matchedTrack?.fileHash || stream.audioFileHash,
    format,
    mimeType: matchedTrack?.mimeType,
    fileSize: matchedTrack?.fileSize,
    coverDataUrl: matchedTrack?.coverDataUrl,
  };
}
