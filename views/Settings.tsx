
import React, { useState, useEffect, useSyncExternalStore } from 'react';
import { Card, Button, Input, Modal, Select } from '../components/ui';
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
import { Download, Upload, CheckCircle2, AlertCircle, X, Cloud, RefreshCw, LogIn, History, Trash2, Key, Sparkles, Percent, Receipt, Copy, HardDrive, Lock, ShieldCheck } from 'lucide-react';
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

interface SettingsProps {
  onDataChange: () => void;
  reloadPage?: () => void;
  onImportStart?: () => Promise<void>;
  onImportFinish?: () => void;
}




export const Settings: React.FC<SettingsProps> = ({
  onDataChange,
  reloadPage = () => window.location.reload(),
  onImportStart = () => Promise.resolve(),
  onImportFinish = () => undefined,
}) => {
  const [notification, setNotification] = useState<{type: 'success' | 'error', message: string} | null>(null);
  const [feeDiscount, setFeeDiscount] = useState(0.28);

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
  const [showAdvancedSync, setShowAdvancedSync] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem('ft_google_client_id') || localStorage.getItem('ft_nas_url'));
    } catch {
      return false;
    }
  });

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
    <div className="space-y-8 animate-fade-in relative pb-20">
      <div>
         <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">系統設定</h2>
         <p className="text-xs text-[var(--text-muted)] mt-0.5">管理 API 金鑰、備份還原與資料安全性</p>
      </div>

      {notification && (
        <div className={`p-4 rounded-xl border flex items-start gap-3 animate-fade-in sticky top-4 z-50 ${notification.type === 'success' ? 'bg-[var(--loss-soft)] border-[var(--loss-border)] text-[var(--loss)]' : 'bg-[var(--gain-soft)] border-[var(--gain-border)] text-[var(--gain)]'}`}>
            {notification.type === 'success' ? <CheckCircle2 size={24}/> : <AlertCircle size={24}/>}
            <div className="flex-1 pt-0.5">
                <p className="text-sm font-bold">{notification.message}</p>
            </div>
            <button onClick={() => setNotification(null)}><X size={16}/></button>
        </div>
      )}

      {/* 進階連線與雲端同步折疊開關（預設收合，首屏聚焦本地備份） */}
      <button
        type="button"
        onClick={() => setShowAdvancedSync(prev => !prev)}
        aria-expanded={showAdvancedSync}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-left transition-colors"
      >
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            進階連線與雲端同步
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-0.5">
            FinMind API、發票存摺 MCP、綠聯 NAS、加密連線設定包、Google Drive
          </div>
        </div>
        <span className="text-xs font-semibold text-[var(--accent-text)] whitespace-nowrap shrink-0">
          {showAdvancedSync ? '收合 ▲' : '展開設定 ▼'}
        </span>
      </button>

      {showAdvancedSync && (
      <div className="space-y-6 animate-fade-in">
      {/* API Settings */}
      <Card>
          <h3 className="text-base font-semibold flex items-center gap-2.5 text-[var(--text-primary)] mb-4">
            <span className="w-8 h-8 rounded-xl bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn-border)] flex items-center justify-center">
              <Key size={15}/>
            </span>
            API 金鑰設定
          </h3>
          <div className="bg-[var(--bg-elevated)] p-4 rounded-xl border border-[var(--border-subtle)] space-y-4">
              <div>
                  <label className="text-sm text-[var(--text-primary)] mb-2 block">FinMind API Token</label>
                  <div className="flex gap-2">
                      <Input theme="warm" type="password" value={finmindToken} onChange={(e) => setFinmindToken(e.target.value)} placeholder="輸入 FinMind Token" className="text-sm" />
                      <Button theme="warm" onClick={handleSaveFinMindToken} variant="secondary" className="shrink-0">儲存</Button>
                  </div>
                                      <p className="text-xs text-[var(--text-secondary)] mt-2">用於取得台股日線收盤價、股票名稱與官方股利資料。若不輸入預設使用免費額度 (每小時 300 次)</p>
                    {apiUsage && (
                        <div className="mt-4 p-3 bg-[var(--bg-surface)] rounded-lg border border-[var(--border-subtle)]">
                            <h4 className="text-sm font-bold text-[var(--text-primary)] mb-2">API 使用量 (每小時重置)</h4>
                            <div className="flex justify-between items-center text-xs">
                                <span className="text-[var(--text-secondary)]">目前用量</span>
                                <span className={apiUsage.user_count >= apiUsage.api_request_limit * 0.8 ? "text-red-600" : "text-[var(--loss)]"}>
                                    {apiUsage.user_count} / {apiUsage.api_request_limit}
                                </span>
                            </div>
                        </div>
                    )}
              </div>
              <div className="pt-4 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center justify-between gap-2 mb-2">
                      <label className="text-sm text-[var(--text-primary)] flex items-center gap-1.5 font-medium">
                          <Receipt size={15} className="text-[var(--gain)]" /> 發票存摺 MCP 金鑰（本機／NAS 直連）
                      </label>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 ${invosLocalAvailable ? 'bg-[var(--loss-soft)] text-[var(--loss)]' : 'bg-amber-500/10 text-amber-700'}`}>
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
                  <p className="text-xs text-[var(--text-secondary)] mt-2">
                      至「發票存摺 App → 個人設定 → 隱私與通知 → 我的金鑰」建立唯讀金鑰。在 GitHub Pages 使用時，請先於下方「NAS 備份與遠端代理」填入綠聯 NAS HTTPS 網址與同步密碼；金鑰只存於本機、不會寫入備份檔。
                  </p>
                  <div className="mt-3 flex items-center gap-2 flex-wrap">
                      <Button
                          theme="warm"
                          variant="secondary"
                          onClick={handleTestInvosConnection}
                          disabled={!invosLocalAvailable || !invosToken.trim() || isTestingInvos}
                          loading={isTestingInvos}
                          className="h-8 text-xs"
                      >
                          測試連線並檢視工具規格
                      </Button>
                      {invosInspectResult && (
                          <Button theme="warm" variant="secondary" onClick={handleCopyInvosSchema} className="h-8 text-xs">
                              <Copy size={13} /> 複製工具規格
                          </Button>
                      )}
                  </div>
                  {invosInspectResult && (
                      <div className="mt-3 p-3 bg-[var(--bg-surface)] rounded-lg border border-[var(--border-subtle)] space-y-2">
                          <div className="text-xs font-bold text-[var(--loss)]">
                              已連線：{invosInspectResult.serverInfo?.name || 'invoice-mcp'}（{invosInspectResult.tools.length} 個工具，以下僅含規格、不含個人發票）
                          </div>
                          <pre className="text-[11px] font-mono text-[var(--text-primary)] bg-[var(--bg-elevated)] p-2.5 rounded border border-[var(--border-subtle)] overflow-x-auto max-h-56">
                              {JSON.stringify(invosInspectResult, null, 2)}
                          </pre>
                      </div>
                  )}
              </div>
          </div>
      </Card>

      {/* UGREEN NAS Backup & Remote Proxy (supports same-origin NAS Docker & GitHub Pages HTTPS remote access) */}
      <Card>
        <div className="flex justify-between items-start gap-2 mb-4">
          <h3 className="text-base font-semibold flex items-center gap-2.5 text-[var(--text-primary)]">
            <span className="w-8 h-8 rounded-xl bg-[var(--loss-soft)] text-[var(--loss)] border border-[var(--loss-border)] flex items-center justify-center">
              <HardDrive size={15} />
            </span>
            NAS 備份與遠端代理（綠聯 Docker）
          </h3>
          {nasStatus.available ? (
            <span className="bg-[var(--loss-soft)] text-[var(--loss)] text-[10px] px-2.5 py-1 rounded-full border border-[var(--loss-border)] flex items-center gap-1.5 font-semibold shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--loss)]" />
              {nasStatus.remoteMode ? '遠端 NAS 已連線' : 'NAS 已連線'}
            </span>
          ) : (
            <span className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] px-2.5 py-1 rounded-full border border-[var(--border-subtle)] font-semibold shrink-0">
              未連線
            </span>
          )}
        </div>

        <div className="bg-[var(--bg-elevated)] p-4 rounded-xl border border-[var(--border-subtle)] space-y-4">
          {/* Remote NAS Connection Config (shown on GitHub Pages / local dev / remote mode) */}
          {(!nasStatus.available || nasStatus.remoteMode) && (
            <div className="space-y-3 pb-4 border-b border-[var(--border-subtle)]">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                從 GitHub Pages 直連家裡綠聯 NAS 的 Docker 服務，設定完成後即可一鍵讀寫 NAS 備份（保留 30 份快照），並同步啟用「發票存摺 MCP」雲端同步。
              </p>
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                    遠端 NAS 伺服器網址（HTTPS）
                  </label>
                  <Input
                    type="url"
                    value={nasUrl}
                    onChange={e => setNasUrl(e.target.value)}
                    placeholder="例如 https://nas.tailnet.ts.net 或 https://fintrack.yourdomain.com"
                    className="text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                    NAS 同步密碼（FINTRACK_SYNC_PIN，僅存於此裝置、不寫入備份）
                  </label>
                  <Input
                    type="password"
                    value={nasPin}
                    onChange={e => setNasPin(e.target.value)}
                    placeholder="輸入 NAS docker-compose.yml 設定的 FINTRACK_SYNC_PIN"
                    className="text-xs"
                  />
                </div>
              </div>

              {nasUrlValidation.ok && nasUrlValidation.mixedContentWarning && (
                <div className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
                  {nasUrlValidation.mixedContentWarning}
                </div>
              )}

              {nasStatus.pinMissingForRemote && (
                <div className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
                  已連上遠端 NAS，但 NAS 尚未設定 <code className="font-mono">FINTRACK_SYNC_PIN</code>。請於 NAS 的 <code className="font-mono">docker-compose.yml</code> 補上同步密碼並重啟容器。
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
                  儲存並測試連線
                </Button>
                {nasUrl.trim() && (
                  <Button
                    variant="secondary"
                    onClick={handleClearRemoteNas}
                    disabled={isNasLoading}
                    className="text-xs"
                  >
                    清除遠端網址
                  </Button>
                )}
              </div>
            </div>
          )}

          {nasStatus.available && !nasStatus.pinMissingForRemote && (
            <>
              <div className="text-xs text-[var(--text-secondary)] space-y-1">
                <p>
                  直接讀寫綠聯 NAS 掛載資料夾（<code className="font-mono">/data/backups</code>），不含任何 API 憑證與同步密碼，並自動保留最近 30 份歷史快照。
                </p>
                <p className="tabular-nums text-[var(--text-muted)]">
                  NAS 最新備份：
                  {nasStatus.latestBackup
                    ? `${new Date(nasStatus.latestBackup.updatedAt).toLocaleString('zh-TW')}（共保留 ${nasStatus.latestBackup.historyCount} 份快照）`
                    : '尚無備份紀錄'}
                </p>
              </div>

              {!nasStatus.remoteMode && nasStatus.authRequired && (
                <div className="flex gap-2">
                  <Input
                    type="password"
                    value={nasPin}
                    onChange={e => setNasPin(e.target.value)}
                    placeholder="輸入 FINTRACK_SYNC_PIN 同步密碼"
                    className="text-xs"
                  />
                  <Button
                    variant="secondary"
                    onClick={() => handleRefreshNasBackups()}
                    disabled={isNasLoading || !nasPin.trim()}
                    className="shrink-0 text-xs"
                  >
                    驗證並讀取清單
                  </Button>
                </div>
              )}

              {nasBackups.length > 0 && (
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                    選擇要還原的 NAS 備份版本
                  </label>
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
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Button
                  onClick={handleBackupToNas}
                  disabled={isNasLoading || (nasStatus.authRequired && !nasPin.trim())}
                  loading={isNasLoading}
                  className="w-full"
                >
                  <Upload size={15} />
                  <span>立即備份到 NAS</span>
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleRestoreFromNas}
                  disabled={isNasLoading || (nasStatus.authRequired && !nasPin.trim())}
                  className="w-full"
                >
                  <Download size={15} />
                  <span>從 NAS 預覽並還原</span>
                </Button>
              </div>
            </>
          )}
        </div>
      </Card>

      {/* Encrypted Connection Vault (AES-256-GCM password-locked export/import for credentials & NAS URL) */}
      <Card>
        <div className="flex justify-between items-start gap-2 mb-4">
          <h3 className="text-base font-semibold flex items-center gap-2.5 text-[var(--text-primary)]">
            <span className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] flex items-center justify-center">
              <ShieldCheck size={15} />
            </span>
            加密連線設定包（金鑰與 NAS 上鎖備份）
          </h3>
          <span className="bg-[var(--accent-soft)] text-[var(--accent-text)] text-[10px] px-2.5 py-1 rounded-full border border-[var(--accent-border)] font-semibold shrink-0">
            AES-256-GCM
          </span>
        </div>

        <div className="bg-[var(--bg-elevated)] p-4 rounded-xl border border-[var(--border-subtle)] space-y-4">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            將 NAS 遠端網址、NAS 同步密碼、發票存摺金鑰與 FinMind Token 用自訂密碼上鎖打包（獨立於日常財務備份）。換新手機時先匯入此設定包解鎖，再點「從 NAS 預覽並還原」即可一次取回所有帳目。
          </p>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-[var(--text-muted)]">目前可打包項目：</span>
            {currentVaultLabels.length > 0 ? (
              currentVaultLabels.map((label) => (
                <span
                  key={label}
                  className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                >
                  {label}
                </span>
              ))
            ) : (
              <span className="text-[var(--text-muted)]">尚未填寫任何連線或金鑰</span>
            )}
          </div>

          {!vaultCryptoAvailable && (
            <div className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
              瀏覽器僅於 HTTPS 網頁（如 GitHub Pages、Tailscale HTTPS）或 localhost 支援加密設定包。
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Button
              variant="secondary"
              onClick={handleOpenVaultExport}
              disabled={!vaultCryptoAvailable || currentVaultLabels.length === 0}
              className="w-full"
            >
              <Lock size={15} />
              <span>上鎖匯出設定包</span>
            </Button>
            <Button
              variant="secondary"
              onClick={handleOpenVaultImport}
              disabled={!vaultCryptoAvailable}
              className="w-full"
            >
              <Upload size={15} />
              <span>匯入並解鎖設定包</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* Google Drive Sync */}
      <Card>
          <div className="flex justify-between items-start mb-4">
              <h3 className="text-base font-semibold flex items-center gap-2.5 text-[var(--text-primary)]">
                <span className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] flex items-center justify-center">
                  <Cloud size={15}/>
                </span>
                Google Drive 備份與還原
              </h3>
              {isDriveConnected && (
                  <span className="bg-[var(--loss-soft)] text-[var(--loss)] text-[10px] px-2 py-1 rounded-full border border-[var(--loss-border)] flex items-center gap-1">
                      <div className="w-1.5 h-1.5 rounded-full bg-[var(--loss)] animate-pulse"></div> 已連線
                  </span>
              )}
          </div>
          <div className="bg-[var(--bg-elevated)] p-4 rounded-xl border border-[var(--border-subtle)] space-y-4">
              <div className="text-sm text-[var(--text-secondary)]">
                  <p className="mb-4">手動備份至私人 Google Drive，再於其他裝置還原。這不是即時同步：還原會取代本機帳目，不會合併兩台裝置的資料。</p>

                  <div className="space-y-2">
                      <label className="block text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">OAuth Client ID</label>
                      <div className="flex gap-2">
                          <Input theme="warm" type="text" value={googleClientId} onChange={(e) => setGoogleClientId(e.target.value)} placeholder="輸入 Google Cloud Client ID" className="text-xs" />
                          <Button theme="warm" onClick={handleSaveClientId} variant="secondary" className="shrink-0 h-10 px-3">儲存</Button>
                      </div>
                      <p className="text-[10px] text-[var(--text-muted)]">* 請在 Google Cloud Console 設定授權來源 (Javascript Origins)。</p>
                  </div>
              </div>

              <div className="flex flex-col md:flex-row gap-3 pt-2">
                  <Button
                    theme="warm"
                    variant={isDriveConnected ? 'secondary' : 'primary'}
                    onClick={handleConnectDrive}
                    disabled={isDriveLoading || (isDriveConnected && checkConnection())}
                    className={`flex-1 ${isDriveConnected ? 'border-[var(--loss-border)] text-[var(--loss)] cursor-default' : ''}`}
                  >
                      {isDriveLoading ? <RefreshCw className="animate-spin" size={18}/> : isDriveConnected ? <CheckCircle2 size={18}/> : <LogIn size={18}/>}
                      {isDriveConnected ? '雲端服務已就緒' : '連接 Google 帳號'}
                  </Button>
                  {isDriveConnected && (<><Button theme="warm" onClick={handleBackupToDrive} disabled={isDriveLoading} variant="secondary" className="flex-1"><Upload size={18} className="mr-2"/> 雲端備份</Button><Button theme="warm" onClick={handleRestoreFromDrive} disabled={isDriveLoading} variant="secondary" className="flex-1"><Cloud size={18} className="mr-2"/> 雲端還原</Button></>)}
              </div>
          </div>
      </Card>
      </div>
      )}

      {/* 本地資料管理（永遠優先顯示） */}
      <Card>
        <h3 className="text-base font-semibold mb-4 flex items-center gap-2.5 text-[var(--text-primary)]">
          <span className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] flex items-center justify-center">
            <History size={15}/>
          </span>
          本地資料管理
        </h3>
        <div className="mb-4"><BackupStatusPanel /></div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Button theme="warm" onClick={handleExportBackup} variant="secondary" className="w-full text-xs"><Download size={16} className="mr-2"/> 匯出 JSON 備份</Button>
            <div className="relative">
                <input type="file" onChange={handleImportFileSelect} accept=".json" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                <Button theme="warm" variant="secondary" className="w-full text-xs" as="div"><Upload size={16} className="mr-2"/> 匯入備份還原</Button>
            </div>
        </div>
        <p className="mt-3 text-xs text-[var(--text-secondary)]">備份不包含 FinMind Token、發票存摺金鑰、NAS 同步密碼與本機設定，換裝置後需重新設定。</p>
        <div className="mt-6 pt-6 border-t border-[var(--border-subtle)]"><Button theme="warm" onClick={handleReset} variant="danger" className="w-full text-xs font-bold"><Trash2 size={16} className="mr-2"/> 重置並清除所有本地資料</Button></div>
      </Card>

      {/* Investment Settings */}
      <Card>
          <h3 className="text-base font-semibold flex items-center gap-2.5 text-[var(--text-primary)] mb-4">
            <span className="w-8 h-8 rounded-xl bg-[var(--gain-soft)] text-[var(--gain)] border border-[var(--gain-border)] flex items-center justify-center">
              <Sparkles size={15}/>
            </span>
            投資設定
          </h3>
          <div className="bg-[var(--bg-elevated)] p-4 rounded-xl border border-[var(--border-subtle)] space-y-6">
              <div>
                  <label className="text-sm text-[var(--text-primary)] mb-2 block">股票手續費折扣</label>
                  <div className="flex gap-2">
                      <div className="relative flex-1">
                           <Input theme="warm" type="number" step="0.01" value={feeDiscount} onChange={(e) => setFeeDiscount(Number(e.target.value))} placeholder="例如: 0.28" className="pl-9 text-sm" />
                           <Percent size={16} className="absolute left-3 top-3 text-[var(--text-secondary)]"/>
                      </div>
                      <Button theme="warm" onClick={handleSaveFeeDiscount} variant="secondary" className="shrink-0">儲存</Button>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-2">請輸入您的券商折扣，例如 2.8 折請輸入 0.28。此設定將影響損益計算的準確性。</p>
              </div>
          </div>
      </Card>




      <div className="text-center text-[10px] text-[var(--text-muted)] pb-4">
          <p>FinTrack AI v{APP_VERSION}</p>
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






