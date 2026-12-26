
import React, { useState, useEffect, useMemo } from 'react';
import { ArrowUpRight, ArrowDownLeft, CheckCircle2, Search, Pencil, Trash2, Coins, ChevronLeft, ChevronRight } from 'lucide-react';
import { Transaction } from '../../types';

interface TransactionListProps {
  transactions: Transaction[];
  onDelete: (id: string) => void;
  onEdit: (t: Transaction) => void;
}

const PAGE_SIZE = 50;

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

  const getIcon = (type: Transaction['type']) => {
      switch(type) {
          case 'INCOME':
              return <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[var(--loss-soft)] text-[var(--loss)] border border-[var(--loss-border)]"><ArrowUpRight size={16}/></div>;
          case 'EXPENSE':
              return <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[var(--gain-soft)] text-[var(--gain)] border border-[var(--gain-border)]"><ArrowDownLeft size={16}/></div>;
          case 'DIVIDEND':
              return <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn-border)]"><Coins size={16}/></div>;
          default:
              return null;
      }
  };

  const getAmountStyle = (type: Transaction['type']) => {
      switch(type) {
          case 'INCOME':
              return 'text-[var(--loss)]';
          case 'DIVIDEND':
              return 'text-[var(--warn)]';
          case 'EXPENSE':
              return 'text-[var(--text-primary)]';
          default:
              return 'text-[var(--text-primary)]';
      }
  };

  const formatAmount = (t: Transaction) => {
      const prefix = t.type === 'EXPENSE' ? '-' : '+';
      return `${prefix}$${t.amount.toLocaleString()}`;
  };


  return (
    <div className="max-h-[calc(100vh-260px)] min-h-[360px] flex flex-col">
      <h3 className="sticky top-0 z-20 bg-[var(--bg-elevated)] py-3 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-2 border-b border-[var(--border-subtle)] px-3">
          交易歷史
          <span className="bg-[var(--bg-surface)] text-[var(--text-secondary)] px-2 py-0.5 rounded-full text-[10px] border border-[var(--border-subtle)]">{transactions.length}</span>
      </h3>

      {/* Sticky Header Row */}
      <div className="hidden sm:flex sticky top-[45px] z-10 items-center bg-[var(--bg-elevated)]/95 backdrop-blur-sm px-3 py-2 border-b border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] uppercase tracking-wider font-medium">
          <div className="flex-1 pl-10">項目</div>
          <div className="w-24 flex-shrink-0 text-right pr-2">金額</div>
          <div className="w-20 flex-shrink-0 text-center">操作</div>
      </div>

      <div className="overflow-y-auto flex-1 space-y-2 px-1 pt-1">
          {pagedTransactions.map(t => (
          <div key={t.id} className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 rounded-xl flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-1.5 group hover:border-[var(--border-strong)] transition-all">
              <div className="flex items-center gap-2.5 min-w-0 flex-1 basis-[calc(100%-6.5rem)] sm:basis-auto">
                  {getIcon(t.type)}
                  <div className="min-w-0 flex-1">
                      <div className="font-bold text-[var(--text-primary)] text-sm flex items-center gap-1.5 min-w-0">
                          <span className="truncate">{t.item}</span>
                          {t.invoiceId && <CheckCircle2 size={10} className="text-[var(--gain)] shrink-0"/>}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate tabular-nums mt-0.5">
                          {t.date.slice(5)} · {t.category}
                      </div>
                  </div>
              </div>

              <div className="shrink-0 sm:w-24 text-right sm:pr-2">
                  <span className={`text-sm font-bold whitespace-nowrap tabular-nums ${getAmountStyle(t.type)}`}>
                    {formatAmount(t)}
                  </span>
              </div>

              <div className="w-full sm:w-20 shrink-0 flex items-center justify-end sm:justify-center gap-2 pt-1 sm:pt-0 border-t border-[var(--border-subtle)] sm:border-t-0">
                <button onClick={() => onEdit(t)} className="p-1.5 sm:p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--gain-soft)] hover:text-[var(--gain)] transition-all" title="編輯" aria-label={`編輯 ${t.item}`}>
                    <Pencil size={15}/>
                </button>
                <button onClick={() => onDelete(t.id)} className="p-1.5 sm:p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--gain-soft)] hover:text-[var(--gain)] transition-all" title="刪除" aria-label={`刪除 ${t.item}`}>
                    <Trash2 size={15}/>
                </button>
              </div>
          </div>
          ))}
          {transactions.length === 0 && (
              <div className="text-center py-16 border-2 border-dashed border-[var(--border-subtle)] rounded-xl">
                  <Search size={32} className="mx-auto text-[var(--text-muted)] mb-2"/>
                  <p className="text-[var(--text-secondary)] text-sm">找不到符合條件的交易紀錄</p>
                  <p className="text-xs text-[var(--text-muted)] mt-1">請嘗試調整搜尋關鍵字或時間區間</p>
              </div>
          )}
        </div>
      {transactions.length > PAGE_SIZE && (
        <div className="flex items-center justify-between px-3 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] shrink-0">
          <span>共 {transactions.length} 筆，第 {page} / {totalPages} 頁</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
              aria-label="上一頁"
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft size={14}/>
            </button>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              aria-label="下一頁"
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight size={14}/>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};