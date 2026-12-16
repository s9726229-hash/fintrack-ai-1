import { BUDGET_CATEGORIES, BUDGET_EXCLUDED_CATEGORIES, EXPENSE_CATEGORIES } from '../constants';
import { BudgetConfig, RecurringItem, Transaction } from '../types';

export const REMOVE_BUDGET_ONLY = '__REMOVE_BUDGET_ONLY__';

export interface LegacyCategoryItem {
  category: string;
  budgetLimit: number;
  monthSpend: number;
  transactionCount: number;
  recurringCount: number;
  isNonConsumption: boolean;
  suggestedAction: string; // target standard category name or REMOVE_BUDGET_ONLY
}

export interface CategoryMigrationPlan {
  budgets: BudgetConfig[];
  transactions: Transaction[];
  recurring: RecurringItem[];
  actions: Record<string, string>; // legacyCategory -> targetCategory | REMOVE_BUDGET_ONLY
  mergeBudgetLimits: boolean;
}

export interface CategoryMigrationResult {
  budgets: BudgetConfig[];
  transactions: Transaction[];
  recurring: RecurringItem[];
  summary: {
    migratedCategories: number;
    updatedBudgets: number;
    updatedTransactions: number;
    updatedRecurring: number;
  };
}

const LEGACY_SUGGESTED_TARGETS: Record<string, string> = {
  衣服: '購物',
  服飾: '購物',
  保健食品: '醫療',
  醫療保健: '醫療',
  運動: '娛樂',
  健身: '娛樂',
  教育: '其他',
  進修: '其他',
};

const STANDARD_EXPENSE_SET = new Set<string>(EXPENSE_CATEGORIES);
const EXCLUDED_BUDGET_SET = new Set<string>(BUDGET_EXCLUDED_CATEGORIES);

export function findLegacyExpenseCategories(
  budgets: BudgetConfig[],
  transactions: Transaction[],
  recurring: RecurringItem[],
  monthCategorySpend: Record<string, number> = {}
): LegacyCategoryItem[] {
  const candidates = new Set<string>();

  // 1. Any budget category that isn't a standard budgetable consumption category
  //    (includes non-consumption budgets like '投資' or '還款' AND retired categories like '衣服')
  budgets.forEach(b => {
    if (b.limit > 0 && (!STANDARD_EXPENSE_SET.has(b.category) || EXCLUDED_BUDGET_SET.has(b.category))) {
      candidates.add(b.category);
    }
  });

  // 2. Any EXPENSE transaction using a retired/non-standard category (excluding '投資' which is valid non-consumption)
  transactions.forEach(t => {
    if (t.type === 'EXPENSE' && !STANDARD_EXPENSE_SET.has(t.category) && !EXCLUDED_BUDGET_SET.has(t.category)) {
      candidates.add(t.category);
    }
  });

  // 3. Any EXPENSE recurring item using a retired/non-standard category
  recurring.forEach(r => {
    if (r.type === 'EXPENSE' && r.category && !STANDARD_EXPENSE_SET.has(r.category) && !EXCLUDED_BUDGET_SET.has(r.category)) {
      candidates.add(r.category);
    }
  });

  const budgetMap = new Map<string, number>();
  budgets.forEach(b => {
    if (b.limit > 0) budgetMap.set(b.category, b.limit);
  });

  return Array.from(candidates)
    .map(category => {
      const isNonConsumption = EXCLUDED_BUDGET_SET.has(category);
      const budgetLimit = budgetMap.get(category) || 0;
      const monthSpend = monthCategorySpend[category] || 0;
      const transactionCount = transactions.filter(t => t.type === 'EXPENSE' && t.category === category).length;
      const recurringCount = recurring.filter(r => r.type === 'EXPENSE' && r.category === category).length;
      const suggestedAction = isNonConsumption
        ? REMOVE_BUDGET_ONLY
        : LEGACY_SUGGESTED_TARGETS[category] || '其他';

      return {
        category,
        budgetLimit,
        monthSpend,
        transactionCount,
        recurringCount,
        isNonConsumption,
        suggestedAction,
      };
    })
    .sort((a, b) => Number(b.budgetLimit > 0) - Number(a.budgetLimit > 0) || b.monthSpend - a.monthSpend || b.transactionCount - a.transactionCount);
}

export function applyCategoryMigration(plan: CategoryMigrationPlan): CategoryMigrationResult {
  const { budgets, transactions, recurring, actions, mergeBudgetLimits } = plan;
  const activeEntries = Object.entries(actions).filter(([, target]) => Boolean(target));
  if (activeEntries.length === 0) {
    return {
      budgets,
      transactions,
      recurring,
      summary: { migratedCategories: 0, updatedBudgets: 0, updatedTransactions: 0, updatedRecurring: 0 },
    };
  }

  const actionMap = new Map<string, string>(activeEntries);
  const validTargets = new Set<string>(BUDGET_CATEGORIES);

  // 1. Update budgets
  const nextBudgetMap = new Map<string, number>();
  let updatedBudgets = 0;

  budgets.forEach(b => {
    if (b.limit <= 0) return;
    const action = actionMap.get(b.category);
    if (!action) {
      nextBudgetMap.set(b.category, (nextBudgetMap.get(b.category) || 0) + b.limit);
      return;
    }
    updatedBudgets += 1;
    if (action !== REMOVE_BUDGET_ONLY && mergeBudgetLimits && validTargets.has(action)) {
      nextBudgetMap.set(action, (nextBudgetMap.get(action) || 0) + b.limit);
    }
  });

  const nextBudgets: BudgetConfig[] = Array.from(nextBudgetMap.entries()).map(([category, limit]) => ({
    category,
    limit,
  }));

  // 2. Sync EXPENSE transactions
  let updatedTransactions = 0;
  const nextTransactions = transactions.map(t => {
    if (t.type !== 'EXPENSE') return t;
    const action = actionMap.get(t.category);
    if (!action || action === REMOVE_BUDGET_ONLY) return t;
    updatedTransactions += 1;
    return { ...t, category: action };
  });

  // 3. Sync EXPENSE recurring rules
  let updatedRecurring = 0;
  const nextRecurring = recurring.map(r => {
    if (r.type !== 'EXPENSE') return r;
    const action = actionMap.get(r.category);
    if (!action || action === REMOVE_BUDGET_ONLY) return r;
    updatedRecurring += 1;
    return { ...r, category: action };
  });

  return {
    budgets: nextBudgets,
    transactions: nextTransactions,
    recurring: nextRecurring,
    summary: {
      migratedCategories: activeEntries.length,
      updatedBudgets,
      updatedTransactions,
      updatedRecurring,
    },
  };
}
