import { useState, useEffect, useCallback } from 'react';
import { Asset, AssetType, Currency } from '../types';
import * as storage from '../services/storage';
import { calculateLoanBalance } from '../services/finance';

export interface ToastMessage {
  message: string;
  count: number;
}

interface DeleteUndoRegistrar {
  register: (label: string, restore: () => void) => void;
}

interface WriterGateLike {
  acquireLease: () => number | null;
  canWrite: (lease: number) => boolean;
}

const toNumericString = (s: string | undefined): string => {
  if (!s) return '';
  const num = parseInt(s, 10);
  return isNaN(num) ? s.trim().toUpperCase() : String(num);
};

export function useAssetsDomain({
  writersEnabled,
  writerGate,
  deleteUndo,
  showToast,
}: {
  writersEnabled: boolean;
  writerGate: WriterGateLike;
  deleteUndo: DeleteUndoRegistrar;
  showToast: (message: string, count: number, durationMs?: number) => void;
}) {
  const [assets, setAssets] = useState<Asset[]>([]);

  const reloadAssets = useCallback(() => {
    setAssets(storage.getAssets());
  }, []);

  // Auto-update debt balances when loan schedule fields exist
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
      showToast(`已自動更新 ${updatedCount} 筆貸款的本月剩餘本金`, updatedCount, 5000);
    }
  }, [assets, writerGate, writersEnabled, showToast]);

  const addAsset = useCallback((asset: Asset) => {
    setAssets(prev => {
      const updated = [...prev, asset];
      storage.saveAssets(updated);
      return updated;
    });
  }, []);

  const updateAsset = useCallback((asset: Asset) => {
    setAssets(prev => {
      const updated = prev.map(a => (a.id === asset.id ? asset : a));
      storage.saveAssets(updated);
      return updated;
    });
  }, []);

  const updateMultipleAssets = useCallback((updatedAssets: Asset[]) => {
    setAssets(prev => {
      const updatedMap = new Map(updatedAssets.map(a => [a.id, a]));
      const updated = prev.map(a => (updatedMap.has(a.id) ? updatedMap.get(a.id)! : a));
      storage.saveAssets(updated);
      return updated;
    });
  }, []);

  const deleteAsset = useCallback(
    (id: string) => {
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
    },
    [deleteUndo]
  );

  const importInventory = useCallback(
    (parsedAssets: Partial<Asset>[]) => {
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
          const newCurrentPrice =
            parsed.currentPrice !== undefined ? parsed.currentPrice : existing.currentPrice;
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

      showToast(
        `庫存同步完成：新增 ${newAssetsCount} 筆，更新 ${updatedAssetsCount} 筆`,
        newAssetsCount + updatedAssetsCount,
        5000
      );
    },
    [showToast]
  );

  return {
    assets,
    setAssets,
    reloadAssets,
    addAsset,
    updateAsset,
    updateMultipleAssets,
    deleteAsset,
    importInventory,
  };
}
