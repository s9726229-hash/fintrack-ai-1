import { describe, expect, it } from 'vitest';
import { BudgetConfig, RecurringItem, Transaction } from '../types';
import {
  applyCategoryMigration,
  findLegacyExpenseCategories,
  REMOVE_BUDGET_ONLY,
} from './categoryMigration';

describe('categoryMigration service', () => {
  it('detects legacy categories across budgets, transactions, and recurring while treating 居住/家庭 as standard', () => {
    const budgets: BudgetConfig[] = [
      { category: '居住', limit: 20_000 },
      { category: '家庭', limit: 16_500 },
      { category: '衣服', limit: 1_500 },
      { category: '投資', limit: 10_000 },
    ];
    const transactions: Transaction[] = [
      { id: 't1', date: '2026-12-01', amount: 1_200, category: '衣服', item: '外套', type: 'EXPENSE' },
      { id: 't2', date: '2026-12-02', amount: 800, category: '保健食品', item: '維他命', type: 'EXPENSE' },
      { id: 't3', date: '2026-12-03', amount: 5_000, category: '投資', item: '定期定額', type: 'EXPENSE' },
    ];
    const recurring: RecurringItem[] = [
      { id: 'r1', name: '健身房', amount: 1_200, category: '運動', type: 'EXPENSE', dayOfMonth: 5, frequency: 'MONTHLY' },
      { id: 'r2', name: '房租', amount: 20_000, category: '居住', type: 'EXPENSE', dayOfMonth: 1, frequency: 'MONTHLY' },
    ];

    const found = findLegacyExpenseCategories(budgets, transactions, recurring, { 衣服: 1_200 });
    const names = found.map(f => f.category);

    expect(names).not.toContain('居住');
    expect(names).not.toContain('家庭');
    expect(names).toEqual(expect.arrayContaining(['衣服', '投資', '保健食品', '運動']));

    const clothes = found.find(f => f.category === '衣服')!;
    expect(clothes.suggestedAction).toBe('購物');
    expect(clothes.transactionCount).toBe(1);

    const invest = found.find(f => f.category === '投資')!;
    expect(invest.isNonConsumption).toBe(true);
    expect(invest.suggestedAction).toBe(REMOVE_BUDGET_ONLY);
  });

  it('migrates budgets, transactions, and recurring atomically and preserves 投資 transactions', () => {
    const result = applyCategoryMigration({
      budgets: [
        { category: '購物', limit: 5_000 },
        { category: '衣服', limit: 1_500 },
        { category: '投資', limit: 10_000 },
      ],
      transactions: [
        { id: 't1', date: '2026-12-01', amount: 1_200, category: '衣服', item: '外套', type: 'EXPENSE' },
        { id: 't2', date: '2026-12-03', amount: 5_000, category: '投資', item: 'ETF', type: 'EXPENSE' },
      ],
      recurring: [
        { id: 'r1', name: '買衣基金', amount: 1_000, category: '衣服', type: 'EXPENSE', dayOfMonth: 5, frequency: 'MONTHLY' },
      ],
      actions: {
        衣服: '購物',
        投資: REMOVE_BUDGET_ONLY,
      },
      mergeBudgetLimits: true,
    });

    expect(result.budgets).toEqual([{ category: '購物', limit: 6_500 }]);
    expect(result.transactions[0].category).toBe('購物');
    expect(result.transactions[1].category).toBe('投資');
    expect(result.recurring[0].category).toBe('購物');
    expect(result.summary).toEqual({
      migratedCategories: 2,
      updatedBudgets: 2,
      updatedTransactions: 1,
      updatedRecurring: 1,
    });
  });
});
