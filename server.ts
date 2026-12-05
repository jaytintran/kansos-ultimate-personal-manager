import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ODYSEE_LBRY_PROXY_URL = 'https://api.na-backend.odysee.com/api/v1/proxy';

interface ParsedOdyseeTarget {
  watchPath: string;
  lbryUri: string;
  watchUrl: string;
  embedUrl: string;
  videoId: string;
}

function normalizeClaimSegmentForLbry(segment: string): string {
  const decoded = (() => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  })();
  // Odysee web URLs use ":" between name and claim id, whereas LBRY URIs accept "#"
  const colonIdx = decoded.lastIndexOf(':');
  if (colonIdx > 0 && colonIdx < decoded.length - 1) {
    return `${decoded.slice(0, colonIdx)}#${decoded.slice(colonIdx + 1)}`;
  }
  return decoded;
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

function parseOdyseeInput(rawInput: string): ParsedOdyseeTarget | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  let pathSegments: string[] = [];

  if (trimmed.toLowerCase().startsWith('lbry://')) {
    const rest = trimmed.slice('lbry://'.length).split('?')[0].replace(/^\/+|\/+$/g, '');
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
    // Channel profile URL without a stream slug
    return null;
  }

  const webSegments = pathSegments.slice(0, 2).map((seg) => encodeURI(normalizeClaimSegmentForWeb(seg)));
  const lbrySegments = pathSegments.slice(0, 2).map((seg) => normalizeClaimSegmentForLbry(seg));

  const watchPath = webSegments.join('/');
  const lbryUri = `lbry://${lbrySegments.join('/')}`;
  const watchUrl = `https://odysee.com/${watchPath}`;
  const embedUrl = `https://odysee.com/$/embed/${watchPath}`;
  const videoId = `odysee:${pathSegments.slice(0, 2).map(normalizeClaimSegmentForWeb).join('/').toLowerCase()}`;

  return {
    watchPath,
    lbryUri,
    watchUrl,
    embedUrl,
    videoId,
  };
}

function lbryUrlToWebPath(lbryUrl: string | undefined): string {
  if (!lbryUrl) return '';
  const cleaned = lbryUrl.replace(/^lbry:\/\//i, '').replace(/^\/+|\/+$/g, '');
  if (!cleaned) return '';
  return cleaned
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURI(normalizeClaimSegmentForWeb(seg)))
    .join('/');
}

async function resolveSignedOdyseeDownloadUrl(
  claimName: string,
  claimId: string,
): Promise<string | null> {
  if (!claimName || !claimId) return null;
  const endpoint = `https://odysee.com/$/download/${encodeURIComponent(claimName)}/${encodeURIComponent(claimId)}`;
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; KansoStreamer/1.0)',
      },
      signal: AbortSignal.timeout(7000),
    });
    const location = res.headers.get('location');
    if (location && /^https:\/\//i.test(location)) {
      return location;
    }
  } catch {
    // Ignore transient redirect error and let caller fall back
  }
  return null;
}

async function callLbryRpc(method: string, params: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(ODYSEE_LBRY_PROXY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method,
        params,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: Record<string, unknown> };
    return json.result ?? null;
  } catch {
    return null;
  }
}

async function fetchOdyseeOembed(watchUrl: string): Promise<{
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
} | null> {
  try {
    const res = await fetch(
      `https://odysee.com/$/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      { signal: AbortSignal.timeout(6000) },
    );
    if (!res.ok) return null;
    return (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
  } catch {
    return null;
  }
}

async function resolveOdyseeStream(rawUrl: string) {
  const target = parseOdyseeInput(rawUrl);
  if (!target) {
    return null;
  }

  const [resolveResult, oembedResult] = await Promise.all([
    callLbryRpc('resolve', { urls: [target.lbryUri] }),
    fetchOdyseeOembed(target.watchUrl),
  ]);

  const rawClaim = resolveResult?.[target.lbryUri] as Record<string, unknown> | undefined;
  const claim =
    rawClaim && !rawClaim.error
      ? rawClaim
      : (Object.values(resolveResult || {}).find(
          (entry) =>
            entry &&
            typeof entry === 'object' &&
            !('error' in (entry as Record<string, unknown>)),
        ) as Record<string, unknown> | undefined);

  const claimValue = (claim?.value ?? {}) as Record<string, unknown>;
  const signingChannel = (claim?.signing_channel ?? {}) as Record<string, unknown>;
  const signingChannelValue = (signingChannel.value ?? {}) as Record<string, unknown>;
  const thumbObj = (claimValue.thumbnail ?? {}) as Record<string, unknown>;
  const videoObj = (claimValue.video ?? {}) as Record<string, unknown>;
  const audioObj = (claimValue.audio ?? {}) as Record<string, unknown>;

  const claimName = typeof claim?.name === 'string' ? claim.name : '';
  const claimId = typeof claim?.claim_id === 'string' ? claim.claim_id : '';
  const canonicalWebPath =
    lbryUrlToWebPath(
      typeof claim?.canonical_url === 'string'
        ? claim.canonical_url
        : typeof claim?.short_url === 'string'
          ? claim.short_url
          : undefined,
    ) || target.watchPath;

  const normalizedWatchUrl = `https://odysee.com/${canonicalWebPath}`;
  const embedUrl = `https://odysee.com/$/embed/${canonicalWebPath}`;

  let streamMediaUrl: string | null = null;
  if (claimName && claimId) {
    streamMediaUrl = await resolveSignedOdyseeDownloadUrl(claimName, claimId);
  }

  if (!streamMediaUrl) {
    const getResult = await callLbryRpc('get', { uri: target.lbryUri });
    const rawStreamingUrl =
      typeof getResult?.streaming_url === 'string' ? getResult.streaming_url : null;
    if (rawStreamingUrl && /^https:\/\//i.test(rawStreamingUrl)) {
      // Skip unsigned cdn/player direct mp4 URLs only if signed download wasn't available,
      // though HLS or open streams still work on supported browsers or trigger clean iframe fallback.
      streamMediaUrl = rawStreamingUrl;
    }
  }

  const titleFromClaim =
    typeof claimValue.title === 'string' && claimValue.title.trim()
      ? claimValue.title.trim()
      : claimName
        ? claimName.replace(/[-_]+/g, ' ')
        : '';

  const channelFromClaim =
    (typeof signingChannelValue.title === 'string' && signingChannelValue.title.trim()) ||
    (typeof signingChannel.name === 'string' && signingChannel.name.replace(/^@/, '').trim()) ||
    '';

  const thumbFromClaim =
    typeof thumbObj.url === 'string' && /^https?:\/\//i.test(thumbObj.url)
      ? thumbObj.url
      : '';

  const durationSeconds =
    typeof videoObj.duration === 'number'
      ? videoObj.duration
      : typeof audioObj.duration === 'number'
        ? audioObj.duration
        : 0;

  return {
    platform: 'odysee' as const,
    videoId: target.videoId,
    normalizedUrl: normalizedWatchUrl,
    embedUrl,
    streamMediaUrl,
    title:
      oembedResult?.title?.trim() ||
      titleFromClaim ||
      'Odysee Stream',
    channel:
      channelFromClaim ||
      oembedResult?.author_name?.trim() ||
      '',
    thumbnailUrl:
      oembedResult?.thumbnail_url ||
      thumbFromClaim ||
      '',
    duration: durationSeconds,
    fetchedOnline: Boolean(claim || oembedResult),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/odysee/resolve', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl.trim()) {
      res.status(400).json({ error: 'Missing url query parameter' });
      return;
    }
    const target = parseOdyseeInput(rawUrl);
    if (!target) {
      res.status(400).json({ error: 'Invalid Odysee URL or lbry:// URI' });
      return;
    }

    try {
      const resolved = await resolveOdyseeStream(rawUrl);
      if (!resolved) {
        res.status(404).json({ error: 'Could not resolve Odysee stream' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(resolved);
    } catch {
      res.status(502).json({
        platform: 'odysee',
        videoId: target.videoId,
        normalizedUrl: target.watchUrl,
        embedUrl: target.embedUrl,
        streamMediaUrl: null,
        title: '',
        channel: '',
        thumbnailUrl: '',
        duration: 0,
        fetchedOnline: false,
      });
    }
  });

  app.post('/api/odysee/resolve', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    if (!rawUrl.trim()) {
      res.status(400).json({ error: 'Missing url field' });
      return;
    }
    const target = parseOdyseeInput(rawUrl);
    if (!target) {
      res.status(400).json({ error: 'Invalid Odysee URL or lbry:// URI' });
      return;
    }

    try {
      const resolved = await resolveOdyseeStream(rawUrl);
      if (!resolved) {
        res.status(404).json({ error: 'Could not resolve Odysee stream' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(resolved);
    } catch {
      res.status(502).json({
        platform: 'odysee',
        videoId: target.videoId,
        normalizedUrl: target.watchUrl,
        embedUrl: target.embedUrl,
        streamMediaUrl: null,
        title: '',
        channel: '',
        thumbnailUrl: '',
        duration: 0,
        fetchedOnline: false,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
