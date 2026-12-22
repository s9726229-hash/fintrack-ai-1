import {
  getFinMindToken,
  getGoogleClientId,
  getInvosToken,
  getNasServerUrl,
  getNasSyncPin,
  saveFinMindToken,
  saveGoogleClientId,
  saveInvosToken,
  saveNasServerUrl,
  saveNasSyncPin,
} from './storage';

export const VAULT_FORMAT = 'fintrack-ai-vault' as const;
export const VAULT_SCHEMA_VERSION = 1 as const;
export const VAULT_TEXT_PREFIX = 'FINTRACK-VAULT:';
export const VAULT_PBKDF2_ITERATIONS = 310_000;
export const VAULT_MIN_PASSPHRASE_LENGTH = 6;
const VAULT_AAD = 'fintrack-ai-vault:v1';

export const VAULT_INCLUDED_KEYS = [
  'ft_nas_url',
  'ft_nas_pin',
  'ft_invos_token',
  'ft_finmind_token',
  'ft_google_client_id',
] as const;

export type VaultKey = (typeof VAULT_INCLUDED_KEYS)[number];

export const VAULT_KEY_LABELS: Record<VaultKey, string> = {
  ft_nas_url: 'NAS 遠端網址',
  ft_nas_pin: 'NAS 同步密碼',
  ft_invos_token: '發票存摺 MCP 金鑰',
  ft_finmind_token: 'FinMind Token',
  ft_google_client_id: 'Google Client ID',
};

export type VaultSecretsPayload = Partial<Record<VaultKey, string>>;

export interface EncryptedVaultEnvelope {
  format: typeof VAULT_FORMAT;
  schemaVersion: typeof VAULT_SCHEMA_VERSION;
  createdAt: string;
  kdf: {
    name: 'PBKDF2';
    hash: 'SHA-256';
    iterations: number;
    salt: string;
  };
  cipher: {
    name: 'AES-GCM';
    iv: string;
  };
  ciphertext: string;
}

export function isVaultCryptoAvailable(): boolean {
  return Boolean(
    typeof globalThis !== 'undefined' &&
      globalThis.crypto &&
      globalThis.crypto.subtle &&
      typeof globalThis.crypto.getRandomValues === 'function'
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function utf8ToBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(encoded: string): string {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const bytes = base64ToBytes(padded);
  return new TextDecoder().decode(bytes);
}

function sanitizeVaultPayload(raw: unknown): VaultSecretsPayload {
  const result: VaultSecretsPayload = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  const record = raw as Record<string, unknown>;
  for (const key of VAULT_INCLUDED_KEYS) {
    const val = record[key];
    if (typeof val === 'string' && val.trim()) {
      result[key] = val.trim();
    }
  }
  return result;
}

export function readLocalVaultSecrets(): VaultSecretsPayload {
  return sanitizeVaultPayload({
    ft_nas_url: getNasServerUrl(),
    ft_nas_pin: getNasSyncPin(),
    ft_invos_token: getInvosToken(),
    ft_finmind_token: getFinMindToken(),
    ft_google_client_id: getGoogleClientId(),
  });
}

export function getVaultKeyLabels(payload: VaultSecretsPayload): string[] {
  return VAULT_INCLUDED_KEYS.filter((k) => Boolean(payload[k]?.trim())).map(
    (k) => VAULT_KEY_LABELS[k]
  );
}

export function applyVaultSecrets(payload: VaultSecretsPayload): VaultKey[] {
  const clean = sanitizeVaultPayload(payload);
  const applied: VaultKey[] = [];

  if (clean.ft_nas_url) {
    saveNasServerUrl(clean.ft_nas_url);
    applied.push('ft_nas_url');
  }
  if (clean.ft_nas_pin) {
    saveNasSyncPin(clean.ft_nas_pin);
    applied.push('ft_nas_pin');
  }
  if (clean.ft_invos_token) {
    saveInvosToken(clean.ft_invos_token);
    applied.push('ft_invos_token');
  }
  if (clean.ft_finmind_token) {
    saveFinMindToken(clean.ft_finmind_token);
    applied.push('ft_finmind_token');
  }
  if (clean.ft_google_client_id) {
    saveGoogleClientId(clean.ft_google_client_id);
    applied.push('ft_google_client_id');
  }

  return applied;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: salt as BufferSource,
      iterations,
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

export async function encryptVault(
  payload: VaultSecretsPayload,
  passphrase: string,
  options: { iterations?: number; createdAt?: string } = {}
): Promise<EncryptedVaultEnvelope> {
  if (!isVaultCryptoAvailable()) {
    throw new Error('目前瀏覽器環境不支援 Web Crypto 加密，請於 HTTPS 頁面或 localhost 操作。');
  }
  const cleanPassphrase = passphrase.trim();
  if (cleanPassphrase.length < VAULT_MIN_PASSPHRASE_LENGTH) {
    throw new Error(`解鎖密碼至少需要 ${VAULT_MIN_PASSPHRASE_LENGTH} 個字元。`);
  }
  const sanitized = sanitizeVaultPayload(payload);
  if (Object.keys(sanitized).length === 0) {
    throw new Error('目前本機尚未儲存任何可匯出的 NAS 連線或 API 金鑰設定。');
  }

  const iterations = options.iterations ?? VAULT_PBKDF2_ITERATIONS;
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(cleanPassphrase, salt, iterations, ['encrypt']);

  const enc = new TextEncoder();
  const plaintextBytes = enc.encode(JSON.stringify(sanitized));
  const encryptedBuffer = await globalThis.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv as BufferSource,
      additionalData: enc.encode(VAULT_AAD),
    },
    key,
    plaintextBytes
  );

  return {
    format: VAULT_FORMAT,
    schemaVersion: VAULT_SCHEMA_VERSION,
    createdAt: options.createdAt ?? new Date().toISOString(),
    kdf: {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations,
      salt: bytesToBase64(salt),
    },
    cipher: {
      name: 'AES-GCM',
      iv: bytesToBase64(iv),
    },
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
  };
}

export function serializeVaultJson(envelope: EncryptedVaultEnvelope): string {
  return JSON.stringify(envelope, null, 2);
}

export function encodeVaultText(envelope: EncryptedVaultEnvelope): string {
  return `${VAULT_TEXT_PREFIX}${utf8ToBase64Url(JSON.stringify(envelope))}`;
}

export function parseVaultInput(raw: string): EncryptedVaultEnvelope {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('請選擇加密設定檔或貼上 FINTRACK-VAULT 密文。');
  }

  let jsonText = trimmed;
  if (trimmed.startsWith(VAULT_TEXT_PREFIX)) {
    const compact = trimmed.slice(VAULT_TEXT_PREFIX.length).replace(/\s+/g, '');
    try {
      jsonText = base64UrlToUtf8(compact);
    } catch {
      throw new Error('加密密文格式不正確，請確認已完整複製。');
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('設定包不是合法的 JSON 或 FINTRACK-VAULT 密文格式。');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('設定包格式不正確。');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== VAULT_FORMAT || obj.schemaVersion !== VAULT_SCHEMA_VERSION) {
    throw new Error('這不是 FinTrack 加密連線設定包檔案。');
  }

  const kdf = obj.kdf as Record<string, unknown> | undefined;
  const cipher = obj.cipher as Record<string, unknown> | undefined;
  if (
    !kdf ||
    kdf.name !== 'PBKDF2' ||
    kdf.hash !== 'SHA-256' ||
    typeof kdf.iterations !== 'number' ||
    !Number.isInteger(kdf.iterations) ||
    kdf.iterations < 10_000 ||
    kdf.iterations > 2_000_000 ||
    typeof kdf.salt !== 'string' ||
    !kdf.salt
  ) {
    throw new Error('設定包的金鑰衍生參數（KDF）無效。');
  }

  if (
    !cipher ||
    cipher.name !== 'AES-GCM' ||
    typeof cipher.iv !== 'string' ||
    !cipher.iv ||
    typeof obj.ciphertext !== 'string' ||
    !obj.ciphertext
  ) {
    throw new Error('設定包的加密欄位無效。');
  }

  return obj as unknown as EncryptedVaultEnvelope;
}

export async function decryptVault(
  rawOrEnvelope: string | EncryptedVaultEnvelope,
  passphrase: string
): Promise<VaultSecretsPayload> {
  if (!isVaultCryptoAvailable()) {
    throw new Error('目前瀏覽器環境不支援 Web Crypto 解密，請於 HTTPS 頁面或 localhost 操作。');
  }
  const cleanPassphrase = passphrase.trim();
  if (!cleanPassphrase) {
    throw new Error('請輸入解鎖密碼。');
  }

  const envelope =
    typeof rawOrEnvelope === 'string' ? parseVaultInput(rawOrEnvelope) : rawOrEnvelope;

  let salt: Uint8Array;
  let iv: Uint8Array;
  let ciphertext: Uint8Array;
  try {
    salt = base64ToBytes(envelope.kdf.salt);
    iv = base64ToBytes(envelope.cipher.iv);
    ciphertext = base64ToBytes(envelope.ciphertext);
  } catch {
    throw new Error('設定包內容已損毀，無法解碼。');
  }

  const key = await deriveAesKey(cleanPassphrase, salt, envelope.kdf.iterations, ['decrypt']);

  try {
    const decryptedBuffer = await globalThis.crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv as BufferSource,
        additionalData: new TextEncoder().encode(VAULT_AAD),
      },
      key,
      ciphertext as BufferSource
    );
    const decodedText = new TextDecoder().decode(decryptedBuffer);
    const parsed = JSON.parse(decodedText);
    const sanitized = sanitizeVaultPayload(parsed);
    if (Object.keys(sanitized).length === 0) {
      throw new Error('設定包內沒有可還原的連線或金鑰資料。');
    }
    return sanitized;
  } catch (err) {
    if (err instanceof Error && err.message.includes('設定包內沒有')) {
      throw err;
    }
    throw new Error('解鎖密碼錯誤或設定包已損毀，無法解密。');
  }
}
