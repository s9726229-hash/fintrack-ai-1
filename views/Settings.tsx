
import React, { useState, useEffect, useSyncExternalStore } from 'react';
import { Button, InfoHint, Input, Modal, Select } from '../components/ui';
import {
  clearAllData,
  downloadBackupFile,
  getGoogleClientId,
  saveGoogleClientId,
  getFeeDiscount,
  saveFeeDiscount,
  getInvosToken,
  saveInvosToken,
  getNasServerUrl,
  saveNasServerUrl,
  getNasSyncPin,
  saveNasSyncPin,
} from '../services/storage';
import { initGapi, initGis, handleAuthClick, uploadToDrive, downloadFromDrive, getBackupMetadata, checkConnection } from '../services/googleDrive';
import { Download, Upload, CheckCircle2, AlertCircle, X, Cloud, RefreshCw, LogIn, Trash2, Percent, Copy, Lock, ChevronDown, Share, PlusSquare } from 'lucide-react';
import { fetchFinMindUsage } from '../services/stock';
import {
  isInvosLocalProxyAvailable,
  listInvosTools,
  subscribeInvosProxyAvailability,
  type InvosMcpInspectResult,
} from '../services/invosMcp';
import {
  checkNasServerStatus,
  downloadBackupFromNas,
  listNasBackups,
  uploadBackupToNas,
  validateNasBaseUrl,
  type NasBackupEntry,
  type NasServerStatus,
} from '../services/nasSync';
import {
  applyVaultSecrets,
  decryptVault,
  encodeVaultText,
  encryptVault,
  getVaultKeyLabels,
  isVaultCryptoAvailable,
  serializeVaultJson,
  VAULT_KEY_LABELS,
  VAULT_MIN_PASSPHRASE_LENGTH,
  type VaultSecretsPayload,
} from '../services/vaultBackup';
import { createBackupEnvelope, serializeBackup } from '../services/backup/export';
import type { BackupPreview, ParsedBackup } from '../services/backup/model';
import { parseBackupJson } from '../services/backup/parse';
import { buildBackupPreview } from '../services/backup/preview';
import { replacePortableData } from '../services/backup/replace';
import { APP_VERSION } from '../services/appVersion';
import { readPortableSnapshot } from '../services/backup/snapshot';
import { recordBackup } from '../services/backup/status';
import { BackupStatusPanel } from '../components/BackupStatusPanel';
import { BackupIgnoredFields } from '../components/BackupIgnoredFields';
import { getMealSubsidySettings, saveMealSubsidySettings, findSubsidyBackfill, applySubsidyBackfill, type MealSubsidySettings } from '../services/mealSubsidy';
import { getTransactions, saveTransactions } from '../services/storage';

import type { ManualUpdateCheckResult } from '../hooks/usePwaUpdate';
import type { PwaInstallState } from '../hooks/usePwaInstall';

interface SettingsProps {
  onDataChange: () => void;
  reloadPage?: () => void;
  onImportStart?: () => Promise<void>;
  onImportFinish?: () => void;
  hasAppUpdate?: boolean;
  isCheckingUpdate?: boolean;
  onCheckAppUpdate?: () => Promise<ManualUpdateCheckResult>;
  onApplyAppUpdate?: () => Promise<void>;
  pwaInstall?: PwaInstallState;
}




export const Settings: React.FC<SettingsProps> = ({
  onDataChange,
  reloadPage = () => window.location.reload(),
  onImportStart = () => Promise.resolve(),
  onImportFinish = () => undefined,
  hasAppUpdate = false,
  isCheckingUpdate = false,
  onCheckAppUpdate,
  onApplyAppUpdate,
  pwaInstall,
}) => {
  const [updateCheckMsg, setUpdateCheckMsg] = useState<string | null>(null);
  const [showIosInstallGuide, setShowIosInstallGuide] = useState(false);
  const [notification, setNotification] = useState<{type: 'success' | 'error', message: string} | null>(null);
  const [feeDiscount, setFeeDiscount] = useState(0.28);
  const [mealSubsidy, setMealSubsidy] = useState<MealSubsidySettings>(() => getMealSubsidySettings());
  const [subsidyPreview, setSubsidyPreview] = useState<{ count: number; totalSubsidy: number } | null>(null);

  const [finmindToken, setFinmindToken] = useState('');
  const [apiUsage, setApiUsage] = useState<{ user_count: number, api_request_limit: number } | null>(null);
  const [invosToken, setInvosToken] = useState('');
  const [isTestingInvos, setIsTestingInvos] = useState(false);
  const [invosInspectResult, setInvosInspectResult] = useState<InvosMcpInspectResult | null>(null);
  const [nasStatus, setNasStatus] = useState<NasServerStatus>({
    available: false,
    backupEnabled: false,
    invosProxy: false,
    authRequired: false,
    pinMissingForRemote: false,
    remoteMode: false,
    baseUrl: '',
    latestBackup: null,
  });
  const [nasUrl, setNasUrl] = useState('');
  const [nasPin, setNasPin] = useState('');
  const [nasBackups, setNasBackups] = useState<NasBackupEntry[]>([]);
  const [selectedNasBackup, setSelectedNasBackup] = useState<string>('');
  const [isNasLoading, setIsNasLoading] = useState(false);
  const invosProxyFlag = useSyncExternalStore(
    subscribeInvosProxyAvailability,
    isInvosLocalProxyAvailable
  );
  const invosLocalAvailable = invosProxyFlag || nasStatus.invosProxy;
  const nasUrlValidation = validateNasBaseUrl(nasUrl);
  const [googleClientId, setGoogleClientId] = useState('');
  const [isDriveConnected, setIsDriveConnected] = useState(false);
  const [isDriveLoading, setIsDriveLoading] = useState(false);
  type AdvancedKey = 'finmind' | 'invos' | 'nas' | 'vault' | 'gdrive';
  const [expandedAdvanced, setExpandedAdvanced] = useState<Record<AdvancedKey, boolean>>(() => {
    try {
      return {
        finmind: false,
        invos: false,
        nas: false,
        vault: false,
        gdrive: Boolean(localStorage.getItem('ft_google_client_id')),
      };
    } catch {
      return { finmind: false, invos: false, nas: false, vault: false, gdrive: false };
    }
  });
  const toggleAdvanced = (key: AdvancedKey) =>
    setExpandedAdvanced(prev => ({ ...prev, [key]: !prev[key] }));

  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [previewContent, setPreviewContent] = useState<{ parsed: ParsedBackup; preview: BackupPreview } | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  // Encrypted Connection Vault State
  const vaultCryptoAvailable = isVaultCryptoAvailable();
  const [isVaultExportOpen, setIsVaultExportOpen] = useState(false);
  const [vaultExportPass, setVaultExportPass] = useState('');
  const [vaultExportConfirm, setVaultExportConfirm] = useState('');
  const [vaultExportError, setVaultExportError] = useState<string | null>(null);
  const [vaultExportText, setVaultExportText] = useState('');
  const [isVaultWorking, setIsVaultWorking] = useState(false);

  const [isVaultImportOpen, setIsVaultImportOpen] = useState(false);
  const [vaultImportRaw, setVaultImportRaw] = useState('');
  const [vaultImportFileName, setVaultImportFileName] = useState('');
  const [vaultImportPass, setVaultImportPass] = useState('');
  const [vaultImportError, setVaultImportError] = useState<string | null>(null);

  const currentVaultPayload: VaultSecretsPayload = {
    ...(nasUrl.trim() ? { ft_nas_url: nasUrl.trim() } : {}),
    ...(nasPin.trim() ? { ft_nas_pin: nasPin.trim() } : {}),
    ...(invosToken.trim() ? { ft_invos_token: invosToken.trim() } : {}),
    ...(finmindToken.trim() ? { ft_finmind_token: finmindToken.trim() } : {}),
    ...(googleClientId.trim() ? { ft_google_client_id: googleClientId.trim() } : {}),
  };
  const currentVaultLabels = getVaultKeyLabels(currentVaultPayload);

  useEffect(() => {
    setFeeDiscount(getFeeDiscount());
    setFinmindToken(localStorage.getItem('ft_finmind_token') || '');
    setInvosToken(getInvosToken());
    fetchFinMindUsage().then(setApiUsage);
    const storedClientId = getGoogleClientId();
    if (storedClientId) {
        setGoogleClientId(storedClientId);
        autoInitDrive(storedClientId);
    }
    const storedNasUrl = getNasServerUrl();
    const storedNasPin = getNasSyncPin();
    setNasUrl(storedNasUrl);
    setNasPin(storedNasPin);
    void (async () => {
      const status = await checkNasServerStatus(storedNasUrl);
      setNasStatus(status);
      if (status.available && !status.pinMissingForRemote && (!status.authRequired || storedNasPin.trim())) {
        try {
          const list = await listNasBackups(storedNasPin, storedNasUrl);
          setNasBackups(list.backups);
          if (list.latest) {
            setNasStatus(prev => ({ ...prev, latestBackup: list.latest }));
          }
        } catch {
          // ignore initial list error
        }
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const autoInitDrive = async (clientId: string) => {
      try {
          await initGapi();
          await initGis(clientId);
          if (checkConnection()) setIsDriveConnected(true);
      } catch (e) {
          console.debug("Drive auto-init skipped", e);
      }
  };

  const showNotify = (type: 'success' | 'error', message: string) => {
      setNotification({ type, message });
      setTimeout(() => setNotification(null), 5000);
  };

  const serializeCurrentBackup = () => serializeBackup(
      createBackupEnvelope(readPortableSnapshot(localStorage), new Date().toISOString()),
  );

  const prepareImport = (raw: string) => {
      const result = parseBackupJson(raw);
      if (!result.ok) {
          setPreviewContent(null);
          setIsPreviewModalOpen(false);
          showNotify('error', `備份無法匯入：${result.errors.map((error) => `${error.path} — ${error.message}`).join('；')}`);
          return;
      }

      setPreviewContent({
          parsed: result.parsed,
          preview: buildBackupPreview(readPortableSnapshot(localStorage), result.parsed),
      });
      setIsPreviewModalOpen(true);
  };

  const closePreview = () => {
      if (isImporting) return;
      setIsPreviewModalOpen(false);
      setPreviewContent(null);
  };


  
  const handleSaveMealSubsidy = () => {
      saveMealSubsidySettings(mealSubsidy);
      const preview = findSubsidyBackfill(getTransactions(), mealSubsidy);
      setSubsidyPreview(preview.count > 0 ? { count: preview.count, totalSubsidy: preview.totalSubsidy } : null);
      showNotify('success', preview.count > 0 ? `餐費補助設定已儲存，歷史有 ${preview.count} 筆可補登（補助合計 ${preview.totalSubsidy}）` : '餐費補助設定已儲存');
  };
  const handleApplySubsidyBackfill = () => {
      const txs = getTransactions();
      const { candidates } = findSubsidyBackfill(txs, mealSubsidy);
      if (candidates.length === 0) { setSubsidyPreview(null); return; }
      saveTransactions(applySubsidyBackfill(txs, candidates));
      setSubsidyPreview(null);
      onDataChange();
      showNotify('success', `已補登 ${candidates.length} 筆餐費補助沖銷`);
  };

  const handleSaveFeeDiscount = () => {
      saveFeeDiscount(feeDiscount);
      showNotify('success', '手續費折扣已儲存！');
  };

  const handleSaveFinMindToken = () => {
      localStorage.setItem('ft_finmind_token', finmindToken.trim());
      showNotify('success', 'FinMind API Token Saved!');
        fetchFinMindUsage().then(setApiUsage);
  };

  const handleSaveInvosToken = () => {
      saveInvosToken(invosToken.trim());
      showNotify('success', '發票存摺 MCP 金鑰已儲存於本機。');
  };

  const handleSaveAndTestNas = async () => {
      const validation = validateNasBaseUrl(nasUrl);
      if (!validation.ok) {
          showNotify('error', validation.error);
          return;
      }
      const cleanUrl = validation.normalized;
      const cleanPin = nasPin.trim();
      saveNasServerUrl(cleanUrl);
      saveNasSyncPin(cleanPin);
      setNasUrl(cleanUrl);
      setNasPin(cleanPin);

      setIsNasLoading(true);
      try {
          const status = await checkNasServerStatus(cleanUrl);
          setNasStatus(status);
          if (!status.available) {
              setNasBackups([]);
              showNotify('error', status.error || '無法連線至 NAS 伺服器，請確認網址與容器狀態。');
              return;
          }
          if (status.pinMissingForRemote) {
              setNasBackups([]);
              showNotify('error', '已連上遠端 NAS，但 NAS 尚未設定 FINTRACK_SYNC_PIN，跨網域讀寫與發票代理會被拒絕。');
              return;
          }
          if (status.authRequired && !cleanPin) {
              setNasBackups([]);
              showNotify('error', '已連上 NAS，請輸入 NAS 同步密碼（FINTRACK_SYNC_PIN）以完成驗證。');
              return;
          }
          const list = await listNasBackups(cleanPin, cleanUrl);
          setNasBackups(list.backups);
          setNasStatus(prev => ({ ...prev, latestBackup: list.latest }));
          showNotify(
              'success',
              status.remoteMode
                  ? '遠端 NAS 連線成功！備份同步與發票存摺代理皆已就緒。'
                  : 'NAS 連線成功！'
          );
      } catch (e: any) {
          setNasBackups([]);
          showNotify('error', e?.message || 'NAS 驗證失敗，請檢查同步密碼與 NAS 設定。');
      } finally {
          setIsNasLoading(false);
      }
  };

  const handleClearRemoteNas = async () => {
      saveNasServerUrl('');
      setNasUrl('');
      setSelectedNasBackup('');
      setIsNasLoading(true);
      try {
          const status = await checkNasServerStatus('');
          setNasStatus(status);
          if (!status.available) {
              setNasBackups([]);
          }
          showNotify('success', '已清除遠端 NAS 網址設定。');
      } finally {
          setIsNasLoading(false);
      }
  };

  const handleRefreshNasBackups = async (overridePin?: string) => {
      const effectivePin = (overridePin ?? nasPin).trim();
      saveNasSyncPin(effectivePin);
      setIsNasLoading(true);
      try {
          const list = await listNasBackups(effectivePin, nasUrl);
          setNasBackups(list.backups);
          setNasStatus(prev => ({ ...prev, latestBackup: list.latest }));
          showNotify('success', '已驗證並更新 NAS 備份清單。');
      } catch (e: any) {
          showNotify('error', e?.message || '無法讀取 NAS 備份清單。');
      } finally {
          setIsNasLoading(false);
      }
  };

  const handleBackupToNas = async () => {
      const effectivePin = nasPin.trim();
      saveNasSyncPin(effectivePin);
      setIsNasLoading(true);
      try {
          const serialized = serializeCurrentBackup();
          const result = await uploadBackupToNas(serialized, effectivePin, nasUrl);
          recordBackup(localStorage, 'nasAt');
          setNasStatus(prev => ({ ...prev, latestBackup: result.latest }));
          try {
              const list = await listNasBackups(effectivePin, nasUrl);
              setNasBackups(list.backups);
          } catch {
              // ignore secondary refresh error
          }
          showNotify('success', `已成功備份至 NAS（${result.filename}）！`);
      } catch (e: any) {
          showNotify('error', e?.message || '備份至 NAS 失敗，請稍後再試。');
      } finally {
          setIsNasLoading(false);
      }
  };

  const handleRestoreFromNas = async () => {
      const effectivePin = nasPin.trim();
      saveNasSyncPin(effectivePin);
      setIsNasLoading(true);
      try {
          const raw = await downloadBackupFromNas(selectedNasBackup || undefined, effectivePin, nasUrl);
          prepareImport(raw);
      } catch (e: any) {
          showNotify('error', e?.message || '無法從 NAS 讀取備份檔案。');
      } finally {
          setIsNasLoading(false);
      }
  };

  const handleTestInvosConnection = async () => {
      const token = invosToken.trim();
      if (!token) {
          showNotify('error', '請先輸入發票存摺 inv_ 金鑰。');
          return;
      }
      saveInvosToken(token);
      setIsTestingInvos(true);
      try {
          const result = await listInvosTools(token);
          setInvosInspectResult(result);
          showNotify('success', `發票存摺 MCP 連線成功！共偵測到 ${result.tools.length} 個可用工具。`);
      } catch (e: any) {
          setInvosInspectResult(null);
          showNotify('error', e?.message || '發票存摺 MCP 連線失敗。');
      } finally {
          setIsTestingInvos(false);
      }
  };

  const handleCopyInvosSchema = async () => {
      if (!invosInspectResult) return;
      try {
          await navigator.clipboard.writeText(JSON.stringify(invosInspectResult, null, 2));
          showNotify('success', '已複製工具規格（不含金鑰與個人發票資料）。');
      } catch {
          showNotify('error', '複製失敗，請手動選取下方文字複製。');
      }
  };

  const handleOpenVaultExport = () => {
      setVaultExportPass('');
      setVaultExportConfirm('');
      setVaultExportError(null);
      setVaultExportText('');
      setIsVaultExportOpen(true);
  };

  const buildEncryptedVault = async () => {
      if (currentVaultLabels.length === 0) {
          setVaultExportError('目前尚未填寫任何 NAS 網址、密碼或 API 金鑰。');
          return null;
      }
      if (vaultExportPass.trim().length < VAULT_MIN_PASSPHRASE_LENGTH) {
          setVaultExportError(`解鎖密碼至少需要 ${VAULT_MIN_PASSPHRASE_LENGTH} 個字元。`);
          return null;
      }
      if (vaultExportPass !== vaultExportConfirm) {
          setVaultExportError('兩次輸入的解鎖密碼不一致，請重新確認。');
          return null;
      }
      setVaultExportError(null);
      return encryptVault(currentVaultPayload, vaultExportPass);
  };

  const handleDownloadVaultFile = async () => {
      setIsVaultWorking(true);
      try {
          const envelope = await buildEncryptedVault();
          if (!envelope) return;
          const date = new Date().toISOString().split('T')[0];
          downloadBackupFile(serializeVaultJson(envelope), `fintrack_vault_${date}.json`);
          showNotify('success', `已下載加密連線設定包（含 ${currentVaultLabels.join('、')}）。`);
      } catch (e: any) {
          setVaultExportError(e?.message || '產生加密設定包失敗。');
      } finally {
          setIsVaultWorking(false);
      }
  };

  const handleCopyVaultText = async () => {
      setIsVaultWorking(true);
      try {
          const envelope = await buildEncryptedVault();
          if (!envelope) return;
          const compact = encodeVaultText(envelope);
          setVaultExportText(compact);
          try {
              await navigator.clipboard.writeText(compact);
              showNotify('success', '已產生並複製加密設定密文，可直接貼到手機備忘錄或 LINE。');
          } catch {
              showNotify('success', '已產生加密設定密文，請從下方框框手動全選複製。');
          }
      } catch (e: any) {
          setVaultExportError(e?.message || '產生加密密文失敗。');
      } finally {
          setIsVaultWorking(false);
      }
  };

  const handleOpenVaultImport = () => {
      setVaultImportRaw('');
      setVaultImportFileName('');
      setVaultImportPass('');
      setVaultImportError(null);
      setIsVaultImportOpen(true);
  };

  const handleVaultFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
          const content = ev.target?.result;
          if (typeof content === 'string') {
              setVaultImportRaw(content);
              setVaultImportFileName(file.name);
              setVaultImportError(null);
          } else {
              setVaultImportError('無法讀取加密設定檔。');
          }
      };
      reader.onerror = () => setVaultImportError('無法讀取加密設定檔。');
      reader.readAsText(file);
      e.target.value = '';
  };

  const handleConfirmVaultImport = async () => {
      if (!vaultImportRaw.trim()) {
          setVaultImportError('請選擇 .json 加密檔或貼上 FINTRACK-VAULT 密文。');
          return;
      }
      if (!vaultImportPass.trim()) {
          setVaultImportError('請輸入解鎖密碼。');
          return;
      }
      setVaultImportError(null);
      setIsVaultWorking(true);
      try {
          const decrypted = await decryptVault(vaultImportRaw, vaultImportPass);
          const appliedKeys = applyVaultSecrets(decrypted);
          const appliedLabels = appliedKeys.map((k) => VAULT_KEY_LABELS[k]);

          if (decrypted.ft_nas_url) setNasUrl(decrypted.ft_nas_url);
          if (decrypted.ft_nas_pin) setNasPin(decrypted.ft_nas_pin);
          if (decrypted.ft_invos_token) setInvosToken(decrypted.ft_invos_token);
          if (decrypted.ft_finmind_token) {
              setFinmindToken(decrypted.ft_finmind_token);
              fetchFinMindUsage().then(setApiUsage);
          }
          if (decrypted.ft_google_client_id) {
              setGoogleClientId(decrypted.ft_google_client_id);
              autoInitDrive(decrypted.ft_google_client_id);
          }

          let nasAutoConnected = false;
          if (decrypted.ft_nas_url || decrypted.ft_nas_pin) {
              const targetUrl = decrypted.ft_nas_url ?? nasUrl;
              const targetPin = decrypted.ft_nas_pin ?? nasPin;
              const status = await checkNasServerStatus(targetUrl);
              setNasStatus(status);
              if (status.available && !status.pinMissingForRemote) {
                  try {
                      const list = await listNasBackups(targetPin, targetUrl);
                      setNasBackups(list.backups);
                      setNasStatus(prev => ({ ...prev, latestBackup: list.latest }));
                      nasAutoConnected = true;
                  } catch {
                      // PIN check or list fetch failed; user will see status on card
                  }
              }
          }

          setIsVaultImportOpen(false);
          setVaultImportPass('');
          setVaultImportRaw('');
          setVaultImportFileName('');
          showNotify(
              'success',
              `已解鎖並還原 ${appliedLabels.length} 項設定（${appliedLabels.join('、')}）${nasAutoConnected ? '，並已自動連上 NAS！' : '。'}`
          );
      } catch (e: any) {
          setVaultImportError(e?.message || '解密失敗，請確認密碼與設定包內容。');
      } finally {
          setIsVaultWorking(false);
      }
  };

  const handleSaveClientId = () => {
      saveGoogleClientId(googleClientId.trim());
      showNotify('success', 'Google Client ID 已儲存。請嘗試點擊連接。');
      autoInitDrive(googleClientId.trim());
  };

  const handleConnectDrive = async () => {
      if (!googleClientId) {
          showNotify('error', '請先輸入 Google Client ID');
          return;
      }
      setIsDriveLoading(true);
      try {
          await initGapi();
          await initGis(googleClientId);
          await handleAuthClick();
          setIsDriveConnected(true);
          showNotify('success', 'Google Drive 連接成功！');
          const backup = await getBackupMetadata();
          if (backup) {
              const date = new Date(backup.modifiedTime).toLocaleString();
              if (confirm(`🔍 偵測到雲端備份檔\n\n備份時間：${date}\n\n是否立即下載並還原至此裝置？`)) {
                  await performRestore();
              }
          }
      } catch (e: any) {
          showNotify('error', `連接失敗: ${e.message || '授權錯誤，請檢查來源網址設定'}`);
      } finally {
          setIsDriveLoading(false);
      }
  };

  const handleBackupToDrive = async () => {
      if(!isDriveConnected) return;
      setIsDriveLoading(true);
      try {
          await uploadToDrive(serializeCurrentBackup());
          try { recordBackup(localStorage, 'cloudAt'); } catch {
              showNotify('error', '雲端備份成功，但本機無法保存備份時間。');
              return;
          }
          showNotify('success', '備份成功！安全備份已儲存至您的 Google Drive。');
      } catch (e) {
          showNotify('error', '上傳失敗，請檢查網路或授權。');
      } finally {
          setIsDriveLoading(false);
      }
  };

  const performRestore = async () => {
      try {
          const raw = await downloadFromDrive();
          prepareImport(raw);
      } catch (e: any) {
           showNotify('error', `下載失敗: ${e.message || '找不到備份檔'}`);
      }
  };

  const handleRestoreFromDrive = async () => {
      if(!isDriveConnected) return;
      setIsDriveLoading(true);
      try {
          await performRestore();
      } finally {
          setIsDriveLoading(false);
      }
  };

  const handleExportBackup = () => {
    try {
      downloadBackupFile(
          serializeCurrentBackup(),
          `fintrack_ai_backup_${new Date().toISOString().split('T')[0]}.json`,
      );
      try { recordBackup(localStorage, 'exportedAt'); } catch {
          showNotify('error', '已送出下載，但無法保存匯出時間；請確認檔案已下載。');
          return;
      }
      showNotify('success', '已送出備份下載，請確認檔案確實保存。');
    } catch { showNotify('error', '備份匯出失敗，請重試。'); }
  };

  const handleImportFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const result = ev.target?.result;
        if (typeof result === 'string') prepareImport(result);
        else showNotify('error', '無法讀取備份檔案。');
      };
      reader.onerror = () => showNotify('error', '無法讀取備份檔案。');
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const handleConfirmImport = async () => {
    if (!previewContent) return;
    setIsImporting(true);
    let importLockRequested = false;
    let keepImportLocked = false;
    let replacementStarted = false;
    try {
      importLockRequested = true;
      await onImportStart();
      const date = new Date().toISOString().split('T')[0];
      downloadBackupFile(serializeCurrentBackup(), `fintrack_ai_pre_import_${date}.json`);
      replacementStarted = true;
      const result = await replacePortableData(previewContent.parsed.snapshot);

      if (!result.ok) {
        if (result.code === 'rollback_failed') {
          keepImportLocked = true;
          reloadPage();
          return;
        }
        const message = result.code === 'recovery_unavailable'
          ? '無法建立復原紀錄，目前資料尚未變更。'
          : '匯入失敗，已還原原有資料。預覽仍保留，請取消或重新嘗試。';
        showNotify('error', message);
        return;
      }

      setIsPreviewModalOpen(false);
      setPreviewContent(null);
      keepImportLocked = true;
      onDataChange();
      showNotify('success', '匯入成功！即將重新整理頁面...');
      setTimeout(reloadPage, 1000);
    } catch (error: any) {
      if (replacementStarted) {
        keepImportLocked = true;
        reloadPage();
      } else {
        showNotify('error', `匯入失敗：${error?.message || '無法建立匯入前備份。'}`);
      }
    } finally {
      if (importLockRequested && !keepImportLocked) onImportFinish();
      if (!keepImportLocked) setIsImporting(false);
    }
  };

  const handleReset = () => {
    setResetConfirmText('');
    setIsResetModalOpen(true);
  };

  const handleConfirmReset = () => {
    if (resetConfirmText.trim().toUpperCase() !== 'RESET') return;
    clearAllData();
    setGoogleClientId('');
    setNasUrl('');
    setNasPin('');
    setNasBackups([]);
    setIsDriveConnected(false);
    setIsResetModalOpen(false);
    setResetConfirmText('');
    onDataChange();
    showNotify('success', '系統已重置，所有本地資料已清除。');
  };

  return (
    <div className="space-y-6 animate-fade-in relative pb-20">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">系統設定</h2>
      </div>

      {notification && (
        <div className={`p-3.5 rounded-xl border flex items-start gap-3 animate-fade-in sticky top-4 z-50 ${notification.type === 'success' ? 'bg-[var(--loss-soft)] border-[var(--loss-border)] text-[var(--loss)]' : 'bg-[var(--gain-soft)] border-[var(--gain-border)] text-[var(--gain)]'}`}>
            {notification.type === 'success' ? <CheckCircle2 size={18} className="shrink-0 mt-0.5"/> : <AlertCircle size={18} className="shrink-0 mt-0.5"/>}
            <div className="flex-1">
                <p className="text-sm font-medium">{notification.message}</p>
            </div>
            <button type="button" aria-label="關閉通知" onClick={() => setNotification(null)}><X size={16}/></button>
        </div>
      )}

      {/* 一、常用設定（平放無卡） */}
      <section className="space-y-4 border-b border-[var(--border-subtle)] pb-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">常用</h3>

        {/* 本地資料備份 */}
        <div className="space-y-3">
          <BackupStatusPanel />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Button theme="warm" onClick={handleExportBackup} variant="secondary" className="w-full text-xs">
              <Download size={15} />
              <span>匯出 JSON 備份</span>
            </Button>
            <div className="relative">
              <input type="file" onChange={handleImportFileSelect} accept=".json" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
              <Button theme="warm" variant="secondary" className="w-full text-xs" as="div">
                <Upload size={15} />
                <span>匯入備份還原</span>
              </Button>
            </div>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            資料僅存本機，清除瀏覽器資料即遺失。備份不包含 FinMind Token、發票存摺金鑰、NAS 同步密碼與本機設定，換裝置後需重新設定。
          </p>
        </div>

        {/* 股票手續費折扣 */}
        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center gap-1.5">
            <label className="text-sm font-medium text-[var(--text-primary)]">手續費折扣</label>
            <InfoHint label="手續費折扣說明">
              輸入券商電子下單折扣（例如 2.8 折請填 0.28），系統將依此計算股票損益。
            </InfoHint>
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input theme="warm" type="number" step="0.01" value={feeDiscount} onChange={(e) => setFeeDiscount(Number(e.target.value))} placeholder="例如: 0.28" className="pl-9 text-sm" />
              <Percent size={15} className="absolute left-3 top-2.5 text-[var(--text-muted)]"/>
            </div>
            <Button theme="warm" onClick={handleSaveFeeDiscount} variant="secondary" className="shrink-0">儲存</Button>
          </div>
        </div>
        {/* 公司餐費補助 */}
        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center gap-1.5">
            <label className="text-sm font-medium text-[var(--text-primary)]">公司餐費補助</label>
            <InfoHint label="餐費補助說明">
              發票店名含關鍵字時，每筆補助上限金額、未用完作廢，逐筆計算；支出保留原額，統計以自付計。
            </InfoHint>
            <label className="ml-auto flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <input type="checkbox" checked={mealSubsidy.enabled} onChange={(e) => setMealSubsidy({ ...mealSubsidy, enabled: e.target.checked })} />
              啟用
            </label>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input theme="warm" value={mealSubsidy.keyword} onChange={(e) => setMealSubsidy({ ...mealSubsidy, keyword: e.target.value })} placeholder="門市關鍵字" className="text-sm flex-1" />
            <Input theme="warm" type="number" min="0" value={mealSubsidy.cap} onChange={(e) => setMealSubsidy({ ...mealSubsidy, cap: Number(e.target.value) })} placeholder="每筆上限" className="text-sm sm:w-28" />
            <Button theme="warm" onClick={handleSaveMealSubsidy} variant="secondary" className="shrink-0">儲存</Button>
          </div>
          {subsidyPreview && (
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>歷史可補登 {subsidyPreview.count} 筆，補助合計 {subsidyPreview.totalSubsidy}</span>
              <Button theme="warm" onClick={handleApplySubsidyBackfill} variant="secondary" className="shrink-0 text-xs">補登沖銷</Button>
            </div>
          )}
        </div>
      </section>

      {/* 二、進階連線與同步（各自摺疊成一列狀態摘要，點列展開） */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">進階連線</h3>

        <div className="divide-y divide-[var(--border-subtle)]">
          {/* 1. FinMind API */}
          <div>
            <button
              type="button"
              onClick={() => toggleAdvanced('finmind')}
              aria-expanded={expandedAdvanced.finmind}
              className="w-full min-h-[52px] flex items-center justify-between gap-3 py-3 text-left hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <span className="text-sm font-medium text-[var(--text-primary)]">FinMind 金鑰</span>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <span className={finmindToken.trim() ? 'text-[var(--loss)] font-medium' : 'text-[var(--text-muted)]'}>
                  {finmindToken.trim() ? '已設定' : '免費額度'}
                </span>
                <ChevronDown size={15} className={`text-[var(--text-muted)] transition-transform ${expandedAdvanced.finmind ? 'rotate-180' : ''}`} />
              </div>
            </button>
            {expandedAdvanced.finmind && (
              <div className="pb-4 space-y-3 animate-fade-in">
                <div className="flex items-center gap-1.5">
                  <label className="text-xs text-[var(--text-secondary)]">API Token</label>
                  <InfoHint label="FinMind 說明">
                    用於取得台股收盤價與官方股利資料。留空則使用每小時 300 次的免費額度。
                  </InfoHint>
                </div>
                <div className="flex gap-2">
                  <Input theme="warm" type="password" value={finmindToken} onChange={(e) => setFinmindToken(e.target.value)} placeholder="輸入 FinMind Token" className="text-sm" />
                  <Button theme="warm" onClick={handleSaveFinMindToken} variant="secondary" className="shrink-0">儲存</Button>
                </div>
                {apiUsage && (
                  <div className="flex justify-between items-center text-xs tabular-nums text-[var(--text-secondary)]">
                    <span>每小時用量</span>
                    <span className={apiUsage.user_count >= apiUsage.api_request_limit * 0.8 ? 'text-[var(--gain)] font-semibold' : 'text-[var(--loss)]'}>
                      {apiUsage.user_count} / {apiUsage.api_request_limit}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. 發票存摺 */}
          <div>
            <button
              type="button"
              onClick={() => toggleAdvanced('invos')}
              aria-expanded={expandedAdvanced.invos}
              className="w-full min-h-[52px] flex items-center justify-between gap-3 py-3 text-left hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <span className="text-sm font-medium text-[var(--text-primary)]">發票存摺</span>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <span className={invosLocalAvailable && invosToken.trim() ? 'text-[var(--loss)] font-medium' : 'text-[var(--text-muted)]'}>
                  {invosLocalAvailable ? (invosToken.trim() ? '已就緒' : '未填金鑰') : '未連接'}
                </span>
                <ChevronDown size={15} className={`text-[var(--text-muted)] transition-transform ${expandedAdvanced.invos ? 'rotate-180' : ''}`} />
              </div>
            </button>
            {expandedAdvanced.invos && (
              <div className="pb-4 space-y-3 animate-fade-in">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <label className="text-xs text-[var(--text-secondary)]">唯讀金鑰</label>
                    <InfoHint label="發票存摺設定步驟">
                      至「發票存摺 App → 個人設定 → 隱私與通知 → 我的金鑰」建立 inv_ 唯讀金鑰。遠端使用時需先設定下方 NAS 同步代理（MCP 連線）；金鑰僅存本機，不寫入備份檔。
                    </InfoHint>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {nasStatus.invosProxy
                      ? (nasStatus.remoteMode ? '遠端 NAS 代理就緒' : 'NAS 代理就緒')
                      : invosLocalAvailable
                        ? '本機代理就緒'
                        : '需設定 NAS 或本機代理'}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Input theme="warm" type="password" value={invosToken} onChange={(e) => setInvosToken(e.target.value)} placeholder="輸入 inv_ 開頭的唯讀金鑰" className="text-sm" />
                  <Button theme="warm" onClick={handleSaveInvosToken} variant="secondary" className="shrink-0">儲存</Button>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    theme="warm"
                    variant="secondary"
                    onClick={handleTestInvosConnection}
                    disabled={!invosLocalAvailable || !invosToken.trim() || isTestingInvos}
                    loading={isTestingInvos}
                    className="h-9 text-xs"
                  >
                    測試連線
                  </Button>
                  {invosInspectResult && (
                    <Button theme="warm" variant="secondary" onClick={handleCopyInvosSchema} className="h-9 text-xs">
                      <Copy size={13} /> 複製規格
                    </Button>
                  )}
                </div>
                {invosInspectResult && (
                  <pre className="text-[11px] font-mono text-[var(--text-primary)] bg-[var(--bg-elevated)] p-2.5 rounded-xl border border-[var(--border-subtle)] overflow-x-auto max-h-48">
                    {JSON.stringify(invosInspectResult, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* 3. NAS 同步 */}
          <div>
            <button
              type="button"
              onClick={() => toggleAdvanced('nas')}
              aria-expanded={expandedAdvanced.nas}
              className="w-full min-h-[52px] flex items-center justify-between gap-3 py-3 text-left hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <span className="text-sm font-medium text-[var(--text-primary)]">NAS 同步</span>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <span className={nasStatus.available ? 'text-[var(--loss)] font-medium' : 'text-[var(--text-muted)]'}>
                  {nasStatus.available ? (nasStatus.remoteMode ? '遠端已連線' : '已連線') : '未連接'}
                </span>
                <ChevronDown size={15} className={`text-[var(--text-muted)] transition-transform ${expandedAdvanced.nas ? 'rotate-180' : ''}`} />
              </div>
            </button>
            {expandedAdvanced.nas && (
              <div className="pb-4 space-y-3 animate-fade-in">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[var(--text-secondary)]">連線設定</span>
                  <InfoHint label="NAS 同步說明">
                    連接家中 NAS 容器服務，可自動保留 30 份歷史備份快照並啟用遠端發票同步。外部連線建議搭配 HTTPS 反向代理（如 Tailscale 或 Cloudflare）。備份檔不含任何金鑰與同步密碼。
                  </InfoHint>
                </div>

                {(!nasStatus.available || nasStatus.remoteMode) && (
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-xs text-[var(--text-muted)] mb-1">伺服器網址</label>
                      <Input
                        type="url"
                        value={nasUrl}
                        onChange={e => setNasUrl(e.target.value)}
                        placeholder="https://nas.example.com"
                        className="text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--text-muted)] mb-1">同步密碼</label>
                      <Input
                        type="password"
                        value={nasPin}
                        onChange={e => setNasPin(e.target.value)}
                        placeholder="輸入 FINTRACK_SYNC_PIN"
                        className="text-xs"
                      />
                    </div>

                    {nasUrlValidation.ok && nasUrlValidation.mixedContentWarning && (
                      <div className="text-xs text-[var(--warn)] bg-[var(--warn-soft)] border border-[var(--warn-border)] rounded-lg p-2.5">
                        {nasUrlValidation.mixedContentWarning}
                      </div>
                    )}
                    {nasStatus.pinMissingForRemote && (
                      <div className="text-xs text-[var(--warn)] bg-[var(--warn-soft)] border border-[var(--warn-border)] rounded-lg p-2.5">
                        NAS 端尚未設定 FINTRACK_SYNC_PIN，請補上後重啟容器。
                      </div>
                    )}
                    {!nasStatus.available && nasStatus.error && (
                      <div className="text-xs text-[var(--gain)] bg-[var(--gain-soft)] border border-[var(--gain-border)] rounded-lg p-2.5">
                        {nasStatus.error}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        onClick={handleSaveAndTestNas}
                        loading={isNasLoading}
                        disabled={isNasLoading || (!nasUrl.trim() && !nasStatus.available)}
                        className="text-xs"
                      >
                        儲存並測試
                      </Button>
                      {nasUrl.trim() && (
                        <Button variant="secondary" onClick={handleClearRemoteNas} disabled={isNasLoading} className="text-xs">
                          清除網址
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {nasStatus.available && !nasStatus.pinMissingForRemote && (
                  <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
                    <p className="text-xs tabular-nums text-[var(--text-muted)]">
                      最新備份：
                      {nasStatus.latestBackup
                        ? `${new Date(nasStatus.latestBackup.updatedAt).toLocaleString('zh-TW')}（共 ${nasStatus.latestBackup.historyCount} 份）`
                        : '尚無備份'}
                    </p>

                    {!nasStatus.remoteMode && nasStatus.authRequired && (
                      <div className="flex gap-2">
                        <Input
                          type="password"
                          value={nasPin}
                          onChange={e => setNasPin(e.target.value)}
                          placeholder="輸入同步密碼"
                          className="text-xs"
                        />
                        <Button
                          variant="secondary"
                          onClick={() => handleRefreshNasBackups()}
                          disabled={isNasLoading || !nasPin.trim()}
                          className="shrink-0 text-xs"
                        >
                          讀取清單
                        </Button>
                      </div>
                    )}

                    {nasBackups.length > 0 && (
                      <Select
                        aria-label="選擇 NAS 備份版本"
                        value={selectedNasBackup}
                        onChange={e => setSelectedNasBackup(e.target.value)}
                        className="text-xs"
                      >
                        <option value="">最新備份（latest.json）</option>
                        {nasBackups.map(item => (
                          <option key={item.filename} value={item.filename}>
                            {new Date(item.updatedAt).toLocaleString('zh-TW')} · {(item.sizeBytes / 1024).toFixed(1)} KB
                          </option>
                        ))}
                      </Select>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <Button
                        variant="secondary"
                        onClick={handleBackupToNas}
                        disabled={isNasLoading || (nasStatus.authRequired && !nasPin.trim())}
                        loading={isNasLoading}
                        className="w-full text-xs"
                      >
                        <Upload size={14} />
                        <span>立即備份到 NAS</span>
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={handleRestoreFromNas}
                        disabled={isNasLoading || (nasStatus.authRequired && !nasPin.trim())}
                        className="w-full text-xs"
                      >
                        <Download size={14} />
                        <span>從 NAS 預覽還原</span>
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 4. 加密設定包 */}
          <div>
            <button
              type="button"
              onClick={() => toggleAdvanced('vault')}
              aria-expanded={expandedAdvanced.vault}
              className="w-full min-h-[52px] flex items-center justify-between gap-3 py-3 text-left hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <span className="text-sm font-medium text-[var(--text-primary)]">加密設定包</span>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <span className="text-[var(--text-muted)]">
                  {currentVaultLabels.length > 0 ? `可打包 ${currentVaultLabels.length} 項` : '尚無金鑰'}
                </span>
                <ChevronDown size={15} className={`text-[var(--text-muted)] transition-transform ${expandedAdvanced.vault ? 'rotate-180' : ''}`} />
              </div>
            </button>
            {expandedAdvanced.vault && (
              <div className="pb-4 space-y-3 animate-fade-in">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[var(--warn)] font-medium">
                    主密碼遺失無法解鎖，請務必妥善保存。
                  </span>
                  <InfoHint label="加密設定包說明">
                    使用 AES-256-GCM 獨立上鎖打包 NAS 網址、同步密碼與各服務金鑰，方便換機時一次還原連線設定。
                  </InfoHint>
                </div>

                {!vaultCryptoAvailable && (
                  <div className="text-xs text-[var(--warn)] bg-[var(--warn-soft)] border border-[var(--warn-border)] rounded-lg p-2.5">
                    僅於 HTTPS 網頁或 localhost 支援加密設定包。
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Button
                    variant="secondary"
                    onClick={handleOpenVaultExport}
                    disabled={!vaultCryptoAvailable || currentVaultLabels.length === 0}
                    className="w-full text-xs"
                  >
                    <Lock size={14} />
                    <span>上鎖匯出設定包</span>
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={handleOpenVaultImport}
                    disabled={!vaultCryptoAvailable}
                    className="w-full text-xs"
                  >
                    <Upload size={14} />
                    <span>匯入並解鎖設定包</span>
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* 5. Google Drive */}
          <div>
            <button
              type="button"
              onClick={() => toggleAdvanced('gdrive')}
              aria-expanded={expandedAdvanced.gdrive}
              className="w-full min-h-[52px] flex items-center justify-between gap-3 py-3 text-left hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <span className="text-sm font-medium text-[var(--text-primary)]">Google Drive</span>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <span className={isDriveConnected ? 'text-[var(--loss)] font-medium' : 'text-[var(--text-muted)]'}>
                  {isDriveConnected ? '已連線' : '未連接'}
                </span>
                <ChevronDown size={15} className={`text-[var(--text-muted)] transition-transform ${expandedAdvanced.gdrive ? 'rotate-180' : ''}`} />
              </div>
            </button>
            {expandedAdvanced.gdrive && (
              <div className="pb-4 space-y-3 animate-fade-in">
                <div className="flex items-center gap-1.5">
                  <label className="text-xs text-[var(--text-secondary)]">Client ID</label>
                  <InfoHint label="Google Drive 設定說明">
                    手動備份至個人 Google Drive（非即時同步）。需在 Google Cloud Console 建立 OAuth Client ID 並設定授權來源網址。
                  </InfoHint>
                </div>
                <div className="flex gap-2">
                  <Input theme="warm" type="text" value={googleClientId} onChange={(e) => setGoogleClientId(e.target.value)} placeholder="輸入 Google Client ID" className="text-xs" />
                  <Button theme="warm" onClick={handleSaveClientId} variant="secondary" className="shrink-0">儲存</Button>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <Button
                    theme="warm"
                    variant="secondary"
                    onClick={handleConnectDrive}
                    disabled={isDriveLoading || (isDriveConnected && checkConnection())}
                    className={`flex-1 text-xs ${isDriveConnected ? 'border-[var(--loss-border)] text-[var(--loss)] cursor-default' : ''}`}
                  >
                    {isDriveLoading ? <RefreshCw className="animate-spin" size={15}/> : isDriveConnected ? <CheckCircle2 size={15}/> : <LogIn size={15}/>}
                    <span>{isDriveConnected ? '已連線 Google' : '連接 Google 帳號'}</span>
                  </Button>
                  {isDriveConnected && (
                    <>
                      <Button theme="warm" onClick={handleBackupToDrive} disabled={isDriveLoading} variant="secondary" className="flex-1 text-xs">
                        <Upload size={15} />
                        <span>雲端備份</span>
                      </Button>
                      <Button theme="warm" onClick={handleRestoreFromDrive} disabled={isDriveLoading} variant="secondary" className="flex-1 text-xs">
                        <Cloud size={15} />
                        <span>雲端還原</span>
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 三、危險區（獨立紅區，與匯出／匯入分開） */}
      <section className="rounded-2xl border border-[var(--gain-border)] bg-[var(--gain-soft)]/40 p-4 space-y-2.5">
        <h3 className="text-xs font-semibold text-[var(--gain)]">危險操作</h3>
        <p className="text-xs text-[var(--text-secondary)]">
          清除本機所有資產、交易、固定收支、預算與連線設定，無法復原。
        </p>
        <Button theme="warm" onClick={handleReset} variant="danger" className="w-full text-xs font-bold">
          <Trash2 size={15} />
          <span>重置並清除所有本地資料</span>
        </Button>
      </section>

      <div className="border-t border-[var(--border-subtle)] pt-4 pb-4 flex flex-col items-center gap-2 text-center">
        <p className="text-xs text-[var(--text-muted)]">FinTrack AI v{APP_VERSION}</p>
        <div className="flex items-center gap-2 flex-wrap justify-center">
          {hasAppUpdate && onApplyAppUpdate ? (
            <Button
              variant="primary"
              onClick={() => void onApplyAppUpdate()}
              className="h-9 px-3.5 text-xs"
            >
              <RefreshCw size={14} />
              <span>立即套用新版本</span>
            </Button>
          ) : (
            <Button
              variant="secondary"
              disabled={isCheckingUpdate}
              loading={isCheckingUpdate}
              onClick={async () => {
                setUpdateCheckMsg(null);
                if (!onCheckAppUpdate) {
                  setUpdateCheckMsg('目前環境未啟用自動更新檢查，可直接重新整理頁面。');
                  return;
                }
                const res = await onCheckAppUpdate();
                if (res === 'update-available') {
                  setUpdateCheckMsg('發現新版本！請點擊「立即套用新版本」。');
                } else if (res === 'up-to-date') {
                  setUpdateCheckMsg(`目前已是最新版本（v${APP_VERSION}）。`);
                } else if (res === 'unsupported') {
                  setUpdateCheckMsg('目前環境未啟用離線快取，重新整理即可載入最新版。');
                } else {
                  setUpdateCheckMsg('檢查更新失敗，請確認網路連線後再試。');
                }
              }}
              className="h-9 px-3.5 text-xs"
            >
              {!isCheckingUpdate && <RefreshCw size={14} />}
              <span>檢查更新</span>
            </Button>
          )}
          {pwaInstall && !pwaInstall.isStandalone && pwaInstall.canPromptInstall && (
            <Button
              variant="secondary"
              onClick={() => void pwaInstall.promptInstall()}
              className="h-9 px-3.5 text-xs"
            >
              <Download size={14} />
              <span>安裝 FinTrack</span>
            </Button>
          )}
          {pwaInstall && !pwaInstall.isStandalone && pwaInstall.isIosSafari && (
            <Button
              variant="secondary"
              onClick={() => setShowIosInstallGuide(prev => !prev)}
              className="h-9 px-3.5 text-xs"
            >
              <PlusSquare size={14} />
              <span>安裝 FinTrack</span>
            </Button>
          )}
        </div>
        {showIosInstallGuide && pwaInstall && !pwaInstall.isStandalone && pwaInstall.isIosSafari && (
          <div className="w-full max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-left space-y-2 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">iOS Safari 加入主畫面</span>
              <button
                type="button"
                onClick={() => setShowIosInstallGuide(false)}
                aria-label="關閉 iOS 安裝教學"
                className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X size={13} />
              </button>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] flex-wrap">
              <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                <Share size={13} className="text-[var(--accent-text)] shrink-0" />
                1. 點底部「分享」
              </span>
              <span className="text-[var(--text-muted)]">→</span>
              <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                <PlusSquare size={13} className="text-[var(--accent-text)] shrink-0" />
                2. 選「加入主畫面」
              </span>
            </div>
          </div>
        )}
        {updateCheckMsg && (
          <p role="status" className="text-xs text-[var(--text-secondary)]">
            {updateCheckMsg}
          </p>
        )}
      </div>

      <Modal
        theme="warm"
        isOpen={isVaultExportOpen}
        onClose={() => { if (!isVaultWorking) setIsVaultExportOpen(false); }}
        title="上鎖匯出加密連線設定包"
      >
        <div className="space-y-4">
          <div className="bg-[var(--bg-elevated)] p-3 rounded-lg border border-[var(--border-subtle)] text-xs space-y-1.5">
            <p className="font-bold text-[var(--text-primary)]">將上鎖以下 {currentVaultLabels.length} 項本機設定：</p>
            <p className="text-[var(--text-secondary)]">{currentVaultLabels.join('、')}</p>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">設定解鎖密碼</label>
              <Input
                theme="warm"
                type="password"
                value={vaultExportPass}
                onChange={(e) => setVaultExportPass(e.target.value)}
                placeholder="至少 6 碼，建議 8 碼以上英文＋數字"
                className="text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">再次確認解鎖密碼</label>
              <Input
                theme="warm"
                type="password"
                value={vaultExportConfirm}
                onChange={(e) => setVaultExportConfirm(e.target.value)}
                placeholder="再輸入一次相同密碼"
                className="text-sm"
              />
            </div>
          </div>

          {vaultExportError && (
            <div className="text-xs text-[var(--gain)] bg-[var(--gain-soft)] border border-[var(--gain-border)] rounded-lg p-2.5">
              {vaultExportError}
            </div>
          )}

          {vaultExportText && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--loss)]">加密設定密文（可貼至手機備忘錄／LINE）</label>
              <textarea
                readOnly
                rows={4}
                value={vaultExportText}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-[11px] font-mono text-[var(--text-primary)] break-all"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              theme="warm"
              onClick={handleDownloadVaultFile}
              loading={isVaultWorking}
              disabled={isVaultWorking}
              className="w-full text-xs"
            >
              <Download size={14} /> 下載加密檔 (.json)
            </Button>
            <Button
              theme="warm"
              variant="secondary"
              onClick={handleCopyVaultText}
              loading={isVaultWorking}
              disabled={isVaultWorking}
              className="w-full text-xs"
            >
              <Copy size={14} /> 產生並複製密文
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        theme="warm"
        isOpen={isVaultImportOpen}
        onClose={() => { if (!isVaultWorking) setIsVaultImportOpen(false); }}
        title="匯入加密連線設定包"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="relative">
              <input
                type="file"
                accept=".json,.txt"
                onChange={handleVaultFileSelect}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <Button theme="warm" variant="secondary" as="div" className="w-full text-xs">
                <Upload size={14} /> {vaultImportFileName ? `已選擇：${vaultImportFileName}` : '選擇加密設定檔 (.json)'}
              </Button>
            </div>
            <label className="block text-xs text-[var(--text-secondary)]">或直接貼上 FINTRACK-VAULT:... 密文／JSON 內容</label>
            <textarea
              rows={4}
              value={vaultImportRaw}
              onChange={(e) => {
                setVaultImportRaw(e.target.value);
                setVaultImportFileName('');
              }}
              placeholder="貼上 FINTRACK-VAULT:... 密文或加密檔內容"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs font-mono text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">輸入解鎖密碼</label>
            <Input
              theme="warm"
              type="password"
              value={vaultImportPass}
              onChange={(e) => setVaultImportPass(e.target.value)}
              placeholder="輸入匯出時設定的解鎖密碼"
              className="text-sm"
            />
          </div>

          {vaultImportError && (
            <div className="text-xs text-[var(--gain)] bg-[var(--gain-soft)] border border-[var(--gain-border)] rounded-lg p-2.5">
              {vaultImportError}
            </div>
          )}

          <div className="flex gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              theme="warm"
              variant="secondary"
              onClick={() => setIsVaultImportOpen(false)}
              disabled={isVaultWorking}
              className="flex-1"
            >
              取消
            </Button>
            <Button
              theme="warm"
              onClick={handleConfirmVaultImport}
              loading={isVaultWorking}
              disabled={isVaultWorking}
              className="flex-1"
            >
              <Lock size={14} /> 解鎖並還原設定
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        title="危險操作：重置所有本地資料"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            此操作將<strong className="text-[var(--gain)]">永久清除本機所有資產、交易、固定收支、預算與連線設定</strong>（不會刪除您已下載或儲存在 NAS／雲端的備份檔）。
          </p>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
              請輸入 <strong className="text-[var(--text-primary)]">RESET</strong> 以確認執行
            </label>
            <Input
              aria-label="輸入 RESET 確認重置"
              value={resetConfirmText}
              onChange={e => setResetConfirmText(e.target.value)}
              placeholder="輸入 RESET"
            />
          </div>
          <div className="flex gap-2 pt-2">
            <Button variant="secondary" onClick={() => setIsResetModalOpen(false)} className="flex-1">
              取消
            </Button>
            <Button
              variant="danger"
              disabled={resetConfirmText.trim().toUpperCase() !== 'RESET'}
              onClick={handleConfirmReset}
              className="flex-1"
            >
              確認清除全部資料
            </Button>
          </div>
        </div>
      </Modal>

      <Modal theme="warm" isOpen={isPreviewModalOpen} onClose={closePreview} title="匯入預覽">
        {previewContent && (
            <div className="space-y-4">
                <div className="bg-[var(--bg-elevated)] p-3 rounded-lg border border-[var(--border-subtle)] text-xs">
                    <p className="text-[var(--text-primary)]">備份時間：<span className="text-[var(--text-primary)] font-bold">{new Date(previewContent.preview.metadata.createdAt).toLocaleString()}</span></p>
                    <p className="text-[var(--text-secondary)]">備份版本：<span className="text-[var(--text-primary)] font-bold">{previewContent.preview.metadata.appVersion}</span></p>
                    <p className="text-[var(--text-secondary)]">備份格式：<span className="text-[var(--text-primary)] font-bold">Schema {previewContent.preview.metadata.schemaVersion}</span></p>
                </div>
                <div className="bg-amber-500/10 p-3 rounded-lg border border-amber-500/30 text-xs text-amber-700 flex items-start gap-2">
                    <AlertCircle size={20}/><span><span className="font-bold">完整取代</span>：確認前會先下載目前財務資料；API 憑證與此裝置設定不會被匯入檔覆蓋。</span>
                </div>
                <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
                    <table className="w-full text-xs text-[var(--text-primary)]">
                        <thead className="bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                            <tr><th className="p-2 text-left">資料</th><th className="p-2 text-right">目前</th><th className="p-2 text-right">匯入後</th><th className="p-2 text-right">差異</th></tr>
                        </thead>
                        <tbody>
                            {previewContent.preview.rows.map((row) => (
                                <tr key={row.key} className="border-t border-[var(--border-subtle)]">
                                    <td className="p-2">{row.label}</td>
                                    <td className="p-2 text-right tabular-nums">{row.before}</td>
                                    <td className="p-2 text-right tabular-nums">{row.after}</td>
                                    <td className={`p-2 text-right tabular-nums ${row.delta < 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'}`}>{row.delta > 0 ? `+${row.delta}` : row.delta}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {previewContent.preview.migrationNotes.length > 0 && (
                    <div className="text-xs text-[var(--text-secondary)]"><p className="font-bold">格式遷移</p>{previewContent.preview.migrationNotes.map((note) => <p key={note}>{note}</p>)}</div>
                )}
                {Object.entries(previewContent.preview.deduplicationCounts).some(([, count]) => count > 0) && (
                    <div className="text-xs text-[var(--text-secondary)]"><p className="font-bold">重複資料處理</p>{Object.entries(previewContent.preview.deduplicationCounts).filter(([, count]) => count > 0).map(([key, count]) => <p key={key}>{key} 已去除 {count} 筆重複資料。</p>)}</div>
                )}
                <BackupIgnoredFields secrets={previewContent.preview.ignoredSecretKeys} unknown={previewContent.preview.ignoredUnknownKeys} />
                {previewContent.preview.rows.some((row) => row.reset) && (
                    <div className="text-xs text-[var(--gain)]"><p className="font-bold">歸零提醒</p>{previewContent.preview.rows.filter((row) => row.reset).map((row) => <p key={row.key}>{row.label}將歸零。</p>)}</div>
                )}
                <div className="flex gap-2 pt-4 border-t border-[var(--border-subtle)]">
                    <Button theme="warm" variant="secondary" onClick={closePreview} disabled={isImporting} className="shrink-0 px-4">取消</Button>
                    <Button theme="warm" onClick={handleConfirmImport} disabled={isImporting} loading={isImporting} className="flex-1 text-xs sm:text-sm whitespace-nowrap">完整取代目前財務資料</Button>
                </div>
            </div>
        )}
      </Modal>

    </div>
  );
};






