import React, { useMemo } from 'react';
import { Transaction } from '../../types';
import { formatMoney } from '../../services/format';

interface TransactionStatsProps {
  income: number;
  expense: number;
  balance: number;
  transactions?: Transaction[];
}

const SEGMENT_OPACITIES = [
  'bg-[var(--text-primary)]',
  'bg-[var(--text-primary)]/70',
  'bg-[var(--text-secondary)]',
  'bg-[var(--text-muted)]',
  'bg-[var(--border-strong)]',
];

export const TransactionStats: React.FC<TransactionStatsProps> = ({
  income,
  expense,
  balance,
  transactions = [],
}) => {
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    transactions
      .filter(t => t.type === 'EXPENSE' && t.amount > 0)
      .forEach(t => {
        map.set(t.category || '其他', (map.get(t.category || '其他') || 0) + t.amount);
      });
    const sorted = Array.from(map.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
    if (sorted.length <= 5) return sorted;
    const top4 = sorted.slice(0, 4);
    const otherSum = sorted.slice(4).reduce((s, item) => s + item.amount, 0);
    return [...top4, { category: '其他', amount: otherSum }];
  }, [transactions]);

  const totalCategoryExpense = categoryBreakdown.reduce((s, c) => s + c.amount, 0);

  return (
    <section className="border-y border-[var(--border-subtle)] py-4 space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="min-w-0">
          <div className="text-[11px] text-[var(--text-muted)] mb-1">支出</div>
          <div className="text-base sm:text-xl font-bold tabular-nums text-[var(--text-primary)] truncate">
            {expense > 0 ? formatMoney(-expense) : '$0'}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[11px] text-[var(--text-muted)] mb-1">收入</div>
          <div className="text-base sm:text-xl font-bold tabular-nums text-[var(--text-primary)] truncate">
            {income > 0 ? formatMoney(income, { showPlus: true }) : '$0'}
          </div>
        </div>
        <div className="min-w-0 text-right">
          <div className="text-[11px] text-[var(--text-muted)] mb-1">結餘</div>
          <div className="text-base sm:text-xl font-bold tabular-nums text-[var(--text-primary)] truncate">
            {formatMoney(balance, { showPlus: true })}
          </div>
        </div>
      </div>

      {totalCategoryExpense > 0 && (
        <div className="space-y-2">
          <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--bg-elevated)] flex gap-0.5">
            {categoryBreakdown.map((seg, idx) => (
              <div
                key={seg.category}
                className={`h-full ${SEGMENT_OPACITIES[idx % SEGMENT_OPACITIES.length]}`}
                style={{ width: `${(seg.amount / totalCategoryExpense) * 100}%` }}
                title={`${seg.category} ${formatMoney(seg.amount)}`}
              />
            ))}
          </div>
          <div className="flex items-center gap-x-4 gap-y-1 flex-wrap text-[11px] text-[var(--text-secondary)] tabular-nums">
            {categoryBreakdown.map((seg, idx) => (
              <span key={seg.category} className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${SEGMENT_OPACITIES[idx % SEGMENT_OPACITIES.length]}`} />
                <span>
                  {seg.category} {Math.round((seg.amount / totalCategoryExpense) * 100)}%
                </span>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
