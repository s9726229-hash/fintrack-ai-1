import { useState, useCallback } from 'react';
import { RecurringItem } from '../types';
import * as storage from '../services/storage';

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

  return {
    recurring,
    setRecurring,
    recurringExecuted,
    setRecurringExecuted,
    reloadRecurring,
    addRecurring,
    updateRecurring,
    deleteRecurring,
  };
}
