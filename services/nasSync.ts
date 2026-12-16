import { setNasInvosProxyAvailable } from './invosMcp';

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
  latestBackup: NasLatestMetadata | null;
}

const OFFLINE_STATUS: NasServerStatus = {
  available: false,
  backupEnabled: false,
  invosProxy: false,
  authRequired: false,
  latestBackup: null,
};

function buildHeaders(pin?: string, contentType?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (contentType) headers['Content-Type'] = contentType;
  if (pin && pin.trim()) headers['X-FinTrack-Pin'] = pin.trim();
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

export async function checkNasServerStatus(): Promise<NasServerStatus> {
  if (typeof fetch !== 'function') {
    setNasInvosProxyAvailable(false);
    return OFFLINE_STATUS;
  }
  try {
    const res = await fetch('./api/health', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      setNasInvosProxyAvailable(false);
      return OFFLINE_STATUS;
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      setNasInvosProxyAvailable(false);
      return OFFLINE_STATUS;
    }
    const data = await res.json();
    if (!data || data.ok !== true || data.mode !== 'nas-docker') {
      setNasInvosProxyAvailable(false);
      return OFFLINE_STATUS;
    }
    const invosProxy = Boolean(data.invosProxy);
    setNasInvosProxyAvailable(invosProxy);
    return {
      available: true,
      mode: data.mode,
      appVersion: data.appVersion,
      backupEnabled: Boolean(data.backupEnabled),
      invosProxy,
      authRequired: Boolean(data.authRequired),
      latestBackup: data.latestBackup ?? null,
    };
  } catch {
    setNasInvosProxyAvailable(false);
    return OFFLINE_STATUS;
  }
}

export async function listNasBackups(
  pin?: string
): Promise<{ latest: NasLatestMetadata | null; backups: NasBackupEntry[] }> {
  const res = await fetch('./api/backups', {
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
  pin?: string
): Promise<{ filename: string; latest: NasLatestMetadata | null }> {
  const res = await fetch('./api/backups/latest', {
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

export async function downloadBackupFromNas(filename?: string, pin?: string): Promise<string> {
  const endpoint = filename ? `./api/backups/${encodeURIComponent(filename)}` : './api/backups/latest';
  const res = await fetch(endpoint, {
    method: 'GET',
    headers: buildHeaders(pin),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, `從 NAS 讀取備份失敗（HTTP ${res.status}）`));
  }
  return await res.text();
}
