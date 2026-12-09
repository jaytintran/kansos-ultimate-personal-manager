import { useCallback, useEffect, useState } from "react";
import type {
  AudioCardDetailOptions,
  AudioCoverAspect,
  AudioCoverSize,
  AudioGroupByField,
  AudioScrubberStyle,
  AudioSidebarSectionKey,
  AudioSortDirection,
  AudioSortField,
} from "../types/audio";
import { VIEW_PREFERENCE_SYNC_EVENT } from "../utils/viewPreferences";

export const AUDIO_PREFS_STORAGE_KEY = "kanso_audio_studio_prefs_v1";

const VALID_SCRUBBER_STYLES: ReadonlySet<AudioScrubberStyle> = new Set([
  "rail",
  "youtube",
  "bars",
  "mirrored",
  "ribbon",
  "blocks",
  "groove",
]);

export const DEFAULT_AUDIO_CARD_DETAILS: AudioCardDetailOptions = {
  artist: true,
  album: false,
  format: true,
  duration: true,
  playCount: false,
  tags: false,
  resumeBar: true,
};

export interface AudioStudioUiPreferences {
  viewMode: "grid" | "table";
  coverSize: AudioCoverSize;
  coverAspect: AudioCoverAspect;
  cardDetails: AudioCardDetailOptions;
  sortField: AudioSortField;
  sortDirection: AudioSortDirection;
  groupBy: AudioGroupByField;
  sidebarWidth: number;
  sidebarCollapsedDesktop: boolean;
  collapsedSections: Record<AudioSidebarSectionKey, boolean>;
  visualizerMode: "spectrum" | "waveform";
  scrubberStyle: AudioScrubberStyle;
}

const DEFAULT_AUDIO_UI_PREFS: AudioStudioUiPreferences = {
  viewMode: "grid",
  coverSize: "standard",
  coverAspect: "16:9",
  cardDetails: DEFAULT_AUDIO_CARD_DETAILS,
  sortField: "addedAt",
  sortDirection: "desc",
  groupBy: "none",
  sidebarWidth: 248,
  sidebarCollapsedDesktop: false,
  collapsedSections: {
    views: false,
    folders: false,
    playlists: false,
    presets: false,
    tags: true,
  },
  visualizerMode: "spectrum",
  scrubberStyle: "youtube",
};

function loadAudioPrefs(): AudioStudioUiPreferences {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_AUDIO_UI_PREFS;
    const parsed = JSON.parse(raw) as Partial<AudioStudioUiPreferences>;
    const scrubberStyle =
      parsed.scrubberStyle && VALID_SCRUBBER_STYLES.has(parsed.scrubberStyle)
        ? parsed.scrubberStyle
        : DEFAULT_AUDIO_UI_PREFS.scrubberStyle;
    const coverAspect: AudioCoverAspect =
      parsed.coverAspect === "square" || parsed.coverAspect === "16:9"
        ? parsed.coverAspect
        : DEFAULT_AUDIO_UI_PREFS.coverAspect;
    return {
      ...DEFAULT_AUDIO_UI_PREFS,
      ...parsed,
      coverAspect,
      scrubberStyle,
      cardDetails: {
        ...DEFAULT_AUDIO_CARD_DETAILS,
        ...(parsed.cardDetails ?? {}),
      },
      collapsedSections: {
        ...DEFAULT_AUDIO_UI_PREFS.collapsedSections,
        ...(parsed.collapsedSections ?? {}),
      },
    };
  } catch {
    return DEFAULT_AUDIO_UI_PREFS;
  }
}

export function useAudioPreferences() {
  const [prefs, setPrefs] = useState<AudioStudioUiPreferences>(loadAudioPrefs);

  useEffect(() => {
    try {
      localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs]);

  useEffect(() => {
    const onSynced = () => {
      setPrefs(loadAudioPrefs());
    };
    window.addEventListener(VIEW_PREFERENCE_SYNC_EVENT, onSynced);
    return () => {
      window.removeEventListener(VIEW_PREFERENCE_SYNC_EVENT, onSynced);
    };
  }, []);

  const updateUiPrefs = useCallback(
    (patch: Partial<AudioStudioUiPreferences>) => {
      setPrefs((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const updateCardDetails = useCallback(
    (patch: Partial<AudioCardDetailOptions>) => {
      setPrefs((prev) => ({
        ...prev,
        cardDetails: { ...prev.cardDetails, ...patch },
      }));
    },
    [],
  );

  const toggleSidebarSection = useCallback(
    (section: AudioSidebarSectionKey) => {
      setPrefs((prev) => ({
        ...prev,
        collapsedSections: {
          ...prev.collapsedSections,
          [section]: !prev.collapsedSections[section],
        },
      }));
    },
    [],
  );

  return {
    prefs,
    updateUiPrefs,
    updateCardDetails,
    toggleSidebarSection,
  };
}
