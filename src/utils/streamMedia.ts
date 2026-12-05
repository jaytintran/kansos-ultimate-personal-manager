import type { StreamItem } from '../types';
import { fetchYouTubeMetadata, parseYouTubeUrl } from './youtube';

export type StreamPlatform = 'youtube' | 'odysee';

export interface ParsedStreamInfo {
  platform: StreamPlatform;
  videoId: string;
  normalizedUrl: string;
  thumbnailUrl: string;
  embedUrl?: string;
  lbryUri?: string;
  watchPath?: string;
}

export interface FetchedStreamMetadata {
  platform: StreamPlatform;
  videoId: string;
  normalizedUrl: string;
  title: string;
  channel: string;
  thumbnailUrl: string;
  embedUrl?: string;
  streamMediaUrl?: string;
  duration?: number;
  fetchedOnline: boolean;
}

export interface ResolvedOdyseeStream {
  platform: 'odysee';
  videoId: string;
  normalizedUrl: string;
  embedUrl: string;
  streamMediaUrl: string | null;
  title: string;
  channel: string;
  thumbnailUrl: string;
  duration: number;
  fetchedOnline: boolean;
}

function normalizeClaimSegmentForWeb(segment: string): string {
  const decoded = (() => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  })();
  const hashIdx = decoded.lastIndexOf('#');
  if (hashIdx > 0 && hashIdx < decoded.length - 1) {
    return `${decoded.slice(0, hashIdx)}:${decoded.slice(hashIdx + 1)}`;
  }
  return decoded;
}

function normalizeClaimSegmentForLbry(segment: string): string {
  const decoded = (() => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  })();
  const colonIdx = decoded.lastIndexOf(':');
  if (colonIdx > 0 && colonIdx < decoded.length - 1) {
    return `${decoded.slice(0, colonIdx)}#${decoded.slice(colonIdx + 1)}`;
  }
  return decoded;
}

function stripClaimQualifier(segment: string): string {
  const decoded = (() => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  })();
  const colonIdx = decoded.lastIndexOf(':');
  const hashIdx = decoded.lastIndexOf('#');
  const splitIdx = Math.max(colonIdx, hashIdx);
  if (splitIdx > 0) {
    return decoded.slice(0, splitIdx);
  }
  return decoded;
}

function deriveFallbackOdyseeTitleAndChannel(rawPathSegments: string[]): {
  title: string;
  channel: string;
} {
  const chanSeg = rawPathSegments.length >= 2 ? rawPathSegments[0] : '';
  const streamSeg = rawPathSegments[rawPathSegments.length - 1] || '';

  const cleanChannel = chanSeg.startsWith('@')
    ? stripClaimQualifier(chanSeg).slice(1)
    : '';

  const cleanTitle = stripClaimQualifier(streamSeg)
    .replace(/[-_]+/g, ' ')
    .trim();

  return {
    title: cleanTitle || 'Odysee Stream',
    channel: cleanChannel,
  };
}

/**
 * Parses standard odysee.com links, /$/embed/... links, and lbry:// URIs.
 */
export function parseOdyseeUrl(input: string): (ParsedStreamInfo & {
  platform: 'odysee';
  embedUrl: string;
  lbryUri: string;
  watchPath: string;
  fallbackTitle: string;
  fallbackChannel: string;
}) | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let pathSegments: string[] = [];

  if (trimmed.toLowerCase().startsWith('lbry://')) {
    const rest = trimmed
      .slice('lbry://'.length)
      .split('?')[0]
      .replace(/^\/+|\/+$/g, '');
    if (!rest) return null;
    pathSegments = rest.split('/').filter(Boolean);
  } else {
    const candidate = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : trimmed.startsWith('odysee.com/') || trimmed.startsWith('www.odysee.com/')
        ? `https://${trimmed}`
        : '';
    if (!candidate) return null;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(candidate);
    } catch {
      return null;
    }

    const host = parsedUrl.hostname.replace(/^www\./i, '').toLowerCase();
    if (host !== 'odysee.com') return null;

    const cleanPath = parsedUrl.pathname.replace(/^\/+|\/+$/g, '');
    if (!cleanPath) return null;

    const rawSegs = cleanPath.split('/').filter(Boolean);
    if (rawSegs[0] === '$') {
      if (rawSegs[1] === 'embed' && rawSegs.length >= 3) {
        pathSegments = rawSegs.slice(2);
      } else {
        return null;
      }
    } else {
      pathSegments = rawSegs;
    }
  }

  if (pathSegments.length === 0) return null;
  if (pathSegments.length === 1 && pathSegments[0].startsWith('@')) {
    return null;
  }

  const trimmedSegs = pathSegments.slice(0, 2);
  const webSegments = trimmedSegs.map((seg) => encodeURI(normalizeClaimSegmentForWeb(seg)));
  const lbrySegments = trimmedSegs.map((seg) => normalizeClaimSegmentForLbry(seg));

  const watchPath = webSegments.join('/');
  const lbryUri = `lbry://${lbrySegments.join('/')}`;
  const normalizedUrl = `https://odysee.com/${watchPath}`;
  const embedUrl = `https://odysee.com/$/embed/${watchPath}`;
  const videoId = `odysee:${trimmedSegs.map(normalizeClaimSegmentForWeb).join('/').toLowerCase()}`;
  const fallback = deriveFallbackOdyseeTitleAndChannel(trimmedSegs);

  return {
    platform: 'odysee',
    videoId,
    normalizedUrl,
    thumbnailUrl: '',
    embedUrl,
    lbryUri,
    watchPath,
    fallbackTitle: fallback.title,
    fallbackChannel: fallback.channel,
  };
}

export function parseStreamUrl(input: string): ParsedStreamInfo | null {
  const yt = parseYouTubeUrl(input);
  if (yt) {
    return {
      platform: 'youtube',
      videoId: yt.videoId,
      normalizedUrl: yt.normalizedUrl,
      thumbnailUrl: yt.thumbnailUrl,
    };
  }
  const ody = parseOdyseeUrl(input);
  if (ody) {
    return {
      platform: 'odysee',
      videoId: ody.videoId,
      normalizedUrl: ody.normalizedUrl,
      thumbnailUrl: ody.thumbnailUrl,
      embedUrl: ody.embedUrl,
      lbryUri: ody.lbryUri,
      watchPath: ody.watchPath,
    };
  }
  return null;
}

export function getStreamPlatform(
  stream: Pick<StreamItem, 'sourcePlatform' | 'url' | 'videoId'>,
): StreamPlatform {
  if (stream.sourcePlatform === 'odysee' || stream.sourcePlatform === 'youtube') {
    return stream.sourcePlatform;
  }
  if (stream.videoId?.startsWith('odysee:') || parseOdyseeUrl(stream.url)) {
    return 'odysee';
  }
  return 'youtube';
}

export function getStreamWatchUrl(
  stream: Pick<StreamItem, 'sourcePlatform' | 'url' | 'videoId'>,
): string {
  const platform = getStreamPlatform(stream);
  if (platform === 'odysee') {
    return parseOdyseeUrl(stream.url)?.normalizedUrl || stream.url;
  }
  return `https://www.youtube.com/watch?v=${stream.videoId}`;
}

export function getOdyseeEmbedUrl(
  stream: Pick<StreamItem, 'url' | 'embedUrl'>,
): string {
  if (stream.embedUrl && /^https:\/\/odysee\.com\/\$\/embed\//i.test(stream.embedUrl)) {
    return stream.embedUrl;
  }
  const parsed = parseOdyseeUrl(stream.url);
  if (parsed) {
    return parsed.embedUrl;
  }
  return stream.url;
}

const ODYSEE_RESOLVE_CACHE_TTL_MS = 4 * 60 * 1000;
const odyseeResolveCache = new Map<
  string,
  { expiresAt: number; data: ResolvedOdyseeStream }
>();
const odyseeInflightRequests = new Map<string, Promise<ResolvedOdyseeStream | null>>();

export async function resolveOdyseeStream(
  rawUrl: string,
  options?: { forceRefresh?: boolean },
): Promise<ResolvedOdyseeStream | null> {
  const parsed = parseOdyseeUrl(rawUrl);
  if (!parsed) return null;

  const cacheKey = parsed.videoId;
  if (!options?.forceRefresh) {
    const cached = odyseeResolveCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    const inflight = odyseeInflightRequests.get(cacheKey);
    if (inflight) {
      return inflight;
    }
  }

  const requestPromise = (async (): Promise<ResolvedOdyseeStream | null> => {
    try {
      const response = await fetch(
        `/api/odysee/resolve?url=${encodeURIComponent(parsed.normalizedUrl)}`,
        { signal: AbortSignal.timeout(9000) },
      );
      if (response.ok) {
        const json = (await response.json()) as Partial<ResolvedOdyseeStream>;
        const resolved: ResolvedOdyseeStream = {
          platform: 'odysee',
          videoId: json.videoId || parsed.videoId,
          normalizedUrl: json.normalizedUrl || parsed.normalizedUrl,
          embedUrl: json.embedUrl || parsed.embedUrl,
          streamMediaUrl:
            typeof json.streamMediaUrl === 'string' && /^https:\/\//i.test(json.streamMediaUrl)
              ? json.streamMediaUrl
              : null,
          title:
            typeof json.title === 'string' && json.title.trim()
              ? json.title.trim()
              : parsed.fallbackTitle,
          channel:
            typeof json.channel === 'string' && json.channel.trim()
              ? json.channel.trim()
              : parsed.fallbackChannel,
          thumbnailUrl: typeof json.thumbnailUrl === 'string' ? json.thumbnailUrl : '',
          duration: typeof json.duration === 'number' ? json.duration : 0,
          fetchedOnline: Boolean(json.fetchedOnline),
        };
        odyseeResolveCache.set(cacheKey, {
          expiresAt: Date.now() + ODYSEE_RESOLVE_CACHE_TTL_MS,
          data: resolved,
        });
        return resolved;
      }
    } catch {
      // Server proxy offline or static build fallback
    }

    return {
      platform: 'odysee',
      videoId: parsed.videoId,
      normalizedUrl: parsed.normalizedUrl,
      embedUrl: parsed.embedUrl,
      streamMediaUrl: null,
      title: parsed.fallbackTitle,
      channel: parsed.fallbackChannel,
      thumbnailUrl: '',
      duration: 0,
      fetchedOnline: false,
    };
  })();

  odyseeInflightRequests.set(cacheKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    if (odyseeInflightRequests.get(cacheKey) === requestPromise) {
      odyseeInflightRequests.delete(cacheKey);
    }
  }
}

export async function fetchStreamMetadata(
  rawUrl: string,
): Promise<FetchedStreamMetadata | null> {
  const yt = parseYouTubeUrl(rawUrl);
  if (yt) {
    const meta = await fetchYouTubeMetadata(rawUrl);
    if (!meta) return null;
    return {
      platform: 'youtube',
      videoId: meta.videoId,
      normalizedUrl: meta.normalizedUrl,
      title: meta.title,
      channel: meta.channel,
      thumbnailUrl: meta.thumbnailUrl,
      fetchedOnline: meta.fetchedOnline,
    };
  }

  const ody = parseOdyseeUrl(rawUrl);
  if (ody) {
    const resolved = await resolveOdyseeStream(rawUrl);
    if (!resolved) {
      return {
        platform: 'odysee',
        videoId: ody.videoId,
        normalizedUrl: ody.normalizedUrl,
        title: ody.fallbackTitle,
        channel: ody.fallbackChannel,
        thumbnailUrl: '',
        embedUrl: ody.embedUrl,
        fetchedOnline: false,
      };
    }
    return {
      platform: 'odysee',
      videoId: resolved.videoId,
      normalizedUrl: resolved.normalizedUrl,
      title: resolved.title || ody.fallbackTitle,
      channel: resolved.channel || ody.fallbackChannel,
      thumbnailUrl: resolved.thumbnailUrl,
      embedUrl: resolved.embedUrl,
      streamMediaUrl: resolved.streamMediaUrl || undefined,
      duration: resolved.duration || undefined,
      fetchedOnline: resolved.fetchedOnline,
    };
  }

  return null;
}
