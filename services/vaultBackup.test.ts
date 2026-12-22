import { describe, expect, it } from 'vitest';
import {
  applyVaultSecrets,
  decryptVault,
  encodeVaultText,
  encryptVault,
  getVaultKeyLabels,
  parseVaultInput,
  readLocalVaultSecrets,
  serializeVaultJson,
  VAULT_FORMAT,
  VAULT_TEXT_PREFIX,
} from './vaultBackup';
import {
  getFinMindToken,
  getInvosToken,
  getNasServerUrl,
  getNasSyncPin,
  saveFinMindToken,
  saveInvosToken,
  saveNasServerUrl,
  saveNasSyncPin,
} from './storage';

describe('vaultBackup (AES-256-GCM encrypted connection vault)', () => {
  const sampleSecrets = {
    ft_nas_url: 'https://fintrack-nas.tail3b04da.ts.net',
    ft_nas_pin: 'SuperStrongPin2026!',
    ft_invos_token: 'inv_readonly_secret_12345',
    ft_finmind_token: 'fm_token_98765',
  };

  it('encrypts and decrypts via both JSON file format and compact FINTRACK-VAULT text', async () => {
    const envelope = await encryptVault(sampleSecrets, 'my-unlock-pass', {
      iterations: 20_000,
      createdAt: '2026-12-23T01:00:00.000Z',
    });

    expect(envelope.format).toBe(VAULT_FORMAT);
    expect(envelope.cipher.name).toBe('AES-GCM');
    const jsonString = serializeVaultJson(envelope);
    expect(jsonString).not.toContain('SuperStrongPin2026!');
    expect(jsonString).not.toContain('inv_readonly_secret_12345');

    // Decrypt from JSON string
    const fromJson = await decryptVault(jsonString, 'my-unlock-pass');
    expect(fromJson).toEqual(sampleSecrets);

    // Decrypt from compact text (even with line breaks inserted by messaging apps)
    const compact = encodeVaultText(envelope);
    expect(compact.startsWith(VAULT_TEXT_PREFIX)).toBe(true);
    const wrappedWithNewlines = `${compact.slice(0, 40)}\n  ${compact.slice(40)}`;
    const fromCompact = await decryptVault(wrappedWithNewlines, 'my-unlock-pass');
    expect(fromCompact).toEqual(sampleSecrets);
  });

  it('rejects wrong passphrase and tampered ciphertext', async () => {
    const envelope = await encryptVault(sampleSecrets, 'correct-pass', { iterations: 20_000 });

    await expect(decryptVault(envelope, 'wrong-pass')).rejects.toThrow('解鎖密碼錯誤或設定包已損毀');

    // Flip a character inside ciphertext
    const tampered = {
      ...envelope,
      ciphertext:
        (envelope.ciphertext[0] === 'A' ? 'B' : 'A') + envelope.ciphertext.slice(1),
    };
    await expect(decryptVault(tampered, 'correct-pass')).rejects.toThrow('解鎖密碼錯誤或設定包已損毀');
  });

  it('rejects short passphrase, empty secrets, and non-vault files', async () => {
    await expect(encryptVault(sampleSecrets, '12345', { iterations: 20_000 })).rejects.toThrow(
      '解鎖密碼至少需要 6 個字元'
    );
    await expect(encryptVault({}, 'valid-pass', { iterations: 20_000 })).rejects.toThrow(
      '尚未儲存任何可匯出'
    );
    expect(() =>
      parseVaultInput(JSON.stringify({ metadata: { format: 'fintrack-ai-backup' }, data: {} }))
    ).toThrow('這不是 FinTrack 加密連線設定包檔案');
  });

  it('reads from localStorage and restores secrets non-destructively', () => {
    saveNasServerUrl('https://fintrack-nas.tail3b04da.ts.net/');
    saveNasSyncPin('pin-abc');
    saveInvosToken('inv_abc');
    saveFinMindToken('fm_abc');

    const local = readLocalVaultSecrets();
    expect(local).toEqual({
      ft_nas_url: 'https://fintrack-nas.tail3b04da.ts.net',
      ft_nas_pin: 'pin-abc',
      ft_invos_token: 'inv_abc',
      ft_finmind_token: 'fm_abc',
    });
    expect(getVaultKeyLabels(local)).toEqual([
      'NAS 遠端網址',
      'NAS 同步密碼',
      '發票存摺 MCP 金鑰',
      'FinMind Token',
    ]);

    localStorage.clear();
    saveFinMindToken('keep-existing-finmind');

    const applied = applyVaultSecrets({
      ft_nas_url: 'https://nas.example.ts.net',
      ft_nas_pin: 'new-pin',
      ft_invos_token: 'inv_new',
    });
    expect(applied).toEqual(['ft_nas_url', 'ft_nas_pin', 'ft_invos_token']);
    expect(getNasServerUrl()).toBe('https://nas.example.ts.net');
    expect(getNasSyncPin()).toBe('new-pin');
    expect(getInvosToken()).toBe('inv_new');
    expect(getFinMindToken()).toBe('keep-existing-finmind');
  });
});
