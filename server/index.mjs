import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

const SECRET_KEYS = ['ft_api_key', 'ft_finmind_token', 'ft_invos_token', 'ft_nas_pin'];
const BACKUP_FILENAME_RE = /^fintrack-backup-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}(?:-\d{3})?Z\.json$/;
const MAX_BODY_BYTES = 15 * 1024 * 1024;
const INVOS_MCP_UPSTREAM = 'https://mdata-mcp.invos.com.tw/invoice/mcp';
const CORS_ALLOW_METHODS = 'GET, POST, PUT, OPTIONS';
const CORS_ALLOW_HEADERS = 'Content-Type, Authorization, X-FinTrack-Pin, Mcp-Session-Id, Accept';
const CORS_EXPOSE_HEADERS = 'Mcp-Session-Id';

function normalizeOrigin(origin) {
  if (typeof origin !== 'string') return '';
  const trimmed = origin.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

function parseAllowedOrigins(raw) {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(',')
      : [];
  const set = new Set();
  for (const entry of list) {
    const normalized = normalizeOrigin(entry);
    if (normalized) set.add(normalized);
  }
  return set;
}

function getClientIp(req) {
  const remote = typeof req.socket?.remoteAddress === 'string' ? req.socket.remoteAddress : 'unknown';
  const isLoopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (isLoopback && typeof req.headers['x-forwarded-for'] === 'string') {
    const first = req.headers['x-forwarded-for'].split(',')[0]?.trim();
    if (first) return first;
  }
  return remote;
}

function isCrossOriginRequest(req) {
  const originHeader = typeof req.headers.origin === 'string' ? normalizeOrigin(req.headers.origin) : '';
  if (!originHeader) return false;
  const hostHeader = typeof req.headers.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
  if (!hostHeader) return true;
  try {
    const parsed = new URL(originHeader);
    return parsed.host.toLowerCase() !== hostHeader;
  } catch {
    return true;
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

async function readBody(req, maxBytes = MAX_BODY_BYTES) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function constantTimeEquals(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function validateBackupPayload(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: '備份內容不是合法的 JSON 格式。' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '備份根節點必須為 JSON 物件。' };
  }
  if (parsed.metadata?.format !== 'fintrack-ai-backup' || !parsed.data || typeof parsed.data !== 'object') {
    return { ok: false, error: '不符合 fintrack-ai-backup 備份格式。' };
  }
  for (const key of SECRET_KEYS) {
    if (Object.prototype.hasOwnProperty.call(parsed, key) || Object.prototype.hasOwnProperty.call(parsed.data, key)) {
      return { ok: false, error: `拒絕儲存含敏感憑證欄位（${key}）的備份檔。` };
    }
  }
  return { ok: true, parsed };
}

function formatBackupTimestamp(date = new Date()) {
  const iso = date.toISOString(); // 2026-12-17T01:02:03.456Z
  return iso.replace(/:/g, '-').replace('.', '-');
}

async function getBackupList(backupsDir) {
  try {
    const entries = await fs.readdir(backupsDir);
    const items = [];
    for (const name of entries) {
      if (!BACKUP_FILENAME_RE.test(name)) continue;
      const stat = await fs.stat(path.join(backupsDir, name));
      items.push({
        filename: name,
        updatedAt: stat.mtime.toISOString(),
        sizeBytes: stat.size,
      });
    }
    return items.sort((a, b) => b.filename.localeCompare(a.filename));
  } catch {
    return [];
  }
}

async function getLatestMetadata(backupsDir) {
  const latestPath = path.join(backupsDir, 'latest.json');
  try {
    const stat = await fs.stat(latestPath);
    const list = await getBackupList(backupsDir);
    return {
      filename: list[0]?.filename || 'latest.json',
      updatedAt: stat.mtime.toISOString(),
      sizeBytes: stat.size,
      historyCount: list.length,
    };
  } catch {
    return null;
  }
}

async function atomicWriteFile(filePath, content) {
  const tmpPath = `${filePath}.tmp-${crypto.randomUUID()}`;
  await fs.writeFile(tmpPath, content, 'utf8');
  await fs.rename(tmpPath, filePath);
}

async function readAppVersion(rootDir) {
  try {
    const raw = await fs.readFile(path.join(rootDir, 'package.json'), 'utf8');
    const pkg = JSON.parse(raw);
    return typeof pkg.version === 'string' ? pkg.version : 'unknown';
  } catch {
    return 'unknown';
  }
}

export function createFinTrackServer(options = {}) {
  const distDir = path.resolve(options.distDir || path.join(DEFAULT_ROOT, 'dist'));
  const dataDir = path.resolve(options.dataDir || process.env.FINTRACK_DATA_DIR || path.join(DEFAULT_ROOT, 'nas-data'));
  const backupsDir = path.join(dataDir, 'backups');
  const pin = (options.pin ?? process.env.FINTRACK_SYNC_PIN ?? '').trim();
  const allowedOrigins = parseAllowedOrigins(options.allowedOrigins ?? process.env.ALLOWED_ORIGINS ?? '');
  const maxBackups = Math.max(1, Number(options.maxBackups ?? process.env.MAX_BACKUPS ?? 30) || 30);
  const pinMaxFailures = Math.max(1, Number(options.pinMaxFailures ?? process.env.PIN_MAX_FAILURES ?? 10) || 10);
  const pinWindowMs = Math.max(1000, Number(options.pinWindowMs ?? 10 * 60 * 1000) || 10 * 60 * 1000);
  const pinLockoutMs = Math.max(1000, Number(options.pinLockoutMs ?? 15 * 60 * 1000) || 15 * 60 * 1000);
  const pinAttempts = new Map();
  const invosUpstream = options.invosUpstream || INVOS_MCP_UPSTREAM;
  const appVersionPromise = options.appVersion
    ? Promise.resolve(options.appVersion)
    : readAppVersion(options.rootDir || DEFAULT_ROOT);

  const checkPin = req => {
    if (!pin) return true;
    const provided = req.headers['x-fintrack-pin'];
    return typeof provided === 'string' && constantTimeEquals(provided.trim(), pin);
  };

  const prunePinAttempts = now => {
    if (pinAttempts.size <= 500) return;
    for (const [ip, record] of pinAttempts.entries()) {
      if (record.lockedUntil <= now && now - record.firstFailureAt > pinWindowMs) {
        pinAttempts.delete(ip);
      }
    }
  };

  const sendPinLocked = (res, lockedUntil, now, corsHeaders) => {
    const retryAfterSeconds = Math.max(1, Math.ceil((lockedUntil - now) / 1000));
    const retryAfterMinutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    sendJson(
      res,
      429,
      {
        ok: false,
        code: 'NAS_PIN_LOCKED',
        retryAfterSeconds,
        error: `NAS 同步密碼連續錯誤次數過多，已暫時鎖定（請約 ${retryAfterMinutes} 分鐘後再試）。`,
      },
      { ...corsHeaders, 'Retry-After': String(retryAfterSeconds) }
    );
  };

  const getCorsHeaders = req => {
    const originHeader = typeof req.headers.origin === 'string' ? normalizeOrigin(req.headers.origin) : '';
    if (!originHeader || !allowedOrigins.has(originHeader)) return {};
    return {
      'Access-Control-Allow-Origin': originHeader,
      'Access-Control-Allow-Methods': CORS_ALLOW_METHODS,
      'Access-Control-Allow-Headers': CORS_ALLOW_HEADERS,
      'Access-Control-Expose-Headers': CORS_EXPOSE_HEADERS,
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
  };

  const authorizeApiRequest = (req, res, corsHeaders) => {
    const crossOrigin = isCrossOriginRequest(req);
    if (crossOrigin) {
      const originHeader = typeof req.headers.origin === 'string' ? normalizeOrigin(req.headers.origin) : '';
      if (!originHeader || !allowedOrigins.has(originHeader)) {
        sendJson(res, 403, {
          ok: false,
          code: 'NAS_CORS_FORBIDDEN',
          error: '不允許的跨網域來源，請在 NAS 的 ALLOWED_ORIGINS 設定允許網址。',
        }, corsHeaders);
        return false;
      }
      if (!pin) {
        sendJson(res, 403, {
          ok: false,
          code: 'NAS_PIN_NOT_CONFIGURED',
          error: '跨網域遠端存取必須先在 NAS 設定 FINTRACK_SYNC_PIN 同步密碼。',
        }, corsHeaders);
        return false;
      }
    }
    if (pin) {
      const now = Date.now();
      const clientIp = getClientIp(req);
      const existing = pinAttempts.get(clientIp);
      if (existing && existing.lockedUntil > now) {
        sendPinLocked(res, existing.lockedUntil, now, corsHeaders);
        return false;
      }
      if (!checkPin(req)) {
        prunePinAttempts(now);
        const withinWindow = existing && now - existing.firstFailureAt <= pinWindowMs;
        const nextCount = withinWindow ? existing.count + 1 : 1;
        const firstFailureAt = withinWindow ? existing.firstFailureAt : now;
        const lockedUntil = nextCount >= pinMaxFailures ? now + pinLockoutMs : 0;
        pinAttempts.set(clientIp, { count: nextCount, firstFailureAt, lockedUntil });
        if (lockedUntil > now) {
          sendPinLocked(res, lockedUntil, now, corsHeaders);
          return false;
        }
        sendJson(res, 401, {
          ok: false,
          code: 'NAS_PIN_REQUIRED',
          error: '需要正確的 NAS 同步密碼（FINTRACK_SYNC_PIN）。',
        }, corsHeaders);
        return false;
      }
      if (existing) {
        pinAttempts.delete(clientIp);
      }
    }
    return true;
  };

  return http.createServer(async (req, res) => {
    const corsHeaders = getCorsHeaders(req);
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(url.pathname);

      // 0. CORS Preflight for /api/*
      if (pathname.startsWith('/api/') && req.method === 'OPTIONS') {
        if (Object.keys(corsHeaders).length === 0 && isCrossOriginRequest(req)) {
          sendJson(res, 403, {
            ok: false,
            code: 'NAS_CORS_FORBIDDEN',
            error: '不允許的跨網域來源。',
          });
          return;
        }
        res.writeHead(204, {
          ...corsHeaders,
          'Cache-Control': 'no-store',
        });
        res.end();
        return;
      }

      // 1. Health & capability discovery
      if (pathname === '/api/health' && req.method === 'GET') {
        const crossOrigin = isCrossOriginRequest(req);
        if (crossOrigin && Object.keys(corsHeaders).length === 0) {
          sendJson(res, 403, {
            ok: false,
            code: 'NAS_CORS_FORBIDDEN',
            error: '不允許的跨網域來源。',
          });
          return;
        }
        const appVersion = await appVersionPromise;
        const hideMetadata = Boolean(pin) || crossOrigin;
        const latestBackup = hideMetadata ? null : await getLatestMetadata(backupsDir);
        sendJson(res, 200, {
          ok: true,
          mode: 'nas-docker',
          appVersion,
          backupEnabled: true,
          invosProxy: true,
          authRequired: Boolean(pin),
          pinMissingForRemote: crossOrigin && !pin,
          latestBackup,
        }, corsHeaders);
        return;
      }

      // 2. NAS Backup List
      if (pathname === '/api/backups' && req.method === 'GET') {
        if (!authorizeApiRequest(req, res, corsHeaders)) return;
        const latest = await getLatestMetadata(backupsDir);
        const backups = await getBackupList(backupsDir);
        sendJson(res, 200, { ok: true, latest, backups }, corsHeaders);
        return;
      }

      // 3. Download latest or specific historical backup
      if (pathname.startsWith('/api/backups/') && req.method === 'GET') {
        if (!authorizeApiRequest(req, res, corsHeaders)) return;
        const target = pathname.slice('/api/backups/'.length);
        let filePath;
        if (target === 'latest') {
          filePath = path.join(backupsDir, 'latest.json');
        } else if (BACKUP_FILENAME_RE.test(target)) {
          filePath = path.join(backupsDir, target);
        } else {
          sendJson(res, 400, { ok: false, error: '無效的備份檔名。' }, corsHeaders);
          return;
        }

        try {
          const content = await fs.readFile(filePath, 'utf8');
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            ...corsHeaders,
          });
          res.end(content);
        } catch (err) {
          if (err?.code === 'ENOENT') {
            sendJson(res, 404, { ok: false, error: 'NAS 尚未存有備份檔案。' }, corsHeaders);
          } else {
            throw err;
          }
        }
        return;
      }

      // 4. Upload / save latest backup atomically + keep versioned snapshots
      if (pathname === '/api/backups/latest' && (req.method === 'PUT' || req.method === 'POST')) {
        if (!authorizeApiRequest(req, res, corsHeaders)) return;
        const rawText = await readBody(req);
        const validation = validateBackupPayload(rawText);
        if (!validation.ok) {
          sendJson(res, 400, { ok: false, error: validation.error }, corsHeaders);
          return;
        }

        await fs.mkdir(backupsDir, { recursive: true });
        const snapshotName = `fintrack-backup-${formatBackupTimestamp()}.json`;
        const snapshotPath = path.join(backupsDir, snapshotName);
        const latestPath = path.join(backupsDir, 'latest.json');

        await atomicWriteFile(snapshotPath, rawText);
        await atomicWriteFile(latestPath, rawText);

        // Prune old snapshots beyond maxBackups
        const allSnapshots = await getBackupList(backupsDir);
        const staleSnapshots = allSnapshots.slice(maxBackups);
        await Promise.all(
          staleSnapshots.map(item => fs.unlink(path.join(backupsDir, item.filename)).catch(() => undefined))
        );

        const latest = await getLatestMetadata(backupsDir);
        sendJson(res, 200, {
          ok: true,
          filename: snapshotName,
          latest,
        }, corsHeaders);
        return;
      }

      // 5. Invos MCP Proxy (same-origin NAS Docker or PIN-protected remote GitHub Pages)
      if (pathname === '/api/invos-mcp' && req.method === 'POST') {
        if (!authorizeApiRequest(req, res, corsHeaders)) return;
        const rawBody = await readBody(req, 2 * 1024 * 1024);
        const forwardHeaders = {
          'Content-Type': req.headers['content-type'] || 'application/json',
          Accept: req.headers.accept || 'application/json, text/event-stream',
        };
        if (typeof req.headers.authorization === 'string') {
          forwardHeaders.Authorization = req.headers.authorization;
        }
        if (typeof req.headers['mcp-session-id'] === 'string') {
          forwardHeaders['Mcp-Session-Id'] = req.headers['mcp-session-id'];
        }

        const upstreamRes = await fetch(invosUpstream, {
          method: 'POST',
          headers: forwardHeaders,
          body: rawBody,
        });
        const upstreamText = await upstreamRes.text();
        const responseHeaders = {
          'Content-Type': upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          ...corsHeaders,
        };
        const sessionId = upstreamRes.headers.get('mcp-session-id');
        if (sessionId) {
          responseHeaders['Mcp-Session-Id'] = sessionId;
        }
        res.writeHead(upstreamRes.status, responseHeaders);
        res.end(upstreamText);
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { ok: false, error: 'API 路徑不存在。' }, corsHeaders);
        return;
      }

      // 6. Static SPA file serving
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405);
        res.end('Method Not Allowed');
        return;
      }

      const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      let resolvedPath = path.resolve(distDir, relativePath);
      if (!resolvedPath.startsWith(distDir + path.sep) && resolvedPath !== distDir) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let fileStat = null;
      try {
        fileStat = await fs.stat(resolvedPath);
      } catch {
        fileStat = null;
      }

      if (!fileStat || fileStat.isDirectory()) {
        resolvedPath = path.join(distDir, 'index.html');
      }

      try {
        const data = await fs.readFile(resolvedPath);
        const ext = path.extname(resolvedPath).toLowerCase();
        const isImmutableAsset = pathname.startsWith('/assets/');
        const cacheControl = isImmutableAsset
          ? 'public, max-age=31536000, immutable'
          : 'no-cache';

        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': cacheControl,
        });
        res.end(req.method === 'HEAD' ? undefined : data);
      } catch (err) {
        if (err?.code === 'ENOENT') {
          res.writeHead(404);
          res.end('dist/index.html not found. Please run npm run build first.');
        } else {
          throw err;
        }
      }
    } catch (err) {
      const statusCode = err?.statusCode || 500;
      sendJson(res, statusCode, {
        ok: false,
        error: err?.message || 'Internal Server Error',
      }, corsHeaders);
    }
  });
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3080;
  const host = process.env.HOST || '0.0.0.0';
  const server = createFinTrackServer();
  server.listen(port, host, () => {
    console.log(`FinTrack AI NAS server listening on http://${host}:${port}`);
  });
}
