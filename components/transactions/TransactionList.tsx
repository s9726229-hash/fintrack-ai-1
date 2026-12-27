import React, { useState, useEffect, useMemo } from 'react';
import { effectiveAmount } from '../../services/mealSubsidy';
import {
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  Search,
  Pencil,
  Trash2,
  Coins,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Transaction } from '../../types';
import { formatDate, formatMoney } from '../../services/format';
import { CATEGORY_DOT_COLORS } from '../../constants';
import { Badge, EmptyState } from '../ui';

interface TransactionListProps {
  transactions: Transaction[];
  onDelete: (id: string) => void;
  onEdit: (t: Transaction) => void;
}

const PAGE_SIZE = 60;

export const TransactionList: React.FC<TransactionListProps> = ({ transactions, onDelete, onEdit }) => {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [transactions]);

  const totalPages = Math.max(1, Math.ceil(transactions.length / PAGE_SIZE));
  const pagedTransactions = useMemo(
    () => transactions.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [transactions, page]
  );

  // 依日期分組（「今天」、「昨天」、「12月10日」）
  const groupedTransactions = useMemo(() => {
    const groups: { date: string; label: string; items: Transaction[]; dayNet: number }[] = [];
    const byDate = new Map<string, { date: string; label: string; items: Transaction[]; dayNet: number }>();
    pagedTransactions.forEach(t => {
      const dateKey = t.date || '未知日期';
      let group = byDate.get(dateKey);
      if (!group) {
        group = {
          date: dateKey,
          label: formatDate(dateKey, { style: 'relative' }),
          items: [],
          dayNet: 0,
        };
        byDate.set(dateKey, group);
        groups.push(group);
      }
      group.items.push(t);
      group.dayNet += t.type === 'EXPENSE' ? -effectiveAmount(t) : t.amount;
    });
    return groups;
  }, [pagedTransactions]);

  const renderIcon = (type: Transaction['type']) => {
    const Icon = type === 'INCOME' ? ArrowUpRight : type === 'DIVIDEND' ? Coins : ArrowDownLeft;
    return (
      <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
        <Icon size={15} />
      </div>
    );
  };

  if (transactions.length === 0) {
    return (
      <div className="pb-28">
        <EmptyState
          icon={<Search size={20} />}
          title="尚無符合的交易紀錄"
          description="點擊下方「記一筆」新增，或調整篩選條件"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-28">
      {groupedTransactions.map(group => (
        <div key={group.date}>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pb-2 border-b border-[var(--border-subtle)]">
            <span className="font-semibold text-[var(--text-secondary)]">{group.label}</span>
            <span className="tabular-nums pr-11">{formatMoney(group.dayNet, { showPlus: true })}</span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {group.items.map(t => {
              const isRecurring = t.id.startsWith('recurring:') || t.item.startsWith('[固定]');
              const displayName = t.item.replace(/^\[固定\]\s*/, '');
              const signedAmount = t.type === 'EXPENSE' ? -effectiveAmount(t) : t.amount;

              return (
                <div
                  key={t.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onEdit(t)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onEdit(t);
                    }
                  }}
                  aria-label={`編輯 ${displayName}`}
                  className="min-h-[60px] py-2.5 flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {renderIcon(t.type)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-[var(--text-primary)] text-sm truncate">
                          {displayName}
                        </span>
                        {isRecurring && <Badge tone="neutral">固定</Badge>}
                        {t.invoiceId && (
                          <CheckCircle2
                            size={12}
                            className="text-[var(--text-muted)] shrink-0"
                            aria-label="電子發票"
                          />
                        )}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] truncate mt-0.5 flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: CATEGORY_DOT_COLORS[t.category] || '#78808C' }}
                        />
                        <span className="truncate">
                          {t.category}
                          {t.note && !t.note.includes('Auto-Executed') ? ` · ${t.note}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <span className="text-sm font-semibold whitespace-nowrap tabular-nums text-[var(--text-primary)] shrink-0 text-right">
                    {formatMoney(signedAmount, { showPlus: t.type !== 'EXPENSE' })}
                    {!!t.subsidy && (
                      <span className="block text-[11px] font-normal text-[var(--text-muted)]">
                        {formatMoney(t.amount)} －補助{formatMoney(t.subsidy)}
                      </span>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      onDelete(t.id);
                    }}
                    className="w-9 h-11 rounded-xl shrink-0 flex items-center justify-end text-[var(--text-muted)] hover:text-[var(--gain)] transition-colors"
                    title="刪除"
                    aria-label={`刪除 ${displayName}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {transactions.length > PAGE_SIZE && (
        <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
          <span>
            共 {transactions.length} 筆，第 {page} / {totalPages} 頁
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
              aria-label="上一頁"
              className="w-10 h-10 rounded-lg flex items-center justify-center border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              aria-label="下一頁"
              className="w-10 h-10 rounded-lg flex items-center justify-center border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
