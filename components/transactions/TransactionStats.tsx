
import React from 'react';
import { Card } from '../ui';
import { Wallet, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { formatMoney } from '../../services/format';

interface TransactionStatsProps {
  income: number;
  expense: number;
  balance: number;
}

export const TransactionStats: React.FC<TransactionStatsProps> = ({ income, expense, balance }) => {
  return (
    <>
      {/* Mobile: Compact Dashboard */}
      <div className="md:hidden flex items-center justify-between gap-3 bg-[var(--bg-surface)] rounded-xl p-3.5 border border-[var(--border-subtle)] mb-3">
         <div className="flex flex-col gap-1 min-w-0">
             <span className="text-[11px] text-[var(--text-secondary)] font-semibold tracking-wide">本月結餘</span>
             <span className={`text-xl font-bold tabular-nums whitespace-nowrap ${balance >= 0 ? 'text-[var(--loss)]' : 'text-[var(--gain)]'}`}>
                 {formatMoney(balance)}
             </span>
         </div>
         <div className="flex flex-col items-end gap-1.5 shrink-0">
             <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--loss)] font-medium tabular-nums">+${income.toLocaleString()}</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--loss)]"></span>
             </div>
             <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--gain)] font-medium tabular-nums">-${expense.toLocaleString()}</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--gain)]"></span>
             </div>
         </div>
      </div>

      {/* Desktop: Expanded Cards */}
      <div className="hidden md:grid grid-cols-3 gap-4 mb-4">
          <Card className="p-4">
              <div className="flex justify-between items-center mb-2">
                  <span className="text-[var(--text-muted)] text-xs font-semibold uppercase tracking-wider">總結餘</span>
                  <span className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] flex items-center justify-center">
                    <Wallet size={14}/>
                  </span>
              </div>
              <div className={`text-2xl font-bold tracking-tight tabular-nums ${balance >= 0 ? 'text-[var(--loss)]' : 'text-[var(--gain)]'}`}>
                  {formatMoney(balance)}
              </div>
          </Card>
          <Card className="p-4">
              <div className="flex justify-between items-center mb-2">
                  <span className="text-[var(--text-muted)] text-xs font-semibold uppercase tracking-wider">總收入</span>
                  <span className="w-7 h-7 rounded-lg bg-[var(--loss-soft)] text-[var(--loss)] border border-[var(--loss-border)] flex items-center justify-center">
                    <ArrowUpRight size={14}/>
                  </span>
              </div>
              <div className="text-2xl font-bold tracking-tight text-[var(--loss)] tabular-nums">
                  +${income.toLocaleString()}
              </div>
          </Card>
          <Card className="p-4">
              <div className="flex justify-between items-center mb-2">
                  <span className="text-[var(--text-muted)] text-xs font-semibold uppercase tracking-wider">總支出</span>
                  <span className="w-7 h-7 rounded-lg bg-[var(--gain-soft)] text-[var(--gain)] border border-[var(--gain-border)] flex items-center justify-center">
                    <ArrowDownLeft size={14}/>
                  </span>
              </div>
              <div className="text-2xl font-bold tracking-tight text-[var(--gain)] tabular-nums">
                  -${expense.toLocaleString()}
              </div>
          </Card>
      </div>
    </>
  );
};
