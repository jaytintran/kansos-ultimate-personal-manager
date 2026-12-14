import type {
  BookRecord,
  BookmarkRecord,
  CategoryRecord,
  FolderRecord,
  HighlightRecord,
  ViewFolderRecord,
} from "../types/library";
import { writeBufferToAndroidTree } from "../utils/androidSaf";
import {
  auditLocalBookAvailability,
  resolveBookFileBuffer,
} from "./bookFileLoader";
import {
  externalizeBookCoverSync,
  resolveBookCoverDataUrl,
} from "./coverStore";
import { computeSha256Hex, libraryDb } from "./db";

export type AndroidBookPullTarget = "ask" | "indexeddb" | "android-uri";

export interface BookSyncConfig {
  workerUrl: string;
  token: string;
  /** Opt-in toggle: sync Library folders, categories, metadata, covers, progress & annotations via R2. */
  syncMetadata: boolean;
  androidPullTarget: AndroidBookPullTarget;
  androidPullFolderUri?: string;
  androidPullFolderName?: string;
  lastPushedAt: number | null;
  lastPulledAt: number | null;
  lastRemoteManifestUpdatedAt?: number | null;
}

export interface BookSyncProgress {
  direction: "push" | "pull" | "download";
  phase:
    | "preparing"
    | "checking"
    | "uploading"
    | "downloading"
    | "metadata"
    | "cancelling"
    | "done";
  message: string;
  currentItem: number;
  totalItems: number;
  currentBookTitle?: string;
  bytesTransferred: number;
  totalBytes: number;
}

export interface R2ManifestFileEntry {
  fileHash: string;
  size: number;
  format: BookRecord["format"];
  fileName: string;
  uploadedAt: number;
}

export interface R2ManifestCoverEntry {
  coverKey: string;
  size: number;
  contentType: string;
  uploadedAt: number;
}

export type R2SyncedBookMeta = Omit<
  BookRecord,
  "coverDataUrl" | "storageMode" | "externalUri"
> & {
  coverKey?: string | null;
};

export interface R2ManifestLibrary {
  updatedAt: number;
  books: R2SyncedBookMeta[];
  libraryFolders: FolderRecord[];
  libraryCategories: CategoryRecord[];
  libraryViewFolders: ViewFolderRecord[];
  bookBookmarks: BookmarkRecord[];
  bookHighlights: HighlightRecord[];
  deletedBookIds?: Record<string, number>;
}

export interface R2Manifest {
  version: 1;
  updatedAt: number;
  files: Record<string, R2ManifestFileEntry>;
  covers: Record<string, R2ManifestCoverEntry>;
  library?: R2ManifestLibrary | null;
}

export interface BookSyncSnapshotInput {
  books: BookRecord[];
  libraryFolders: FolderRecord[];
  libraryCategories: CategoryRecord[];
  libraryViewFolders: ViewFolderRecord[];
  bookBookmarks: BookmarkRecord[];
  bookHighlights: HighlightRecord[];
}

export interface BookSyncConflictCounts {
  books: number;
  files: number;
  folders: number;
  highlights: number;
}

export interface BookPushConflictInfo {
  reason: "fresh-device" | "remote-newer";
  cloudUpdatedAt: number | null;
  localLastSyncedAt: number | null;
  cloudCounts: BookSyncConflictCounts;
  localCounts: BookSyncConflictCounts;
  manifest: R2Manifest;
}

export interface BookPushResult {
  uploadedFilesCount: number;
  skippedDuplicateFilesCount: number;
  uploadedCoversCount: number;
  metadataSynced: boolean;
  resolvedFileHashes: Record<string, string>;
  updatedAt: number;
}

export interface BookPullResult {
  downloadedFilesCount: number;
  alreadyLocalCount: number;
  missingRemoteCount: number;
  metadataMerged: boolean;
  mergedLibrary?: BookSyncSnapshotInput;
  updatedBookPatches: Map<string, Partial<BookRecord>>;
  updatedAt: number;
  remoteManifestUpdatedAt: number;
}

export interface ResolvedAndroidPullDestination {
  mode: "indexeddb" | "android-uri";
  folderUri?: string;
  folderName?: string;
}

export const BOOK_SYNC_CONFIG_KEY = "kanso_book_sync_config_v1";

export const DEFAULT_BOOK_SYNC_CONFIG: BookSyncConfig = {
  workerUrl: "",
  token: "",
  syncMetadata: false,
  androidPullTarget: "ask",
  lastPushedAt: null,
  lastPulledAt: null,
  lastRemoteManifestUpdatedAt: null,
};

export const CLOUDFLARE_R2_WORKER_TEMPLATE = `// Cloudflare Worker for Kanso Sync (Workspace + Library Books via R2)
// Required:
//   - R2 Bucket binding: BOOKS_BUCKET
//   - Secret: AUTH_TOKEN
// Optional (for ultra-fast Direct-to-R2 presigned & multipart book transfers):
//   - Variable/Secret: R2_ACCOUNT_ID
//   - Variable/Secret: R2_BUCKET_NAME
//   - Secret: R2_ACCESS_KEY_ID
//   - Secret: R2_SECRET_ACCESS_KEY

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

const WORKSPACE_KINDS = new Set(["note", "li", "img", "ai", "contact"]);
const TEXT_ENCODER = new TextEncoder();

function withCors(response) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function unauthorized() {
  return withCors(
    Response.json({ error: "Unauthorized" }, { status: 401 })
  );
}

function getDirectR2Config(env) {
  const rawAccount = (env.R2_ACCOUNT_ID || "").trim();
  const accountId = rawAccount
    .replace(/^https?:\\/\\//i, "")
    .split("/")[0]
    .split(".")[0]
    .trim();
  const bucketName = (env.R2_BUCKET_NAME || "").trim();
  const accessKeyId = (env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (env.R2_SECRET_ACCESS_KEY || "").trim();
  if (!accountId || !bucketName || !accessKeyId || !secretAccessKey) {
    return null;
  }
  return { accountId, bucketName, accessKeyId, secretAccessKey };
}

function toHex(buffer) {
  const bytes = new Uint8Array(buffer);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

async function sha256Hex(str) {
  const digest = await crypto.subtle.digest("SHA-256", TEXT_ENCODER.encode(str));
  return toHex(digest);
}

async function hmacSha256(keyBytes, message) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(
    await crypto.subtle.sign("HMAC", cryptoKey, TEXT_ENCODER.encode(message))
  );
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()
  );
}

async function signR2PresignedUrl(cfg, { method, objectKey, expiresIn = 3600, extraQuery = {} }) {
  const now = new Date();
  const iso = now.toISOString().replace(/[:-]|\\.\\d{3}/g, "");
  const amzDate = iso.slice(0, 15) + "Z";
  const dateStamp = amzDate.slice(0, 8);
  const host = \`\${cfg.accountId}.r2.cloudflarestorage.com\`;
  const credentialScope = \`\${dateStamp}/auto/s3/aws4_request\`;
  const canonicalUri =
    "/" +
    [cfg.bucketName, ...objectKey.split("/")]
      .map((seg) => encodeRfc3986(seg))
      .join("/");

  const queryParams = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", \`\${cfg.accessKeyId}/\${credentialScope}\`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(Math.min(604800, Math.max(60, expiresIn)))],
    ["X-Amz-SignedHeaders", "host"],
  ];
  for (const [k, v] of Object.entries(extraQuery)) {
    queryParams.push([k, String(v)]);
  }
  queryParams.sort((a, b) =>
    a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0
  );

  const canonicalQuery = queryParams
    .map(([k, v]) => \`\${encodeRfc3986(k)}=\${encodeRfc3986(v)}\`)
    .join("&");

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    canonicalQuery,
    \`host:\${host}\\n\`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\\n");

  const kDate = await hmacSha256(TEXT_ENCODER.encode("AWS4" + cfg.secretAccessKey), dateStamp);
  const kRegion = await hmacSha256(kDate, "auto");
  const kService = await hmacSha256(kRegion, "s3");
  const kSigning = await hmacSha256(kService, "aws4_request");
  const signature = toHex(await hmacSha256(kSigning, stringToSign));

  return \`https://\${host}\${canonicalUri}?\${canonicalQuery}&X-Amz-Signature=\${signature}\`;
}

function resolvePresignObjectKey(target, rawKey) {
  if (typeof rawKey !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(rawKey)) {
    return null;
  }
  if (target === "file") return \`files/\${rawKey}\`;
  if (target === "cover") return \`covers/\${rawKey}\`;
  return null;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    try {

    const expectedToken = (env.AUTH_TOKEN || "").trim();
    const authHeader = request.headers.get("Authorization") || "";
    const providedToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    if (!expectedToken || providedToken !== expectedToken) {
      return unauthorized();
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\\/+$/, "") || "/";

    if (path === "/health") {
      const directCfg = getDirectR2Config(env);
      return withCors(
        Response.json({
          ok: true,
          workspaceV1: true,
          directR2: Boolean(directCfg),
          multipart: Boolean(directCfg),
        })
      );
    }

    // Batch presign URLs for direct-to-R2 browser transfers
    if (path === "/presign" && request.method === "POST") {
      const directCfg = getDirectR2Config(env);
      if (!directCfg) {
        return withCors(
          Response.json({ error: "Direct R2 signing is not configured on this Worker." }, { status: 501 })
        );
      }
      const body = await request.json().catch(() => null);
      const items = Array.isArray(body?.items) ? body.items : null;
      if (!items || items.length === 0 || items.length > 100) {
        return withCors(Response.json({ error: "Invalid presign batch" }, { status: 400 }));
      }
      const urls = [];
      for (const item of items) {
        const method = item?.method === "GET" ? "GET" : item?.method === "PUT" ? "PUT" : null;
        const objectKey = resolvePresignObjectKey(item?.target, item?.key);
        if (!method || !objectKey) {
          return withCors(Response.json({ error: "Invalid presign item" }, { status: 400 }));
        }
        urls.push(
          await signR2PresignedUrl(directCfg, {
            method,
            objectKey,
            expiresIn: typeof item?.expiresIn === "number" ? item.expiresIn : 3600,
          })
        );
      }
      return withCors(Response.json({ urls }));
    }

    // Native R2 multipart coordination + presigned part URLs
    if (path === "/multipart/create" && request.method === "POST") {
      const directCfg = getDirectR2Config(env);
      if (!directCfg) {
        return withCors(
          Response.json({ error: "Direct R2 multipart is not configured on this Worker." }, { status: 501 })
        );
      }
      const body = await request.json().catch(() => null);
      const hash = body?.hash;
      const partCount = Number(body?.partCount);
      if (
        typeof hash !== "string" ||
        !/^[a-zA-Z0-9_-]{8,128}$/.test(hash) ||
        !Number.isInteger(partCount) ||
        partCount < 1 ||
        partCount > 1000
      ) {
        return withCors(Response.json({ error: "Invalid multipart create payload" }, { status: 400 }));
      }
      const objectKey = \`files/\${hash}\`;
      const contentType =
        typeof body?.contentType === "string" && body.contentType
          ? body.contentType
          : "application/octet-stream";
      const mp = await env.BOOKS_BUCKET.createMultipartUpload(objectKey, {
        httpMetadata: { contentType },
      });
      const partUrls = [];
      for (let partNumber = 1; partNumber <= partCount; partNumber++) {
        partUrls.push(
          await signR2PresignedUrl(directCfg, {
            method: "PUT",
            objectKey,
            expiresIn: 3600,
            extraQuery: {
              partNumber: String(partNumber),
              uploadId: mp.uploadId,
            },
          })
        );
      }
      return withCors(Response.json({ uploadId: mp.uploadId, key: mp.key, partUrls }));
    }

    if (path === "/multipart/complete" && request.method === "POST") {
      const body = await request.json().catch(() => null);
      const hash = body?.hash;
      const uploadId = body?.uploadId;
      const parts = Array.isArray(body?.parts) ? body.parts : null;
      if (
        typeof hash !== "string" ||
        !/^[a-zA-Z0-9_-]{8,128}$/.test(hash) ||
        typeof uploadId !== "string" ||
        !uploadId ||
        !parts ||
        parts.length === 0
      ) {
        return withCors(Response.json({ error: "Invalid multipart complete payload" }, { status: 400 }));
      }
      const objectKey = \`files/\${hash}\`;
      const normalizedParts = parts
        .map((p) => ({
          partNumber: Number(p.partNumber),
          etag: String(p.etag || "").trim(),
        }))
        .sort((a, b) => a.partNumber - b.partNumber);
      const unquotedParts = normalizedParts.map((p) => ({
        partNumber: p.partNumber,
        etag: p.etag.replace(/^W\\//i, "").replace(/^"+|"+$/g, ""),
      }));

      const mp = env.BOOKS_BUCKET.resumeMultipartUpload(objectKey, uploadId);
      let lastErr = null;

      // 1. Try Workers R2 binding with unquoted ETags (native R2UploadedPart format)
      try {
        await mp.complete(unquotedParts);
        return withCors(Response.json({ ok: true, key: objectKey }));
      } catch (err1) {
        lastErr = err1;
      }

      // 2. Try Workers R2 binding with original ETags
      try {
        await mp.complete(normalizedParts);
        return withCors(Response.json({ ok: true, key: objectKey }));
      } catch (err2) {
        lastErr = err2;
      }

      // 3. Fallback: complete via S3 CompleteMultipartUpload XML API
      const directCfg = getDirectR2Config(env);
      if (directCfg) {
        const s3Url = await signR2PresignedUrl(directCfg, {
          method: "POST",
          objectKey,
          expiresIn: 600,
          extraQuery: { uploadId },
        });
        const xmlParts = unquotedParts
          .map(
            (p) =>
              \`<Part><PartNumber>\${p.partNumber}</PartNumber><ETag>"\${p.etag}"</ETag></Part>\`
          )
          .join("");
        const xmlBody = \`<?xml version="1.0" encoding="UTF-8"?><CompleteMultipartUpload>\${xmlParts}</CompleteMultipartUpload>\`;
        const s3Res = await fetch(s3Url, {
          method: "POST",
          headers: { "Content-Type": "application/xml" },
          body: xmlBody,
        });
        const s3Text = await s3Res.text();
        if (s3Res.ok && !s3Text.includes("<Error>")) {
          return withCors(Response.json({ ok: true, key: objectKey }));
        }
        return withCors(
          Response.json(
            {
              error: \`S3 CompleteMultipartUpload failed (\${s3Res.status}): \${s3Text.slice(0, 300)}\`,
            },
            { status: 502 }
          )
        );
      }

      return withCors(
        Response.json(
          { error: lastErr?.message || "Failed to complete multipart upload" },
          { status: 500 }
        )
      );
    }

    if (path === "/multipart/abort" && request.method === "POST") {
      const body = await request.json().catch(() => null);
      const hash = body?.hash;
      const uploadId = body?.uploadId;
      if (
        typeof hash !== "string" ||
        !/^[a-zA-Z0-9_-]{8,128}$/.test(hash) ||
        typeof uploadId !== "string" ||
        !uploadId
      ) {
        return withCors(Response.json({ error: "Invalid multipart abort payload" }, { status: 400 }));
      }
      const mp = env.BOOKS_BUCKET.resumeMultipartUpload(\`files/\${hash}\`, uploadId);
      await mp.abort();
      return withCors(Response.json({ ok: true }));
    }

    // List workspace objects in R2 for orphan cleanup
    if (path === "/workspace/list" && request.method === "GET") {
      const keys = [];
      let cursor = undefined;
      do {
        const listed = await env.BOOKS_BUCKET.list({
          prefix: "workspace/",
          cursor,
        });
        for (const obj of listed.objects || []) {
          keys.push(obj.key);
        }
        cursor = listed.truncated ? listed.cursor : undefined;
      } while (cursor);
      return withCors(Response.json({ keys }));
    }

    let key = null;
    let isManifest = false;

    if (path === "/manifest") {
      key = "manifest.json";
      isManifest = true;
    } else if (path.startsWith("/files/")) {
      const hash = path.slice("/files/".length);
      if (!/^[a-zA-Z0-9_-]{8,128}$/.test(hash)) {
        return withCors(Response.json({ error: "Invalid file key" }, { status: 400 }));
      }
      key = \`files/\${hash}\`;
    } else if (path.startsWith("/covers/")) {
      const coverKey = path.slice("/covers/".length);
      if (!/^[a-zA-Z0-9_-]{8,128}$/.test(coverKey)) {
        return withCors(Response.json({ error: "Invalid cover key" }, { status: 400 }));
      }
      key = \`covers/\${coverKey}\`;
    } else if (path === "/workspace/manifest") {
      key = "workspace/manifest.json";
      isManifest = true;
    } else if (path.startsWith("/workspace/sections/")) {
      const sec = decodeURIComponent(path.slice("/workspace/sections/".length));
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(sec)) {
        return withCors(Response.json({ error: "Invalid section key" }, { status: 400 }));
      }
      key = \`workspace/sections/\${sec}.bin\`;
    } else if (path.startsWith("/workspace/objects/")) {
      const rest = path.slice("/workspace/objects/".length);
      const slashIdx = rest.indexOf("/");
      if (slashIdx <= 0) {
        return withCors(Response.json({ error: "Invalid object path" }, { status: 400 }));
      }
      const kind = rest.slice(0, slashIdx);
      const id = decodeURIComponent(rest.slice(slashIdx + 1));
      if (!WORKSPACE_KINDS.has(kind) || !/^[a-zA-Z0-9_.:-]{1,180}$/.test(id)) {
        return withCors(Response.json({ error: "Invalid object key" }, { status: 400 }));
      }
      key = \`workspace/objects/\${kind}/\${id}.bin\`;
    } else {
      return withCors(Response.json({ error: "Not found" }, { status: 404 }));
    }

    if (request.method === "HEAD") {
      const head = await env.BOOKS_BUCKET.head(key);
      if (!head) return withCors(new Response(null, { status: 404 }));
      return withCors(
        new Response(null, {
          status: 200,
          headers: {
            "Content-Length": String(head.size),
            "Content-Type": head.httpMetadata?.contentType || "application/octet-stream",
          },
        })
      );
    }

    if (request.method === "GET") {
      const obj = await env.BOOKS_BUCKET.get(key);
      if (!obj) {
        return withCors(Response.json({ error: "Not found" }, { status: 404 }));
      }
      const headers = {
        "Content-Type": obj.httpMetadata?.contentType || "application/octet-stream",
        "Content-Length": String(obj.size),
      };
      if (isManifest) {
        headers["Cache-Control"] = "no-store";
      }
      return withCors(new Response(obj.body, { status: 200, headers }));
    }

    if (request.method === "PUT") {
      const contentType = request.headers.get("Content-Type") || "application/octet-stream";
      await env.BOOKS_BUCKET.put(key, request.body, {
        httpMetadata: { contentType },
      });
      return withCors(Response.json({ ok: true, key }));
    }

    if (request.method === "DELETE") {
      await env.BOOKS_BUCKET.delete(key);
      return withCors(Response.json({ ok: true, deleted: key }));
    }

    return withCors(Response.json({ error: "Method not allowed" }, { status: 405 }));
    } catch (err) {
      return withCors(
        Response.json(
          { error: err && err.message ? err.message : String(err || "Internal Worker error") },
          { status: 500 }
        )
      );
    }
  },
};
`;

export function normalizeWorkerUrl(rawUrl: string): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";
  return trimmed.replace(/\/+$/, "");
}

export function isBookSyncConfigured(
  config: Pick<BookSyncConfig, "workerUrl" | "token">,
): boolean {
  const url = normalizeWorkerUrl(config.workerUrl);
  const token = (config.token || "").trim();
  return Boolean(url && token && /^https?:\/\//i.test(url));
}

export function loadBookSyncConfig(): BookSyncConfig {
  if (typeof localStorage === "undefined") {
    return { ...DEFAULT_BOOK_SYNC_CONFIG };
  }
  try {
    const raw = localStorage.getItem(BOOK_SYNC_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_BOOK_SYNC_CONFIG };
    const parsed = JSON.parse(raw) as Partial<BookSyncConfig>;
    return {
      workerUrl: typeof parsed.workerUrl === "string" ? parsed.workerUrl : "",
      token: typeof parsed.token === "string" ? parsed.token : "",
      syncMetadata: Boolean(parsed.syncMetadata),
      androidPullTarget:
        parsed.androidPullTarget === "indexeddb" ||
        parsed.androidPullTarget === "android-uri" ||
        parsed.androidPullTarget === "ask"
          ? parsed.androidPullTarget
          : "ask",
      androidPullFolderUri:
        typeof parsed.androidPullFolderUri === "string"
          ? parsed.androidPullFolderUri
          : undefined,
      androidPullFolderName:
        typeof parsed.androidPullFolderName === "string"
          ? parsed.androidPullFolderName
          : undefined,
      lastPushedAt:
        typeof parsed.lastPushedAt === "number" ? parsed.lastPushedAt : null,
      lastPulledAt:
        typeof parsed.lastPulledAt === "number" ? parsed.lastPulledAt : null,
      lastRemoteManifestUpdatedAt:
        typeof parsed.lastRemoteManifestUpdatedAt === "number"
          ? parsed.lastRemoteManifestUpdatedAt
          : null,
    };
  } catch {
    return { ...DEFAULT_BOOK_SYNC_CONFIG };
  }
}

export const BOOK_SYNC_CONFIG_CHANGED_EVENT = "kanso:book-sync-config-changed";

export function saveBookSyncConfig(config: BookSyncConfig): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(BOOK_SYNC_CONFIG_KEY, JSON.stringify(config));
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(BOOK_SYNC_CONFIG_CHANGED_EVENT, { detail: config }),
      );
    }
  } catch {
    // Ignore localStorage quota/private-mode errors
  }
}

function isBuiltInSampleBook(book: BookRecord): boolean {
  return (
    Boolean(book.isBuiltInSample) ||
    book.id === "book-sample-pdf" ||
    book.id === "book-sample-epub"
  );
}

function getBookMimeType(format: BookRecord["format"]): string {
  switch (format) {
    case "epub":
      return "application/epub+zip";
    case "pdf":
      return "application/pdf";
    case "mobi":
    default:
      return "application/x-mobipocket-ebook";
  }
}

export function assertConfigured(config: BookSyncConfig): {
  baseUrl: string;
  token: string;
} {
  const baseUrl = normalizeWorkerUrl(config.workerUrl);
  const token = (config.token || "").trim();
  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) {
    throw new Error(
      "Enter a valid Cloudflare Worker URL starting with https:// (or http://).",
    );
  }
  if (!token) {
    throw new Error("Enter your Cloudflare Worker Bearer Token.");
  }
  return { baseUrl, token };
}

export function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Sync cancelled by user.", "AbortError");
  }
}

interface NativeXhrAdapter {
  xhr: XMLHttpRequest;
  open: (method: string, url: string, async?: boolean) => void;
  setRequestHeader: (name: string, value: string) => void;
  send: (body?: Document | XMLHttpRequestBodyInit | null) => void;
  abort: () => void;
  getResponseHeader: (name: string) => string | null;
}

/**
 * CapacitorHttp patches `window.fetch` and `window.XMLHttpRequest` on Android/iOS,
 * which corrupts binary `Blob` / `Uint8Array` / `ArrayBuffer` bodies via TextDecoder/JSON.
 * Bypass via Capacitor's saved unpatched WebView primitives when present.
 */
export function nativeFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  if (typeof window !== "undefined") {
    const capFetch = (
      window as Window & { CapacitorWebFetch?: typeof fetch }
    ).CapacitorWebFetch;
    if (typeof capFetch === "function") {
      return capFetch.call(window, input, init);
    }
  }
  return fetch(input, init);
}

function createNativeXhr(): NativeXhrAdapter {
  if (typeof window !== "undefined") {
    const capXhr = (
      window as Window & {
        CapacitorWebXMLHttpRequest?: {
          constructor?: new () => XMLHttpRequest;
          open?: (
            method: string,
            url: string | URL,
            async?: boolean,
          ) => void;
          setRequestHeader?: (name: string, value: string) => void;
          send?: (body?: Document | XMLHttpRequestBodyInit | null) => void;
          abort?: () => void;
          getResponseHeader?: (name: string) => string | null;
        };
      }
    ).CapacitorWebXMLHttpRequest;

    if (
      capXhr &&
      typeof capXhr.constructor === "function" &&
      typeof capXhr.open === "function" &&
      typeof capXhr.setRequestHeader === "function" &&
      typeof capXhr.send === "function" &&
      typeof capXhr.abort === "function" &&
      typeof capXhr.getResponseHeader === "function"
    ) {
      const xhr = new capXhr.constructor();
      return {
        xhr,
        open: (method, url, async = true) =>
          capXhr.open!.call(xhr, method, url, async),
        setRequestHeader: (name, value) =>
          capXhr.setRequestHeader!.call(xhr, name, value),
        send: (body) => capXhr.send!.call(xhr, body),
        abort: () => capXhr.abort!.call(xhr),
        getResponseHeader: (name) => capXhr.getResponseHeader!.call(xhr, name),
      };
    }
  }

  const xhr = new XMLHttpRequest();
  return {
    xhr,
    open: (method, url, async = true) => xhr.open(method, url, async),
    setRequestHeader: (name, value) => xhr.setRequestHeader(name, value),
    send: (body) => xhr.send(body),
    abort: () => xhr.abort(),
    getResponseHeader: (name) => xhr.getResponseHeader(name),
  };
}

export async function computeStringHash(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return computeSha256Hex(copy.buffer);
}

function createEmptyManifest(): R2Manifest {
  return {
    version: 1,
    updatedAt: 0,
    files: {},
    covers: {},
    library: null,
  };
}

export interface WorkerCapabilities {
  ok: boolean;
  workspaceV1: boolean;
  directR2: boolean;
  multipart: boolean;
}

async function readStreamBytes(
  stream: ReadableStream<Uint8Array>,
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

export async function compressManifestJson(jsonText: string): Promise<{
  body: Blob;
  contentType: string;
}> {
  const rawBytes = new TextEncoder().encode(jsonText);
  if (typeof CompressionStream !== "undefined") {
    try {
      const cs = new CompressionStream("gzip");
      const readPromise = readStreamBytes(cs.readable);
      const writer = cs.writable.getWriter();
      const copy = new Uint8Array(rawBytes.byteLength);
      copy.set(rawBytes);
      await writer.write(copy);
      await writer.close();
      const compressed = await readPromise;
      const outBuf = new Uint8Array(compressed.byteLength);
      outBuf.set(compressed);
      return {
        body: new Blob([outBuf.buffer], { type: "application/gzip" }),
        contentType: "application/gzip",
      };
    } catch {
      // Fallback to raw JSON below
    }
  }
  const rawBuf = new Uint8Array(rawBytes.byteLength);
  rawBuf.set(rawBytes);
  return {
    body: new Blob([rawBuf.buffer], { type: "application/json" }),
    contentType: "application/json",
  };
}

export async function decodeManifestResponse(res: Response): Promise<string> {
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.byteLength === 0) {
    return "";
  }
  const contentType = (res.headers.get("Content-Type") || "").toLowerCase();
  const isGzipMagic =
    bytes.byteLength >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

  if (isGzipMagic) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error(
        "This browser cannot decompress gzip R2 book manifests (DecompressionStream unsupported).",
      );
    }
    try {
      const ds = new DecompressionStream("gzip");
      const readPromise = readStreamBytes(ds.readable);
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      await writer.write(copy);
      await writer.close();
      const out = await readPromise;
      return new TextDecoder().decode(out);
    } catch (err) {
      throw new Error(
        `CORRUPT_R2_GZIP_MANIFEST: The R2 book manifest has invalid gzip data (${err instanceof Error ? err.message : "decompression failed"}). Update mobile app and Push Books from your source device to repair it.`,
      );
    }
  }

  const rawText = new TextDecoder().decode(bytes);
  const trimmed = rawText.trim();
  if (trimmed === "{}" && contentType.includes("gzip")) {
    throw new Error(
      "CORRUPT_R2_GZIP_MANIFEST: The R2 book manifest is corrupted (an empty '{}' placeholder was uploaded as gzip by CapacitorHttp). Update the mobile app and Push Books from your source device to repair it.",
    );
  }
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return rawText;
  }
  if (contentType.includes("gzip")) {
    throw new Error(
      "CORRUPT_R2_GZIP_MANIFEST: The compressed data was not valid (incorrect gzip header). Update the mobile app and Push Books from your source device to repair it.",
    );
  }
  return rawText;
}

export async function fetchWorkerCapabilities(
  config: BookSyncConfig,
  signal?: AbortSignal,
): Promise<WorkerCapabilities> {
  const { baseUrl, token } = assertConfigured(config);
  try {
    const res = await nativeFetch(`${baseUrl}/health`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal,
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error("Cloudflare Worker rejected the token (401 Unauthorized).");
    }
    if (!res.ok) {
      return { ok: true, workspaceV1: false, directR2: false, multipart: false };
    }
    const json = (await res.json()) as Partial<WorkerCapabilities> | null;
    return {
      ok: Boolean(json?.ok ?? true),
      workspaceV1: Boolean(json?.workspaceV1),
      directR2: Boolean(json?.directR2),
      multipart: Boolean(json?.multipart),
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    if (err instanceof Error && err.message.includes("401")) throw err;
    return { ok: true, workspaceV1: false, directR2: false, multipart: false };
  }
}

export async function testR2BookSyncConnection(
  config: BookSyncConfig,
): Promise<{
  ok: true;
  fileCount: number;
  hasLibrarySnapshot: boolean;
  directR2: boolean;
  multipart: boolean;
}> {
  const [manifest, caps] = await Promise.all([
    fetchR2Manifest(config),
    fetchWorkerCapabilities(config),
  ]);
  return {
    ok: true,
    fileCount: Object.keys(manifest.files).length,
    hasLibrarySnapshot: Boolean(manifest.library),
    directR2: caps.directR2,
    multipart: caps.multipart,
  };
}

export async function fetchR2Manifest(
  config: BookSyncConfig,
  signal?: AbortSignal,
  options?: { allowCorruptFallback?: boolean },
): Promise<R2Manifest> {
  const { baseUrl, token } = assertConfigured(config);
  const res = await nativeFetch(`${baseUrl}/manifest`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
    signal,
  });

  if (res.status === 404) {
    return createEmptyManifest();
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error("Cloudflare Worker rejected the token (401 Unauthorized).");
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch R2 manifest (${res.status}).`);
  }

  let parsed: Partial<R2Manifest> | null = null;
  try {
    const text = await decodeManifestResponse(res);
    parsed = text ? (JSON.parse(text) as Partial<R2Manifest> | null) : null;
  } catch (err) {
    if (options?.allowCorruptFallback) {
      console.warn(
        "[BookSync] Recovering from corrupted R2 manifest by treating remote manifest as empty:",
        err,
      );
      return createEmptyManifest();
    }
    if (err instanceof Error) {
      throw new Error(err.message.replace(/^CORRUPT_R2_GZIP_MANIFEST:\s*/, ""));
    }
    throw err;
  }

  if (!parsed || typeof parsed !== "object") {
    return createEmptyManifest();
  }

  return {
    version: 1,
    updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    files:
      parsed.files && typeof parsed.files === "object" ? parsed.files : {},
    covers:
      parsed.covers && typeof parsed.covers === "object" ? parsed.covers : {},
    library: parsed.library ?? null,
  };
}

async function saveR2Manifest(
  config: BookSyncConfig,
  manifest: R2Manifest,
  signal?: AbortSignal,
): Promise<void> {
  const { baseUrl, token } = assertConfigured(config);
  const compressed = await compressManifestJson(JSON.stringify(manifest));
  const res = await nativeFetch(`${baseUrl}/manifest`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": compressed.contentType,
    },
    body: compressed.body,
    signal,
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error("Cloudflare Worker rejected the token (401 Unauthorized).");
  }
  if (!res.ok) {
    throw new Error(`Failed to update R2 manifest (${res.status}).`);
  }
}

export interface PresignRequestItem {
  target: "file" | "cover";
  key: string;
  method: "PUT" | "GET";
  expiresIn?: number;
}

const PRESIGN_BATCH_LIMIT = 80;

export async function requestPresignedUrlsBatch(
  config: BookSyncConfig,
  items: PresignRequestItem[],
  signal?: AbortSignal,
): Promise<string[]> {
  if (items.length === 0) return [];
  const { baseUrl, token } = assertConfigured(config);
  const urls: string[] = [];

  for (let i = 0; i < items.length; i += PRESIGN_BATCH_LIMIT) {
    assertNotAborted(signal);
    const chunk = items.slice(i, i + PRESIGN_BATCH_LIMIT);
    const res = await nativeFetch(`${baseUrl}/presign`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ items: chunk }),
      signal,
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error("Cloudflare Worker rejected the token (401 Unauthorized).");
    }
    if (!res.ok) {
      throw new Error(`Failed to obtain presigned R2 URLs (${res.status}).`);
    }
    const parsed = (await res.json()) as { urls?: string[] };
    if (!Array.isArray(parsed?.urls) || parsed.urls.length !== chunk.length) {
      throw new Error("Worker returned an invalid presigned URL batch.");
    }
    urls.push(...parsed.urls);
  }

  return urls;
}

export function uploadBinaryWithProgress(
  url: string,
  token: string | null,
  data: ArrayBuffer | Uint8Array,
  contentType: string | null,
  onProgress: (loadedBytes: number) => void,
  signal?: AbortSignal,
  options?: { isDirectR2?: boolean },
): Promise<{ etag: string | null }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Sync cancelled by user.", "AbortError"));
      return;
    }

    const nativeXhr = createNativeXhr();
    const { xhr } = nativeXhr;
    nativeXhr.open("PUT", url, true);
    if (token) {
      nativeXhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }
    if (contentType) {
      nativeXhr.setRequestHeader("Content-Type", contentType);
    }

    const onAbort = () => {
      try {
        nativeXhr.abort();
      } catch {
        // Ignore abort errors
      }
    };

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(ev.loaded);
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(data.byteLength);
        const etag =
          nativeXhr.getResponseHeader("ETag") ||
          nativeXhr.getResponseHeader("etag") ||
          null;
        resolve({ etag });
      } else if (xhr.status === 401 || xhr.status === 403) {
        reject(
          new Error(
            options?.isDirectR2
              ? "R2 rejected the presigned upload (401/403). Verify R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ACCOUNT_ID, and R2_BUCKET_NAME on your Worker."
              : "Cloudflare Worker rejected the token (401 Unauthorized).",
          ),
        );
      } else {
        reject(new Error(`Upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      if (options?.isDirectR2) {
        reject(
          new Error(
            `Direct upload to R2 was blocked or dropped (check R2 Bucket CORS Policy allows origin ${typeof window !== "undefined" ? window.location.origin : "*"}, PUT/GET/HEAD, Content-Type header, and ExposeHeaders: ["ETag"]).`,
          ),
        );
      } else {
        reject(new Error("Network error while uploading book file to R2."));
      }
    };

    xhr.onabort = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("Sync cancelled by user.", "AbortError"));
    };

    const payloadBytes =
      data instanceof ArrayBuffer
        ? data
        : new Uint8Array(data).buffer;
    nativeXhr.send(payloadBytes);
  });
}

export function downloadBinaryWithProgress(
  url: string,
  token: string | null,
  expectedSize: number,
  onProgress: (loadedBytes: number) => void,
  signal?: AbortSignal,
  options?: { isDirectR2?: boolean },
): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Sync cancelled by user.", "AbortError"));
      return;
    }

    const nativeXhr = createNativeXhr();
    const { xhr } = nativeXhr;
    nativeXhr.open("GET", url, true);
    xhr.responseType = "arraybuffer";
    if (token) {
      nativeXhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }

    const onAbort = () => {
      try {
        nativeXhr.abort();
      } catch {
        // Ignore abort errors
      }
    };

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.onprogress = (ev) => {
      const cap = ev.lengthComputable
        ? ev.total
        : expectedSize > 0
          ? expectedSize
          : ev.loaded;
      onProgress(Math.min(ev.loaded, cap));
    };

    xhr.onload = () => {
      signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        const buf = xhr.response as ArrayBuffer;
        onProgress(buf?.byteLength ?? expectedSize);
        resolve(buf);
      } else if (xhr.status === 404) {
        reject(new Error("Book file not found in R2 bucket (404)."));
      } else if (xhr.status === 401 || xhr.status === 403) {
        reject(
          new Error(
            options?.isDirectR2
              ? "R2 rejected the presigned download (401/403). Verify R2 S3 credentials on your Worker."
              : "Cloudflare Worker rejected the token (401 Unauthorized).",
          ),
        );
      } else {
        reject(new Error(`Download failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      if (options?.isDirectR2) {
        reject(
          new Error(
            `Direct download from R2 was blocked or dropped (check R2 Bucket CORS Policy allows origin ${typeof window !== "undefined" ? window.location.origin : "*"} and GET/HEAD).`,
          ),
        );
      } else {
        reject(new Error("Network error while downloading book file from R2."));
      }
    };

    xhr.onabort = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("Sync cancelled by user.", "AbortError"));
    };

    nativeXhr.send();
  });
}

const MULTIPART_THRESHOLD_BYTES = 16 * 1024 * 1024;
const MULTIPART_PART_SIZE_BYTES = 8 * 1024 * 1024;
const MULTIPART_PART_CONCURRENCY = 3;

export async function uploadBookMultipartDirect(
  config: BookSyncConfig,
  fileHash: string,
  buffer: ArrayBuffer,
  contentType: string,
  onProgress: (loadedBytes: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const { baseUrl, token } = assertConfigured(config);
  const totalBytes = buffer.byteLength;
  const partCount = Math.ceil(totalBytes / MULTIPART_PART_SIZE_BYTES);

  const createRes = await nativeFetch(`${baseUrl}/multipart/create`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      hash: fileHash,
      contentType,
      partCount,
    }),
    signal,
  });

  if (!createRes.ok) {
    throw new Error(`Failed to initialize R2 multipart upload (${createRes.status}).`);
  }

  const created = (await createRes.json()) as {
    uploadId?: string;
    partUrls?: string[];
  };
  const uploadId = created.uploadId;
  const partUrls = created.partUrls;
  if (!uploadId || !Array.isArray(partUrls) || partUrls.length !== partCount) {
    throw new Error("Worker returned invalid multipart upload initialization data.");
  }

  const partLoaded = new Array<number>(partCount).fill(0);
  const uploadedParts: Array<{ partNumber: number; etag: string }> = [];

  const emitSum = () => {
    let sum = 0;
    for (let i = 0; i < partLoaded.length; i++) sum += partLoaded[i];
    onProgress(Math.min(sum, totalBytes));
  };

  try {
    const partIndices = Array.from({ length: partCount }, (_, i) => i);
    await runWithConcurrency(
      partIndices,
      MULTIPART_PART_CONCURRENCY,
      signal,
      async (partIdx, _poolIdx, workerSignal) => {
        const start = partIdx * MULTIPART_PART_SIZE_BYTES;
        const end = Math.min(start + MULTIPART_PART_SIZE_BYTES, totalBytes);
        const slice = buffer.slice(start, end);
        const partNumber = partIdx + 1;

        const { etag } = await uploadBinaryWithProgress(
          partUrls[partIdx],
          null,
          slice,
          null,
          (loaded) => {
            partLoaded[partIdx] = Math.min(loaded, slice.byteLength);
            emitSum();
          },
          workerSignal,
          { isDirectR2: true },
        );

        if (!etag) {
          throw new Error(
            'R2 CORS policy must include "ExposeHeaders": ["ETag"] for multipart uploads.',
          );
        }

        partLoaded[partIdx] = slice.byteLength;
        emitSum();
        uploadedParts.push({ partNumber, etag });
      },
    );

    uploadedParts.sort((a, b) => a.partNumber - b.partNumber);
    const completeRes = await nativeFetch(`${baseUrl}/multipart/complete`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        hash: fileHash,
        uploadId,
        parts: uploadedParts,
      }),
      signal,
    });
    if (!completeRes.ok) {
      const errBody = (await completeRes.json().catch(() => null)) as {
        error?: string;
      } | null;
      const detail = errBody?.error ? `: ${errBody.error}` : "";
      throw new Error(
        `Failed to complete R2 multipart upload (${completeRes.status})${detail}`,
      );
    }
    onProgress(totalBytes);
  } catch (err) {
    void nativeFetch(`${baseUrl}/multipart/abort`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ hash: fileHash, uploadId }),
    }).catch(() => {});
    throw err;
  }
}

export async function putCoverToR2(
  config: BookSyncConfig,
  coverKey: string,
  coverDataUrl: string,
  signal?: AbortSignal,
  presignedPutUrl?: string,
): Promise<void> {
  if (presignedPutUrl) {
    const res = await nativeFetch(presignedPutUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
      body: coverDataUrl,
      signal,
    });
    if (!res.ok) {
      throw new Error(`Failed to upload cover directly to R2 (${res.status}).`);
    }
    return;
  }

  const { baseUrl, token } = assertConfigured(config);
  const res = await nativeFetch(`${baseUrl}/covers/${encodeURIComponent(coverKey)}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "text/plain; charset=utf-8",
    },
    body: coverDataUrl,
    signal,
  });
  if (!res.ok) {
    throw new Error(`Failed to upload cover (${res.status}).`);
  }
}

export async function getCoverFromR2(
  config: BookSyncConfig,
  coverKey: string,
  signal?: AbortSignal,
  presignedGetUrl?: string,
): Promise<string | null> {
  const fetchViaWorker = () => {
    const { baseUrl, token } = assertConfigured(config);
    return nativeFetch(`${baseUrl}/covers/${encodeURIComponent(coverKey)}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
  };

  let res: Response;
  if (presignedGetUrl) {
    try {
      const directRes = await nativeFetch(presignedGetUrl, {
        method: "GET",
        signal,
      });
      if (directRes.ok || directRes.status === 404) {
        res = directRes;
      } else {
        res = await fetchViaWorker();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      res = await fetchViaWorker();
    }
  } else {
    res = await fetchViaWorker();
  }

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Failed to download cover (${res.status}).`);
  }
  const trimmed = (await res.text()).trim();
  return trimmed.startsWith("data:") || /^https?:\/\//i.test(trimmed)
    ? trimmed
    : null;
}

export async function deleteObjectFromR2(
  config: BookSyncConfig,
  path: string,
): Promise<void> {
  const { baseUrl, token } = assertConfigured(config);
  const res = await nativeFetch(`${baseUrl}${path}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Failed to delete ${path} from R2 (${res.status}).`);
  }
}

const BOOK_UPLOAD_CONCURRENCY_PROXY = 4;
const BOOK_UPLOAD_CONCURRENCY_DIRECT = 6;
const BOOK_DOWNLOAD_CONCURRENCY_DIRECT = 3;
const COVER_UPLOAD_CONCURRENCY_PROXY = 8;
const COVER_UPLOAD_CONCURRENCY_DIRECT = 12;
const COVER_DOWNLOAD_CONCURRENCY_DIRECT = 10;
const MANIFEST_CHECKPOINT_INTERVAL = 15;

export async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  signal: AbortSignal | undefined,
  worker: (item: T, index: number, workerSignal: AbortSignal) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  assertNotAborted(signal);

  const poolController = new AbortController();
  const onParentAbort = () => poolController.abort();
  if (signal) {
    if (signal.aborted) {
      poolController.abort();
    } else {
      signal.addEventListener("abort", onParentAbort, { once: true });
    }
  }

  let nextIndex = 0;
  let firstError: unknown = null;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));

  const runSlot = async () => {
    while (true) {
      if (firstError !== null || poolController.signal.aborted) return;
      const idx = nextIndex;
      nextIndex += 1;
      if (idx >= items.length) return;
      try {
        await worker(items[idx], idx, poolController.signal);
      } catch (err) {
        if (firstError === null) {
          firstError = err;
          poolController.abort();
        }
        return;
      }
    }
  };

  try {
    await Promise.all(Array.from({ length: workerCount }, () => runSlot()));
    if (firstError !== null) {
      if (signal?.aborted) {
        assertNotAborted(signal);
      }
      throw firstError;
    }
    assertNotAborted(signal);
  } finally {
    signal?.removeEventListener("abort", onParentAbort);
  }
}

export function computeLocalBookConflictCounts(
  snapshot: BookSyncSnapshotInput,
): BookSyncConflictCounts {
  const nonSampleBooks = snapshot.books.filter((b) => !isBuiltInSampleBook(b));
  const files = nonSampleBooks.filter(
    (b) => Boolean(b.fileHash) || b.storageMode === "indexeddb" || b.storageMode === "android-uri",
  ).length;
  return {
    books: nonSampleBooks.length,
    files,
    folders: snapshot.libraryFolders.length,
    highlights: snapshot.bookHighlights.length,
  };
}

export async function inspectBookPushConflict(
  snapshot: BookSyncSnapshotInput,
  config: BookSyncConfig,
  signal?: AbortSignal,
): Promise<{ conflict: BookPushConflictInfo | null; manifest: R2Manifest }> {
  const manifest = await fetchR2Manifest(config, signal, {
    allowCorruptFallback: true,
  });
  const remoteFileCount = Object.keys(manifest.files).length;
  const remoteLib = manifest.library ?? null;
  const hasCloudBackup =
    manifest.updatedAt > 0 ||
    remoteFileCount > 0 ||
    Boolean(remoteLib && remoteLib.books.length > 0);

  if (!hasCloudBackup) {
    return { conflict: null, manifest };
  }

  const fallbackLastSync = Math.max(
    config.lastPushedAt ?? 0,
    config.lastPulledAt ?? 0,
  );
  const knownRemoteMs =
    typeof config.lastRemoteManifestUpdatedAt === "number" &&
    config.lastRemoteManifestUpdatedAt > 0
      ? config.lastRemoteManifestUpdatedAt
      : fallbackLastSync > 0
        ? fallbackLastSync
        : null;

  const cloudCounts: BookSyncConflictCounts = {
    books: remoteLib ? remoteLib.books.length : remoteFileCount,
    files: remoteFileCount,
    folders: remoteLib ? remoteLib.libraryFolders.length : 0,
    highlights: remoteLib ? remoteLib.bookHighlights.length : 0,
  };
  const localCounts = computeLocalBookConflictCounts(snapshot);

  if (knownRemoteMs === null) {
    return {
      manifest,
      conflict: {
        reason: "fresh-device",
        cloudUpdatedAt: manifest.updatedAt > 0 ? manifest.updatedAt : null,
        localLastSyncedAt: null,
        cloudCounts,
        localCounts,
        manifest,
      },
    };
  }

  if (manifest.updatedAt > knownRemoteMs + 1000) {
    return {
      manifest,
      conflict: {
        reason: "remote-newer",
        cloudUpdatedAt: manifest.updatedAt,
        localLastSyncedAt: knownRemoteMs,
        cloudCounts,
        localCounts,
        manifest,
      },
    };
  }

  return { conflict: null, manifest };
}

export async function pushLibraryToR2(
  snapshot: BookSyncSnapshotInput,
  config: BookSyncConfig,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: BookSyncProgress) => void;
    onBookHashResolved?: (bookId: string, fileHash: string) => void;
    prefetchedManifest?: R2Manifest;
  },
): Promise<BookPushResult> {
  const { signal, onProgress, onBookHashResolved, prefetchedManifest } =
    options ?? {};
  const { baseUrl, token } = assertConfigured(config);
  assertNotAborted(signal);

  onProgress?.({
    direction: "push",
    phase: "checking",
    message: "Checking R2 manifest and local book files...",
    currentItem: 0,
    totalItems: 0,
    bytesTransferred: 0,
    totalBytes: 0,
  });

  const [manifest, availability, workerCaps] = await Promise.all([
    prefetchedManifest
      ? Promise.resolve({
          ...prefetchedManifest,
          files: { ...prefetchedManifest.files },
          covers: { ...prefetchedManifest.covers },
        })
      : fetchR2Manifest(config, signal, { allowCorruptFallback: true }),
    auditLocalBookAvailability(snapshot.books),
    fetchWorkerCapabilities(config, signal),
  ]);
  assertNotAborted(signal);

  const useDirectR2 = workerCaps.directR2;
  const useMultipart = workerCaps.directR2 && workerCaps.multipart;

  const nonSampleBooks = snapshot.books.filter((b) => !isBuiltInSampleBook(b));
  const resolvedFileHashes: Record<string, string> = {};

  type BookUploadJob =
    | {
        kind: "known-hash";
        book: BookRecord;
        fileHash: string;
        estimatedSize: number;
      }
    | {
        kind: "needs-hash";
        book: BookRecord;
        estimatedSize: number;
      };

  const uploadJobs: BookUploadJob[] = [];
  const claimedHashes = new Set<string>();
  const bookHashByBookId = new Map<string, string>();
  let skippedDuplicateFilesCount = 0;

  // Plan uploads without reading book bytes into RAM upfront
  for (const book of nonSampleBooks) {
    assertNotAborted(signal);
    if (!availability.localAvailableIds.has(book.id)) {
      if (book.fileHash) {
        bookHashByBookId.set(book.id, book.fileHash);
      }
      continue;
    }

    const knownHash = book.fileHash?.trim() || "";
    if (knownHash) {
      bookHashByBookId.set(book.id, knownHash);
      if (manifest.files[knownHash] || claimedHashes.has(knownHash)) {
        skippedDuplicateFilesCount += 1;
        continue;
      }
      claimedHashes.add(knownHash);
      uploadJobs.push({
        kind: "known-hash",
        book,
        fileHash: knownHash,
        estimatedSize: Math.max(0, book.fileSize || 0),
      });
    } else {
      uploadJobs.push({
        kind: "needs-hash",
        book,
        estimatedSize: Math.max(0, book.fileSize || 0),
      });
    }
  }

  // Deduplicated cover uploads (only when metadata sync is enabled)
  interface QueuedCoverUpload {
    coverKey: string;
    coverDataUrl: string;
  }
  const coverKeyByBookId = new Map<string, string>();
  const queuedCovers: QueuedCoverUpload[] = [];
  const queuedCoverSet = new Set<string>();

  if (config.syncMetadata) {
    const coverEntries = await Promise.all(
      nonSampleBooks.map(async (book) => {
        if (!book.coverDataUrl) return null;
        const resolvedCover = await resolveBookCoverDataUrl(book.coverDataUrl);
        if (!resolvedCover) return null;
        const coverKey = await computeStringHash(resolvedCover);
        return { bookId: book.id, coverKey, coverDataUrl: resolvedCover };
      }),
    );
    assertNotAborted(signal);
    for (const entry of coverEntries) {
      if (!entry) continue;
      coverKeyByBookId.set(entry.bookId, entry.coverKey);
      if (!manifest.covers[entry.coverKey] && !queuedCoverSet.has(entry.coverKey)) {
        queuedCoverSet.add(entry.coverKey);
        queuedCovers.push({
          coverKey: entry.coverKey,
          coverDataUrl: entry.coverDataUrl,
        });
      }
    }
  }

  const totalItems =
    uploadJobs.length + queuedCovers.length + (config.syncMetadata ? 1 : 0);

  // Batch-presign small known-hash book PUT URLs and cover PUT URLs in 1-2 fast calls
  const presignedFilePutUrls = new Map<string, string>();
  const presignedCoverPutUrls = new Map<string, string>();

  if (useDirectR2) {
    const presignItems: PresignRequestItem[] = [];
    for (const job of uploadJobs) {
      if (
        job.kind === "known-hash" &&
        job.estimatedSize <= MULTIPART_THRESHOLD_BYTES
      ) {
        presignItems.push({
          target: "file",
          key: job.fileHash,
          method: "PUT",
        });
      }
    }
    for (const cov of queuedCovers) {
      presignItems.push({
        target: "cover",
        key: cov.coverKey,
        method: "PUT",
      });
    }
    if (presignItems.length > 0) {
      const signedUrls = await requestPresignedUrlsBatch(
        config,
        presignItems,
        signal,
      );
      presignItems.forEach((item, idx) => {
        if (item.target === "file") {
          presignedFilePutUrls.set(item.key, signedUrls[idx]);
        } else {
          presignedCoverPutUrls.set(item.key, signedUrls[idx]);
        }
      });
    }
  }

  const jobProgress = uploadJobs.map((job) => ({
    loaded: 0,
    total: job.estimatedSize,
  }));
  const activeTitles = new Map<number, string>();
  let finishedJobCount = 0;
  let uploadedFilesCount = 0;
  let uploadedCoversCount = 0;
  let lastProgressEmitAt = 0;

  let unsavedManifestFiles = 0;
  let checkpointChain: Promise<void> = Promise.resolve();
  const enqueueManifestCheckpoint = () => {
    if (signal?.aborted) return;
    const snapshotManifest: R2Manifest = {
      ...manifest,
      updatedAt: Date.now(),
      files: { ...manifest.files },
      covers: { ...manifest.covers },
    };
    checkpointChain = checkpointChain
      .then(async () => {
        if (signal?.aborted) return;
        await saveR2Manifest(config, snapshotManifest, signal);
      })
      .catch(() => {
        // Ignore non-fatal checkpoint failures; final manifest save is authoritative
      });
  };

  const computeByteTotals = () => {
    let bytesTransferred = 0;
    let totalBytes = 0;
    for (const p of jobProgress) {
      bytesTransferred += p.loaded;
      totalBytes += p.total;
    }
    return { bytesTransferred, totalBytes };
  };

  const emitBookUploadProgress = (
    latestTitle?: string,
    force = false,
  ): void => {
    if (!onProgress) return;
    const now = Date.now();
    if (!force && now - lastProgressEmitAt < 80) return;
    lastProgressEmitAt = now;

    const { bytesTransferred, totalBytes } = computeByteTotals();
    const activeCount = activeTitles.size;
    const currentItem = Math.min(
      uploadJobs.length,
      finishedJobCount + activeCount,
    );

    let message: string;
    if (activeCount > 1) {
      message = `Uploading ${activeCount} books (${finishedJobCount}/${uploadJobs.length})...`;
    } else if (latestTitle) {
      message = `Uploading "${latestTitle}"...`;
    } else {
      const firstActive = activeTitles.values().next().value;
      message = firstActive
        ? `Uploading "${firstActive}"...`
        : `Uploading books (${finishedJobCount}/${uploadJobs.length})...`;
    }

    onProgress({
      direction: "push",
      phase: "uploading",
      message,
      currentItem,
      totalItems,
      currentBookTitle: latestTitle,
      bytesTransferred,
      totalBytes,
    });
  };

  try {
    await runWithConcurrency(
      uploadJobs,
      useDirectR2 ? BOOK_UPLOAD_CONCURRENCY_DIRECT : BOOK_UPLOAD_CONCURRENCY_PROXY,
      signal,
      async (job, jobIdx, workerSignal) => {
        activeTitles.set(jobIdx, job.book.title);
        emitBookUploadProgress(job.book.title, true);

        // Read/stream book bytes only when this upload slot starts
        let buffer: ArrayBuffer | null = await resolveBookFileBuffer(job.book);
        assertNotAborted(workerSignal);

        let fileHash = "";
        let claimedHere = false;

        try {
          if (job.kind === "known-hash") {
            fileHash = job.fileHash;
          } else {
            fileHash = await computeSha256Hex(buffer);
            assertNotAborted(workerSignal);
            resolvedFileHashes[job.book.id] = fileHash;
            bookHashByBookId.set(job.book.id, fileHash);
            onBookHashResolved?.(job.book.id, fileHash);

            if (manifest.files[fileHash] || claimedHashes.has(fileHash)) {
              buffer = null;
              jobProgress[jobIdx] = { loaded: 0, total: 0 };
              skippedDuplicateFilesCount += 1;
              finishedJobCount += 1;
              activeTitles.delete(jobIdx);
              emitBookUploadProgress(undefined, true);
              return;
            }
            claimedHashes.add(fileHash);
            claimedHere = true;
          }

          const byteLength = buffer.byteLength;
          jobProgress[jobIdx] = { loaded: 0, total: byteLength };
          emitBookUploadProgress(job.book.title, true);

          const mimeType = getBookMimeType(job.book.format);

          if (useMultipart && byteLength > MULTIPART_THRESHOLD_BYTES) {
            await uploadBookMultipartDirect(
              config,
              fileHash,
              buffer,
              mimeType,
              (loaded) => {
                jobProgress[jobIdx].loaded = Math.min(loaded, byteLength);
                emitBookUploadProgress(job.book.title, false);
              },
              workerSignal,
            );
          } else if (useDirectR2) {
            let directUrl = presignedFilePutUrls.get(fileHash);
            if (!directUrl) {
              const [signed] = await requestPresignedUrlsBatch(
                config,
                [{ target: "file", key: fileHash, method: "PUT" }],
                workerSignal,
              );
              directUrl = signed;
            }
            await uploadBinaryWithProgress(
              directUrl,
              null,
              buffer,
              mimeType,
              (loaded) => {
                jobProgress[jobIdx].loaded = Math.min(loaded, byteLength);
                emitBookUploadProgress(job.book.title, false);
              },
              workerSignal,
              { isDirectR2: true },
            );
          } else {
            await uploadBinaryWithProgress(
              `${baseUrl}/files/${encodeURIComponent(fileHash)}`,
              token,
              buffer,
              mimeType,
              (loaded) => {
                jobProgress[jobIdx].loaded = Math.min(loaded, byteLength);
                emitBookUploadProgress(job.book.title, false);
              },
              workerSignal,
            );
          }

          buffer = null;

          manifest.files[fileHash] = {
            fileHash,
            size: byteLength,
            format: job.book.format,
            fileName: job.book.fileName,
            uploadedAt: Date.now(),
          };
          jobProgress[jobIdx] = { loaded: byteLength, total: byteLength };
          finishedJobCount += 1;
          uploadedFilesCount += 1;
          unsavedManifestFiles += 1;
          activeTitles.delete(jobIdx);
          emitBookUploadProgress(job.book.title, true);

          if (
            uploadJobs.length > MANIFEST_CHECKPOINT_INTERVAL &&
            unsavedManifestFiles >= MANIFEST_CHECKPOINT_INTERVAL
          ) {
            unsavedManifestFiles = 0;
            enqueueManifestCheckpoint();
          }
        } catch (err) {
          buffer = null;
          activeTitles.delete(jobIdx);
          if (claimedHere && fileHash) {
            claimedHashes.delete(fileHash);
          }
          throw err;
        }
      },
    );
  } catch (err) {
    await checkpointChain.catch(() => {});
    if (unsavedManifestFiles > 0) {
      const partialManifest: R2Manifest = {
        ...manifest,
        updatedAt: Date.now(),
        files: { ...manifest.files },
        covers: { ...manifest.covers },
      };
      await saveR2Manifest(config, partialManifest).catch(() => {});
    }
    throw err;
  }
  await checkpointChain.catch(() => {});

  const finalByteTotals = computeByteTotals();
  const totalFileBytes = finalByteTotals.totalBytes;

  if (queuedCovers.length > 0) {
    let completedCovers = 0;
    onProgress?.({
      direction: "push",
      phase: "uploading",
      message: `Uploading book covers (0/${queuedCovers.length})...`,
      currentItem: uploadJobs.length,
      totalItems,
      bytesTransferred: totalFileBytes,
      totalBytes: totalFileBytes,
    });

    await runWithConcurrency(
      queuedCovers,
      useDirectR2 ? COVER_UPLOAD_CONCURRENCY_DIRECT : COVER_UPLOAD_CONCURRENCY_PROXY,
      signal,
      async (cov, _idx, workerSignal) => {
        await putCoverToR2(
          config,
          cov.coverKey,
          cov.coverDataUrl,
          workerSignal,
          presignedCoverPutUrls.get(cov.coverKey),
        );
        manifest.covers[cov.coverKey] = {
          coverKey: cov.coverKey,
          size: cov.coverDataUrl.length,
          contentType: "text/plain; charset=utf-8",
          uploadedAt: Date.now(),
        };
        completedCovers += 1;
        uploadedCoversCount += 1;
        onProgress?.({
          direction: "push",
          phase: "uploading",
          message: `Uploading book covers (${completedCovers}/${queuedCovers.length})...`,
          currentItem: uploadJobs.length + completedCovers,
          totalItems,
          bytesTransferred: totalFileBytes,
          totalBytes: totalFileBytes,
        });
      },
    );
  }

  const now = Date.now();
  manifest.updatedAt = now;

  if (config.syncMetadata) {
    onProgress?.({
      direction: "push",
      phase: "metadata",
      message: "Syncing Library metadata, folders & annotations...",
      currentItem: totalItems,
      totalItems,
      bytesTransferred: totalFileBytes,
      totalBytes: totalFileBytes,
    });

    const sanitizedBooks: R2SyncedBookMeta[] = nonSampleBooks.map((book) => {
      const {
        coverDataUrl: _inlineCover,
        storageMode: _localMode,
        externalUri: _localUri,
        ...rest
      } = book;
      const resolvedHash = bookHashByBookId.get(book.id) ?? book.fileHash;
      return {
        ...rest,
        fileHash: resolvedHash,
        coverKey: coverKeyByBookId.get(book.id) ?? null,
      };
    });

    // Preserve tombstones older than 90 days pruned, minus any book ID active locally
    const cutoff = now - 90 * 24 * 60 * 60 * 1000;
    const localBookIdSet = new Set(sanitizedBooks.map((b) => b.id));
    const preservedDeletedIds: Record<string, number> = {};
    if (manifest.library?.deletedBookIds) {
      for (const [id, deletedAt] of Object.entries(
        manifest.library.deletedBookIds,
      )) {
        if (deletedAt >= cutoff && !localBookIdSet.has(id)) {
          preservedDeletedIds[id] = deletedAt;
        }
      }
    }

    manifest.library = {
      updatedAt: now,
      books: sanitizedBooks,
      libraryFolders: snapshot.libraryFolders,
      libraryCategories: snapshot.libraryCategories,
      libraryViewFolders: snapshot.libraryViewFolders,
      bookBookmarks: snapshot.bookBookmarks,
      bookHighlights: snapshot.bookHighlights,
      deletedBookIds: preservedDeletedIds,
    };
  }

  await saveR2Manifest(config, manifest, signal);

  onProgress?.({
    direction: "push",
    phase: "done",
    message: "Book sync push complete",
    currentItem: totalItems,
    totalItems,
    bytesTransferred: totalFileBytes,
    totalBytes: totalFileBytes,
  });

  return {
    uploadedFilesCount,
    skippedDuplicateFilesCount,
    uploadedCoversCount,
    metadataSynced: config.syncMetadata,
    resolvedFileHashes,
    updatedAt: now,
  };
}

function mergeLibraryMetadataFromManifest(
  local: BookSyncSnapshotInput,
  remoteLib: R2ManifestLibrary,
): {
  mergedBooks: BookRecord[];
  mergedFolders: FolderRecord[];
  mergedCategories: CategoryRecord[];
  mergedViewFolders: ViewFolderRecord[];
  mergedBookmarks: BookmarkRecord[];
  mergedHighlights: HighlightRecord[];
  neededCovers: Array<{ bookId: string; coverKey: string }>;
  idRemap: Map<string, string>;
} {
  const sampleBooks = local.books.filter(isBuiltInSampleBook);
  const localNonSample = local.books.filter((b) => !isBuiltInSampleBook(b));

  const localById = new Map(localNonSample.map((b) => [b.id, b]));
  const localByHash = new Map<string, BookRecord>();
  for (const b of localNonSample) {
    if (b.fileHash && !localByHash.has(b.fileHash)) {
      localByHash.set(b.fileHash, b);
    }
  }

  const matchedLocalIds = new Set<string>();
  const idRemap = new Map<string, string>();
  const neededCovers: Array<{ bookId: string; coverKey: string }> = [];

  const mergedNonSample: BookRecord[] = [];

  for (const remote of remoteLib.books) {
    const matchedLocal =
      localById.get(remote.id) ??
      (remote.fileHash ? localByHash.get(remote.fileHash) : undefined);

    if (matchedLocal) {
      matchedLocalIds.add(matchedLocal.id);
      if (matchedLocal.id !== remote.id) {
        idRemap.set(remote.id, matchedLocal.id);
      }

      const localReadTs = matchedLocal.lastReadAt ?? 0;
      const remoteReadTs = remote.lastReadAt ?? 0;
      const keepLocalProgress = localReadTs > remoteReadTs;

      const targetId = matchedLocal.id;
      const { coverKey, ...cleanRemote } = remote;

      const merged: BookRecord = {
        ...cleanRemote,
        id: targetId,
        storageMode: matchedLocal.storageMode,
        externalUri: matchedLocal.externalUri,
        coverDataUrl: matchedLocal.coverDataUrl,
        progress: keepLocalProgress ? matchedLocal.progress : remote.progress,
        currentLocation: keepLocalProgress
          ? matchedLocal.currentLocation
          : remote.currentLocation,
        lastReadAt: keepLocalProgress
          ? matchedLocal.lastReadAt
          : remote.lastReadAt,
        status: keepLocalProgress ? matchedLocal.status : remote.status,
      };

      mergedNonSample.push(merged);
      if (coverKey) {
        neededCovers.push({ bookId: targetId, coverKey });
      }
    } else {
      const { coverKey, ...cleanRemote } = remote;
      const created: BookRecord = {
        ...cleanRemote,
        coverDataUrl: null,
        storageMode: undefined,
        externalUri: undefined,
      };
      mergedNonSample.push(created);
      if (coverKey) {
        neededCovers.push({ bookId: created.id, coverKey });
      }
    }
  }

  // Keep any unpushed local books that weren't tombstoned by remote deletions
  const deletedMap = remoteLib.deletedBookIds ?? {};
  const keptLocalOnlyBooks: BookRecord[] = [];
  for (const localBook of localNonSample) {
    if (matchedLocalIds.has(localBook.id)) continue;
    const deletedAt = deletedMap[localBook.id];
    if (typeof deletedAt === "number" && localBook.addedAt <= deletedAt) {
      continue;
    }
    keptLocalOnlyBooks.push(localBook);
  }

  const mergedBooks = [...mergedNonSample, ...keptLocalOnlyBooks, ...sampleBooks];

  // Folders, categories & viewFolders mirror remote + preserve folders referenced by unpushed local books
  const folderMap = new Map<string, FolderRecord>();
  for (const f of remoteLib.libraryFolders) folderMap.set(f.id, f);
  const keptFolderIds = new Set<string>();
  for (const b of keptLocalOnlyBooks) {
    if (b.folderId) keptFolderIds.add(b.folderId);
    for (const fid of b.folderIds ?? []) keptFolderIds.add(fid);
  }
  for (const f of local.libraryFolders) {
    if (keptFolderIds.has(f.id) && !folderMap.has(f.id)) {
      folderMap.set(f.id, f);
    }
  }

  const categoryMap = new Map<string, CategoryRecord>();
  for (const c of remoteLib.libraryCategories) categoryMap.set(c.id, c);
  for (const b of keptLocalOnlyBooks) {
    if (b.categoryId && !categoryMap.has(b.categoryId)) {
      const localCat = local.libraryCategories.find((c) => c.id === b.categoryId);
      if (localCat) categoryMap.set(localCat.id, localCat);
    }
  }

  const validBookIdSet = new Set(mergedBooks.map((b) => b.id));
  const mergedViewFolders: ViewFolderRecord[] = remoteLib.libraryViewFolders.map(
    (vf) => ({
      ...vf,
      bookIds: Array.from(
        new Set(
          vf.bookIds
            .map((bid) => idRemap.get(bid) ?? bid)
            .filter((bid) => validBookIdSet.has(bid)),
        ),
      ),
    }),
  );

  // Union-merge bookmarks & highlights by ID
  const bookmarkMap = new Map<string, BookmarkRecord>();
  for (const bm of local.bookBookmarks) {
    if (validBookIdSet.has(bm.bookId)) {
      bookmarkMap.set(bm.id, bm);
    }
  }
  for (const bm of remoteLib.bookBookmarks) {
    const resolvedBookId = idRemap.get(bm.bookId) ?? bm.bookId;
    if (validBookIdSet.has(resolvedBookId) && !bookmarkMap.has(bm.id)) {
      bookmarkMap.set(bm.id, { ...bm, bookId: resolvedBookId });
    }
  }

  const highlightMap = new Map<string, HighlightRecord>();
  for (const hl of local.bookHighlights) {
    if (validBookIdSet.has(hl.bookId)) {
      highlightMap.set(hl.id, hl);
    }
  }
  for (const hl of remoteLib.bookHighlights) {
    const resolvedBookId = idRemap.get(hl.bookId) ?? hl.bookId;
    if (validBookIdSet.has(resolvedBookId) && !highlightMap.has(hl.id)) {
      highlightMap.set(hl.id, { ...hl, bookId: resolvedBookId });
    }
  }

  return {
    mergedBooks,
    mergedFolders: Array.from(folderMap.values()),
    mergedCategories: Array.from(categoryMap.values()),
    mergedViewFolders,
    mergedBookmarks: Array.from(bookmarkMap.values()),
    mergedHighlights: Array.from(highlightMap.values()),
    neededCovers,
    idRemap,
  };
}

async function storeDownloadedBookBuffer(
  book: BookRecord,
  fileHash: string,
  buffer: ArrayBuffer,
  destination: ResolvedAndroidPullDestination,
): Promise<Partial<BookRecord>> {
  if (destination.mode === "android-uri" && destination.folderUri) {
    const saved = await writeBufferToAndroidTree(
      destination.folderUri,
      book.fileName,
      getBookMimeType(book.format),
      buffer,
    );
    return {
      storageMode: "android-uri",
      externalUri: saved.uri,
      fileHash,
      fileSize: buffer.byteLength,
    };
  }

  await libraryDb.saveBookFile(book.id, buffer, fileHash);
  return {
    storageMode: "indexeddb",
    externalUri: undefined,
    fileHash,
    fileSize: buffer.byteLength,
  };
}

export async function pullLibraryFromR2(
  snapshot: BookSyncSnapshotInput,
  config: BookSyncConfig,
  destination: ResolvedAndroidPullDestination,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: BookSyncProgress) => void;
    prefetchedManifest?: R2Manifest;
  },
): Promise<BookPullResult> {
  const { signal, onProgress, prefetchedManifest } = options ?? {};
  const { baseUrl, token } = assertConfigured(config);
  assertNotAborted(signal);

  onProgress?.({
    direction: "pull",
    phase: "checking",
    message: "Fetching R2 manifest...",
    currentItem: 0,
    totalItems: 0,
    bytesTransferred: 0,
    totalBytes: 0,
  });

  const [manifest, workerCaps] = await Promise.all([
    prefetchedManifest
      ? Promise.resolve(prefetchedManifest)
      : fetchR2Manifest(config, signal),
    fetchWorkerCapabilities(config, signal),
  ]);
  assertNotAborted(signal);
  const useDirectR2 = workerCaps.directR2;

  let workingSnapshot: BookSyncSnapshotInput = snapshot;
  let metadataMerged = false;
  const updatedBookPatches = new Map<string, Partial<BookRecord>>();

  if (config.syncMetadata && manifest.library) {
    const merged = mergeLibraryMetadataFromManifest(snapshot, manifest.library);
    metadataMerged = true;

    // Fetch only missing or changed cover images from R2 covers/
    const coverByBookId = new Map<string, string>();
    const coversToFetch: Array<{ bookId: string; coverKey: string }> = [];
    for (const item of merged.neededCovers) {
      const targetBook = merged.mergedBooks.find((b) => b.id === item.bookId);
      if (targetBook?.coverDataUrl) {
        const resolvedExisting = await resolveBookCoverDataUrl(
          targetBook.coverDataUrl,
        );
        if (resolvedExisting) {
          const currentHash = await computeStringHash(resolvedExisting);
          if (currentHash === item.coverKey) continue;
        }
      }
      coversToFetch.push(item);
    }

    const uniqueCoverKeys = Array.from(
      new Set(coversToFetch.map((c) => c.coverKey)),
    );
    const presignedCoverGetUrls = new Map<string, string>();
    if (useDirectR2 && uniqueCoverKeys.length > 0) {
      const signed = await requestPresignedUrlsBatch(
        config,
        uniqueCoverKeys.map((key) => ({ target: "cover", key, method: "GET" })),
        signal,
      );
      uniqueCoverKeys.forEach((key, idx) =>
        presignedCoverGetUrls.set(key, signed[idx]),
      );
    }

    const coverCache = new Map<string, string | null>();
    let completedCoverFetches = 0;
    await runWithConcurrency(
      uniqueCoverKeys,
      useDirectR2 ? COVER_DOWNLOAD_CONCURRENCY_DIRECT : 4,
      signal,
      async (coverKey, _idx, workerSignal) => {
        const fetched = await getCoverFromR2(
          config,
          coverKey,
          workerSignal,
          presignedCoverGetUrls.get(coverKey),
        ).catch(() => null);
        coverCache.set(coverKey, fetched);
        completedCoverFetches += 1;
        onProgress?.({
          direction: "pull",
          phase: "metadata",
          message: `Fetching covers (${completedCoverFetches}/${uniqueCoverKeys.length})...`,
          currentItem: completedCoverFetches,
          totalItems: uniqueCoverKeys.length,
          bytesTransferred: 0,
          totalBytes: 0,
        });
      },
    );

    for (const { bookId, coverKey } of coversToFetch) {
      const resolvedCover = coverCache.get(coverKey);
      if (resolvedCover) {
        const storedPointer = externalizeBookCoverSync(bookId, resolvedCover);
        if (storedPointer) {
          coverByBookId.set(bookId, storedPointer);
        }
      }
    }

    const booksWithCovers = merged.mergedBooks.map((b) =>
      coverByBookId.has(b.id)
        ? { ...b, coverDataUrl: coverByBookId.get(b.id) ?? b.coverDataUrl }
        : b,
    );

    await libraryDb.replaceAllAnnotations(
      merged.mergedBookmarks,
      merged.mergedHighlights,
    );

    workingSnapshot = {
      books: booksWithCovers,
      libraryFolders: merged.mergedFolders,
      libraryCategories: merged.mergedCategories,
      libraryViewFolders: merged.mergedViewFolders,
      bookBookmarks: merged.mergedBookmarks,
      bookHighlights: merged.mergedHighlights,
    };
  }

  const availability = await auditLocalBookAvailability(workingSnapshot.books);
  assertNotAborted(signal);

  const nonSampleBooks = workingSnapshot.books.filter(
    (b) => !isBuiltInSampleBook(b),
  );
  const alreadyLocalCount = availability.localAvailableIds.size;

  interface QueuedDownload {
    book: BookRecord;
    fileHash: string;
    size: number;
  }

  const downloads: QueuedDownload[] = [];
  let missingRemoteCount = 0;

  for (const book of nonSampleBooks) {
    if (availability.localAvailableIds.has(book.id)) continue;
    const hash = book.fileHash?.trim();
    const remoteEntry = hash ? manifest.files[hash] : undefined;
    if (hash && remoteEntry) {
      downloads.push({
        book,
        fileHash: hash,
        size: remoteEntry.size || book.fileSize || 0,
      });
    } else {
      missingRemoteCount += 1;
    }
  }

  const presignedFileGetUrls = new Map<string, string>();
  if (useDirectR2 && downloads.length > 0) {
    const uniqueHashes = Array.from(new Set(downloads.map((d) => d.fileHash)));
    const signed = await requestPresignedUrlsBatch(
      config,
      uniqueHashes.map((key) => ({ target: "file", key, method: "GET" })),
      signal,
    );
    uniqueHashes.forEach((key, idx) =>
      presignedFileGetUrls.set(key, signed[idx]),
    );
  }

  const totalDownloadBytes = downloads.reduce((sum, d) => sum + d.size, 0);
  const downloadLoaded = downloads.map(() => 0);
  let downloadedFilesCount = 0;
  let lastPullProgressAt = 0;

  const emitPullProgress = (latestTitle?: string, force = false) => {
    if (!onProgress) return;
    const now = Date.now();
    if (!force && now - lastPullProgressAt < 80) return;
    lastPullProgressAt = now;
    let bytesTransferred = 0;
    for (let i = 0; i < downloadLoaded.length; i++) {
      bytesTransferred += downloadLoaded[i];
    }
    onProgress({
      direction: "pull",
      phase: "downloading",
      message: latestTitle
        ? `Downloading "${latestTitle}"...`
        : `Downloading books (${downloadedFilesCount}/${downloads.length})...`,
      currentItem: Math.min(downloads.length, downloadedFilesCount + 1),
      totalItems: downloads.length,
      currentBookTitle: latestTitle,
      bytesTransferred,
      totalBytes: totalDownloadBytes,
    });
  };

  await runWithConcurrency(
    downloads,
    useDirectR2 ? BOOK_DOWNLOAD_CONCURRENCY_DIRECT : 1,
    signal,
    async (item, idx, workerSignal) => {
      const directUrl = presignedFileGetUrls.get(item.fileHash);
      const buffer = await downloadBinaryWithProgress(
        directUrl || `${baseUrl}/files/${encodeURIComponent(item.fileHash)}`,
        directUrl ? null : token,
        item.size,
        (loaded) => {
          downloadLoaded[idx] = Math.min(
            loaded,
            item.size > 0 ? item.size : loaded,
          );
          emitPullProgress(item.book.title, false);
        },
        workerSignal,
        { isDirectR2: Boolean(directUrl) },
      );

      assertNotAborted(workerSignal);
      const patch = await storeDownloadedBookBuffer(
        item.book,
        item.fileHash,
        buffer,
        destination,
      );
      updatedBookPatches.set(item.book.id, patch);

      downloadLoaded[idx] = item.size > 0 ? item.size : buffer.byteLength;
      downloadedFilesCount += 1;
      emitPullProgress(item.book.title, true);
    },
  );

  if (metadataMerged) {
    workingSnapshot = {
      ...workingSnapshot,
      books: workingSnapshot.books.map((b) => {
        const patch = updatedBookPatches.get(b.id);
        return patch ? { ...b, ...patch } : b;
      }),
    };
  }

  onProgress?.({
    direction: "pull",
    phase: "done",
    message: "Book sync pull complete",
    currentItem: downloads.length,
    totalItems: downloads.length,
    bytesTransferred: totalDownloadBytes,
    totalBytes: totalDownloadBytes,
  });

  return {
    downloadedFilesCount,
    alreadyLocalCount,
    missingRemoteCount,
    metadataMerged,
    mergedLibrary: metadataMerged ? workingSnapshot : undefined,
    updatedBookPatches,
    updatedAt: Date.now(),
    remoteManifestUpdatedAt: manifest.updatedAt,
  };
}

export async function downloadSingleBookFromR2(
  book: BookRecord,
  config: BookSyncConfig,
  destination: ResolvedAndroidPullDestination,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: BookSyncProgress) => void;
  },
): Promise<Partial<BookRecord>> {
  const { signal, onProgress } = options ?? {};
  const { baseUrl, token } = assertConfigured(config);
  assertNotAborted(signal);

  onProgress?.({
    direction: "download",
    phase: "checking",
    message: `Checking R2 for "${book.title}"...`,
    currentItem: 1,
    totalItems: 1,
    currentBookTitle: book.title,
    bytesTransferred: 0,
    totalBytes: book.fileSize || 0,
  });

  const [manifest, workerCaps] = await Promise.all([
    fetchR2Manifest(config, signal),
    fetchWorkerCapabilities(config, signal),
  ]);
  assertNotAborted(signal);

  let resolvedHash = book.fileHash?.trim() || "";
  if (!resolvedHash && manifest.library) {
    const remoteMeta = manifest.library.books.find((rb) => rb.id === book.id);
    if (remoteMeta?.fileHash) resolvedHash = remoteMeta.fileHash;
  }

  if (!resolvedHash) {
    throw new Error(
      `No SHA-256 hash recorded for "${book.title}". Push it from your source device first.`,
    );
  }

  const remoteFile = manifest.files[resolvedHash];
  const expectedSize = remoteFile?.size || book.fileSize || 0;

  let directFileUrl: string | undefined;
  let directCoverKey: string | undefined;
  let directCoverUrl: string | undefined;

  if (!book.coverDataUrl && manifest.library) {
    const remoteMeta = manifest.library.books.find(
      (rb) => rb.id === book.id || rb.fileHash === resolvedHash,
    );
    if (remoteMeta?.coverKey) directCoverKey = remoteMeta.coverKey;
  }

  if (workerCaps.directR2) {
    const items: PresignRequestItem[] = [
      { target: "file", key: resolvedHash, method: "GET" },
    ];
    if (directCoverKey) {
      items.push({ target: "cover", key: directCoverKey, method: "GET" });
    }
    const signed = await requestPresignedUrlsBatch(config, items, signal);
    directFileUrl = signed[0];
    if (directCoverKey) directCoverUrl = signed[1];
  }

  const buffer = await downloadBinaryWithProgress(
    directFileUrl || `${baseUrl}/files/${encodeURIComponent(resolvedHash)}`,
    directFileUrl ? null : token,
    expectedSize,
    (loaded) => {
      onProgress?.({
        direction: "download",
        phase: "downloading",
        message: `Downloading "${book.title}"...`,
        currentItem: 1,
        totalItems: 1,
        currentBookTitle: book.title,
        bytesTransferred: loaded,
        totalBytes: expectedSize,
      });
    },
    signal,
    { isDirectR2: Boolean(directFileUrl) },
  );

  assertNotAborted(signal);
  const patch = await storeDownloadedBookBuffer(
    book,
    resolvedHash,
    buffer,
    destination,
  );

  // Also pull cover if missing locally and present in remote library
  if (directCoverKey) {
    const cover = await getCoverFromR2(
      config,
      directCoverKey,
      signal,
      directCoverUrl,
    ).catch(() => null);
    if (cover) {
      patch.coverDataUrl = externalizeBookCoverSync(book.id, cover) ?? cover;
    }
  }

  onProgress?.({
    direction: "download",
    phase: "done",
    message: `Downloaded "${book.title}"`,
    currentItem: 1,
    totalItems: 1,
    currentBookTitle: book.title,
    bytesTransferred: buffer.byteLength,
    totalBytes: buffer.byteLength,
  });

  return patch;
}

export async function deleteBooksFromR2(
  deletedBooks: BookRecord[],
  remainingLocalBooks: BookRecord[],
  config: BookSyncConfig,
): Promise<{ deletedFileCount: number; deletedCoverCount: number }> {
  if (!isBookSyncConfigured(config) || deletedBooks.length === 0) {
    return { deletedFileCount: 0, deletedCoverCount: 0 };
  }

  const nonSampleDeleted = deletedBooks.filter((b) => !isBuiltInSampleBook(b));
  if (nonSampleDeleted.length === 0) {
    return { deletedFileCount: 0, deletedCoverCount: 0 };
  }

  const manifest = await fetchR2Manifest(config, undefined, {
    allowCorruptFallback: true,
  });
  const deletedIdSet = new Set(nonSampleDeleted.map((b) => b.id));
  const remainingHashes = new Set<string>();
  const remainingCoverKeys = new Set<string>();

  for (const b of remainingLocalBooks) {
    if (b.fileHash) remainingHashes.add(b.fileHash);
    if (b.coverDataUrl) {
      const resolvedCover = await resolveBookCoverDataUrl(b.coverDataUrl);
      if (resolvedCover) {
        remainingCoverKeys.add(await computeStringHash(resolvedCover));
      }
    }
  }

  if (manifest.library) {
    for (const rb of manifest.library.books) {
      if (deletedIdSet.has(rb.id)) continue;
      if (rb.fileHash) remainingHashes.add(rb.fileHash);
      if (rb.coverKey) remainingCoverKeys.add(rb.coverKey);
    }
  }

  let deletedFileCount = 0;
  let deletedCoverCount = 0;
  const candidateHashesToDelete = new Set<string>();
  const candidateCoversToDelete = new Set<string>();

  for (const b of nonSampleDeleted) {
    if (b.fileHash && !remainingHashes.has(b.fileHash)) {
      candidateHashesToDelete.add(b.fileHash);
    }
    if (b.coverDataUrl) {
      const resolvedCover = await resolveBookCoverDataUrl(b.coverDataUrl);
      if (resolvedCover) {
        const ck = await computeStringHash(resolvedCover);
        if (!remainingCoverKeys.has(ck)) candidateCoversToDelete.add(ck);
      }
    }
    const remoteMatch = manifest.library?.books.find((rb) => rb.id === b.id);
    if (remoteMatch?.fileHash && !remainingHashes.has(remoteMatch.fileHash)) {
      candidateHashesToDelete.add(remoteMatch.fileHash);
    }
    if (remoteMatch?.coverKey && !remainingCoverKeys.has(remoteMatch.coverKey)) {
      candidateCoversToDelete.add(remoteMatch.coverKey);
    }
  }

  for (const hash of candidateHashesToDelete) {
    await deleteObjectFromR2(config, `/files/${encodeURIComponent(hash)}`);
    delete manifest.files[hash];
    deletedFileCount += 1;
  }

  for (const coverKey of candidateCoversToDelete) {
    await deleteObjectFromR2(config, `/covers/${encodeURIComponent(coverKey)}`);
    delete manifest.covers[coverKey];
    deletedCoverCount += 1;
  }

  const now = Date.now();
  manifest.updatedAt = now;
  if (manifest.library) {
    const deletedMap = { ...(manifest.library.deletedBookIds ?? {}) };
    for (const id of deletedIdSet) {
      deletedMap[id] = now;
    }
    manifest.library = {
      ...manifest.library,
      updatedAt: now,
      books: manifest.library.books.filter((rb) => !deletedIdSet.has(rb.id)),
      bookBookmarks: manifest.library.bookBookmarks.filter(
        (bm) => !deletedIdSet.has(bm.bookId),
      ),
      bookHighlights: manifest.library.bookHighlights.filter(
        (hl) => !deletedIdSet.has(hl.bookId),
      ),
      libraryViewFolders: manifest.library.libraryViewFolders.map((vf) => ({
        ...vf,
        bookIds: vf.bookIds.filter((bid) => !deletedIdSet.has(bid)),
      })),
      deletedBookIds: deletedMap,
    };
  }

  await saveR2Manifest(config, manifest);
  return { deletedFileCount, deletedCoverCount };
}
