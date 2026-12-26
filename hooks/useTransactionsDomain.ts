import { useState, useCallback } from 'react';
import { Transaction } from '../types';
import * as storage from '../services/storage';

interface DeleteUndoRegistrar {
  register: (label: string, restore: () => void) => void;
}

export function useTransactionsDomain({
  deleteUndo,
  showToast,
}: {
  deleteUndo: DeleteUndoRegistrar;
  showToast: (message: string, count: number, durationMs?: number) => void;
}) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const reloadTransactions = useCallback(() => {
    setTransactions(storage.getTransactions());
  }, []);

  const addBatchTransactions = useCallback(
    (ts: Transaction[]) => {
      if (ts.length === 0) return;
      const latest = storage.getTransactions();
      const seen = new Set(latest.map(t => t.id));
      const additions = ts.filter(t => {
        if (seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      });
      const updated = [...latest, ...additions];
      storage.saveTransactions(updated);
      setTransactions(updated);

      if (additions.length === 0) {
        showToast('已入帳，未重複新增。', 0, 3000);
      } else if (additions.length === 1) {
        showToast(`記帳成功！${additions[0].item} $${additions[0].amount}`, 1, 3000);
      } else {
        showToast(`已成功記錄 ${additions.length} 筆交易`, additions.length, 3000);
      }
    },
    [showToast]
  );

  const addTransaction = useCallback(
    (t: Transaction) => {
      addBatchTransactions([t]);
    },
    [addBatchTransactions]
  );

  const updateTransaction = useCallback(
    (t: Transaction) => {
      setTransactions(prev => {
        const updated = prev.map(txn => (txn.id === t.id ? t : txn));
        storage.saveTransactions(updated);
        return updated;
      });
      showToast(`更新成功！${t.item}`, 1, 3000);
    },
    [showToast]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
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
    },
    [deleteUndo]
  );

  return {
    transactions,
    setTransactions,
    reloadTransactions,
    addTransaction,
    addBatchTransactions,
    updateTransaction,
    deleteTransaction,
  };
}
