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

  async function startTestServer(opts: {
    pin?: string;
    maxBackups?: number;
    allowedOrigins?: string | string[];
    invosUpstream?: string;
    pinMaxFailures?: number;
    pinWindowMs?: number;
    pinLockoutMs?: number;
  } = {}) {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'fintrack-nas-test-'));
    const distDir = path.join(tmpRoot, 'dist');
    const dataDir = path.join(tmpRoot, 'data');
    await fs.mkdir(distDir, { recursive: true });
    await fs.writeFile(path.join(distDir, 'index.html'), '<html><body>FinTrack</body></html>', 'utf8');

    const server = createFinTrackServer({
      distDir,
      dataDir,
      pin: opts.pin ?? '',
      allowedOrigins: opts.allowedOrigins ?? '',
      invosUpstream: opts.invosUpstream,
      pinMaxFailures: opts.pinMaxFailures,
      pinWindowMs: opts.pinWindowMs,
      pinLockoutMs: opts.pinLockoutMs,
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

    // Rejects backup containing ft_nas_pin secret key
    const nasPinSecretRes = await fetch(`${baseUrl}/api/backups/latest`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-FinTrack-Pin': 'my-secret-pin',
      },
      body: JSON.stringify({
        metadata: { format: 'fintrack-ai-backup', schemaVersion: 1 },
        data: { ft_nas_pin: 'leaked-pin' },
      }),
    });
    expect(nasPinSecretRes.status).toBe(400);

    // Invos MCP proxy also requires PIN when configured
    const invosNoPin = await fetch(`${baseUrl}/api/invos-mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
    });
    expect(invosNoPin.status).toBe(401);
    expect(await invosNoPin.json()).toMatchObject({ code: 'NAS_PIN_REQUIRED' });
  });

  it('supports CORS preflight & ALLOWED_ORIGINS with mandatory PIN for cross-origin access', async () => {
    const ghOrigin = 'https://s9726229-hash.github.io';
    const { baseUrl } = await startTestServer({
      pin: 'remote-pin-123',
      allowedOrigins: `${ghOrigin}/, http://localhost:3000`,
    });

    // Allowed origin preflight -> 204 with CORS + exposed Mcp-Session-Id
    const preflightOk = await fetch(`${baseUrl}/api/invos-mcp`, {
      method: 'OPTIONS',
      headers: { Origin: ghOrigin },
    });
    expect(preflightOk.status).toBe(204);
    expect(preflightOk.headers.get('access-control-allow-origin')).toBe(ghOrigin);
    expect(preflightOk.headers.get('access-control-expose-headers')).toContain('Mcp-Session-Id');
    expect(preflightOk.headers.get('access-control-allow-headers')).toContain('X-FinTrack-Pin');

    // Disallowed origin preflight -> 403 without ACAO
    const preflightBad = await fetch(`${baseUrl}/api/backups`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(preflightBad.status).toBe(403);
    expect(preflightBad.headers.get('access-control-allow-origin')).toBeNull();

    // Allowed origin health check -> 200 with CORS
    const healthRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: ghOrigin },
    });
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('access-control-allow-origin')).toBe(ghOrigin);
    expect(await healthRes.json()).toMatchObject({
      ok: true,
      authRequired: true,
      pinMissingForRemote: false,
      latestBackup: null,
    });

    // Allowed origin backup list without PIN -> 401
    const noPinRes = await fetch(`${baseUrl}/api/backups`, {
      headers: { Origin: ghOrigin },
    });
    expect(noPinRes.status).toBe(401);
    expect(noPinRes.headers.get('access-control-allow-origin')).toBe(ghOrigin);

    // Allowed origin backup list with PIN -> 200
    const withPinRes = await fetch(`${baseUrl}/api/backups`, {
      headers: { Origin: ghOrigin, 'X-FinTrack-Pin': 'remote-pin-123' },
    });
    expect(withPinRes.status).toBe(200);
    expect(withPinRes.headers.get('access-control-allow-origin')).toBe(ghOrigin);
  });

  it('rejects cross-origin API writes/reads when ALLOWED_ORIGINS is set without FINTRACK_SYNC_PIN', async () => {
    const ghOrigin = 'https://s9726229-hash.github.io';
    const { baseUrl } = await startTestServer({
      pin: '',
      allowedOrigins: ghOrigin,
    });

    const health = await (await fetch(`${baseUrl}/api/health`, { headers: { Origin: ghOrigin } })).json();
    expect(health.pinMissingForRemote).toBe(true);
    expect(health.latestBackup).toBeNull();

    const listRes = await fetch(`${baseUrl}/api/backups`, { headers: { Origin: ghOrigin } });
    expect(listRes.status).toBe(403);
    expect(await listRes.json()).toMatchObject({ code: 'NAS_PIN_NOT_CONFIGURED' });
  });

  it('locks out a client IP after repeated wrong PIN attempts and isolates other IPs via loopback X-Forwarded-For', async () => {
    const { baseUrl } = await startTestServer({
      pin: 'correct-pin-999',
      pinMaxFailures: 3,
      pinWindowMs: 60_000,
      pinLockoutMs: 60_000,
    });

    // 1st and 2nd wrong attempts -> 401
    for (let i = 0; i < 2; i += 1) {
      const res = await fetch(`${baseUrl}/api/backups`, {
        headers: { 'X-FinTrack-Pin': 'wrong', 'X-Forwarded-For': '203.0.113.10' },
      });
      expect(res.status).toBe(401);
    }

    // 3rd wrong attempt -> 429 locked out
    const lockedRes = await fetch(`${baseUrl}/api/backups`, {
      headers: { 'X-FinTrack-Pin': 'wrong', 'X-Forwarded-For': '203.0.113.10' },
    });
    expect(lockedRes.status).toBe(429);
    expect(lockedRes.headers.get('retry-after')).toBeTruthy();
    expect(await lockedRes.json()).toMatchObject({ code: 'NAS_PIN_LOCKED' });

    // Even with correct PIN, the locked IP remains blocked during lockout
    const stillLockedRes = await fetch(`${baseUrl}/api/backups`, {
      headers: { 'X-FinTrack-Pin': 'correct-pin-999', 'X-Forwarded-For': '203.0.113.10' },
    });
    expect(stillLockedRes.status).toBe(429);

    // A different client IP with correct PIN still works
    const otherIpRes = await fetch(`${baseUrl}/api/backups`, {
      headers: { 'X-FinTrack-Pin': 'correct-pin-999', 'X-Forwarded-For': '203.0.113.20' },
    });
    expect(otherIpRes.status).toBe(200);
  });
});
