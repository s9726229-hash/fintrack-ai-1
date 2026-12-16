import { describe, expect, it } from 'vitest';
import { generateFallbackUUID, sha256FallbackHex, sha256Hex } from './cryptoCompat';

describe('cryptoCompat LAN HTTP fallbacks', () => {
  it('computes bit-for-bit identical SHA-256 hashes as Web Crypto across empty, ASCII, and CJK JSON', async () => {
    const samples = [
      '',
      'abc',
      '{"assets":[{"name":"薪轉帳戶","amount":123456}],"note":"FinTrack AI 綠聯 NAS 備份測試"}',
      'a'.repeat(500),
    ];

    for (const text of samples) {
      const bytes = new TextEncoder().encode(text);
      const webCryptoHash = await sha256Hex(bytes);
      const fallbackHash = sha256FallbackHex(bytes);
      expect(fallbackHash).toBe(webCryptoHash);
      expect(fallbackHash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('generates valid RFC 4122 v4 UUIDs', () => {
    const ids = new Set(Array.from({ length: 20 }, () => generateFallbackUUID()));
    expect(ids.size).toBe(20);
    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });
});
