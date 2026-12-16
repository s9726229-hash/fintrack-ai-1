import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkNasServerStatus, downloadBackupFromNas, uploadBackupToNas } from './nasSync';
import { isInvosLocalProxyAvailable, setNasInvosProxyAvailable } from './invosMcp';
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
});
