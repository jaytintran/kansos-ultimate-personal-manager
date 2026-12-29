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

function extractMetaContent(
  html: string,
  matchers: Array<{ attr: 'property' | 'name' | 'itemprop'; value: string }>,
): string | undefined {
  const metaRe = /<meta\b[^>]*>/gi;
  const values = new Map<string, string>();
  let m: RegExpExecArray | null;
  while ((m = metaRe.exec(html)) !== null) {
    const attrs = parseTagAttributes(m[0]);
    const content = (attrs.content || '').trim();
    if (!content) continue;
    for (const key of ['property', 'name', 'itemprop'] as const) {
      const val = (attrs[key] || '').toLowerCase();
      if (val && !values.has(`${key}:${val}`)) {
        values.set(`${key}:${val}`, content);
      }
    }
  }
  for (const matcher of matchers) {
    const found = values.get(`${matcher.attr}:${matcher.value.toLowerCase()}`);
    if (found) return found;
  }
  return undefined;
}

function extractPageTitleFromHtml(html: string): string | undefined {
  const metaTitle = extractMetaContent(html, [
    { attr: 'property', value: 'og:title' },
    { attr: 'name', value: 'twitter:title' },
    { attr: 'property', value: 'twitter:title' },
    { attr: 'itemprop', value: 'name' },
  ]);
  if (metaTitle) return metaTitle.slice(0, 240);

  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (titleMatch && titleMatch[1]) {
    const cleaned = decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim());
    if (cleaned) return cleaned.slice(0, 240);
  }
  return undefined;
}

function extractPageDescriptionFromHtml(html: string): string | undefined {
  const desc = extractMetaContent(html, [
    { attr: 'property', value: 'og:description' },
    { attr: 'name', value: 'twitter:description' },
    { attr: 'property', value: 'twitter:description' },
    { attr: 'name', value: 'description' },
    { attr: 'itemprop', value: 'description' },
  ]);
  if (!desc) return undefined;
  return desc.replace(/\s+/g, ' ').trim().slice(0, 500) || undefined;
}

function extractFaviconCandidatesFromHtml(html: string, baseUrl: string): string[] {
  const candidates: Array<{ priority: number; url: string }> = [];
  const linkRe = /<link\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(html)) !== null) {
    const attrs = parseTagAttributes(m[0]);
    const rel = (attrs.rel || '').toLowerCase();
    const href = attrs.href;
    if (!href) continue;

    let priority = -1;
    if (rel.includes('apple-touch-icon')) priority = 1;
    else if (rel === 'icon' || rel.includes('shortcut icon')) priority = 2;
    else if (rel.includes('icon')) priority = 3;

    if (priority > 0) {
      try {
        const resolved = new URL(href, baseUrl);
        if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
          candidates.push({ priority, url: resolved.toString() });
        }
      } catch {
        // Ignore malformed URL
      }
    }
  }
  try {
    const origin = new URL(baseUrl).origin;
    candidates.push({ priority: 4, url: `${origin}/favicon.ico` });
  } catch {
    // Ignore malformed baseUrl
  }
  candidates.sort((a, b) => a.priority - b.priority);
  return Array.from(new Set(candidates.map((c) => c.url)));
}

const SAFE_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/avif',
]);

async function fetchSafeImageAsDataUrl(
  candidateUrl: string,
  maxBytes: number,
  timeoutMs = 5000,
): Promise<{ finalUrl: string; dataUrl: string } | null> {
  try {
    const imgRes = await fetchPublicUrlWithRedirects(
      candidateUrl,
      'image/avif,image/webp,image/png,image/jpeg,image/gif,image/x-icon,*/*;q=0.5',
      maxBytes,
      timeoutMs,
    );
    const mime = (imgRes.contentType.split(';')[0] || '').trim().toLowerCase();
    if (!SAFE_IMAGE_MIMES.has(mime)) {
      return null;
    }
    const normalizedMime = mime === 'image/jpg' ? 'image/jpeg' : mime;
    return {
      finalUrl: imgRes.finalUrl,
      dataUrl: `data:${normalizedMime};base64,${imgRes.buffer.toString('base64')}`,
    };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/fetch-url-meta', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({ error: 'Provide a valid http or https URL.' });
      return;
    }

    try {
      const page = await fetchPublicUrlWithRedirects(
        rawUrl,
        'text/html,application/xhtml+xml;q=0.9,image/*;q=0.5,*/*;q=0.3',
        2 * 1024 * 1024,
        7500,
      );

      let domain = '';
      try {
        domain = new URL(page.finalUrl).hostname.replace(/^www\./i, '').toLowerCase();
      } catch {
        domain = '';
      }

      if (page.contentType.startsWith('image/')) {
        const mime = (page.contentType.split(';')[0] || '').trim().toLowerCase();
        const safeDataUrl = SAFE_IMAGE_MIMES.has(mime)
          ? `data:${mime === 'image/jpg' ? 'image/jpeg' : mime};base64,${page.buffer.toString('base64')}`
          : undefined;
        res.json({
          url: page.finalUrl,
          domain,
          title: undefined,
          description: undefined,
          coverImageUrl: page.finalUrl,
          coverDataUrl: safeDataUrl,
        });
        return;
      }

      const isHtml =
        page.contentType.includes('text/html') ||
        page.contentType.includes('application/xhtml+xml') ||
        page.contentType === '';
      if (!isHtml) {
        res.json({
          url: page.finalUrl,
          domain,
        });
        return;
      }

      const html = page.buffer.toString('utf8').slice(0, 1_500_000);
      const title = extractPageTitleFromHtml(html);
      const description = extractPageDescriptionFromHtml(html);
      const coverCandidates = extractCoverCandidatesFromHtml(html, page.finalUrl)
        .filter((u) => {
          try {
            const p = new URL(u).protocol;
            return p === 'http:' || p === 'https:';
          } catch {
            return false;
          }
        })
        .slice(0, 3);
      const faviconCandidates = extractFaviconCandidatesFromHtml(html, page.finalUrl).slice(0, 3);

      let coverImageUrl: string | undefined;
      let coverDataUrl: string | undefined;
      for (const candidate of coverCandidates) {
        const fetched = await fetchSafeImageAsDataUrl(candidate, 4 * 1024 * 1024, 4500);
        if (fetched) {
          coverImageUrl = fetched.finalUrl;
          coverDataUrl = fetched.dataUrl;
          break;
        }
      }
      if (!coverImageUrl && coverCandidates.length > 0) {
        coverImageUrl = coverCandidates[0];
      }

      let faviconUrl: string | undefined;
      let faviconDataUrl: string | undefined;
      for (const candidate of faviconCandidates) {
        const fetched = await fetchSafeImageAsDataUrl(candidate, 256 * 1024, 3500);
        if (fetched) {
          faviconUrl = fetched.finalUrl;
          faviconDataUrl = fetched.dataUrl;
          break;
        }
      }
      if (!faviconUrl && faviconCandidates.length > 0) {
        faviconUrl = faviconCandidates[0];
      }

      res.json({
        url: page.finalUrl,
        domain,
        title,
        description,
        coverImageUrl,
        coverDataUrl,
        faviconUrl,
        faviconDataUrl,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to fetch webpage metadata.';
      res.status(400).json({ error: message });
    }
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
