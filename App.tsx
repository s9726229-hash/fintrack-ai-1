
import React, { useState, useEffect, useCallback } from 'react';
import { Layout } from './components/Layout';
import { Dashboard } from './views/Dashboard';
import { Assets } from './views/Assets';
import { Transactions } from './views/Transactions';
import { Recurring } from './views/Recurring';
import { Settings } from './views/Settings';
import { GuideView } from './views/Guide';
import { Budget } from './views/Budget';
import { Investments } from './views/Investments';
import { ViewState, Asset, Transaction, RecurringItem, AssetType, BudgetConfig, StockSnapshot, StockTransaction, Currency, DividendEvent } from './types';
import * as storage from './services/storage';
import { calculateLoanBalance } from './services/finance';
import { applyCategoryMigration } from './services/categoryMigration';
import { checkNasServerStatus } from './services/nasSync';
import { CheckCircle2, X } from 'lucide-react';
import { useAutoTasks } from './hooks/useAutoTasks';
import { useStockEnrichment } from './hooks/useStockEnrichment';
import { useDailySnapshot } from './hooks/useDailySnapshot';
import { useTheme } from './hooks/useTheme';
import { useImportRecovery } from './hooks/useImportRecovery';
import { ImportRecoveryGate } from './components/ImportRecoveryGate';
import { useFinancialWriterGate } from './hooks/useFinancialWriterGate';
import { useDeleteUndo } from './hooks/useDeleteUndo';

// Helper function to normalize stock symbols for comparison
const toNumericString = (s: string | undefined): string => {
    if (!s) return '';
    // Converts "0050", "50.0", "50" to "50" for consistent matching.
    const num = parseInt(s, 10);
    return isNaN(num) ? s.trim().toUpperCase() : String(num); // Keep non-numeric symbols as is
};


export default function App() {
  const [view, setView] = useState<ViewState>('DASHBOARD');
  const { theme, toggleTheme } = useTheme();
  const recovery = useImportRecovery();
  const recoveryReady = recovery.status === 'ready';
  const writerGate = useFinancialWriterGate(recoveryReady);
  const writersEnabled = writerGate.enabled;
  const deleteUndo = useDeleteUndo(writersEnabled);

  // App State
  const [assets, setAssets] = useState<Asset[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurring, setRecurring] = useState<RecurringItem[]>([]);
  const [recurringExecuted, setRecurringExecuted] = useState<Record<string, string[]>>({});
  const [budgets, setBudgets] = useState<BudgetConfig[]>([]);
  const [stockHistory, setStockHistory] = useState<StockSnapshot[]>([]);
  const [stockTransactions, setStockTransactions] = useState<StockTransaction[]>([]);
  const [dividendEvents, setDividendEvents] = useState<Record<string, DividendEvent[]>>({});

  const [toast, setToast] = useState<{message: string, count: number} | null>(null);

  // Detect optional NAS Docker server capabilities (enables NAS Invos MCP proxy on phone & PC)
  useEffect(() => {
    void checkNasServerStatus();
  }, []);

  // --- Refactored Hooks for Background Tasks ---
  // FIX: Destructure correct return values from the useStockEnrichment hook and derive the isEnrichingInBackground state.
  const { enrichStatus, updatePrices, updateDividends, updateDividendEvents } = useStockEnrichment({
    enabled: writersEnabled,
    setToast,
    writerGate,
  });
  const isEnrichingInBackground = enrichStatus.price.isUpdating || enrichStatus.dividend.isUpdating;
  const { takePortfolioSnapshot, takeStockSnapshot } = useDailySnapshot({
    enabled: writersEnabled,
    assets,
    transactions,
    setStockHistory,
  });

  const refreshData = useCallback(async () => {
    setAssets(storage.getAssets());
    setTransactions(storage.getTransactions());
    setRecurring(storage.getRecurring());
    setRecurringExecuted(storage.getRecurringExecuted());
    setBudgets(storage.getBudgets());
    setStockHistory(storage.getStockHistory());
    setStockTransactions(storage.getStockTransactions());
    setDividendEvents(storage.getDividendEvents());
  }, []);

  // --- Auto-Update Debt Balances ---
  useEffect(() => {
    const writerLease = writerGate.acquireLease();
    if (!writersEnabled || writerLease === null) return;

    if (assets.length === 0) return;
    
    let updatedCount = 0;
    const newAssets = assets.map(asset => {
        if (asset.type === AssetType.DEBT && asset.startDate && asset.originalAmount) {
            const calculatedBalance = calculateLoanBalance(asset);
            if (Math.abs(calculatedBalance - asset.amount) > 1) {
                updatedCount++;
                return { ...asset, amount: calculatedBalance, lastUpdated: Date.now() };
            }
        }
        return asset;
    });

    if (updatedCount > 0 && writerGate.canWrite(writerLease)) {
        setAssets(newAssets);
        storage.saveAssets(newAssets);
        setToast({ message: `已自動更新 ${updatedCount} 筆貸款的本月剩餘本金`, count: updatedCount });
        setTimeout(() => setToast(null), 5000);
    }
  }, [assets, writerGate, writersEnabled]);

  // --- Auto-Execute Recurring Items Hook ---
  useAutoTasks({
      enabled: writersEnabled,
      transactions,
      recurring,
      recurringExecuted,
      setTransactions,
      setRecurringExecuted,
      setToast
  });

  // Asset Handlers
  const addAsset = (asset: Asset) => {
    setAssets(prev => {
        const updated = [...prev, asset];
        storage.saveAssets(updated);
        return updated;
    });
  };

  const updateAsset = (asset: Asset) => {
    setAssets(prev => {
        const updated = prev.map(a => a.id === asset.id ? asset : a);
        storage.saveAssets(updated);
        return updated;
    });
  };

  const updateMultipleAssets = (updatedAssets: Asset[]) => {
    setAssets(prev => {
        const updatedMap = new Map(updatedAssets.map(a => [a.id, a]));
        const updated = prev.map(a => updatedMap.has(a.id) ? updatedMap.get(a.id)! : a);
        storage.saveAssets(updated);
        return updated;
    });
  };

  const deleteAsset = (id: string) => {
    const latest = storage.getAssets();
    const removed = latest.find(a => a.id === id);
    if (!removed) return;
    const updated = latest.filter(a => a.id !== id);
    storage.saveAssets(updated);
    setAssets(updated);
    deleteUndo.register(removed.name, () => {
      const current = storage.getAssets();
      const restored = current.some(a => a.id === id) ? current : [...current, removed];
      storage.saveAssets(restored);
      setAssets(restored);
    });
  };

  // Transaction Handlers
  const addTransaction = (t: Transaction) => {
    addBatchTransactions([t]);
  };
  
  const addBatchTransactions = (ts: Transaction[]) => {
    if (ts.length === 0) return;
    const latest = storage.getTransactions();
    const seen = new Set(latest.map(t => t.id));
    const additions = ts.filter(t => { if (seen.has(t.id)) return false; seen.add(t.id); return true; });
    const updated = [...latest, ...additions];
    storage.saveTransactions(updated);
    setTransactions(updated);

    if (additions.length === 0) {
        setToast({ message: '已入帳，未重複新增。', count: 0 });
    } else if (additions.length === 1) {
        setToast({ message: `記帳成功！${additions[0].item} $${additions[0].amount}`, count: 1 });
    } else {
        setToast({ message: `已成功記錄 ${additions.length} 筆交易`, count: additions.length });
    }
    setTimeout(() => setToast(null), 3000);
  };

  const updateTransaction = (t: Transaction) => {
    const updated = transactions.map(txn => txn.id === t.id ? t : txn);
    setTransactions(updated);
    storage.saveTransactions(updated);
    setToast({ message: `更新成功！${t.item}`, count: 1 });
    setTimeout(() => setToast(null), 3000);
  };

  const deleteTransaction = (id: string) => {
    const latest = storage.getTransactions();
    const removed = latest.find(t => t.id === id);
    if (!removed) return;
    const updated = latest.filter(t => t.id !== id);
    storage.saveTransactions(updated);
    setTransactions(updated);
    deleteUndo.register(removed.item, () => {
      const current = storage.getTransactions();
      const restored = current.some(t => t.id === id) ? current : [...current, removed];
      storage.saveTransactions(restored);
      setTransactions(restored);
    });
  };

  // Recurring Handlers
  const updateRecurring = (item: RecurringItem) => {
    const updated = storage.getRecurring().map(current => current.id === item.id ? item : current);
    storage.saveRecurring(updated);
    setRecurring(updated);
  };
  const addRecurring = (item: RecurringItem) => {
    const updated = [...recurring, item];
    setRecurring(updated);
    storage.saveRecurring(updated);
  };

  const deleteRecurring = (id: string) => {
    const latest = storage.getRecurring();
    const removed = latest.find(r => r.id === id);
    if (!removed) return;
    const updated = latest.filter(r => r.id !== id);
    storage.saveRecurring(updated);
    setRecurring(updated);
    deleteUndo.register(removed.name, () => {
      const current = storage.getRecurring();
      const restored = current.some(r => r.id === id) ? current : [...current, removed];
      storage.saveRecurring(restored);
      setRecurring(restored);
    });
  };

  // Budget Handlers
  const updateBudgets = (newBudgets: BudgetConfig[]) => {
      setBudgets(newBudgets);
      storage.saveBudgets(newBudgets);
      setToast({ message: '預算設定已更新', count: 1 });
      setTimeout(() => setToast(null), 3000);
  };

  const handleMigrateCategories = (actions: Record<string, string>, mergeBudgetLimits: boolean) => {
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
      setToast({
          message: parts.length > 0 ? `已整理舊分類：同步更新 ${parts.join('、')}` : '已完成舊分類整理',
          count: result.summary.migratedCategories,
      });
      setTimeout(() => setToast(null), 5000);
  };
  
  const handleToggleRecurringTransaction = (id: string) => {
      const updatedTxs = stockTransactions.map(tx => tx.id === id ? { ...tx, isRecurring: !tx.isRecurring } : tx);
      setStockTransactions(updatedTxs);
      storage.saveStockTransactions(updatedTxs);
  };

  const handleBulkMarkRecurringTransactions = (ids: string[]) => {
      const idSet = new Set(ids);
      const updatedTxs = stockTransactions.map(tx => idSet.has(tx.id) ? { ...tx, isRecurring: true } : tx);
      setStockTransactions(updatedTxs);
      storage.saveStockTransactions(updatedTxs);
      setToast({ message: `已標記 ${ids.length} 筆定期定額交易`, count: ids.length });
      setTimeout(() => setToast(null), 3000);
  };

  const handleImportTransactions = (newlyParsedTxs: StockTransaction[]) => {
      const currentTxs = storage.getStockTransactions();
      const existingTxSignatures = new Set(currentTxs.map(tx => 
          `${tx.date}-${tx.symbol}-${tx.shares}-${tx.price}-${tx.side}`
      ));

      const newUniqueTxs = newlyParsedTxs.filter(newTx => {
          const signature = `${newTx.date}-${newTx.symbol}-${newTx.shares}-${newTx.price}-${newTx.side}`;
          return !existingTxSignatures.has(signature);
      });

      if (newUniqueTxs.length > 0) {
          const updatedTxs = [...currentTxs, ...newUniqueTxs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          setStockTransactions(updatedTxs);
          storage.saveStockTransactions(updatedTxs);
          setToast({ message: `成功匯入 ${newUniqueTxs.length} 筆新交易紀錄`, count: newUniqueTxs.length });
          setTimeout(() => setToast(null), 5000);
      } else {
          setToast({ message: '沒有新的交易紀錄可供匯入', count: 0 });
          setTimeout(() => setToast(null), 3000);
      }
  };
  
  const handleImportInventory = (parsedAssets: Partial<Asset>[]) => {
    const currentAssets = storage.getAssets();
    const stockMap = new Map<string, Asset>(
        currentAssets
            .filter(a => a.type === AssetType.STOCK && a.symbol)
            .map(a => [toNumericString(a.symbol), a])
    );

    let newAssetsCount = 0;
    let updatedAssetsCount = 0;

    parsedAssets.forEach(parsed => {
        const normalizedSymbol = toNumericString(parsed.symbol);
        if (!normalizedSymbol) return;

        const existing = stockMap.get(normalizedSymbol);

        if (existing) {
            const newShares = parsed.shares !== undefined ? parsed.shares : existing.shares;
            const newCurrentPrice = parsed.currentPrice !== undefined ? parsed.currentPrice : existing.currentPrice;
            const newAmount = (newShares || 0) * (newCurrentPrice || 0);
            
            const updatedAsset: Asset = {
                ...existing,
                name: parsed.name !== undefined ? parsed.name : existing.name,
                shares: newShares,
                avgCost: parsed.avgCost !== undefined ? parsed.avgCost : existing.avgCost,
                currentPrice: newCurrentPrice,
                amount: newAmount,
                lastUpdated: Date.now(),
            };
            stockMap.set(normalizedSymbol, updatedAsset);
            updatedAssetsCount++;
        } else {
            const newShares = parsed.shares !== undefined ? parsed.shares : 0;
            const newCurrentPrice = parsed.currentPrice !== undefined ? parsed.currentPrice : 0;
            const newAmount = newShares * newCurrentPrice;

            const newAsset: Asset = {
                id: crypto.randomUUID(),
                type: AssetType.STOCK,
                currency: Currency.TWD,
                exchangeRate: 1,
                name: parsed.name || parsed.symbol || '',
                symbol: parsed.symbol,
                shares: newShares,
                avgCost: parsed.avgCost !== undefined ? parsed.avgCost : 0,
                currentPrice: newCurrentPrice,
                amount: newAmount,
                lastUpdated: Date.now(),
            };
            stockMap.set(normalizedSymbol, newAsset);
            newAssetsCount++;
        }
    });

    const nonStockAssets = currentAssets.filter(a => a.type !== AssetType.STOCK);
    const finalAssets = [...nonStockAssets, ...Array.from(stockMap.values())];

    setAssets(finalAssets);
    storage.saveAssets(finalAssets);
    
    setToast({ message: `庫存同步完成：新增 ${newAssetsCount} 筆，更新 ${updatedAssetsCount} 筆`, count: newAssetsCount + updatedAssetsCount });
    setTimeout(() => setToast(null), 5000);
  };

  // FIX: Replaced old enrichment handler with new handlers for price and dividend updates to match the useStockEnrichment hook.
  const handleEnrichmentSuccess = (newAssetsState: Asset[]) => {
    // This onSuccess callback ensures state is updated and snapshots are taken AFTER enrichment is complete.
    setAssets(newAssetsState);
    takeStockSnapshot(newAssetsState, storage.getTransactions());
    takePortfolioSnapshot(newAssetsState);
  };

  const handleUpdatePrices = (idsToEnrich: string[] | null = null) => {
    updatePrices(idsToEnrich, handleEnrichmentSuccess);
  };

  const handleUpdateDividends = async (idsToEnrich: string[] | null = null) => {
    await updateDividends(idsToEnrich, handleEnrichmentSuccess);

    // 除了目前庫存，也要涵蓋「今年有交易紀錄但已全數賣出」的股票代號——
    // 除息當下持有、事後才賣掉的股息不該因為股票已不在庫存而永遠抓不到。
    const currentAssets = storage.getAssets();
    const heldSymbols = currentAssets.filter(a => a.type === AssetType.STOCK && a.symbol).map(a => a.symbol!);
    const yearStart = `${new Date().getFullYear()}-01-01`;
    const soldOutThisYearSymbols = Array.from(new Set(
        stockTransactions.filter(tx => tx.date >= yearStart).map(tx => tx.symbol)
    )).filter(sym => !heldSymbols.includes(sym));

    await updateDividendEvents(heldSymbols, soldOutThisYearSymbols, () => {
        setDividendEvents(storage.getDividendEvents());
    });
  };

  const handleMarkDividendEventsRecorded = (updates: { symbol: string; exDate: string }[]) => {
    const current = storage.getDividendEvents();
    updates.forEach(({ symbol, exDate }) => {
        if (!current[symbol]) return;
        current[symbol] = current[symbol].map(ev => ev.exDate === exDate ? { ...ev, recorded: true } : ev);
    });
    storage.saveDividendEvents(current);
    setDividendEvents(current);
  };

  return (
    <ImportRecoveryGate recovery={recovery} refreshData={refreshData}>
      <Layout
        currentView={view}
        onChangeView={setView}
        isEnrichingInBackground={isEnrichingInBackground}
        theme={theme}
        onToggleTheme={toggleTheme}
      >
      {view === 'DASHBOARD' && <Dashboard 
          assets={assets} 
          transactions={transactions} 
          recurring={recurring} 
          budgets={budgets}
          stockTransactions={stockTransactions}
          onChangeView={setView}
          onAddTransaction={addTransaction}
      />}
      {view === 'ASSETS' && <Assets assets={assets} recurring={recurring} onAdd={addAsset} onUpdate={updateAsset} onDelete={deleteAsset} />}
      {/* FIX: Pass the correct props to the Investments component as per its definition in types.ts. */}
      <div className={view === 'INVESTMENTS' ? 'block' : 'hidden'}>
        <Investments assets={assets} stockTransactions={stockTransactions} transactions={transactions} dividendEvents={dividendEvents} onAdd={addAsset} onUpdate={updateAsset} onDelete={deleteAsset} enrichStatus={enrichStatus} onUpdatePrices={handleUpdatePrices} onUpdateDividends={handleUpdateDividends} onImportTransactions={handleImportTransactions} onImportInventory={handleImportInventory} onToggleRecurringTransaction={handleToggleRecurringTransaction} onBulkMarkRecurringTransactions={handleBulkMarkRecurringTransactions} onAddDividendTransactions={addBatchTransactions} onMarkDividendEventsRecorded={handleMarkDividendEventsRecorded} />
      </div>
      {view === 'TRANSACTIONS' && <Transactions transactions={transactions} onAdd={addTransaction} onAddBatch={addBatchTransactions} onUpdate={updateTransaction} onDelete={deleteTransaction} />}
      {view === 'BUDGET' && <Budget transactions={transactions} recurring={recurring} budgets={budgets} onUpdateBudgets={updateBudgets} onMigrateCategories={handleMigrateCategories} />}
      {view === 'RECURRING' && <Recurring items={recurring} executedLog={recurringExecuted} onAdd={addRecurring} onUpdate={updateRecurring} onDelete={deleteRecurring} onExecute={() => {}} />}
      {view === 'GUIDE' && <GuideView />}
      {view === 'SETTINGS' && (
        <Settings
          onDataChange={refreshData}
          onImportStart={async () => { deleteUndo.clear(); await writerGate.beginImport(); }}
          onImportFinish={writerGate.finishImport}
        />
      )}
      {deleteUndo.label && writersEnabled && (
        <div role="status" className="fixed bottom-40 md:bottom-24 left-1/2 -translate-x-1/2 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 z-40 max-w-[95vw]">
          <span className="text-sm">已刪除「{deleteUndo.label}」</span>
          <button className="text-[var(--accent-text)] whitespace-nowrap font-semibold text-sm hover:underline" onClick={() => {
            try { deleteUndo.undo(); } catch { setToast({ message: '復原儲存失敗，請稍後重試。', count: 0 }); }
          }}>復原刪除</button>
          <button aria-label="關閉刪除復原" className="text-[var(--text-muted)] hover:text-[var(--text-primary)]" onClick={deleteUndo.clear}><X size={16} /></button>
        </div>
      )}
      {toast && (
        <div className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 z-40 max-w-[92vw] animate-fade-in">
           <div className="bg-[var(--loss-soft)] text-[var(--loss)] p-1 rounded-full">
              <CheckCircle2 size={18} />
           </div>
           <span className="font-medium text-sm">{toast.message}</span>
           <button onClick={() => setToast(null)} className="ml-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              <X size={15} />
           </button>
        </div>
      )}
      </Layout>
    </ImportRecoveryGate>
  );
}
