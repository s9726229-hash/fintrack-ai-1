import React, { useState, useCallback } from 'react';
import { Asset, AssetType, DividendEvent, StockSnapshot, StockTransaction, Transaction } from '../types';
import * as storage from '../services/storage';
import { useStockEnrichment } from './useStockEnrichment';
import { useDailySnapshot } from './useDailySnapshot';
import type { FinancialWriterGate } from './useFinancialWriterGate';

export function useInvestmentsDomain({
  writersEnabled,
  writerGate,
  assets,
  transactions,
  setAssets,
  setToast,
  showToast,
}: {
  writersEnabled: boolean;
  writerGate: FinancialWriterGate;
  assets: Asset[];
  transactions: Transaction[];
  setAssets: React.Dispatch<React.SetStateAction<Asset[]>>;
  setToast: React.Dispatch<React.SetStateAction<{ message: string; count: number } | null>>;
  showToast: (message: string, count: number, durationMs?: number) => void;
}) {
  const [stockHistory, setStockHistory] = useState<StockSnapshot[]>([]);
  const [stockTransactions, setStockTransactions] = useState<StockTransaction[]>([]);
  const [dividendEvents, setDividendEvents] = useState<Record<string, DividendEvent[]>>({});

  const reloadInvestments = useCallback(() => {
    setStockHistory(storage.getStockHistory());
    setStockTransactions(storage.getStockTransactions());
    setDividendEvents(storage.getDividendEvents());
  }, []);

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

  const handleEnrichmentSuccess = useCallback(
    (newAssetsState: Asset[]) => {
      setAssets(newAssetsState);
      takeStockSnapshot(newAssetsState, storage.getTransactions());
      takePortfolioSnapshot(newAssetsState);
    },
    [setAssets, takeStockSnapshot, takePortfolioSnapshot]
  );

  const handleUpdatePrices = useCallback(
    (idsToEnrich: string[] | null = null) => {
      updatePrices(idsToEnrich, handleEnrichmentSuccess);
    },
    [updatePrices, handleEnrichmentSuccess]
  );

  const handleUpdateDividends = useCallback(
    async (idsToEnrich: string[] | null = null) => {
      await updateDividends(idsToEnrich, handleEnrichmentSuccess);

      // 除了目前庫存，也要涵蓋「今年有交易紀錄但已全數賣出」的股票代號——
      // 除息當下持有、事後才賣掉的股息不該因為股票已不在庫存而永遠抓不到。
      const currentAssets = storage.getAssets();
      const heldSymbols = currentAssets
        .filter(a => a.type === AssetType.STOCK && a.symbol)
        .map(a => a.symbol!);
      const yearStart = `${new Date().getFullYear()}-01-01`;
      const soldOutThisYearSymbols = Array.from(
        new Set(stockTransactions.filter(tx => tx.date >= yearStart).map(tx => tx.symbol))
      ).filter(sym => !heldSymbols.includes(sym));

      await updateDividendEvents(heldSymbols, soldOutThisYearSymbols, () => {
        setDividendEvents(storage.getDividendEvents());
      });
    },
    [updateDividends, handleEnrichmentSuccess, stockTransactions, updateDividendEvents]
  );

  const toggleRecurringTransaction = useCallback((id: string) => {
    setStockTransactions(prev => {
      const updatedTxs = prev.map(tx => (tx.id === id ? { ...tx, isRecurring: !tx.isRecurring } : tx));
      storage.saveStockTransactions(updatedTxs);
      return updatedTxs;
    });
  }, []);

  const bulkMarkRecurringTransactions = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      setStockTransactions(prev => {
        const updatedTxs = prev.map(tx => (idSet.has(tx.id) ? { ...tx, isRecurring: true } : tx));
        storage.saveStockTransactions(updatedTxs);
        return updatedTxs;
      });
      showToast(`已標記 ${ids.length} 筆定期定額交易`, ids.length, 3000);
    },
    [showToast]
  );

  const importStockTransactions = useCallback(
    (newlyParsedTxs: StockTransaction[]) => {
      const currentTxs = storage.getStockTransactions();
      const existingTxSignatures = new Set(
        currentTxs.map(tx => `${tx.date}-${tx.symbol}-${tx.shares}-${tx.price}-${tx.side}`)
      );

      const newUniqueTxs = newlyParsedTxs.filter(newTx => {
        const signature = `${newTx.date}-${newTx.symbol}-${newTx.shares}-${newTx.price}-${newTx.side}`;
        return !existingTxSignatures.has(signature);
      });

      if (newUniqueTxs.length > 0) {
        const updatedTxs = [...currentTxs, ...newUniqueTxs].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        setStockTransactions(updatedTxs);
        storage.saveStockTransactions(updatedTxs);
        showToast(`成功匯入 ${newUniqueTxs.length} 筆新交易紀錄`, newUniqueTxs.length, 5000);
      } else {
        showToast('沒有新的交易紀錄可供匯入', 0, 3000);
      }
    },
    [showToast]
  );

  const markDividendEventsRecorded = useCallback((updates: { symbol: string; exDate: string }[]) => {
    const current = storage.getDividendEvents();
    updates.forEach(({ symbol, exDate }) => {
      if (!current[symbol]) return;
      current[symbol] = current[symbol].map(ev =>
        ev.exDate === exDate ? { ...ev, recorded: true } : ev
      );
    });
    storage.saveDividendEvents(current);
    setDividendEvents({ ...current });
  }, []);

  return {
    stockHistory,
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
  };
}
