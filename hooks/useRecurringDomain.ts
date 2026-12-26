import { useState, useCallback } from 'react';
import { RecurringItem, Transaction } from '../types';
import * as storage from '../services/storage';
import { recurringPeriod } from '../services/recurringSchedule';

interface DeleteUndoRegistrar {
  register: (label: string, restore: () => void) => void;
}

export function useRecurringDomain({ deleteUndo }: { deleteUndo: DeleteUndoRegistrar }) {
  const [recurring, setRecurring] = useState<RecurringItem[]>([]);
  const [recurringExecuted, setRecurringExecuted] = useState<Record<string, string[]>>({});

  const reloadRecurring = useCallback(() => {
    setRecurring(storage.getRecurring());
    setRecurringExecuted(storage.getRecurringExecuted());
  }, []);

  const addRecurring = useCallback((item: RecurringItem) => {
    setRecurring(prev => {
      if (prev.some(existing => existing.id === item.id)) return prev;
      const updated = [...prev, item];
      storage.saveRecurring(updated);
      return updated;
    });
  }, []);

  const updateRecurring = useCallback((item: RecurringItem) => {
    const updated = storage.getRecurring().map(current => (current.id === item.id ? item : current));
    storage.saveRecurring(updated);
    setRecurring(updated);
  }, []);

  const deleteRecurring = useCallback(
    (id: string) => {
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
    },
    [deleteUndo]
  );

  const markRecurringExecuted = useCallback((item: RecurringItem, dateStr: string): Transaction | null => {
    const period = recurringPeriod(item, new Date(dateStr));
    if (!period) return null;
    const currentLogs = storage.getRecurringExecuted();
    const existingKeys = currentLogs[item.id] ?? [];
    if (!existingKeys.includes(period.key)) {
      const nextLogs = { ...currentLogs, [item.id]: [...existingKeys, period.key] };
      storage.saveRecurringExecuted(nextLogs);
      setRecurringExecuted(nextLogs);
    }
    return {
      id: `recurring:${item.id}:${period.key}`,
      date: period.date,
      amount: item.amount,
      category: item.category,
      item: `[固定] ${item.name}`,
      type: item.type,
      note: '手動補記固定收支',
      source: 'MANUAL',
    };
  }, []);

  return {
    recurring,
    setRecurring,
    recurringExecuted,
    setRecurringExecuted,
    reloadRecurring,
    addRecurring,
    updateRecurring,
    deleteRecurring,
    markRecurringExecuted,
  };
}
