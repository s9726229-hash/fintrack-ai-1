import { useState, useCallback } from 'react';
import { BudgetConfig } from '../types';
import * as storage from '../services/storage';

export function useBudgetsDomain({
  showToast,
}: {
  showToast: (message: string, count: number, durationMs?: number) => void;
}) {
  const [budgets, setBudgets] = useState<BudgetConfig[]>([]);

  const reloadBudgets = useCallback(() => {
    setBudgets(storage.getBudgets());
  }, []);

  const updateBudgets = useCallback(
    (newBudgets: BudgetConfig[]) => {
      setBudgets(newBudgets);
      storage.saveBudgets(newBudgets);
      showToast('預算設定已更新', 1, 3000);
    },
    [showToast]
  );

  return {
    budgets,
    setBudgets,
    reloadBudgets,
    updateBudgets,
  };
}
