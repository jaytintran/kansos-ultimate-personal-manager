import { useCallback, useEffect, useState } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";

export type AndroidImportStorageMode = "ask" | "always-link" | "always-copy";

export interface AndroidSafPickedFile {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
}

export interface AndroidLinkedFolder {
  uri: string;
  name: string;
  addedAt: number;
  lastScannedAt: number | null;
  lastFoundCount?: number;
}

export type AndroidMediaControlAction =
  | "play"
  | "pause"
  | "next"
  | "previous"
  | "stop"
  | "dismiss";

export type AndroidMediaSource = "streamer" | "audio";

interface KansoSafPluginInterface {
  pickDocuments(options?: {
    allowMultiple?: boolean;
    mediaType?: "ebook" | "audio";
  }): Promise<{
    cancelled: boolean;
    files: AndroidSafPickedFile[];
  }>;
  pickDirectory(): Promise<{
    cancelled: boolean;
    uri?: string;
    name?: string;
  }>;
  scanDirectory(options: {
    treeUri: string;
    mediaType?: "ebook" | "audio";
  }): Promise<{
    files: AndroidSafPickedFile[];
  }>;
  checkUris(options: { uris: string[] }): Promise<{
    statuses: Record<string, boolean>;
  }>;
  readDocument(options: {
    uri: string;
    offset?: number;
    length?: number;
  }): Promise<{
    base64: string;
    byteLength: number;
    totalSize: number;
  }>;
  beginStagedWrite(): Promise<{ stageId: string }>;
  appendStagedWrite(options: {
    stageId: string;
    base64: string;
  }): Promise<{ written: number }>;
  abortStagedWrite(options: { stageId: string }): Promise<void>;
  commitStagedWriteToTree(options: {
    stageId: string;
    treeUri: string;
    fileName: string;
    mimeType?: string;
  }): Promise<AndroidSafPickedFile>;
  prepareAudioFile(options: {
    uri: string;
    extension?: string;
    maxCacheBytes?: number;
  }): Promise<{
    filePath: string;
    size: number;
    cacheHit?: boolean;
  }>;
  releaseUri(options: { uri: string }): Promise<void>;
  setSystemChrome(options: { color: string; isDark: boolean }): Promise<void>;
  setBackgroundMediaState(options: {
    playing: boolean;
    source?: AndroidMediaSource;
    title?: string;
    subtitle?: string;
    keepServiceAlive?: boolean;
    showTrackControls?: boolean;
    usingNativeAudio?: boolean;
  }): Promise<void>;
  setSleepTimer(options: {
    durationSeconds: number;
    source: AndroidMediaSource;
    title?: string;
  }): Promise<void>;
  cancelSleepTimer(): Promise<void>;
  reportBackgroundPauseNotice(options: {
    reason: string;
    source: AndroidMediaSource;
    title?: string;
  }): Promise<void>;
  getPendingOvernightNotice(): Promise<{
    notice: AndroidOvernightPauseNotice | null;
  }>;
  clearPendingOvernightNotice(): Promise<void>;
  getBackgroundState(): Promise<{ backgrounded: boolean }>;
  nativeYoutubePlay(options: {
    slotId: string;
    videoId: string;
    title?: string;
    channel?: string;
    startSeconds?: number;
    volume?: number;
    muted?: boolean;
    playbackRate?: number;
    loopMode?: "infinite" | "count";
    loopCount?: number;
    resolvedUrl?: string;
    mimeType?: string;
    userAgent?: string;
    durationSeconds?: number;
  }): Promise<{
    ok: boolean;
    durationSeconds?: number;
    mimeType?: string;
    error?: string;
  }>;
  nativeYoutubePause(options: { slotId: string }): Promise<void>;
  nativeYoutubeSeek(options: { slotId: string; seconds: number }): Promise<void>;
  nativeYoutubeSetAudio(options: {
    slotId: string;
    volume?: number;
    muted?: boolean;
    playbackRate?: number;
    loopMode?: "infinite" | "count";
    loopCount?: number;
  }): Promise<void>;
  nativeYoutubeResetLoops(options: {
    slotId: string;
    restart?: boolean;
  }): Promise<void>;
  nativeYoutubeStop(options: { slotId: string }): Promise<void>;
  nativeYoutubePauseAll(): Promise<void>;
  nativeYoutubeStopAll(): Promise<void>;
  nativeYoutubeGetStates(): Promise<{
    states: Record<string, NativeYoutubeSlotState>;
  }>;
  addListener(
    eventName: "mediaControlAction",
    listenerFunc: (event: {
      action: AndroidMediaControlAction;
      source?: AndroidMediaSource;
    }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: "sleepTimerState",
    listenerFunc: (event: AndroidSleepTimerEvent) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: "overnightPauseNotice",
    listenerFunc: (event: AndroidOvernightPauseNotice) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: "nativeYoutubeEvent",
    listenerFunc: (event: NativeYoutubeEvent) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

export interface NativeYoutubeSlotState {
  slotId: string;
  videoId: string;
  playerState: number;
  currentTime: number;
  duration: number;
  completedLoops: number;
  loopDone: boolean;
  error?: string;
}

export interface NativeYoutubeEvent {
  type: "state" | "progress";
  slotId: string;
  playerState?: number;
  currentTime?: number;
  duration?: number;
  completedLoops?: number;
  loopDone?: boolean;
  error?: string;
}

export interface AndroidSleepTimerEvent {
  source: AndroidMediaSource;
  remainingSeconds: number;
  active: boolean;
  ended: boolean;
}

export interface AndroidOvernightPauseNotice {
  reason: string;
  source: AndroidMediaSource;
  title: string;
  timestamp: number;
}

export interface AndroidPowerPrefs {
  manualLowPower: boolean;
  mobileStreamerAudioOnly: boolean;
  autoLowPowerOnLock: boolean;
  throttleBackgroundUi: boolean;
  showOvernightNotice: boolean;
}

const KansoSaf = registerPlugin<KansoSafPluginInterface>("KansoSaf");

const ANDROID_IMPORT_MODE_KEY = "kanso_android_import_mode_v1";
const ANDROID_LINKED_FOLDERS_KEY = "kanso_android_linked_folders_v1";
const AUDIO_ANDROID_IMPORT_MODE_KEY = "kanso_audio_android_import_mode_v1";
const AUDIO_ANDROID_LINKED_FOLDERS_KEY = "kanso_audio_android_linked_folders_v1";

/**
 * Returns true ONLY inside the native Android Capacitor runtime.
 * Web desktop / PWA builds always return false so web behavior remains untouched.
 */
export function isAndroidCapacitor(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android"
    );
  } catch {
    return false;
  }
}

export function getAndroidImportMode(): AndroidImportStorageMode {
  if (typeof localStorage === "undefined") return "ask";
  try {
    const raw = localStorage.getItem(ANDROID_IMPORT_MODE_KEY);
    if (raw === "always-link" || raw === "always-copy" || raw === "ask") {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return "ask";
}

export function setAndroidImportMode(mode: AndroidImportStorageMode): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(ANDROID_IMPORT_MODE_KEY, mode);
    window.dispatchEvent(
      new CustomEvent("kanso:android-import-mode-changed", { detail: mode }),
    );
  } catch {
    // Ignore storage errors
  }
}

export function getAndroidLinkedFolders(): AndroidLinkedFolder[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(ANDROID_LINKED_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (f): f is AndroidLinkedFolder =>
        Boolean(f) && typeof f.uri === "string" && typeof f.name === "string",
    );
  } catch {
    return [];
  }
}

export function saveAndroidLinkedFolders(
  folders: AndroidLinkedFolder[],
): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(ANDROID_LINKED_FOLDERS_KEY, JSON.stringify(folders));
  } catch {
    // Ignore storage errors
  }
}

export function addOrUpdateAndroidLinkedFolder(
  folder: AndroidLinkedFolder,
): AndroidLinkedFolder[] {
  const existing = getAndroidLinkedFolders();
  const idx = existing.findIndex((f) => f.uri === folder.uri);
  const next =
    idx >= 0
      ? existing.map((f, i) => (i === idx ? { ...f, ...folder } : f))
      : [folder, ...existing];
  saveAndroidLinkedFolders(next);
  return next;
}

export function removeAndroidLinkedFolder(uri: string): AndroidLinkedFolder[] {
  const next = getAndroidLinkedFolders().filter((f) => f.uri !== uri);
  saveAndroidLinkedFolders(next);
  void releaseAndroidUri(uri);
  return next;
}

export async function pickAndroidBookDocuments(
  allowMultiple = true,
): Promise<{ cancelled: boolean; files: AndroidSafPickedFile[] }> {
  if (!isAndroidCapacitor()) {
    return { cancelled: true, files: [] };
  }
  return KansoSaf.pickDocuments({ allowMultiple, mediaType: "ebook" });
}

export async function pickAndroidBookFolder(): Promise<{
  cancelled: boolean;
  uri?: string;
  name?: string;
}> {
  if (!isAndroidCapacitor()) {
    return { cancelled: true };
  }
  return KansoSaf.pickDirectory();
}

export async function scanAndroidBookFolder(
  treeUri: string,
): Promise<AndroidSafPickedFile[]> {
  if (!isAndroidCapacitor()) return [];
  const res = await KansoSaf.scanDirectory({ treeUri, mediaType: "ebook" });
  return Array.isArray(res?.files) ? res.files : [];
}

export function getAudioAndroidImportMode(): AndroidImportStorageMode {
  if (typeof localStorage === "undefined") return "ask";
  try {
    const raw = localStorage.getItem(AUDIO_ANDROID_IMPORT_MODE_KEY);
    if (raw === "always-link" || raw === "always-copy" || raw === "ask") {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return "ask";
}

export function setAudioAndroidImportMode(
  mode: AndroidImportStorageMode,
): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(AUDIO_ANDROID_IMPORT_MODE_KEY, mode);
    window.dispatchEvent(
      new CustomEvent("kanso:audio-android-import-mode-changed", {
        detail: mode,
      }),
    );
  } catch {
    // Ignore storage errors
  }
}

export function getAudioAndroidLinkedFolders(): AndroidLinkedFolder[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(AUDIO_ANDROID_LINKED_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (f): f is AndroidLinkedFolder =>
        Boolean(f) && typeof f.uri === "string" && typeof f.name === "string",
    );
  } catch {
    return [];
  }
}

export function saveAudioAndroidLinkedFolders(
  folders: AndroidLinkedFolder[],
): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      AUDIO_ANDROID_LINKED_FOLDERS_KEY,
      JSON.stringify(folders),
    );
  } catch {
    // Ignore storage errors
  }
}

export function addOrUpdateAudioAndroidLinkedFolder(
  folder: AndroidLinkedFolder,
): AndroidLinkedFolder[] {
  const existing = getAudioAndroidLinkedFolders();
  const idx = existing.findIndex((f) => f.uri === folder.uri);
  const next =
    idx >= 0
      ? existing.map((f, i) => (i === idx ? { ...f, ...folder } : f))
      : [folder, ...existing];
  saveAudioAndroidLinkedFolders(next);
  return next;
}

export function removeAudioAndroidLinkedFolder(
  uri: string,
): AndroidLinkedFolder[] {
  const next = getAudioAndroidLinkedFolders().filter((f) => f.uri !== uri);
  saveAudioAndroidLinkedFolders(next);
  void releaseAndroidUri(uri);
  return next;
}

export async function pickAndroidAudioDocuments(
  allowMultiple = true,
): Promise<{ cancelled: boolean; files: AndroidSafPickedFile[] }> {
  if (!isAndroidCapacitor()) {
    return { cancelled: true, files: [] };
  }
  return KansoSaf.pickDocuments({ allowMultiple, mediaType: "audio" });
}

export async function pickAndroidAudioFolder(): Promise<{
  cancelled: boolean;
  uri?: string;
  name?: string;
}> {
  if (!isAndroidCapacitor()) {
    return { cancelled: true };
  }
  return KansoSaf.pickDirectory();
}

export async function scanAndroidAudioFolder(
  treeUri: string,
): Promise<AndroidSafPickedFile[]> {
  if (!isAndroidCapacitor()) return [];
  const res = await KansoSaf.scanDirectory({ treeUri, mediaType: "audio" });
  return Array.isArray(res?.files) ? res.files : [];
}

export async function checkAndroidAudioUris(
  uris: string[],
): Promise<Record<string, boolean>> {
  return checkAndroidBookUris(uris);
}

export async function checkAndroidBookUris(
  uris: string[],
): Promise<Record<string, boolean>> {
  if (!isAndroidCapacitor() || uris.length === 0) return {};
  try {
    const res = await KansoSaf.checkUris({ uris });
    return res?.statuses ?? {};
  } catch {
    return {};
  }
}

export async function releaseAndroidUri(uri: string): Promise<void> {
  if (!isAndroidCapacitor() || !uri) return;
  try {
    await KansoSaf.releaseUri({ uri });
  } catch {
    // Ignore errors when releasing permissions
  }
}

export async function applyAndroidSystemChrome(
  color: string,
  isDark: boolean,
): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.setSystemChrome({ color, isDark });
  } catch {
    // Ignore when running on older native builds without setSystemChrome
  }
}

export async function syncAndroidBackgroundAudio(state: {
  playing: boolean;
  source?: AndroidMediaSource;
  title?: string;
  subtitle?: string;
  keepServiceAlive?: boolean;
  showTrackControls?: boolean;
  usingNativeAudio?: boolean;
}): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.setBackgroundMediaState({
      playing: state.playing,
      source: state.source,
      title: state.title,
      subtitle: state.subtitle,
      keepServiceAlive: state.keepServiceAlive,
      showTrackControls: state.showTrackControls,
      usingNativeAudio: state.usingNativeAudio,
    });
  } catch {
    // Ignore when running on older native builds without foreground media service support
  }
}

export function subscribeAndroidMediaControls(
  handler: (
    action: AndroidMediaControlAction,
    source?: AndroidMediaSource,
  ) => void,
): () => void {
  if (!isAndroidCapacitor()) {
    return () => {};
  }
  let cancelled = false;
  let removeHandle: (() => Promise<void>) | null = null;

  void KansoSaf.addListener("mediaControlAction", (event) => {
    const act = event?.action;
    if (
      act === "play" ||
      act === "pause" ||
      act === "next" ||
      act === "previous" ||
      act === "stop" ||
      act === "dismiss"
    ) {
      handler(act, event?.source);
    }
  })
    .then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        removeHandle = handle.remove;
      }
    })
    .catch(() => {
      // Ignore listener registration errors on unsupported runtimes
    });

  return () => {
    cancelled = true;
    if (removeHandle) {
      void removeHandle();
      removeHandle = null;
    }
  };
}

function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Streams a persisted Android SAF content:// URI directly into memory as an ArrayBuffer
 * without creating a copy inside IndexedDB. Uses 8 MB chunks for large files to prevent
 * bridge allocation spikes.
 */
export async function readAndroidUriAsArrayBuffer(
  uri: string,
  knownSize = 0,
): Promise<ArrayBuffer> {
  if (!isAndroidCapacitor()) {
    throw new Error("Android SAF storage is only available in the Android app.");
  }

  const CHUNK_THRESHOLD = 12 * 1024 * 1024;
  const CHUNK_SIZE = 6 * 1024 * 1024;

  if (knownSize > 0 && knownSize <= CHUNK_THRESHOLD) {
    const res = await KansoSaf.readDocument({ uri });
    return decodeBase64ToUint8Array(res.base64).buffer as ArrayBuffer;
  }

  // Probe/read first chunk
  const first = await KansoSaf.readDocument({
    uri,
    offset: 0,
    length: CHUNK_SIZE,
  });
  const firstBytes = decodeBase64ToUint8Array(first.base64);
  const totalSize = Math.max(first.totalSize || 0, firstBytes.byteLength);

  if (firstBytes.byteLength < CHUNK_SIZE || firstBytes.byteLength >= totalSize) {
    return firstBytes.buffer as ArrayBuffer;
  }

  const chunks: Uint8Array[] = [firstBytes];
  let offset = firstBytes.byteLength;
  while (offset < totalSize) {
    const next = await KansoSaf.readDocument({
      uri,
      offset,
      length: CHUNK_SIZE,
    });
    const part = decodeBase64ToUint8Array(next.base64);
    if (part.byteLength === 0) break;
    chunks.push(part);
    offset += part.byteLength;
    if (part.byteLength < CHUNK_SIZE) break;
  }

  const finalSize = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const combined = new Uint8Array(finalSize);
  let cursor = 0;
  for (const chunk of chunks) {
    combined.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return combined.buffer as ArrayBuffer;
}

/**
 * Streams a linked Android SAF audio URI into the native Android LRU cache and returns
 * a same-origin Capacitor WebView URL (`https://localhost/_capacitor_file_/...`) that
 * supports native Chromium decoding & byte-range seeking with zero Base64 bridge overhead.
 */
export async function prepareAndroidAudioSrc(
  uri: string,
  extension?: string,
  maxCacheBytes = 256 * 1024 * 1024,
): Promise<{ src: string; filePath: string; size: number }> {
  if (!isAndroidCapacitor()) {
    throw new Error("Android SAF storage is only available in the Android app.");
  }
  const res = await KansoSaf.prepareAudioFile({
    uri,
    extension,
    maxCacheBytes,
  });
  if (!res?.filePath) {
    throw new Error("Native audio cache did not return a playable path.");
  }
  return {
    src: Capacitor.convertFileSrc(res.filePath),
    filePath: res.filePath,
    size: res.size || 0,
  };
}

/**
 * Reads only the leading header slice of a SAF URI for instant ID3/MP4/FLAC/OGG tag parsing.
 */
export async function readAndroidUriHeaderSlice(
  uri: string,
  maxBytes = 393216,
): Promise<{ buffer: ArrayBuffer; totalSize: number }> {
  if (!isAndroidCapacitor()) {
    throw new Error("Android SAF storage is only available in the Android app.");
  }
  const res = await KansoSaf.readDocument({
    uri,
    offset: 0,
    length: maxBytes,
  });
  const bytes = decodeBase64ToUint8Array(res.base64);
  return {
    buffer: bytes.buffer as ArrayBuffer,
    totalSize: Math.max(res.totalSize || 0, bytes.byteLength),
  };
}

function encodeUint8ArrayToBase64(bytes: Uint8Array): string {
  const SLICE = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += SLICE) {
    const chunk = bytes.subarray(i, Math.min(i + SLICE, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Writes an ArrayBuffer into a user-picked Android SAF folder (`treeUri`) using
 * 4 MB staged chunks so large PDF/EPUB files never overflow the Capacitor JS-Java bridge.
 */
export async function writeBufferToAndroidTree(
  treeUri: string,
  fileName: string,
  mimeType: string,
  buffer: ArrayBuffer,
): Promise<AndroidSafPickedFile> {
  if (!isAndroidCapacitor()) {
    throw new Error("Android SAF storage is only available in the Android app.");
  }
  const { stageId } = await KansoSaf.beginStagedWrite();
  const view = new Uint8Array(buffer);
  const CHUNK_SIZE = 4 * 1024 * 1024;
  try {
    for (let offset = 0; offset < view.byteLength; offset += CHUNK_SIZE) {
      const slice = view.subarray(offset, Math.min(offset + CHUNK_SIZE, view.byteLength));
      await KansoSaf.appendStagedWrite({
        stageId,
        base64: encodeUint8ArrayToBase64(slice),
      });
    }
    return await KansoSaf.commitStagedWriteToTree({
      stageId,
      treeUri,
      fileName,
      mimeType,
    });
  } catch (err) {
    await KansoSaf.abortStagedWrite({ stageId }).catch(() => {});
    throw err;
  }
}

const ANDROID_POWER_PREFS_KEY = "kanso_android_power_prefs_v1";
const ANDROID_POWER_PREFS_EVENT = "kanso:android-power-prefs-changed";

const DEFAULT_ANDROID_POWER_PREFS: AndroidPowerPrefs = {
  manualLowPower: false,
  mobileStreamerAudioOnly: true,
  autoLowPowerOnLock: true,
  throttleBackgroundUi: true,
  showOvernightNotice: false,
};

export function getAndroidPowerPrefs(): AndroidPowerPrefs {
  if (typeof localStorage === "undefined") {
    return { ...DEFAULT_ANDROID_POWER_PREFS };
  }
  try {
    const raw = localStorage.getItem(ANDROID_POWER_PREFS_KEY);
    if (!raw) return { ...DEFAULT_ANDROID_POWER_PREFS };
    const parsed = JSON.parse(raw) as Partial<AndroidPowerPrefs> | null;
    if (!parsed || typeof parsed !== "object") {
      return { ...DEFAULT_ANDROID_POWER_PREFS };
    }
    return {
      manualLowPower: Boolean(parsed.manualLowPower),
      mobileStreamerAudioOnly:
        typeof parsed.mobileStreamerAudioOnly === "boolean"
          ? parsed.mobileStreamerAudioOnly
          : DEFAULT_ANDROID_POWER_PREFS.mobileStreamerAudioOnly,
      autoLowPowerOnLock:
        typeof parsed.autoLowPowerOnLock === "boolean"
          ? parsed.autoLowPowerOnLock
          : DEFAULT_ANDROID_POWER_PREFS.autoLowPowerOnLock,
      throttleBackgroundUi:
        typeof parsed.throttleBackgroundUi === "boolean"
          ? parsed.throttleBackgroundUi
          : DEFAULT_ANDROID_POWER_PREFS.throttleBackgroundUi,
      showOvernightNotice:
        typeof parsed.showOvernightNotice === "boolean"
          ? parsed.showOvernightNotice
          : DEFAULT_ANDROID_POWER_PREFS.showOvernightNotice,
    };
  } catch {
    return { ...DEFAULT_ANDROID_POWER_PREFS };
  }
}

export function saveAndroidPowerPrefs(
  patch: Partial<AndroidPowerPrefs>,
): AndroidPowerPrefs {
  const next: AndroidPowerPrefs = {
    ...getAndroidPowerPrefs(),
    ...patch,
  };
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(ANDROID_POWER_PREFS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<AndroidPowerPrefs>(ANDROID_POWER_PREFS_EVENT, {
        detail: next,
      }),
    );
  }
  return next;
}

export function useAndroidPowerPrefs(): [
  AndroidPowerPrefs,
  (patch: Partial<AndroidPowerPrefs>) => AndroidPowerPrefs,
] {
  const [prefs, setPrefs] = useState<AndroidPowerPrefs>(() =>
    getAndroidPowerPrefs(),
  );

  useEffect(() => {
    const handleEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<AndroidPowerPrefs>).detail;
      if (detail && typeof detail === "object") {
        setPrefs(detail);
      } else {
        setPrefs(getAndroidPowerPrefs());
      }
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === ANDROID_POWER_PREFS_KEY) {
        setPrefs(getAndroidPowerPrefs());
      }
    };
    window.addEventListener(ANDROID_POWER_PREFS_EVENT, handleEvent);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(ANDROID_POWER_PREFS_EVENT, handleEvent);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const updatePrefs = useCallback((patch: Partial<AndroidPowerPrefs>) => {
    const next = saveAndroidPowerPrefs(patch);
    setPrefs(next);
    return next;
  }, []);

  return [prefs, updatePrefs];
}

export function useAndroidBackgroundState(): boolean {
  const isAndroid = isAndroidCapacitor();
  const [isBackgrounded, setIsBackgrounded] = useState(false);

  useEffect(() => {
    if (!isAndroid) return;
    let active = true;

    void KansoSaf.getBackgroundState()
      .then((res) => {
        if (active && typeof res?.backgrounded === "boolean") {
          setIsBackgrounded(res.backgrounded);
        }
      })
      .catch(() => {
        // Ignore on unsupported native builds
      });

    const handleBackground = () => setIsBackgrounded(true);
    const handleForeground = () => setIsBackgrounded(false);

    window.addEventListener("kanso:android-background", handleBackground);
    window.addEventListener("kanso:android-foreground", handleForeground);

    return () => {
      active = false;
      window.removeEventListener("kanso:android-background", handleBackground);
      window.removeEventListener("kanso:android-foreground", handleForeground);
    };
  }, [isAndroid]);

  return isBackgrounded;
}

export async function setNativeSleepTimer(options: {
  durationSeconds: number;
  source: AndroidMediaSource;
  title?: string;
}): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.setSleepTimer(options);
  } catch {
    // Ignore on unsupported native builds
  }
}

export async function cancelNativeSleepTimer(): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.cancelSleepTimer();
  } catch {
    // Ignore on unsupported native builds
  }
}

export function subscribeNativeSleepTimer(
  handler: (event: AndroidSleepTimerEvent) => void,
): () => void {
  if (!isAndroidCapacitor()) {
    return () => {};
  }
  let cancelled = false;
  let removeHandle: (() => Promise<void>) | null = null;

  void KansoSaf.addListener("sleepTimerState", (event) => {
    if (!event) return;
    handler({
      source: event.source === "audio" ? "audio" : "streamer",
      remainingSeconds: Math.max(0, Number(event.remainingSeconds) || 0),
      active: Boolean(event.active),
      ended: Boolean(event.ended),
    });
  })
    .then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        removeHandle = handle.remove;
      }
    })
    .catch(() => {
      // Ignore on unsupported native builds
    });

  return () => {
    cancelled = true;
    if (removeHandle) {
      void removeHandle();
      removeHandle = null;
    }
  };
}

export async function reportAndroidBackgroundPauseNotice(options: {
  reason: string;
  source: AndroidMediaSource;
  title?: string;
}): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.reportBackgroundPauseNotice(options);
  } catch {
    // Ignore on unsupported native builds
  }
}

export async function getPendingAndroidOvernightNotice(): Promise<AndroidOvernightPauseNotice | null> {
  if (!isAndroidCapacitor()) return null;
  try {
    const res = await KansoSaf.getPendingOvernightNotice();
    if (!res?.notice) return null;
    return {
      reason: String(res.notice.reason || "recovery_halted"),
      source: res.notice.source === "audio" ? "audio" : "streamer",
      title: String(res.notice.title || "Kanso Media"),
      timestamp: Number(res.notice.timestamp) || Date.now(),
    };
  } catch {
    return null;
  }
}

export async function clearPendingAndroidOvernightNotice(): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.clearPendingOvernightNotice();
  } catch {
    // Ignore on unsupported native builds
  }
}

export function subscribeAndroidOvernightNotice(
  handler: (notice: AndroidOvernightPauseNotice) => void,
): () => void {
  if (!isAndroidCapacitor()) {
    return () => {};
  }
  let cancelled = false;
  let removeHandle: (() => Promise<void>) | null = null;

  void KansoSaf.addListener("overnightPauseNotice", (event) => {
    if (!event) return;
    handler({
      reason: String(event.reason || "recovery_halted"),
      source: event.source === "audio" ? "audio" : "streamer",
      title: String(event.title || "Kanso Media"),
      timestamp: Number(event.timestamp) || Date.now(),
    });
  })
    .then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        removeHandle = handle.remove;
      }
    })
    .catch(() => {
      // Ignore on unsupported native builds
    });

  return () => {
    cancelled = true;
    if (removeHandle) {
      void removeHandle();
      removeHandle = null;
    }
  };
}

export async function resolveYouTubeAudioViaServer(videoId: string): Promise<{
  audioUrl: string;
  mimeType: string;
  userAgent?: string;
  durationSeconds?: number;
} | null> {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
  const configuredBase = (
    (import.meta as unknown as { env?: Record<string, string | undefined> })
      ?.env?.VITE_API_BASE_URL || ""
  )
    .trim()
    .replace(/\/+$/, "");

  const isLocalCapacitorShell =
    typeof window !== "undefined" &&
    window.location?.hostname === "localhost" &&
    isAndroidCapacitor();

  if (isLocalCapacitorShell && !configuredBase) {
    return null;
  }

  const endpoint = configuredBase
    ? `${configuredBase}/api/youtube-audio`
    : "/api/youtube-audio";

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoId }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      audioUrl?: string;
      mimeType?: string;
      userAgent?: string;
      durationSeconds?: number;
    };
    if (!data?.ok || !data.audioUrl) return null;
    return {
      audioUrl: data.audioUrl,
      mimeType: data.mimeType || "audio/mp4",
      userAgent: data.userAgent,
      durationSeconds: data.durationSeconds,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function playNativeYoutubeSlot(options: {
  slotId: string;
  videoId: string;
  title?: string;
  channel?: string;
  startSeconds?: number;
  volume?: number;
  muted?: boolean;
  playbackRate?: number;
  loopMode?: "infinite" | "count";
  loopCount?: number;
}): Promise<{ ok: boolean; durationSeconds?: number; error?: string }> {
  if (!isAndroidCapacitor()) {
    return { ok: false, error: "Not running on Android" };
  }
  try {
    const nativeRes = await KansoSaf.nativeYoutubePlay(options);
    if (nativeRes?.ok) {
      return nativeRes;
    }
    const serverFallback = await resolveYouTubeAudioViaServer(options.videoId);
    if (serverFallback?.audioUrl) {
      const retryRes = await KansoSaf.nativeYoutubePlay({
        ...options,
        resolvedUrl: serverFallback.audioUrl,
        mimeType: serverFallback.mimeType,
        userAgent: serverFallback.userAgent,
        durationSeconds: serverFallback.durationSeconds,
      });
      if (retryRes?.ok) return retryRes;
      return retryRes || { ok: false, error: "Native playback failed" };
    }
    return nativeRes || { ok: false, error: "Native extraction failed" };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Native YouTube bridge error",
    };
  }
}

export async function pauseNativeYoutubeSlot(slotId: string): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.nativeYoutubePause({ slotId });
  } catch {
    // Ignore on unsupported runtimes
  }
}

export async function seekNativeYoutubeSlot(
  slotId: string,
  seconds: number,
): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.nativeYoutubeSeek({ slotId, seconds });
  } catch {
    // Ignore
  }
}

export async function setNativeYoutubeSlotAudio(options: {
  slotId: string;
  volume?: number;
  muted?: boolean;
  playbackRate?: number;
  loopMode?: "infinite" | "count";
  loopCount?: number;
}): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.nativeYoutubeSetAudio(options);
  } catch {
    // Ignore
  }
}

export async function resetNativeYoutubeSlotLoops(
  slotId: string,
  restart = false,
): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.nativeYoutubeResetLoops({ slotId, restart });
  } catch {
    // Ignore
  }
}

export async function stopNativeYoutubeSlot(slotId: string): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.nativeYoutubeStop({ slotId });
  } catch {
    // Ignore
  }
}

export async function pauseAllNativeYoutubeSlots(): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.nativeYoutubePauseAll();
  } catch {
    // Ignore
  }
}

export async function stopAllNativeYoutubeSlots(): Promise<void> {
  if (!isAndroidCapacitor()) return;
  try {
    await KansoSaf.nativeYoutubeStopAll();
  } catch {
    // Ignore
  }
}

export async function getNativeYoutubeStates(): Promise<
  Record<string, NativeYoutubeSlotState>
> {
  if (!isAndroidCapacitor()) return {};
  try {
    const res = await KansoSaf.nativeYoutubeGetStates();
    return res?.states ?? {};
  } catch {
    return {};
  }
}

export function subscribeNativeYoutubeEvents(
  handler: (event: NativeYoutubeEvent) => void,
): () => void {
  if (!isAndroidCapacitor()) {
    return () => {};
  }
  let cancelled = false;
  let removeHandle: (() => Promise<void>) | null = null;

  void KansoSaf.addListener("nativeYoutubeEvent", (event) => {
    if (event && event.slotId) {
      handler(event);
    }
  })
    .then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        removeHandle = handle.remove;
      }
    })
    .catch(() => {
      // Ignore on unsupported builds
    });

  return () => {
    cancelled = true;
    if (removeHandle) {
      void removeHandle();
      removeHandle = null;
    }
  };
}



