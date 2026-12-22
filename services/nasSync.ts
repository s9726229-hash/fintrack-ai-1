import { setNasInvosProxyAvailable } from './invosMcp';
import { getNasServerUrl, getNasSyncPin } from './storage';

export interface NasBackupEntry {
  filename: string;
  updatedAt: string;
  sizeBytes: number;
}

export interface NasLatestMetadata extends NasBackupEntry {
  historyCount: number;
}

export interface NasServerStatus {
  available: boolean;
  mode?: string;
  appVersion?: string;
  backupEnabled: boolean;
  invosProxy: boolean;
  authRequired: boolean;
  pinMissingForRemote?: boolean;
  remoteMode: boolean;
  baseUrl: string;
  error?: string;
  latestBackup: NasLatestMetadata | null;
}

const OFFLINE_STATUS: NasServerStatus = {
  available: false,
  backupEnabled: false,
  invosProxy: false,
  authRequired: false,
  pinMissingForRemote: false,
  remoteMode: false,
  baseUrl: '',
  latestBackup: null,
};

export function normalizeNasBaseUrl(raw?: string): string {
  if (!raw) return '';
  let trimmed = raw.trim();
  if (!trimmed) return '';
  trimmed = trimmed.replace(/\/+$/, '');
  trimmed = trimmed.replace(/\/api(?:\/health)?$/i, '');
  return trimmed.replace(/\/+$/, '');
}

export function validateNasBaseUrl(
  raw: string
): { ok: true; normalized: string; mixedContentWarning?: string } | { ok: false; error: string } {
  const normalized = normalizeNasBaseUrl(raw);
  if (!normalized) {
    return { ok: true, normalized: '' };
  }
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, error: 'NAS 網址格式不正確，請輸入完整的 https://... 網址。' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'NAS 網址必須以 https:// 或 http:// 開頭。' };
  }
  const cleanUrl = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '').replace(/\/api(?:\/health)?$/i, '');
  const isHttpsPage = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  const mixedContentWarning =
    isHttpsPage && parsed.protocol === 'http:' && !isLocalHost
      ? '目前頁面為 HTTPS，瀏覽器會阻擋 http:// 遠端請求，請改用 Tailscale Funnel 或 Cloudflare Tunnel 的 https:// 網址。'
      : undefined;
  return { ok: true, normalized: cleanUrl, mixedContentWarning };
}

function resolveBaseUrl(overrideBaseUrl?: string): string {
  return normalizeNasBaseUrl(overrideBaseUrl !== undefined ? overrideBaseUrl : getNasServerUrl());
}

function resolveApiUrl(apiPath: string, overrideBaseUrl?: string): string {
  const baseUrl = resolveBaseUrl(overrideBaseUrl);
  return baseUrl ? `${baseUrl}${apiPath}` : `.${apiPath}`;
}

function resolvePin(overridePin?: string): string {
  const raw = overridePin !== undefined ? overridePin : getNasSyncPin();
  return raw.trim();
}

function buildHeaders(pin?: string, contentType?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (contentType) headers['Content-Type'] = contentType;
  const resolvedPin = resolvePin(pin);
  if (resolvedPin) headers['X-FinTrack-Pin'] = resolvedPin;
  return headers;
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
  } catch {
    // ignore parse failures
  }
  return fallback;
}

export async function checkNasServerStatus(overrideBaseUrl?: string): Promise<NasServerStatus> {
  const baseUrl = resolveBaseUrl(overrideBaseUrl);
  const remoteMode = Boolean(baseUrl);

  if (typeof fetch !== 'function') {
    setNasInvosProxyAvailable(false);
    return { ...OFFLINE_STATUS, remoteMode, baseUrl };
  }

  try {
    const res = await fetch(resolveApiUrl('/api/health', baseUrl), {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      setNasInvosProxyAvailable(false);
      const error = remoteMode
        ? await parseErrorMessage(res, `無法連線至遠端 NAS（HTTP ${res.status}）`)
        : undefined;
      return { ...OFFLINE_STATUS, remoteMode, baseUrl, error };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      setNasInvosProxyAvailable(false);
      return {
        ...OFFLINE_STATUS,
        remoteMode,
        baseUrl,
        error: remoteMode ? '目標網址未回應 FinTrack NAS JSON API，請確認網址與連接埠是否正確。' : undefined,
      };
    }
    const data = await res.json();
    if (!data || data.ok !== true || data.mode !== 'nas-docker') {
      setNasInvosProxyAvailable(false);
      return {
        ...OFFLINE_STATUS,
        remoteMode,
        baseUrl,
        error: remoteMode ? '目標伺服器不是 FinTrack NAS Docker 服務。' : undefined,
      };
    }
    const pinMissingForRemote = Boolean(data.pinMissingForRemote);
    const invosProxy = Boolean(data.invosProxy) && !pinMissingForRemote;
    setNasInvosProxyAvailable(invosProxy);
    return {
      available: true,
      mode: data.mode,
      appVersion: data.appVersion,
      backupEnabled: Boolean(data.backupEnabled),
      invosProxy,
      authRequired: Boolean(data.authRequired) || remoteMode,
      pinMissingForRemote,
      remoteMode,
      baseUrl,
      latestBackup: data.latestBackup ?? null,
    };
  } catch {
    setNasInvosProxyAvailable(false);
    let error: string | undefined;
    if (remoteMode) {
      const isHttpsPage = typeof window !== 'undefined' && window.location?.protocol === 'https:';
      if (isHttpsPage && baseUrl.startsWith('http://')) {
        error = '瀏覽器已阻擋 HTTPS 網頁連線至 http:// 位址，請改用 HTTPS 網址（Tailscale Funnel 或 Cloudflare Tunnel）。';
      } else {
        error = '無法連線至遠端 NAS，請確認 NAS 服務已啟動、網址正確，且已在 NAS 設定 ALLOWED_ORIGINS。';
      }
    }
    return { ...OFFLINE_STATUS, remoteMode, baseUrl, error };
  }
}

export async function listNasBackups(
  pin?: string,
  overrideBaseUrl?: string
): Promise<{ latest: NasLatestMetadata | null; backups: NasBackupEntry[] }> {
  const res = await fetch(resolveApiUrl('/api/backups', overrideBaseUrl), {
    method: 'GET',
    headers: buildHeaders(pin),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, `無法取得 NAS 備份清單（HTTP ${res.status}）`));
  }
  const data = await res.json();
  return {
    latest: data.latest ?? null,
    backups: Array.isArray(data.backups) ? data.backups : [],
  };
}

export async function uploadBackupToNas(
  serializedJson: string,
  pin?: string,
  overrideBaseUrl?: string
): Promise<{ filename: string; latest: NasLatestMetadata | null }> {
  const res = await fetch(resolveApiUrl('/api/backups/latest', overrideBaseUrl), {
    method: 'PUT',
    headers: buildHeaders(pin, 'application/json; charset=utf-8'),
    body: serializedJson,
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, `備份至 NAS 失敗（HTTP ${res.status}）`));
  }
  const data = await res.json();
  return {
    filename: data.filename || 'latest.json',
    latest: data.latest ?? null,
  };
}

export async function downloadBackupFromNas(
  filename?: string,
  pin?: string,
  overrideBaseUrl?: string
): Promise<string> {
  const apiPath = filename ? `/api/backups/${encodeURIComponent(filename)}` : '/api/backups/latest';
  const res = await fetch(resolveApiUrl(apiPath, overrideBaseUrl), {
    method: 'GET',
    headers: buildHeaders(pin),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, `從 NAS 讀取備份失敗（HTTP ${res.status}）`));
  }
  return await res.text();
}
