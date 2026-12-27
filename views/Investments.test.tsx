import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Investments } from './Investments';
import { Asset, AssetType, Currency, DividendEvent, StockTransaction, Transaction } from '../types';

vi.mock('../services/stock', async () => {
  const actual = await vi.importActual<typeof import('../services/stock')>('../services/stock');
  return {
    ...actual,
    lookupStockName: vi.fn().mockResolvedValue(null),
  };
});

describe('Investments view streamlined UX and bug fixes', () => {
  afterEach(cleanup);

  const staleTime = Date.now() - 20 * 24 * 60 * 60 * 1000;
  const assets: Asset[] = [
    {
      id: 's1',
      name: '台積電',
      symbol: '2330',
      type: AssetType.STOCK,
      currency: Currency.TWD,
      exchangeRate: 1,
      shares: 1000,
      avgCost: 800,
      currentPrice: 1000,
      amount: 1_000_000, // MV 1M, ROI ~+25%
      dividendPerShare: 16,
      lastUpdated: staleTime,
    },
    {
      id: 's2',
      name: '高息ETF',
      symbol: '00878',
      type: AssetType.STOCK,
      currency: Currency.TWD,
      exchangeRate: 1,
      shares: 5000,
      avgCost: 20,
      currentPrice: 30,
      amount: 150_000, // MV 150k, ROI ~+50%
      dividendPerShare: 2,
      lastUpdated: Date.now(),
    },
  ];

  const stockTransactions: StockTransaction[] = [
    {
      id: 'st1',
      date: '2026-01-10',
      symbol: '2330',
      name: '台積電',
      side: 'BUY',
      tradeType: '現股',
      shares: 1000,
      price: 800,
      amount: -800_000,
      fees: 320,
    },
    {
      id: 'st2',
      date: '2026-03-15',
      symbol: '00878',
      name: '高息ETF',
      side: 'SELL',
      tradeType: '現股',
      shares: 1000,
      price: 25,
      amount: 25_000,
      fees: 50,
      realizedProfit: 5_000,
    },
  ];

  const dividendEvents: Record<string, DividendEvent[]> = {
    '2330': [
      { exDate: '2026-03-18', paymentDate: '2026-04-10', dividendPerShare: 4, recorded: false },
      { exDate: '2026-06-18', paymentDate: '2026-07-10', dividendPerShare: 4, recorded: true },
    ],
  };

  const transactions: Transaction[] = [
    {
      id: 'dividend:2330:2026-06-18',
      date: '2026-07-10',
      amount: 4_000,
      category: '股息',
      item: '台積電 股息',
      type: 'DIVIDEND',
    },
  ];

  const defaultProps = {
    assets,
    stockTransactions,
    transactions,
    dividendEvents,
    onAdd: vi.fn(),
    onUpdate: vi.fn(),
    onDelete: vi.fn(),
    enrichStatus: {
      price: { isUpdating: false, progress: { current: 0, total: 0 } },
      dividend: { isUpdating: false, progress: { current: 0, total: 0 } },
    },
    onUpdatePrices: vi.fn(),
    onUpdateDividends: vi.fn(),
    onImportTransactions: vi.fn(),
    onImportInventory: vi.fn(),
  };

  it('shows contextual buttons per tab, sorts inventory by MV/ROI, and keeps stale dot inside INVENTORY only', () => {
    render(<Investments {...defaultProps} />);

    // INVENTORY tab: shows 新增持股 & 匯入庫存 & stale dot; hides 匯入交易 CSV & 更新股息資料
    expect(screen.getByRole('button', { name: /新增持股/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /匯入庫存/ })).toBeInTheDocument();
    expect(screen.getByLabelText('有持股現價待更新')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /匯入交易 CSV/ })).not.toBeInTheDocument();

    // Displays total cost (including buy fees via calculateStockPerformance), current/avg price, and allocation %
    expect(screen.getByText(/總成本（含買進手續費）\$900,\d{3}/)).toBeInTheDocument();
    expect(screen.getByText(/現價 \$1,000/)).toBeInTheDocument();
    expect(screen.getByText('87%')).toBeInTheDocument();

    // Sort by ROI flips 高息ETF (~50%) ahead of 台積電 (~25%)
    fireEvent.click(screen.getByRole('button', { name: '報酬率' }));
    const editButtons = screen.getAllByRole('button', { name: /^編輯 / });
    expect(editButtons[0]).toHaveAttribute('aria-label', '編輯 高息ETF');

    // Switch to HISTORY tab: stale dot disappears, only 匯入交易 CSV in header, 3 streamlined KPI cards
    fireEvent.click(screen.getByRole('button', { name: '交易紀錄' }));
    expect(screen.queryByLabelText('有持股現價待更新')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /匯入交易 CSV/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /新增持股/ })).not.toBeInTheDocument();
    expect(screen.getByText('區間已實現損益')).toBeInTheDocument();
    expect(screen.getByText('區間淨現金流')).toBeInTheDocument();
    expect(screen.getByText('手續費與證交稅')).toBeInTheDocument();
    expect(screen.queryByText('區間實現報酬率')).not.toBeInTheDocument();
    expect(screen.queryByText('總交易次數')).not.toBeInTheDocument();
  });

  it('shows estimated yield % and deduplicates pending dividends from monthly log by default', () => {
    render(<Investments {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: '股息分析' }));
    expect(screen.getByRole('button', { name: /更新股息資料/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /新增持股/ })).not.toBeInTheDocument();

    // Estimated annual dividend = 16,000 + 10,000 = 26,000; yield = 26,000 / 1,150,000 = 2.3%
    expect(screen.getByText('殖利率 2.3%')).toBeInTheDocument();

    // Pending 2026-03-18 appears ONCE (in top pending card), while recorded 2026-06-18 appears in bottom monthly log
    expect(screen.getAllByText(/除息 2026-03-18/)).toHaveLength(1);
    expect(screen.getByText(/除息 2026-06-18/)).toBeInTheDocument();

    // Switching monthly log filter to 全部 includes both
    fireEvent.click(screen.getByRole('button', { name: '全部' }));
    expect(screen.getAllByText(/除息 2026-03-18/)).toHaveLength(2);
  });

  it('recalculates market value using currentPrice when editing shares in InvestmentInputModal', () => {
    const onUpdate = vi.fn();
    render(<Investments {...defaultProps} onUpdate={onUpdate} />);

    fireEvent.click(screen.getByRole('button', { name: '編輯 台積電' }));
    fireEvent.change(screen.getByLabelText('持有股數'), { target: { value: '2000' } });
    fireEvent.click(screen.getByRole('button', { name: '儲存變更' }));

    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 's1',
        shares: 2000,
        currentPrice: 1000,
        amount: 2_000_000,
      })
    );
  });
});
