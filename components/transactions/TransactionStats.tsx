import React, { useMemo } from 'react';
import { Transaction } from '../../types';
import { formatMoney } from '../../services/format';
import { CATEGORY_DOT_COLORS } from '../../constants';
import { effectiveAmount } from '../../services/mealSubsidy';

interface TransactionStatsProps {
  income: number;
  expense: number;
  balance: number;
  transactions?: Transaction[];
}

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
        map.set(t.category || '其他', (map.get(t.category || '其他') || 0) + effectiveAmount(t));
      });
    const sorted = Array.from(map.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        color: CATEGORY_DOT_COLORS[category] || '#78808C',
      }))
      .sort((a, b) => b.amount - a.amount);
    if (sorted.length <= 5) return sorted;
    const top4 = sorted.slice(0, 4);
    const otherSum = sorted.slice(4).reduce((s, item) => s + item.amount, 0);
    return [...top4, { category: '其他', amount: otherSum, color: '#78808C' }];
  }, [transactions]);

  const totalCategoryExpense = categoryBreakdown.reduce((s, c) => s + c.amount, 0);

  return (
    <section className="border-y border-[var(--border-subtle)] py-4 space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="min-w-0">
          <div className="text-xs text-[var(--text-muted)] mb-1">支出</div>
          <div className="text-base sm:text-xl font-bold tabular-nums text-[var(--text-primary)] truncate">
            {expense > 0 ? formatMoney(-expense) : '$0'}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-xs text-[var(--text-muted)] mb-1">收入</div>
          <div className="text-base sm:text-xl font-bold tabular-nums text-[var(--text-primary)] truncate">
            {income > 0 ? formatMoney(income, { showPlus: true }) : '$0'}
          </div>
        </div>
        <div className="min-w-0 text-right">
          <div className="text-xs text-[var(--text-muted)] mb-1">結餘</div>
          <div className="text-base sm:text-xl font-bold tabular-nums text-[var(--text-primary)] truncate">
            {formatMoney(balance, { showPlus: true })}
          </div>
        </div>
      </div>

      {totalCategoryExpense > 0 && (
        <div className="space-y-2">
          <div className="h-2.5 w-full rounded-full overflow-hidden bg-[var(--bg-elevated)] flex gap-0.5">
            {categoryBreakdown.map(seg => (
              <div
                key={seg.category}
                className="h-full"
                style={{
                  width: `${(seg.amount / totalCategoryExpense) * 100}%`,
                  backgroundColor: seg.color,
                }}
                title={`${seg.category} ${formatMoney(seg.amount)}`}
              />
            ))}
          </div>
          <div className="flex items-center gap-x-4 gap-y-1 flex-wrap text-xs text-[var(--text-secondary)] tabular-nums">
            {categoryBreakdown.map(seg => (
              <span key={seg.category} className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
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
