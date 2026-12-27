import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Layout } from './components/Layout';
import { Dashboard } from './views/Dashboard';
import { Assets } from './views/Assets';
import { Transactions } from './views/Transactions';
import { Recurring } from './views/Recurring';
import { Settings } from './views/Settings';
import { GuideView } from './views/Guide';
import { Budget } from './views/Budget';
import { Investments } from './views/Investments';
import { ViewState } from './types';
import * as storage from './services/storage';
import { applyCategoryMigration } from './services/categoryMigration';
import { checkNasServerStatus } from './services/nasSync';
import { CheckCircle2, RefreshCw, X } from 'lucide-react';
import { useAutoTasks } from './hooks/useAutoTasks';
import { useTheme } from './hooks/useTheme';
import { useImportRecovery } from './hooks/useImportRecovery';
import { ImportRecoveryGate } from './components/ImportRecoveryGate';
import { useFinancialWriterGate } from './hooks/useFinancialWriterGate';
import { useDeleteUndo } from './hooks/useDeleteUndo';
import { usePwaUpdate } from './hooks/usePwaUpdate';
import { usePwaInstall } from './hooks/usePwaInstall';
import { LaunchSplash } from './components/LaunchSplash';
import { useAssetsDomain } from './hooks/useAssetsDomain';
import { useTransactionsDomain } from './hooks/useTransactionsDomain';
import { useRecurringDomain } from './hooks/useRecurringDomain';
import { useBudgetsDomain } from './hooks/useBudgetsDomain';
import { useInvestmentsDomain } from './hooks/useInvestmentsDomain';

export default function App() {
  const [view, setView] = useState<ViewState>('DASHBOARD');
  const { theme, toggleTheme } = useTheme();
  const recovery = useImportRecovery();
  const recoveryReady = recovery.status === 'ready';
  const writerGate = useFinancialWriterGate(recoveryReady);
  const writersEnabled = writerGate.enabled;
  const deleteUndo = useDeleteUndo(writersEnabled);
  const pwaUpdate = usePwaUpdate();
  const pwaInstall = usePwaInstall();

  const [toast, setToast] = useState<{ message: string; count: number } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, count: number, durationMs = 3000) => {
    setToast({ message, count });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    if (!deleteUndo.label || !writersEnabled) return;
    const timer = setTimeout(() => {
      deleteUndo.clear();
    }, 6000);
    return () => clearTimeout(timer);
  }, [deleteUndo.label, writersEnabled]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Detect optional NAS Docker server capabilities (enables NAS Invos MCP proxy on phone & PC)
  useEffect(() => {
    void checkNasServerStatus();
  }, []);

  // --- Domain State Hooks ---
  const {
    assets,
    setAssets,
    reloadAssets,
    addAsset,
    updateAsset,
    deleteAsset,
    importInventory,
  } = useAssetsDomain({
    writersEnabled,
    writerGate,
    deleteUndo,
    showToast,
  });

  const {
    transactions,
    setTransactions,
    reloadTransactions,
    addTransaction,
    addBatchTransactions,
    updateTransaction,
    deleteTransaction,
  } = useTransactionsDomain({
    deleteUndo,
    showToast,
  });

  const {
    recurring,
    setRecurring,
    recurringExecuted,
    setRecurringExecuted,
    reloadRecurring,
    addRecurring,
    updateRecurring,
    deleteRecurring,
    markRecurringExecuted,
  } = useRecurringDomain({
    deleteUndo,
  });

  const { budgets, setBudgets, reloadBudgets, updateBudgets } = useBudgetsDomain({
    showToast,
  });

  const {
    stockTransactions,
    dividendEvents,
    enrichStatus,
    isEnrichingInBackground,
    reloadInvestments,
    handleUpdatePrices,
    handleUpdateDividends,
    toggleRecurringTransaction,
    bulkMarkRecurringTransactions,
    importStockTransactions,
    markDividendEventsRecorded,
  } = useInvestmentsDomain({
    writersEnabled,
    writerGate,
    assets,
    transactions,
    setAssets,
    setToast,
    showToast,
  });

  const refreshData = useCallback(async () => {
    reloadAssets();
    reloadTransactions();
    reloadRecurring();
    reloadBudgets();
    reloadInvestments();
  }, [reloadAssets, reloadTransactions, reloadRecurring, reloadBudgets, reloadInvestments]);

  // --- Auto-Execute Recurring Items Hook ---
  useAutoTasks({
    enabled: writersEnabled,
    transactions,
    recurring,
    recurringExecuted,
    setTransactions,
    setRecurringExecuted,
    setToast,
  });

  // --- Cross-domain Category Migration ---
  const handleMigrateCategories = useCallback(
    (actions: Record<string, string>, mergeBudgetLimits: boolean) => {
      const result = applyCategoryMigration({
        budgets: storage.getBudgets(),
        transactions: storage.getTransactions(),
        recurring: storage.getRecurring(),
        actions,
        mergeBudgetLimits,
      });

      storage.saveBudgets(result.budgets);
      storage.saveTransactions(result.transactions);
      storage.saveRecurring(result.recurring);
      setBudgets(result.budgets);
      setTransactions(result.transactions);
      setRecurring(result.recurring);

      const parts: string[] = [];
      if (result.summary.updatedBudgets > 0) parts.push(`${result.summary.updatedBudgets} 筆預算`);
      if (result.summary.updatedTransactions > 0) parts.push(`${result.summary.updatedTransactions} 筆支出紀錄`);
      if (result.summary.updatedRecurring > 0) parts.push(`${result.summary.updatedRecurring} 筆固定收支`);
      showToast(
        parts.length > 0 ? `已整理舊分類：同步更新 ${parts.join('、')}` : '已完成舊分類整理',
        result.summary.migratedCategories,
        5000
      );
    },
    [setBudgets, setTransactions, setRecurring, showToast]
  );

  return (
    <>
      <LaunchSplash isReady={recoveryReady} theme={theme} />
      <ImportRecoveryGate recovery={recovery} refreshData={refreshData}>
      <Layout
        currentView={view}
        onChangeView={setView}
        isEnrichingInBackground={isEnrichingInBackground}
        theme={theme}
        onToggleTheme={toggleTheme}
      >
        {view === 'DASHBOARD' && (
          <Dashboard
            assets={assets}
            transactions={transactions}
            recurring={recurring}
            budgets={budgets}
            stockTransactions={stockTransactions}
            onChangeView={setView}
            onAddTransaction={addTransaction}
            pwaInstall={pwaInstall}
          />
        )}
        {view === 'ASSETS' && (
          <Assets
            assets={assets}
            recurring={recurring}
            onAdd={addAsset}
            onUpdate={updateAsset}
            onDelete={deleteAsset}
            onSyncDebtToRecurring={item => {
              if (recurring.some(r => r.id === item.id)) {
                showToast(`「${item.name}」已在固定收支中`, 0, 2500);
                return;
              }
              addRecurring(item);
              showToast(`已同步「${item.name}」至固定收支`, 1, 3000);
            }}
          />
        )}
        <div className={view === 'INVESTMENTS' ? 'block' : 'hidden'}>
          <Investments
            assets={assets}
            stockTransactions={stockTransactions}
            transactions={transactions}
            dividendEvents={dividendEvents}
            onAdd={addAsset}
            onUpdate={updateAsset}
            onDelete={deleteAsset}
            enrichStatus={enrichStatus}
            onUpdatePrices={handleUpdatePrices}
            onUpdateDividends={handleUpdateDividends}
            onImportTransactions={importStockTransactions}
            onImportInventory={importInventory}
            onToggleRecurringTransaction={toggleRecurringTransaction}
            onBulkMarkRecurringTransactions={bulkMarkRecurringTransactions}
            onAddDividendTransactions={addBatchTransactions}
            onMarkDividendEventsRecorded={markDividendEventsRecorded}
          />
        </div>
        {view === 'TRANSACTIONS' && (
          <Transactions
            transactions={transactions}
            onAdd={addTransaction}
            onAddBatch={addBatchTransactions}
            onUpdate={updateTransaction}
            onDelete={deleteTransaction}
          />
        )}
        {view === 'BUDGET' && (
          <Budget
            transactions={transactions}
            recurring={recurring}
            budgets={budgets}
            onUpdateBudgets={updateBudgets}
            onMigrateCategories={handleMigrateCategories}
          />
        )}
        {view === 'RECURRING' && (
          <Recurring
            items={recurring}
            executedLog={recurringExecuted}
            onAdd={addRecurring}
            onUpdate={updateRecurring}
            onDelete={deleteRecurring}
            onExecute={(item, dateStr) => {
              const tx = markRecurringExecuted(item, dateStr);
              if (tx) addTransaction(tx);
            }}
          />
        )}
        {view === 'GUIDE' && <GuideView />}
        {view === 'SETTINGS' && (
          <Settings
            onDataChange={refreshData}
            onImportStart={async () => {
              deleteUndo.clear();
              await writerGate.beginImport();
            }}
            onImportFinish={writerGate.finishImport}
            hasAppUpdate={pwaUpdate.needRefresh}
            isCheckingUpdate={pwaUpdate.isChecking}
            onCheckAppUpdate={pwaUpdate.checkForUpdate}
            onApplyAppUpdate={pwaUpdate.applyUpdate}
            pwaInstall={pwaInstall}
          />
        )}
        {(pwaUpdate.needRefresh || (deleteUndo.label && writersEnabled) || toast) && (
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-[65] w-[calc(100vw-2rem)] max-w-md pointer-events-none ${
              view === 'TRANSACTIONS' ? 'bottom-36 md:bottom-24' : 'bottom-20 md:bottom-6'
            }`}
          >
            {pwaUpdate.needRefresh ? (
              <div
                role="status"
                className="pointer-events-auto w-full bg-[var(--bg-surface)] border border-[var(--accent-border)] text-[var(--text-primary)] px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2.5 animate-fade-in"
              >
                <RefreshCw size={15} className="text-[var(--accent-text)] shrink-0" />
                <span className="text-sm font-medium min-w-0 flex-1 truncate">
                  發現新版本，可立即更新
                </span>
                <button
                  type="button"
                  onClick={() => void pwaUpdate.applyUpdate()}
                  className="text-[var(--accent-text)] whitespace-nowrap shrink-0 font-semibold text-sm min-h-[36px] px-2 hover:underline"
                >
                  立即更新
                </button>
                <button
                  type="button"
                  aria-label="稍後更新"
                  onClick={pwaUpdate.dismissUpdate}
                  className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X size={15} />
                </button>
              </div>
            ) : deleteUndo.label && writersEnabled ? (
              <div
                role="status"
                className="pointer-events-auto w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2.5 animate-fade-in"
              >
                <span className="text-sm min-w-0 flex-1 truncate">
                  已刪除「{deleteUndo.label}」
                </span>
                <button
                  type="button"
                  className="text-[var(--accent-text)] whitespace-nowrap shrink-0 font-semibold text-sm min-h-[36px] px-2 hover:underline"
                  onClick={() => {
                    try {
                      deleteUndo.undo();
                    } catch {
                      showToast('復原儲存失敗，請稍後重試。', 0, 3000);
                    }
                  }}
                >
                  復原刪除
                </button>
                <button
                  type="button"
                  aria-label="關閉刪除復原"
                  className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  onClick={deleteUndo.clear}
                >
                  <X size={16} />
                </button>
              </div>
            ) : toast ? (
              <div
                role="status"
                className="pointer-events-auto w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2.5 animate-fade-in"
              >
                <div className="bg-[var(--loss-soft)] text-[var(--loss)] p-1 rounded-full shrink-0">
                  <CheckCircle2 size={16} />
                </div>
                <span className="font-medium text-sm min-w-0 flex-1 truncate">{toast.message}</span>
                <button
                  type="button"
                  aria-label="關閉通知"
                  onClick={() => setToast(null)}
                  className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X size={15} />
                </button>
              </div>
            ) : null}
          </div>
        )}
      </Layout>
      </ImportRecoveryGate>
    </>
  );
}
