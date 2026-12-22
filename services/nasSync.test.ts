import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkNasServerStatus,
  downloadBackupFromNas,
  normalizeNasBaseUrl,
  uploadBackupToNas,
  validateNasBaseUrl,
} from './nasSync';
import {
  isInvosLocalProxyAvailable,
  isNasInvosProxyAvailable,
  setNasInvosProxyAvailable,
} from './invosMcp';
import { saveNasServerUrl, saveNasSyncPin } from './storage';
import { needsBackupReminder, readBackupStatus, recordBackup } from './backup/status';

describe('nasSync frontend service', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setNasInvosProxyAvailable(false);
    localStorage.clear();
  });

  it('detects NAS Docker capabilities and enables Invos proxy availability', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          ok: true,
          mode: 'nas-docker',
          appVersion: '7.15.0',
          backupEnabled: true,
          invosProxy: true,
          authRequired: false,
          latestBackup: { filename: 'fintrack-backup-2026-12-17T00-00-00-000Z.json', updatedAt: '2026-12-17T00:00:00.000Z', sizeBytes: 1200, historyCount: 3 },
        }),
      })
    );

    const status = await checkNasServerStatus();
    expect(status.available).toBe(true);
    expect(status.invosProxy).toBe(true);
    expect(status.latestBackup?.historyCount).toBe(3);
    expect(isNasInvosProxyAvailable()).toBe(true);
    expect(isInvosLocalProxyAvailable()).toBe(true);
  });

  it('gracefully reports unavailable on GitHub Pages / non-NAS 404 without throwing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        headers: new Headers({ 'content-type': 'text/html' }),
      })
    );

    const status = await checkNasServerStatus();
    expect(status.available).toBe(false);
    expect(status.invosProxy).toBe(false);
  });

  it('sends optional PIN header when uploading and downloading backups and records nasAt status', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ filename: 'fintrack-backup-1.json', latest: null }),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () => '{"metadata":{"format":"fintrack-ai-backup"},"data":{}}',
      });
    vi.stubGlobal('fetch', fetchMock);

    await uploadBackupToNas('{"test":1}', '1234');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      './api/backups/latest',
      expect.objectContaining({
        method: 'PUT',
        headers: expect.objectContaining({ 'X-FinTrack-Pin': '1234' }),
      })
    );

    const raw = await downloadBackupFromNas(undefined, '1234');
    expect(raw).toContain('fintrack-ai-backup');

    recordBackup(localStorage, 'nasAt', new Date('2026-12-17T00:00:00.000Z'));
    const backupStatus = readBackupStatus(localStorage);
    expect(backupStatus.nasAt).toBe('2026-12-17T00:00:00.000Z');
    expect(needsBackupReminder(backupStatus, new Date('2026-12-18T00:00:00.000Z'))).toBe(false);
  });

  it('normalizes/validates remote NAS URLs and uses stored ft_nas_url + ft_nas_pin', async () => {
    expect(normalizeNasBaseUrl('https://nas.example.ts.net/api/health/')).toBe('https://nas.example.ts.net');
    expect(validateNasBaseUrl('ftp://bad.example.com').ok).toBe(false);
    expect(validateNasBaseUrl('https://nas.example.ts.net/')).toMatchObject({
      ok: true,
      normalized: 'https://nas.example.ts.net',
    });

    saveNasServerUrl('https://nas.example.ts.net/');
    saveNasSyncPin('pin-9999');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          ok: true,
          mode: 'nas-docker',
          appVersion: '7.15.0',
          backupEnabled: true,
          invosProxy: true,
          authRequired: true,
          pinMissingForRemote: false,
          latestBackup: null,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ filename: 'fintrack-backup-remote.json', latest: null }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const status = await checkNasServerStatus();
    expect(status.available).toBe(true);
    expect(status.remoteMode).toBe(true);
    expect(status.invosProxy).toBe(true);
    expect(isInvosLocalProxyAvailable()).toBe(true);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://nas.example.ts.net/api/health',
      expect.objectContaining({ method: 'GET' })
    );

    await uploadBackupToNas('{"test":2}');
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://nas.example.ts.net/api/backups/latest',
      expect.objectContaining({
        method: 'PUT',
        headers: expect.objectContaining({ 'X-FinTrack-Pin': 'pin-9999' }),
      })
    );
  });

  it('disables invosProxy when remote NAS has not configured FINTRACK_SYNC_PIN', async () => {
    saveNasServerUrl('https://nas.example.ts.net');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          ok: true,
          mode: 'nas-docker',
          backupEnabled: true,
          invosProxy: true,
          authRequired: false,
          pinMissingForRemote: true,
          latestBackup: null,
        }),
      })
    );

    const status = await checkNasServerStatus();
    expect(status.available).toBe(true);
    expect(status.pinMissingForRemote).toBe(true);
    expect(status.invosProxy).toBe(false);
    expect(isNasInvosProxyAvailable()).toBe(false);
  });
});
