import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Budget } from './Budget';
import { BUDGET_CATEGORIES, EXPENSE_CATEGORIES } from '../constants';
import { BudgetConfig, Transaction } from '../types';
import { REMOVE_BUDGET_ONLY } from '../services/categoryMigration';

describe('Budget view streamlined & aligned categories', () => {
  afterEach(cleanup);

  const today = new Date().toISOString().split('T')[0];

  it('aligns EXPENSE_CATEGORIES (10) and BUDGET_CATEGORIES (9 consumption categories) with 居住 and 家庭 included', () => {
    expect(EXPENSE_CATEGORIES).toEqual([
      '餐飲', '交通', '購物', '娛樂', '居住', '家庭', '帳單', '醫療', '還款', '其他',
    ]);
    expect(BUDGET_CATEGORIES).toEqual([
      '餐飲', '交通', '購物', '娛樂', '居住', '家庭', '帳單', '醫療', '其他',
    ]);
  });

  it('shows only configured budgets sorted by usage descending and hides $0 unbudgeted cards', () => {
    const onUpdateBudgets = vi.fn();
    const transactions: Transaction[] = [
      { id: 't1', date: today, amount: 12_000, category: '餐飲', item: '聚餐', type: 'EXPENSE' },
      { id: 't2', date: today, amount: 1_000, category: '交通', item: '高鐵', type: 'EXPENSE' },
      { id: 't3', date: today, amount: 2_500, category: '醫療', item: '牙醫', type: 'EXPENSE' },
    ];
    const budgets: BudgetConfig[] = [
      { category: '交通', limit: 5_000 }, // 20%
      { category: '餐飲', limit: 10_000 }, // 120% -> should sort before 交通
    ];

    render(
      <Budget
        transactions={transactions}
        budgets={budgets}
        onUpdateBudgets={onUpdateBudgets}
      />
    );

    const headings = screen.getAllByRole('heading', { level: 4 }).map(h => h.textContent);
    expect(headings).toEqual(['餐飲', '交通']);

    expect(screen.getByText(/超支 \$2,000/)).toBeInTheDocument();
    expect(screen.getByText(/剩 \$4,000/)).toBeInTheDocument();

    expect(screen.queryByText('娛樂')).not.toBeInTheDocument();
    expect(screen.queryByText('帳單')).not.toBeInTheDocument();

    expect(screen.getByText('本月未設預算支出')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /醫療/ }));
    expect(screen.getByText('新增分類預算')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('每月預算上限'), { target: { value: '3000' } });
    fireEvent.click(screen.getByRole('button', { name: '確認儲存' }));
    expect(onUpdateBudgets).toHaveBeenCalledWith([
      { category: '交通', limit: 5_000 },
      { category: '餐飲', limit: 10_000 },
      { category: '醫療', limit: 3_000 },
    ]);
  });

  it('treats 居住 and 家庭 as standard (not legacy) while flagging retired 教育 as 舊分類', () => {
    render(
      <Budget
        transactions={[]}
        budgets={[
          { category: '居住', limit: 20_000 },
          { category: '教育', limit: 4_000 },
        ]}
        onUpdateBudgets={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { level: 4, name: '居住' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: '教育' })).toBeInTheDocument();
    expect(screen.getAllByText('舊分類')).toHaveLength(1);
    expect(screen.getByText(/日均可用/)).toBeInTheDocument();
  });

  it('collapses 0% budgets when active budgets exist and triggers cross-store legacy migration', () => {
    const onMigrateCategories = vi.fn();
    render(
      <Budget
        transactions={[
          { id: 't1', date: today, amount: 5_000, category: '購物', item: '網購', type: 'EXPENSE' },
          { id: 't2', date: today, amount: 20_000, category: '居住', item: '房租', type: 'EXPENSE' },
        ]}
        budgets={[
          { category: '購物', limit: 5_000 },
          { category: '居住', limit: 20_000 }, // standard active
          { category: '衣服', limit: 1_500 }, // legacy
          { category: '投資', limit: 10_000 }, // non-consumption
          { category: '交通', limit: 1_000 }, // standard 0% -> collapsed
        ]}
        onUpdateBudgets={vi.fn()}
        onMigrateCategories={onMigrateCategories}
      />
    );

    // Active standard budgets visible; 0% budgets collapsed
    expect(screen.getByRole('heading', { level: 4, name: '購物' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: '居住' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 4, name: '交通' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /本月尚無支出/ }));
    expect(screen.getByRole('heading', { level: 4, name: '交通' })).toBeInTheDocument();

    // Only 衣服 and 投資 are flagged as legacy (not 居住!)
    fireEvent.click(screen.getByRole('button', { name: /整理舊分類 \(2\)/ }));
    expect(screen.getByText('整理舊分類（同步預算與收支）')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /套用整理 \(2\)/ }));

    expect(onMigrateCategories).toHaveBeenCalledWith(
      { 衣服: '購物', 投資: REMOVE_BUDGET_ONLY },
      false
    );
  });
});
