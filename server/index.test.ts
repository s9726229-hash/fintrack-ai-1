// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
// @ts-expect-error ESM server file without separate .d.ts
import { createFinTrackServer } from './index.mjs';

const validBackup = JSON.stringify({
  metadata: {
    format: 'fintrack-ai-backup',
    schemaVersion: 1,
    appVersion: '7.15.0',
    createdAt: '2026-12-17T00:00:00.000Z',
  },
  data: {
    ft_assets: [{ id: 'a1', name: '現金', amount: 10000 }],
    ft_transactions: [],
  },
});

describe('NAS Docker server (server/index.mjs)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function startTestServer(opts: { pin?: string; maxBackups?: number } = {}) {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'fintrack-nas-test-'));
    const distDir = path.join(tmpRoot, 'dist');
    const dataDir = path.join(tmpRoot, 'data');
    await fs.mkdir(distDir, { recursive: true });
    await fs.writeFile(path.join(distDir, 'index.html'), '<html><body>FinTrack</body></html>', 'utf8');

    const server = createFinTrackServer({
      distDir,
      dataDir,
      pin: opts.pin ?? '',
      maxBackups: opts.maxBackups ?? 2,
      appVersion: '7.15.0',
    });

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;

    cleanups.push(async () => {
      await new Promise<void>(resolve => server.close(() => resolve()));
      await fs.rm(tmpRoot, { recursive: true, force: true });
    });

    return { baseUrl, dataDir };
  }

  it('reports health, saves and restores backups, rotates history, and rejects secret fields', async () => {
    const { baseUrl } = await startTestServer({ maxBackups: 2 });

    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = await healthRes.json();
    expect(health).toMatchObject({
      ok: true,
      mode: 'nas-docker',
      appVersion: '7.15.0',
      backupEnabled: true,
      invosProxy: true,
      authRequired: false,
      latestBackup: null,
    });

    // 2. Rejects backup containing secret token key
    const secretRes = await fetch(`${baseUrl}/api/backups/latest`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        metadata: { format: 'fintrack-ai-backup', schemaVersion: 1 },
        data: { ft_invos_token: 'inv_secret' },
      }),
    });
    expect(secretRes.status).toBe(400);

    // 3. Save 3 backups -> rotates to maxBackups=2
    for (let i = 0; i < 3; i++) {
      const saveRes = await fetch(`${baseUrl}/api/backups/latest`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: validBackup,
      });
      expect(saveRes.status).toBe(200);
      await new Promise(r => setTimeout(r, 15));
    }

    const listRes = await fetch(`${baseUrl}/api/backups`);
    const listData = await listRes.json();
    expect(listData.backups).toHaveLength(2);
    expect(listData.latest.historyCount).toBe(2);

    // 4. Download latest backup matches saved payload
    const latestRes = await fetch(`${baseUrl}/api/backups/latest`);
    expect(latestRes.status).toBe(200);
    expect(await latestRes.text()).toBe(validBackup);

    // 5. Blocks path traversal on backup filename
    const badRes = await fetch(`${baseUrl}/api/backups/..%2F..%2Fetc%2Fpasswd`);
    expect(badRes.status).toBe(400);
  });

  it('enforces optional FINTRACK_SYNC_PIN on backup endpoints', async () => {
    const { baseUrl } = await startTestServer({ pin: 'my-secret-pin' });

    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    expect(health.authRequired).toBe(true);

    // Without PIN -> 401
    const unauthRes = await fetch(`${baseUrl}/api/backups/latest`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: validBackup,
    });
    expect(unauthRes.status).toBe(401);

    // With correct PIN -> 200
    const authRes = await fetch(`${baseUrl}/api/backups/latest`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-FinTrack-Pin': 'my-secret-pin',
      },
      body: validBackup,
    });
    expect(authRes.status).toBe(200);
  });
});
