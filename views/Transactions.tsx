import React, { useState, useMemo, useRef, useSyncExternalStore } from 'react';
import { Transaction } from '../types';
import {
  Plus, UploadCloud, FileCheck2, Loader2, AlertTriangle, Pencil, Receipt, SlidersHorizontal, ChevronLeft, ChevronRight
} from 'lucide-react';
import { Button, Modal, Input, Select } from '../components/ui';
import { EXPENSE_CATEGORIES } from '../constants';
import { getInvosToken } from '../services/storage';
import {
  fetchInvosInvoices,
  formatRocPeriodLabel,
  guessInvoiceCategory,
  isInvosLocalProxyAvailable,
  normalizeInvoiceId,
  subscribeInvosProxyAvailability,
  type InvosSyncScope,
} from '../services/invosMcp';

// Import New Refactored Components
import { TransactionStats } from '../components/transactions/TransactionStats';
import { TransactionFilters, TimeRangeTabs, TimeRange } from '../components/transactions/TransactionFilters';
import { TransactionList } from '../components/transactions/TransactionList';
import { AddTransactionModal } from '../components/transactions/TransactionModals';
import { applyMealSubsidy, effectiveAmount } from '../services/mealSubsidy';

interface TransactionsProps {
  transactions: Transaction[];
  onAdd: (t: Transaction) => void;
  onAddBatch?: (ts: Transaction[]) => void;
  onUpdate: (t: Transaction) => void;
  onDelete: (id: string) => void;
  initialFilter?: string;
}

interface ParsedInvoice {
    invoiceId: string;
    date: string;
    storeName: string;
    amount: number;
    items: string[];
}

interface ImportStats {
    total: number;
    new: number;
    skipped: number;
}

export const Transactions: React.FC<TransactionsProps> = ({ transactions, onAdd, onAddBatch, onUpdate, onDelete, initialFilter = '' }) => {
  const [filter, setFilter] = useState(initialFilter);
  
  React.useEffect(() => {
    if (initialFilter) {
      setFilter(initialFilter);
    }
  }, [initialFilter]);
  const [timeRange, setTimeRange] = useState<TimeRange>('MONTH');
  const [monthOffset, setMonthOffset] = useState(0);

  // Custom Date Range State
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // UI State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [showFilters, setShowFilters] = useState(Boolean(initialFilter));
  
  // Invoice Import State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [newInvoices, setNewInvoices] = useState<Transaction[]>([]);
  const [importStats, setImportStats] = useState<ImportStats>({ total: 0, new: 0, skipped: 0 });
  const [importSourceLabel, setImportSourceLabel] = useState<string>('電子發票 CSV');
  const [isParsing, setIsParsing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Invos MCP Sync State
  const [isInvosSyncOpen, setIsInvosSyncOpen] = useState(false);
  const [invosScope, setInvosScope] = useState<InvosSyncScope>('CURRENT');
  const [isInvosSyncing, setIsInvosSyncing] = useState(false);
  const [invosProgress, setInvosProgress] = useState('');
  const [invosError, setInvosError] = useState<string | null>(null);
  const invosLocalAvailable = useSyncExternalStore(
    subscribeInvosProxyAvailability,
    isInvosLocalProxyAvailable
  );
  
  // --- New V5.5: Inline Editing State ---
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<Transaction>>({});

  // --- V6.5.0 Refactored Data Processing ---
  const { filteredTransactions, dateRangeLabel } = useMemo(() => {
    const now = new Date();
    let startDate = new Date();
    let endDate = new Date(now);

    const formatDate = (d: Date) => `${d.getFullYear()}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getDate().toString().padStart(2, '0')}`;

    switch (timeRange) {
        case 'MONTH':
            startDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
            endDate = new Date(now.getFullYear(), now.getMonth() + monthOffset + 1, 0);
            break;
        case 'QUARTER':
            const quarter = Math.floor(now.getMonth() / 3);
            startDate = new Date(now.getFullYear(), quarter * 3, 1);
            endDate = new Date(now.getFullYear(), quarter * 3 + 3, 0);
            break;
        case 'HALF_YEAR':
            const half = Math.floor(now.getMonth() / 6); // 0 for H1, 1 for H2
            startDate = new Date(now.getFullYear(), half * 6, 1);
            endDate = new Date(now.getFullYear(), half * 6 + 6, 0);
            break;
        case 'YEAR':
            startDate = new Date(now.getFullYear(), 0, 1);
            endDate = new Date(now.getFullYear(), 11, 31);
            break;
        case 'CUSTOM':
            startDate = customStart ? new Date(customStart) : new Date(0);
            endDate = customEnd ? new Date(customEnd) : new Date();
            break;
        case 'ALL':
            startDate = new Date(0); // 1970/01/01
            endDate = new Date(); // Today
            break;
    }

    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);
    
    const activeMonthDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const label = timeRange === 'ALL'
        ? '所有紀錄'
        : timeRange === 'MONTH'
        ? `${activeMonthDate.getFullYear()}年${activeMonthDate.getMonth() + 1}月`
        : `${formatDate(startDate)} ~ ${formatDate(endDate)}`;

    const processedTransactions = transactions.filter(t => {
        if (!t.date) return false;
        
        const tDate = new Date(t.date);
        if (tDate < startDate || tDate > endDate) return false;

        if (filter) {
            const lowerFilter = filter.toLowerCase();
            return t.item.toLowerCase().includes(lowerFilter) || t.category.toLowerCase().includes(lowerFilter);
        }
        return true;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    
    return { filteredTransactions: processedTransactions, dateRangeLabel: label };
  }, [transactions, timeRange, monthOffset, customStart, customEnd, filter]);
  
  // Layer 2: Calculate aggregate stats based on filtered data.
  const rangeStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    filteredTransactions.forEach(t => {
      if (t.type === 'EXPENSE') expense += effectiveAmount(t);
      else income += t.amount; // INCOME 與 DIVIDEND 都算收入
    });
    return { income, expense, balance: income - expense };
  }, [filteredTransactions]);
  

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsParsing(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
        const text = e.target?.result as string;
        await parseInvoiceCSV(text);
        setIsParsing(false);
    };
    reader.readAsText(file, 'utf-8');
    event.target.value = ''; // Reset file input
  };
  
  const parseInvoiceCSV = async (csvText: string) => {
    const lines = csvText.split('\n').filter(line => line.trim() !== '');
    const invoiceMap = new Map<string, ParsedInvoice>();

    lines.forEach(line => {
        const parts = line.split('|');
        if (parts[0] === 'M') {
            const dateStr = parts[3];
            invoiceMap.set(parts[6], {
                invoiceId: parts[6],
                date: `${dateStr.substring(0,4)}-${dateStr.substring(4,6)}-${dateStr.substring(6,8)}`,
                storeName: parts[5],
                amount: parseInt(parts[7], 10),
                items: [],
            });
        } else if (parts[0] === 'D') {
            const invoice = invoiceMap.get(parts[1]);
            if (invoice) {
                invoice.items.push(parts[3]);
            }
        }
    });

    const parsedInvoices = Array.from(invoiceMap.values());
    openInvoicePreview(parsedInvoices, '電子發票 CSV');
  };

  const openInvoicePreview = (parsedInvoices: ParsedInvoice[], sourceLabel: string) => {
    const existingInvoiceIds = new Set(
      transactions.map(t => normalizeInvoiceId(t.invoiceId)).filter(Boolean)
    );

    const newTransactions = parsedInvoices
      .filter(p => {
        const normId = normalizeInvoiceId(p.invoiceId);
        return normId && !existingInvoiceIds.has(normId);
      })
      .map((p): Transaction => ({
        id: crypto.randomUUID(),
        date: p.date,
        amount: p.amount,
        category: guessInvoiceCategory(p.storeName, p.items),
        item: `[發票] ${p.storeName}`,
        note: p.items.join(', '),
        type: 'EXPENSE',
        invoiceId: normalizeInvoiceId(p.invoiceId),
        source: 'INVOICE_CSV',
      })).map(t => applyMealSubsidy(t));

    setImportSourceLabel(sourceLabel);
    setNewInvoices(newTransactions);
    setImportStats({
      total: parsedInvoices.length,
      new: newTransactions.length,
      skipped: parsedInvoices.length - newTransactions.length,
    });
    setIsImportModalOpen(true);
  };

  const handleOpenInvosSync = () => {
    setInvosError(null);
    setInvosProgress('');
    setIsInvosSyncOpen(true);
  };

  const handleStartInvosSync = async () => {
    const token = getInvosToken().trim();
    if (!token) {
      setInvosError('尚未設定發票存摺金鑰，請先到「系統設定 → API 金鑰設定」輸入 inv_ 開頭的唯讀金鑰。');
      return;
    }
    setInvosError(null);
    setIsInvosSyncing(true);
    try {
      const result = await fetchInvosInvoices(token, invosScope, setInvosProgress);
      if (result.rawCount > 0 && result.invoices.length === 0) {
        setInvosError(`已取得 ${result.rawCount} 筆原始資料但欄位格式未對應（偵測到的欄位名稱：${result.sampleKeys.join(', ') || '無'}）。`);
        return;
      }
      const periodText = result.periods.map(formatRocPeriodLabel).join('、');
      setIsInvosSyncOpen(false);
      openInvoicePreview(result.invoices, `發票存摺（${periodText}）`);
    } catch (e: any) {
      setInvosError(e?.message || '發票存摺同步失敗，請稍後再試。');
    } finally {
      setIsInvosSyncing(false);
      setInvosProgress('');
    }
  };
  
  const handleConfirmImport = () => {
      if (onAddBatch) {
          onAddBatch(newInvoices);
      } else {
          newInvoices.forEach(t => onAdd(t));
      }
      setIsImportModalOpen(false);
      setNewInvoices([]);
  };

  const handleModalSubmit = (t: Transaction) => {
      if (editingTransaction) {
          onUpdate(t);
      } else {
          onAdd(t);
      }
      setIsAddModalOpen(false);
      setEditingTransaction(null);
  };
  
  const handleModalClose = () => {
      setIsAddModalOpen(false);
      setEditingTransaction(null);
  };
  
  const handleStartEdit = (t: Transaction) => {
      setEditingTransaction(t);
  };

  // --- V5.5: Edit Handlers ---
  const handleStartInvoiceEdit = (transaction: Transaction) => {
      setEditingInvoiceId(transaction.id);
      setEditFormData({ ...transaction });
  };

  const handleCancelInvoiceEdit = () => {
      setEditingInvoiceId(null);
      setEditFormData({});
  };

  const handleSaveInvoiceEdit = () => {
      if (!editingInvoiceId) return;
      const updatedInvoices = newInvoices.map(inv => 
          inv.id === editingInvoiceId ? { ...inv, ...editFormData, amount: Number(editFormData.amount) } as Transaction : inv
      );
      setNewInvoices(updatedInvoices);
      handleCancelInvoiceEdit();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex justify-between items-center gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            收支記帳
          </h2>
          <div className="flex items-center gap-1 mt-1">
            <button
              type="button"
              aria-label="上一個月"
              onClick={() => {
                setTimeRange('MONTH');
                setMonthOffset(o => o - 1);
              }}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm font-semibold text-[var(--text-primary)] tabular-nums min-w-[96px] text-center">
              {dateRangeLabel}
            </span>
            <button
              type="button"
              aria-label="下一個月"
              onClick={() => {
                setTimeRange('MONTH');
                setMonthOffset(o => o + 1);
              }}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              <ChevronRight size={16} />
            </button>
            {timeRange === 'MONTH' && monthOffset !== 0 && (
              <button
                type="button"
                onClick={() => setMonthOffset(0)}
                className="ml-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent-text)]"
              >
                本月
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {invosLocalAvailable && (
            <Button
              variant="secondary"
              onClick={handleOpenInvosSync}
              disabled={isInvosSyncing}
              aria-label="發票存摺同步"
              title="從發票存摺 MCP 直接同步雲端發票（本機／NAS 代理）"
              className="min-w-[44px] min-h-[44px] px-3"
            >
              {isInvosSyncing ? <Loader2 size={15} className="animate-spin" /> : <Receipt size={15} />}
              <span className="hidden md:inline">發票同步</span>
            </Button>
          )}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".csv"
            className="hidden"
          />
          <Button
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={isParsing}
            aria-label="匯入發票 CSV"
            className="min-w-[44px] min-h-[44px] px-3"
          >
            {isParsing ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}
            <span className="hidden md:inline">{isParsing ? '解析中...' : '匯入 CSV'}</span>
          </Button>
          <Button
            variant={showFilters || filter || timeRange !== 'MONTH' ? 'primary' : 'secondary'}
            onClick={() => setShowFilters(prev => !prev)}
            aria-label="搜尋與篩選"
            className="min-w-[44px] min-h-[44px] px-3"
          >
            <SlidersHorizontal size={15} />
            <span className="hidden sm:inline">篩選</span>
          </Button>
        </div>
      </div>

      {showFilters && (
        <div className="space-y-3 pb-2 animate-fade-in">
          <TimeRangeTabs
            timeRange={timeRange} setTimeRange={setTimeRange}
            customStart={customStart} setCustomStart={setCustomStart}
            customEnd={customEnd} setCustomEnd={setCustomEnd}
          />
          <TransactionFilters
            filter={filter} setFilter={setFilter}
            dateRangeLabel={dateRangeLabel}
          />
        </div>
      )}

      <TransactionStats
        income={rangeStats.income}
        expense={rangeStats.expense}
        balance={rangeStats.balance}
        transactions={filteredTransactions}
      />

      <TransactionList
        transactions={filteredTransactions} 
        onDelete={onDelete} 
        onEdit={handleStartEdit}
      />

      {/* 底部置中膠囊按鈕「＋ 記一筆」 */}
      <button
        type="button"
        onClick={() => setIsAddModalOpen(true)}
        aria-label="記一筆"
        className="fixed bottom-20 md:bottom-8 left-1/2 -translate-x-1/2 z-30 h-12 px-6 rounded-full bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] font-semibold text-sm shadow-xl flex items-center gap-2 active:scale-95 transition-all"
      >
        <Plus size={17} />
        <span>記一筆</span>
      </button>

      <AddTransactionModal 
        isOpen={isAddModalOpen || !!editingTransaction} 
        onClose={handleModalClose} 
        onSubmit={handleModalSubmit}
        editingData={editingTransaction}
      />
      
      <Modal theme="warm" isOpen={isInvosSyncOpen} onClose={() => { if (!isInvosSyncing) setIsInvosSyncOpen(false); }} title="發票存摺雲端同步">
          <div className="space-y-4">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  透過本機或綠聯 NAS 代理直接讀取你的「發票存摺」雲端發票明細，同步後會先進入預覽清單並自動依發票號碼去重，確認後才入帳。
              </p>

              <div className="space-y-2">
                  <label className="text-xs font-bold text-[var(--text-secondary)] block">同步期別範圍</label>
                  <div className="grid grid-cols-3 gap-2">
                      {([
                        ['CURRENT', '本期（最新）'],
                        ['PREVIOUS', '上一期'],
                        ['RECENT_TWO', '近兩期'],
                      ] as const).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          disabled={isInvosSyncing}
                          onClick={() => setInvosScope(value)}
                          className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                            invosScope === value
                              ? 'bg-[var(--gain-soft)] text-[var(--gain)] border-[var(--gain-border)]'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                  </div>
              </div>

              {invosProgress && (
                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] bg-[var(--bg-elevated)] p-3 rounded-lg border border-[var(--border-subtle)]">
                      <Loader2 size={14} className="animate-spin text-[var(--gain)] shrink-0" />
                      <span>{invosProgress}</span>
                  </div>
              )}

              {invosError && (
                  <div className="flex items-start gap-2 text-xs text-[var(--gain)] bg-[var(--gain-soft)] p-3 rounded-lg border border-[var(--gain-border)]">
                      <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                      <span className="break-all">{invosError}</span>
                  </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <Button theme="warm" variant="secondary" onClick={() => setIsInvosSyncOpen(false)} disabled={isInvosSyncing} className="flex-1">取消</Button>
                  <Button theme="warm" onClick={handleStartInvosSync} loading={isInvosSyncing} className="flex-1">
                      {isInvosSyncing ? '同步中...' : '開始同步'}
                  </Button>
              </div>
          </div>
      </Modal>

      <Modal theme="warm" isOpen={isImportModalOpen} onClose={() => setIsImportModalOpen(false)} title="電子發票匯入預覽">
          <div className="space-y-4">
              <p className="text-xs text-[var(--text-secondary)]">來源：{importSourceLabel}</p>
              <div className="bg-[var(--bg-elevated)] p-4 rounded-xl border border-[var(--border-subtle)] grid grid-cols-3 divide-x divide-[var(--border-subtle)] text-center">
                  <div>
                      <p className="text-xs text-[var(--text-secondary)]">來源總筆數</p>
                      <p className="text-xl font-bold tabular-nums text-[var(--text-primary)]">{importStats.total}</p>
                  </div>
                  <div>
                      <p className="text-xs text-[var(--text-secondary)]">本次新增</p>
                      <p className="text-xl font-bold tabular-nums text-[var(--loss)]">{importStats.new}</p>
                  </div>
                  <div>
                      <p className="text-xs text-[var(--text-secondary)]">重複跳過</p>
                      <p className="text-xl font-bold tabular-nums text-[var(--text-secondary)]">{importStats.skipped}</p>
                  </div>
              </div>

              <h4 className="text-sm font-bold text-[var(--text-primary)] pt-2">預計匯入 {importStats.new} 筆新交易：</h4>

              <div className="max-h-60 overflow-y-auto space-y-2 pr-2">
                  {newInvoices.map(t => (
                      editingInvoiceId === t.id ? (
                        <div key={t.id} className="bg-[var(--bg-elevated)] p-3 rounded-lg space-y-3 border border-[var(--gain-border)] shadow-lg">
                            <div>
                                <label className="text-xs text-[var(--text-secondary)]">項目</label>
                                <Input theme="warm" value={editFormData.item} onChange={e => setEditFormData({...editFormData, item: e.target.value})} className="h-8 text-sm"/>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="text-xs text-[var(--text-secondary)]">類別</label>
                                    <Select theme="warm" value={editFormData.category} onChange={e => setEditFormData({...editFormData, category: e.target.value})} className="h-8 text-sm">
                                        {(editFormData.category && !EXPENSE_CATEGORIES.includes(editFormData.category)
                                          ? [...EXPENSE_CATEGORIES, editFormData.category]
                                          : EXPENSE_CATEGORIES
                                        ).map(c => <option key={c} value={c}>{c}</option>)}
                                    </Select>
                                </div>
                                <div>
                                    <label className="text-xs text-[var(--text-secondary)]">金額</label>
                                    <Input theme="warm" type="number" value={editFormData.amount} onChange={e => setEditFormData({...editFormData, amount: Number(e.target.value)})} className="h-8 text-sm"/>
                                </div>
                            </div>
                            <div className="flex gap-2 justify-end">
                                <Button theme="warm" onClick={handleCancelInvoiceEdit} variant="secondary" className="px-2 py-1 text-xs">取消</Button>
                                <Button theme="warm" onClick={handleSaveInvoiceEdit} className="px-2 py-1 text-xs">儲存</Button>
                            </div>
                        </div>
                      ) : (
                        <div key={t.id} className="bg-[var(--bg-elevated)] p-2 rounded-lg flex justify-between items-center gap-2 text-sm group hover:bg-[var(--bg-elevated)]">
                            <div className="min-w-0 flex-1">
                                <p className="font-bold text-[var(--text-primary)] truncate">{t.item}</p>
                                <p className="text-xs text-[var(--text-secondary)]">{t.date} • {t.category}</p>
                                {t.note && <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">{t.note}</p>}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <p className="tabular-nums text-[var(--text-primary)] font-medium">${t.amount.toLocaleString()}</p>
                                <button onClick={() => handleStartInvoiceEdit(t)} aria-label={`編輯 ${t.item}`} className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] opacity-70 group-hover:opacity-100 transition-opacity">
                                    <Pencil size={12}/>
                                </button>
                            </div>
                        </div>
                      )
                  ))}
                  {newInvoices.length === 0 && (
                    <div className="text-center py-10 text-[var(--text-secondary)] text-sm">
                        沒有可匯入的新發票紀錄。
                    </div>
                  )}
              </div>

              <div className="flex gap-2 pt-4 border-t border-[var(--border-subtle)]">
                  <Button theme="warm" variant="secondary" onClick={() => setIsImportModalOpen(false)} className="flex-1">取消</Button>
                  <Button theme="warm" onClick={handleConfirmImport} disabled={newInvoices.length === 0} className="flex-1">
                      <FileCheck2 size={16} className="mr-2"/> 確認匯入
                  </Button>
              </div>
          </div>
      </Modal>
    </div>
  );
};