import dns from 'dns/promises';
import express from 'express';
import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function isDisallowedIp(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower.startsWith('::ffff:')) {
    return isDisallowedIp(lower.slice(7));
  }
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    ) {
      return true;
    }
    if (lower.startsWith('ff')) return true;
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are supported.');
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Private or local network URLs are not allowed.');
  }
  if (net.isIP(host)) {
    if (isDisallowedIp(host)) {
      throw new Error('Private or local IP addresses are not allowed.');
    }
    return parsed;
  }
  const resolved = await dns.lookup(host, { all: true });
  if (!resolved.length || resolved.some((entry) => isDisallowedIp(entry.address))) {
    throw new Error('URL resolves to a restricted network address.');
  }
  return parsed;
}

async function fetchPublicUrlWithRedirects(
  rawUrl: string,
  accept: string,
  maxBytes: number,
  timeoutMs = 7000,
): Promise<{ finalUrl: string; contentType: string; buffer: Buffer }> {
  let currentUrl = (await assertSafePublicUrl(rawUrl)).toString();

  for (let hop = 0; hop <= 3; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; KansoLibraryBot/1.0; +https://kanso.local)',
          Accept: accept,
        },
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        const nextLocation = response.headers.get('location')!;
        const nextUrl = new URL(nextLocation, currentUrl).toString();
        currentUrl = (await assertSafePublicUrl(nextUrl)).toString();
        continue;
      }

      if (!response.ok) {
        throw new Error(`Remote server returned HTTP ${response.status}.`);
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const contentLength = Number(response.headers.get('content-length') || '0');
      if (contentLength > maxBytes) {
        throw new Error('Remote resource exceeds size limit.');
      }

      const reader = response.body?.getReader();
      if (!reader) {
        const ab = await response.arrayBuffer();
        if (ab.byteLength > maxBytes) {
          throw new Error('Remote resource exceeds size limit.');
        }
        return { finalUrl: currentUrl, contentType, buffer: Buffer.from(ab) };
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            throw new Error('Remote resource exceeds size limit.');
          }
          chunks.push(value);
        }
      }

      return {
        finalUrl: currentUrl,
        contentType,
        buffer: Buffer.concat(chunks),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Too many redirects while fetching URL.');
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function parseTagAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(tag)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(val.trim());
  }
  return attrs;
}

function extractCoverCandidatesFromHtml(html: string, baseUrl: string): string[] {
  const candidates: Array<{ priority: number; url: string }> = [];
  const metaRe = /<meta\b[^>]*>/gi;
  const linkRe = /<link\b[^>]*>/gi;

  let m: RegExpExecArray | null;
  while ((m = metaRe.exec(html)) !== null) {
    const attrs = parseTagAttributes(m[0]);
    const prop = (attrs.property || '').toLowerCase();
    const name = (attrs.name || '').toLowerCase();
    const itemprop = (attrs.itemprop || '').toLowerCase();
    const content = attrs.content;
    if (!content) continue;

    let priority = -1;
    if (prop === 'og:image:secure_url') priority = 1;
    else if (prop === 'og:image' || prop === 'og:image:url') priority = 2;
    else if (name === 'twitter:image:src' || prop === 'twitter:image:src') priority = 3;
    else if (name === 'twitter:image' || prop === 'twitter:image') priority = 4;
    else if (itemprop === 'image') priority = 5;

    if (priority > 0) {
      try {
        const resolved = new URL(content, baseUrl).toString();
        candidates.push({ priority, url: resolved });
      } catch {
        // Ignore malformed URL
      }
    }
  }

  while ((m = linkRe.exec(html)) !== null) {
    const attrs = parseTagAttributes(m[0]);
    const rel = (attrs.rel || '').toLowerCase();
    const href = attrs.href;
    if (!href) continue;

    let priority = -1;
    if (rel === 'image_src') priority = 6;
    else if (rel.includes('apple-touch-icon')) priority = 7;

    if (priority > 0) {
      try {
        const resolved = new URL(href, baseUrl).toString();
        candidates.push({ priority, url: resolved });
      } catch {
        // Ignore malformed URL
      }
    }
  }

  candidates.sort((a, b) => a.priority - b.priority);
  return Array.from(new Set(candidates.map((c) => c.url)));
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/extract-cover', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Provide an image or webpage URL.' });
      return;
    }

    try {
      const first = await fetchPublicUrlWithRedirects(
        rawUrl,
        'image/*, text/html, application/xhtml+xml;q=0.9, */*;q=0.8',
        4 * 1024 * 1024,
      );

      if (first.contentType.startsWith('image/')) {
        const mime = first.contentType.split(';')[0].trim() || 'image/jpeg';
        const dataUrl = `data:${mime};base64,${first.buffer.toString('base64')}`;
        res.json({
          kind: 'image',
          imageUrl: first.finalUrl,
          dataUrl,
        });
        return;
      }

      if (
        first.contentType.includes('text/html') ||
        first.contentType.includes('application/xhtml+xml') ||
        first.contentType === ''
      ) {
        const html = first.buffer.toString('utf8').slice(0, 1_500_000);
        const candidates = extractCoverCandidatesFromHtml(html, first.finalUrl);
        if (candidates.length === 0) {
          res.status(404).json({
            error: 'No OpenGraph or cover image meta tag was found on that webpage.',
          });
          return;
        }

        for (const candidateUrl of candidates.slice(0, 4)) {
          try {
            const imgRes = await fetchPublicUrlWithRedirects(
              candidateUrl,
              'image/*,*/*;q=0.8',
              4 * 1024 * 1024,
            );
            if (imgRes.contentType.startsWith('image/')) {
              const mime = imgRes.contentType.split(';')[0].trim() || 'image/jpeg';
              const dataUrl = `data:${mime};base64,${imgRes.buffer.toString('base64')}`;
              res.json({
                kind: 'webpage',
                imageUrl: imgRes.finalUrl,
                dataUrl,
              });
              return;
            }
          } catch {
            // Try next candidate
          }
        }

        res.json({
          kind: 'webpage',
          imageUrl: candidates[0],
        });
        return;
      }

      res.status(415).json({
        error: 'URL did not return an image or an HTML webpage.',
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to extract cover image from URL.';
      res.status(400).json({ error: message });
    }
  });

  const ytAudioCache = new Map<
    string,
    {
      audioUrl: string;
      mimeType: string;
      userAgent: string;
      durationSeconds: number;
      isLive: boolean;
      expiresAtMs: number;
    }
  >();

  const YT_INNERTUBE_CLIENTS = [
    {
      clientName: 'ANDROID_VR',
      clientVersion: '1.60.19',
      androidSdkVersion: 32,
      deviceModel: 'Quest 3',
      osName: 'Android',
      osVersion: '12L',
      userAgent:
        'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      clientIdHeader: '28',
    },
    {
      clientName: 'IOS',
      clientVersion: '20.10.4',
      deviceModel: 'iPhone16,2',
      osName: 'iOS',
      osVersion: '18.3.2.22D82',
      userAgent:
        'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
      clientIdHeader: '5',
    },
    {
      clientName: 'ANDROID',
      clientVersion: '20.10.38',
      androidSdkVersion: 35,
      deviceModel: 'Pixel 8',
      osName: 'Android',
      osVersion: '15',
      userAgent:
        'com.google.android.youtube/20.10.38 (Linux; U; Android 15) gzip',
      clientIdHeader: '3',
    },
  ];

  async function resolveYouTubeAudioFallback(videoId: string) {
    const now = Date.now();
    const cached = ytAudioCache.get(videoId);
    if (cached && now < cached.expiresAtMs - 120_000) {
      return cached;
    }

    let lastError = 'No playable YouTube audio stream found.';
    for (const profile of YT_INNERTUBE_CLIENTS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      try {
        const resp = await fetch(
          'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
          {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'User-Agent': profile.userAgent,
              'X-YouTube-Client-Name': profile.clientIdHeader,
              'X-YouTube-Client-Version': profile.clientVersion,
            },
            body: JSON.stringify({
              videoId,
              contentCheckOk: true,
              racyCheckOk: true,
              context: {
                client: {
                  clientName: profile.clientName,
                  clientVersion: profile.clientVersion,
                  hl: 'en',
                  gl: 'US',
                  ...(profile.androidSdkVersion
                    ? { androidSdkVersion: profile.androidSdkVersion }
                    : {}),
                  deviceModel: profile.deviceModel,
                  osName: profile.osName,
                  osVersion: profile.osVersion,
                },
              },
            }),
          },
        );
        if (!resp.ok) {
          lastError = `Innertube HTTP ${resp.status}`;
          continue;
        }
        const data = (await resp.json()) as {
          playabilityStatus?: { status?: string; reason?: string };
          videoDetails?: { lengthSeconds?: string; isLiveContent?: boolean };
          streamingData?: {
            hlsManifestUrl?: string;
            adaptiveFormats?: Array<{
              url?: string;
              mimeType?: string;
              bitrate?: number;
            }>;
          };
        };

        if (data.playabilityStatus?.status !== 'OK') {
          lastError =
            data.playabilityStatus?.reason ||
            data.playabilityStatus?.status ||
            'Stream unplayable';
          continue;
        }

        const durationSeconds = Math.max(
          0,
          Number(data.videoDetails?.lengthSeconds || '0') || 0,
        );
        const isLive = Boolean(data.videoDetails?.isLiveContent);
        const adaptive = Array.isArray(data.streamingData?.adaptiveFormats)
          ? data.streamingData!.adaptiveFormats!
          : [];

        let bestUrl = '';
        let bestMime = 'audio/mp4';
        let bestScore = -1;
        for (const fmt of adaptive) {
          if (!fmt.url || !fmt.mimeType || !fmt.mimeType.startsWith('audio/')) {
            continue;
          }
          const codecBonus = fmt.mimeType.includes('mp4a')
            ? 1000
            : fmt.mimeType.includes('opus')
              ? 900
              : 500;
          const bitrateScore = fmt.bitrate
            ? Math.min(Math.round(fmt.bitrate / 1000), 192)
            : 64;
          const score = codecBonus + bitrateScore;
          if (score > bestScore) {
            bestScore = score;
            bestUrl = fmt.url;
            bestMime = fmt.mimeType.split(';')[0].trim();
          }
        }

        if ((!bestUrl || isLive) && data.streamingData?.hlsManifestUrl) {
          bestUrl = data.streamingData.hlsManifestUrl;
          bestMime = 'application/x-mpegURL';
        }

        if (!bestUrl) {
          lastError = 'No direct audio format available';
          continue;
        }

        let expiresAtMs = now + 4 * 3600 * 1000;
        try {
          const parsedUrl = new URL(bestUrl);
          const exp = Number(parsedUrl.searchParams.get('expire') || '0');
          if (Number.isFinite(exp) && exp > 0) {
            expiresAtMs = exp * 1000;
          }
        } catch {
          // Use fallback TTL
        }

        const entry = {
          audioUrl: bestUrl,
          mimeType: bestMime,
          userAgent: profile.userAgent,
          durationSeconds,
          isLive,
          expiresAtMs,
        };
        if (ytAudioCache.size >= 64) {
          const oldestKey = ytAudioCache.keys().next().value;
          if (oldestKey) ytAudioCache.delete(oldestKey);
        }
        ytAudioCache.set(videoId, entry);
        return entry;
      } catch (err) {
        lastError =
          err instanceof Error ? err.message : 'Innertube request failed';
      } finally {
        clearTimeout(timer);
      }
    }

    throw new Error(lastError);
  }

  app.post('/api/youtube-audio', async (req, res) => {
    const rawId =
      typeof req.body?.videoId === 'string' ? req.body.videoId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(rawId)) {
      res.status(400).json({ ok: false, error: 'Invalid YouTube videoId.' });
      return;
    }
    try {
      const resolved = await resolveYouTubeAudioFallback(rawId);
      res.json({
        ok: true,
        videoId: rawId,
        audioUrl: resolved.audioUrl,
        mimeType: resolved.mimeType,
        userAgent: resolved.userAgent,
        durationSeconds: resolved.durationSeconds,
        isLive: resolved.isLive,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to resolve YouTube audio stream.';
      res.status(502).json({ ok: false, error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith(`${path.sep}sw.js`)) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
