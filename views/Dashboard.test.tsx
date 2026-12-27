import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';
import { Asset, AssetType, BudgetConfig, Currency, Transaction } from '../types';
import { recordBackup } from '../services/backup/status';

vi.mock('recharts', () => {
  const Stub = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    ResponsiveContainer: Stub,
    AreaChart: Stub,
    Area: Stub,
    BarChart: Stub,
    Bar: Stub,
    XAxis: Stub,
    YAxis: Stub,
    CartesianGrid: Stub,
    Tooltip: Stub,
    Cell: Stub,
    ReferenceLine: Stub,
  };
});

describe('Dashboard streamlined layout', () => {
  const today = new Date().toISOString().split('T')[0];

  beforeEach(() => {
    localStorage.clear();
    // Mark backup as fresh so only targeted alerts appear unless tested explicitly
    recordBackup(localStorage, 'exportedAt');
  });

  afterEach(() => {
    cleanup();
    window.location.hash = '';
  });

  it('removes verbose summary, debt planning center, and inline orange banner with 3 flat chart tabs', () => {
    const onChangeView = vi.fn();
    const onAddTransaction = vi.fn();
    const assets: Asset[] = [
      {
        id: 'cash-1',
        name: '活存',
        type: AssetType.CASH,
        amount: 200_000,
        originalAmount: 200_000,
        currency: Currency.TWD,
        exchangeRate: 1,
        lastUpdated: Date.now(),
      },
      {
        id: 'debt-1',
        name: '房貸',
        type: AssetType.DEBT,
        amount: 1_000_000,
        originalAmount: 1_000_000,
        currency: Currency.TWD,
        exchangeRate: 1,
        lastUpdated: Date.now(),
        startDate: '2025-01-01',
        interestRate: 2,
        termYears: 20,
      },
    ];
    const transactions: Transaction[] = [
      { id: 't1', date: today, amount: 60_000, category: '薪資', item: '月薪', type: 'INCOME' },
      { id: 't2', date: today, amount: 12_000, category: '餐飲', item: '餐費', type: 'EXPENSE' },
    ];
    const budgets: BudgetConfig[] = [
      { category: '餐飲', limit: 10_000 }, // 120% -> flagged + over-budget alert
      { category: '交通', limit: 5_000 }, // 0% -> should not clutter flagged chips
    ];

    render(
      <Dashboard
        assets={assets}
        transactions={transactions}
        recurring={[]}
        budgets={budgets}
        stockTransactions={[]}
        onChangeView={onChangeView}
        onAddTransaction={onAddTransaction}
      />
    );

    // Removed sections should not exist
    expect(screen.queryByText('今日尚未記帳')).not.toBeInTheDocument();
    expect(screen.queryByText('本月財務摘要')).not.toBeInTheDocument();
    expect(screen.queryByText('債務與規劃')).not.toBeInTheDocument();
    expect(screen.queryByText('預算執行度')).not.toBeInTheDocument();

    // Dynamic alerts bar surfaces over-budget category (backup was marked fresh)
    expect(screen.getByLabelText('重點提醒')).toBeInTheDocument();
    expect(screen.getByText(/預算超支：「餐飲」/)).toBeInTheDocument();
    expect(screen.queryByText(/備份提醒/)).not.toBeInTheDocument();

    // Compact budget strip only flags >=80% categories
    expect(screen.getByText('餐飲')).toBeInTheDocument();
    expect(screen.queryByText('交通')).not.toBeInTheDocument();

    // Header "記一筆" opens AddTransactionModal
    fireEvent.click(screen.getByRole('button', { name: /記一筆/ }));
    expect(screen.getByText('新增收支')).toBeInTheDocument();

    // Monthly cash flow card navigates to TRANSACTIONS
    fireEvent.click(screen.getByText('本月現金流'));
    expect(onChangeView).toHaveBeenCalledWith('TRANSACTIONS');

    // Total debt strip routes to ASSETS with #debt hash
    fireEvent.click(screen.getByText('總負債'));
    expect(window.location.hash).toBe('#debt');
    expect(onChangeView).toHaveBeenCalledWith('ASSETS');

    // Item 5: Expanding 深入圖表分析 shows 3 streamlined chart tabs and updates chart title on switch
    fireEvent.click(screen.getByRole('button', { name: '總資產與負債趨勢' }));
    expect(screen.getByRole('button', { name: '資產趨勢' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '本月金流' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '年度收支' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '年度收支' }));
    expect(screen.getByRole('button', { name: '歷史年度淨收益' })).toBeInTheDocument();
  });
});
