import React, { useMemo } from 'react';
import { StockTransaction } from '../../types';
import { TransactionHistoryList } from './TransactionHistoryList';
import { Card } from '../ui';
import { BadgePercent, ArrowRightLeft, Calculator } from 'lucide-react';

interface TransactionAnalysisViewProps {
  transactions: StockTransaction[];
  stockNameMap: Record<string, string>;
  onToggleRecurring?: (id: string) => void;
  onBulkMarkRecurring?: (ids: string[]) => void;
  timeRangeSlot?: React.ReactNode;
  filterSlot?: React.ReactNode;
}

const formatSignedCurrency = (value: number) => {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}$${Math.abs(Math.round(value)).toLocaleString()}`;
};

export const TransactionAnalysisView: React.FC<TransactionAnalysisViewProps> = ({
  transactions,
  stockNameMap,
  onToggleRecurring,
  onBulkMarkRecurring,
  timeRangeSlot,
  filterSlot,
}) => {
  const stats = useMemo(() => {
    let realizedProfit = 0;
    let totalCostBasis = 0;

    transactions.forEach(tx => {
      if (tx.side === 'SELL' && tx.realizedProfit) {
        realizedProfit += tx.realizedProfit;
        totalCostBasis += tx.amount - tx.realizedProfit;
      }
    });

    const totalFees = transactions.reduce((sum, tx) => sum + tx.fees, 0);
    const netCashFlow = transactions.reduce((sum, tx) => sum + (tx.amount || 0), 0);
    const tradeCount = transactions.length;
    const intervalROI = totalCostBasis > 0 ? (realizedProfit / totalCostBasis) * 100 : 0;

    return {
      realizedProfit,
      intervalROI,
      netCashFlow,
      totalFees,
      tradeCount,
    };
  }, [transactions]);

  return (
    <div className="space-y-5">
      {timeRangeSlot}

      {/* Streamlined 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">區間已實現損益</span>
            <span
              className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                stats.realizedProfit >= 0
                  ? 'bg-[var(--gain-soft)] text-[var(--gain)] border-[var(--gain-border)]'
                  : 'bg-[var(--loss-soft)] text-[var(--loss)] border-[var(--loss-border)]'
              }`}
            >
              <BadgePercent size={14} />
            </span>
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span
              className={`text-xl md:text-2xl font-bold tracking-tight tabular-nums ${
                stats.realizedProfit > 0
                  ? 'text-[var(--gain)]'
                  : stats.realizedProfit < 0
                  ? 'text-[var(--loss)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {formatSignedCurrency(stats.realizedProfit)}
            </span>
            {stats.intervalROI !== 0 && (
              <span
                className={`text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-full ${
                  stats.intervalROI > 0
                    ? 'bg-[var(--gain-soft)] text-[var(--gain)]'
                    : 'bg-[var(--loss-soft)] text-[var(--loss)]'
                }`}
              >
                {stats.intervalROI > 0 ? '+' : ''}
                {stats.intervalROI.toFixed(1)}%
              </span>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">區間淨現金流</span>
            <span className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] flex items-center justify-center">
              <ArrowRightLeft size={14} />
            </span>
          </div>
          <div className="text-xl md:text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
            {formatSignedCurrency(stats.netCashFlow)}
          </div>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            {stats.netCashFlow > 0 ? '淨賣出回流' : stats.netCashFlow < 0 ? '淨買入投入' : '買賣平衡'}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">手續費與證交稅</span>
            <span className="w-7 h-7 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] flex items-center justify-center">
              <Calculator size={14} />
            </span>
          </div>
          <div className="text-xl md:text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
            {stats.totalFees > 0 ? `−$${Math.round(stats.totalFees).toLocaleString()}` : '$0'}
          </div>
          <p className="text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
            區間共 {stats.tradeCount} 筆交易
          </p>
        </Card>
      </div>

      {filterSlot}

      <TransactionHistoryList
        transactions={transactions}
        stockNameMap={stockNameMap}
        onToggleRecurring={onToggleRecurring}
        onBulkMarkRecurring={onBulkMarkRecurring}
      />
    </div>
  );
};
