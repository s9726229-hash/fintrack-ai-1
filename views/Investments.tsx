import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Asset, AssetType, StockTransaction, Transaction, DividendEvent } from '../types';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Plus,
  List,
  UploadCloud,
  ClipboardList,
  RefreshCw,
  Landmark,
  Edit2,
  Trash2,
  Coins,
  CheckSquare,
} from 'lucide-react';
import { Button, Card, Tabs } from '../components/ui';
import { InvestmentInputModal } from '../components/investments/InvestmentInputModal';
import { DividendReceiptModal, type DividendReceipt } from '../components/investments/DividendReceiptModal';
import {
  calculateStockPerformance,
  parseStockTransactionCSV,
  parseStockInventoryCSV,
  lookupStockName,
  getSharesHeldAtDate,
} from '../services/stock';
import { formatMoneyCompact } from '../services/format';
import { resolveAssetValuation } from '../services/finance';
import { TransactionAnalysisView } from '../components/investments/TransactionAnalysisView';
import { TransactionFilters, TimeRangeTabs, TimeRange } from '../components/transactions/TransactionFilters';

interface InvestmentsProps {
  assets: Asset[];
  stockTransactions: StockTransaction[];
  transactions: Transaction[];
  dividendEvents: Record<string, DividendEvent[]>;
  onAdd: (asset: Asset) => void;
  onUpdate: (asset: Asset) => void;
  onDelete: (id: string) => void;
  enrichStatus: {
    price: { isUpdating: boolean; progress: { current: number; total: number } };
    dividend: { isUpdating: boolean; progress: { current: number; total: number } };
  };
  onUpdatePrices: (idsToEnrich?: string[] | null) => void;
  onUpdateDividends: (idsToEnrich?: string[] | null) => void;
  onImportTransactions: (transactions: StockTransaction[]) => void;
  onImportInventory: (assets: Partial<Asset>[]) => void;
  onToggleRecurringTransaction?: (id: string) => void;
  onBulkMarkRecurringTransactions?: (ids: string[]) => void;
  onAddDividendTransactions?: (transactions: Transaction[]) => void;
  onMarkDividendEventsRecorded?: (updates: { symbol: string; exDate: string }[]) => void;
}

type ActiveTab = 'INVENTORY' | 'HISTORY' | 'DIVIDEND';
type InventorySortBy = 'MARKET_VALUE' | 'NET_PROFIT' | 'ROI';
type DividendLogFilter = 'ALL' | 'RECORDED' | 'PENDING';

const STALE_THRESHOLD = 14 * 24 * 60 * 60 * 1000;

export const Investments: React.FC<InvestmentsProps> = ({
  assets,
  stockTransactions,
  transactions,
  dividendEvents,
  onAdd,
  onUpdate,
  onDelete,
  enrichStatus,
  onUpdatePrices,
  onUpdateDividends,
  onImportTransactions,
  onImportInventory,
  onToggleRecurringTransaction,
  onBulkMarkRecurringTransactions,
  onAddDividendTransactions,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('INVENTORY');
  const [sortBy, setSortBy] = useState<InventorySortBy>('MARKET_VALUE');
  const [dividendLogFilter, setDividendLogFilter] = useState<DividendLogFilter | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const inventoryFileInputRef = useRef<HTMLInputElement>(null);

  const [filter, setFilter] = useState('');
  const [timeRange, setTimeRange] = useState<TimeRange>('ALL');
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');

  const inventory = useMemo(() => assets.filter(a => a.type === AssetType.STOCK), [assets]);

  const staleCount = useMemo(() => {
    return inventory.filter(
      stock => !stock.lastUpdated || Date.now() - stock.lastUpdated > STALE_THRESHOLD
    ).length;
  }, [inventory]);

  const { stats, dividendStats, enrichedInventory } = useMemo(() => {
    let totalMarketValue = 0;
    let totalCost = 0;
    let totalPL = 0;
    let estimatedAnnualDividend = 0;

    const rows = inventory.map(stock => {
      const perf = calculateStockPerformance(stock, transactions);
      totalMarketValue += perf.marketValue;
      totalCost += perf.totalCost;
      totalPL += perf.netProfit;
      if (stock.shares && stock.dividendPerShare) {
        estimatedAnnualDividend += stock.shares * stock.dividendPerShare;
      }
      return { stock, perf };
    });

    const currentYear = new Date().getFullYear();
    const realizedDividends = transactions
      .filter(t => t.type === 'DIVIDEND' && new Date(t.date).getFullYear() === currentYear)
      .reduce((sum, t) => sum + t.amount, 0);

    const estimatedYield =
      totalMarketValue > 0 && estimatedAnnualDividend > 0
        ? (estimatedAnnualDividend / totalMarketValue) * 100
        : null;

    return {
      stats: {
        totalMarketValue,
        totalCost,
        totalPL,
        totalPLPercent: totalCost > 0 ? (totalPL / totalCost) * 100 : 0,
      },
      dividendStats: { realizedDividends, estimatedAnnualDividend, estimatedYield },
      enrichedInventory: rows,
    };
  }, [inventory, transactions]);

  const sortedInventory = useMemo(() => {
    const copy = [...enrichedInventory];
    if (sortBy === 'NET_PROFIT') {
      return copy.sort((a, b) => b.perf.netProfit - a.perf.netProfit);
    }
    if (sortBy === 'ROI') {
      return copy.sort((a, b) => b.perf.roi - a.perf.roi);
    }
    return copy.sort((a, b) => b.perf.marketValue - a.perf.marketValue);
  }, [enrichedInventory, sortBy]);

  const baseStockNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    stockTransactions.forEach(tx => {
      if (tx.symbol && tx.name) map[tx.symbol] = tx.name;
    });
    inventory.forEach(asset => {
      if (asset.symbol) map[asset.symbol] = asset.name || asset.symbol;
    });
    return map;
  }, [inventory, stockTransactions]);

  const [fallbackNameMap, setFallbackNameMap] = useState<Record<string, string>>({});
  useEffect(() => {
    const missingSymbols = Array.from(new Set(stockTransactions.map(t => t.symbol))).filter(
      sym => sym && !baseStockNameMap[sym] && !fallbackNameMap[sym]
    );
    if (missingSymbols.length === 0) return;
    let cancelled = false;
    (async () => {
      const updates: Record<string, string> = {};
      for (const sym of missingSymbols) {
        const name = await lookupStockName(sym);
        if (name) updates[sym] = name;
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setFallbackNameMap(prev => ({ ...prev, ...updates }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [stockTransactions, baseStockNameMap, fallbackNameMap]);

  const stockNameMap = useMemo(
    () => ({ ...fallbackNameMap, ...baseStockNameMap }),
    [fallbackNameMap, baseStockNameMap]
  );

  // 本年度所有股息事件
  const allDividendEvents = useMemo(() => {
    const events: {
      key: string;
      symbol: string;
      name: string;
      exDate: string;
      paymentDate?: string;
      dividendPerShare: number;
      shares: number;
      amount: number;
      recorded: boolean;
    }[] = [];
    Object.entries(dividendEvents).forEach(([symbol, symbolEvents]) => {
      symbolEvents.forEach(ev => {
        const shares = getSharesHeldAtDate(symbol, ev.exDate, stockTransactions);
        if (shares <= 0) return;
        const receipt = transactions.find(t => t.id === `dividend:${symbol}:${ev.exDate}`);
        events.push({
          key: `${symbol}-${ev.exDate}`,
          symbol,
          name: stockNameMap[symbol] || symbol,
          exDate: ev.exDate,
          paymentDate: receipt?.date || ev.paymentDate,
          dividendPerShare: ev.dividendPerShare,
          shares,
          amount: receipt?.amount ?? Math.round(shares * ev.dividendPerShare),
          recorded: !!receipt || !!ev.recorded,
        });
      });
    });
    return events.sort((a, b) => a.exDate.localeCompare(b.exDate));
  }, [dividendEvents, stockTransactions, stockNameMap, transactions]);

  const pendingDividendEvents = useMemo(
    () => allDividendEvents.filter(e => !e.recorded),
    [allDividendEvents]
  );

  // 上方已有「待入帳股息」確認區塊時，下方月份清單預設只顯示「已入帳」以避免重複列出
  const effectiveDividendFilter: DividendLogFilter =
    dividendLogFilter ?? (pendingDividendEvents.length > 0 ? 'RECORDED' : 'ALL');

  const dividendEventsByMonth = useMemo(() => {
    const filtered = allDividendEvents.filter(e => {
      if (effectiveDividendFilter === 'RECORDED') return e.recorded;
      if (effectiveDividendFilter === 'PENDING') return !e.recorded;
      return true;
    });
    const groups = new Map<string, typeof allDividendEvents>();
    filtered.forEach(e => {
      const month = e.exDate.slice(0, 7);
      if (!groups.has(month)) groups.set(month, []);
      groups.get(month)!.push(e);
    });
    return Array.from(groups.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, events]) => ({
        month,
        events,
        total: events.reduce((s, e) => s + e.amount, 0),
      }));
  }, [allDividendEvents, effectiveDividendFilter]);

  const [uncheckedEventKeys, setUncheckedEventKeys] = useState<Set<string>>(new Set());
  const toggleEventKey = (key: string) => {
    setUncheckedEventKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const [receiptEvents, setReceiptEvents] = useState<DividendReceipt[] | null>(null);
  const handleGenerateDividendTransactions = () => {
    const selected = pendingDividendEvents.filter(e => !uncheckedEventKeys.has(e.key));
    if (selected.length === 0) return;
    setReceiptEvents(selected);
  };

  const { filteredStockTransactions, dateRangeLabel } = useMemo(() => {
    const now = new Date();
    let startDate = new Date();
    let endDate = new Date(now);
    const formatDate = (d: Date) =>
      `${d.getFullYear()}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getDate().toString().padStart(2, '0')}`;
    switch (timeRange) {
      case 'MONTH':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        break;
      case 'QUARTER': {
        const q = Math.floor(now.getMonth() / 3);
        startDate = new Date(now.getFullYear(), q * 3, 1);
        endDate = new Date(now.getFullYear(), q * 3 + 3, 0);
        break;
      }
      case 'HALF_YEAR':
        startDate = new Date(now);
        startDate.setMonth(now.getMonth() - 6);
        endDate = new Date(now);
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
        startDate = new Date(0);
        endDate = new Date();
        break;
    }
    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);
    const label = timeRange === 'ALL' ? '所有紀錄' : `${formatDate(startDate)} ~ ${formatDate(endDate)}`;
    const processed = stockTransactions.filter(t => {
      const tDate = new Date(t.date);
      if (tDate < startDate || tDate > endDate) return false;
      if (filter) {
        const lower = filter.toLowerCase();
        const name = stockNameMap[t.symbol]?.toLowerCase() || '';
        return t.symbol.toLowerCase().includes(lower) || name.includes(lower);
      }
      return true;
    });
    return { filteredStockTransactions: processed, dateRangeLabel: label };
  }, [stockTransactions, timeRange, customStart, customEnd, filter, stockNameMap]);

  const isEnriching = enrichStatus.price.isUpdating || enrichStatus.dividend.isUpdating;

  const handleOpenModal = (asset: Asset | null = null) => {
    setEditingAsset(asset);
    setIsModalOpen(true);
  };
  const handleSaveAsset = (asset: Asset) => {
    if (editingAsset) onUpdate(asset);
    else onAdd(asset);
    setIsModalOpen(false);
    setEditingAsset(null);
  };

  const handleTransactionFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = async ev => {
      const t = ev.target?.result as string;
      const { transactions: p, error } = parseStockTransactionCSV(t);
      if (error) {
        alert(`CSV 解析失敗：\n${error}`);
        return;
      }
      if (p.length > 0) onImportTransactions(p);
      else alert('CSV 中找不到有效交易。');
    };
    r.readAsText(f, 'big5');
    e.target.value = '';
  };

  const handleInventoryFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = async ev => {
      const t = ev.target?.result as string;
      const { assets: p, error } = parseStockInventoryCSV(t);
      if (error) {
        alert(`庫存 CSV 解析失敗：\n${error}`);
        return;
      }
      if (p.length > 0) onImportInventory(p);
      else alert('CSV 中找不到有效庫存。');
    };
    r.readAsText(f, 'big5');
    e.target.value = '';
  };

  const selectedPendingEvents = pendingDividendEvents.filter(e => !uncheckedEventKeys.has(e.key));

  return (
    <div className="space-y-5 animate-fade-in">
      {receiptEvents && (
        <DividendReceiptModal
          events={receiptEvents}
          onClose={() => setReceiptEvents(null)}
          onConfirm={receipts => {
            if (!onAddDividendTransactions) throw new Error('Dividend writer unavailable');
            onAddDividendTransactions(receipts);
            setUncheckedEventKeys(new Set());
          }}
        />
      )}

      {/* Hidden CSV file inputs */}
      <input
        type="file"
        ref={inventoryFileInputRef}
        onChange={handleInventoryFileChange}
        accept=".csv"
        className="hidden"
      />
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleTransactionFileChange}
        accept=".csv"
        className="hidden"
      />

      {/* Header with contextual action buttons per tab */}
      <div className="flex justify-between items-center gap-3">
        <div className="min-w-0">
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)] truncate">
            股票投資
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
            追蹤庫存市值、未實現損益、買賣明細與股息紀錄
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTab === 'INVENTORY' && (
            <>
              <Button
                variant="secondary"
                className="px-2.5 md:px-3.5"
                onClick={() => inventoryFileInputRef.current?.click()}
              >
                <ClipboardList size={15} />
                <span className="hidden md:inline">匯入庫存</span>
              </Button>
              <Button className="px-3 md:px-4" onClick={() => handleOpenModal()}>
                <Plus size={16} />
                <span className="hidden sm:inline">新增持股</span>
              </Button>
            </>
          )}
          {activeTab === 'HISTORY' && (
            <Button className="px-3 md:px-4" onClick={() => fileInputRef.current?.click()}>
              <UploadCloud size={15} />
              <span>匯入交易 CSV</span>
            </Button>
          )}
          {activeTab === 'DIVIDEND' && (
            <Button
              onClick={() => onUpdateDividends(null)}
              disabled={isEnriching}
              loading={enrichStatus.dividend.isUpdating}
              className="px-3 md:px-4"
            >
              {!enrichStatus.dividend.isUpdating && <Landmark size={15} />}
              <span>
                {enrichStatus.dividend.isUpdating
                  ? `更新中 (${enrichStatus.dividend.progress.current}/${enrichStatus.dividend.progress.total})`
                  : '更新股息資料'}
              </span>
            </Button>
          )}
        </div>
      </div>

      <Tabs
        options={[
          { value: 'INVENTORY', label: '庫存總覽' },
          { value: 'HISTORY', label: '交易紀錄' },
          { value: 'DIVIDEND', label: '股息分析' },
        ]}
        active={activeTab}
        onChange={setActiveTab}
        rightSlot={
          activeTab === 'INVENTORY' ? (
            <Button
              onClick={() => onUpdatePrices(null)}
              variant="secondary"
              disabled={isEnriching || inventory.length === 0}
              loading={enrichStatus.price.isUpdating}
              className="h-8 px-3 text-xs"
              title={staleCount > 0 ? `有 ${staleCount} 檔持股超過 14 天未更新現價` : undefined}
            >
              {!enrichStatus.price.isUpdating && <RefreshCw size={13} />}
              <span>
                {enrichStatus.price.isUpdating
                  ? `更新中 (${enrichStatus.price.progress.current}/${enrichStatus.price.progress.total})`
                  : '更新全部現價'}
              </span>
              {staleCount > 0 && !isEnriching && (
                <span
                  aria-label="有持股現價待更新"
                  className="w-2 h-2 rounded-full bg-[var(--warn)] shrink-0"
                />
              )}
            </Button>
          ) : undefined
        }
      />

      {/* TAB 1: INVENTORY */}
      {activeTab === 'INVENTORY' && (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-2.5 md:gap-4">
            <Card className="p-3.5 md:p-5">
              <div className="text-[var(--text-secondary)] text-[11px] md:text-xs font-medium mb-1 truncate">
                庫存總市值
              </div>
              <div className="text-base md:text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                <span className="md:hidden">{formatMoneyCompact(stats.totalMarketValue)}</span>
                <span className="hidden md:inline">
                  ${stats.totalMarketValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
              {stats.totalCost > 0 && (
                <div className="hidden md:block text-[11px] text-[var(--text-muted)] tabular-nums mt-1">
                  總成本 ${stats.totalCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
              )}
            </Card>

            <Card className="p-3.5 md:p-5">
              <div className="text-[var(--text-secondary)] text-[11px] md:text-xs font-medium mb-1 truncate">
                未實現總損益
              </div>
              <div
                className={`text-base md:text-2xl font-bold tracking-tight tabular-nums whitespace-nowrap ${
                  stats.totalPL > 0
                    ? 'text-[var(--gain)]'
                    : stats.totalPL < 0
                    ? 'text-[var(--loss)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                <span className="md:hidden">{formatMoneyCompact(stats.totalPL, { showPlus: true })}</span>
                <span className="hidden md:inline">
                  {stats.totalPL > 0 ? '+' : stats.totalPL < 0 ? '−' : ''}$
                  {Math.abs(stats.totalPL).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
            </Card>

            <Card className="p-3.5 md:p-5">
              <div className="text-[var(--text-secondary)] text-[11px] md:text-xs font-medium mb-1 truncate">
                總報酬率
              </div>
              <div
                className={`text-base md:text-2xl font-bold tracking-tight tabular-nums whitespace-nowrap ${
                  stats.totalPLPercent > 0
                    ? 'text-[var(--gain)]'
                    : stats.totalPLPercent < 0
                    ? 'text-[var(--loss)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {stats.totalPLPercent > 0 ? '+' : ''}
                {stats.totalPLPercent.toFixed(1)}%
              </div>
            </Card>
          </div>

          <Card className="p-0 overflow-hidden max-h-[70vh] flex flex-col">
            <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] flex items-center justify-center">
                  <List size={14} />
                </span>
                <span>庫存明細</span>
                <span className="text-xs font-normal text-[var(--text-muted)] tabular-nums">
                  ({inventory.length})
                </span>
              </h3>

              {inventory.length > 1 && (
                <div className="flex items-center bg-[var(--bg-elevated)] p-0.5 rounded-lg border border-[var(--border-subtle)] text-[11px]">
                  {(
                    [
                      ['MARKET_VALUE', '市值'],
                      ['NET_PROFIT', '損益'],
                      ['ROI', '報酬率'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSortBy(key)}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        sortBy === key
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto">
              <div className="hidden sm:flex sticky top-0 z-10 items-center gap-2 bg-[var(--bg-elevated)]/95 backdrop-blur-sm px-3.5 py-2 border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-medium">
                <div className="flex-1 pl-11">股票與均價</div>
                <div className="w-32 flex-shrink-0 text-right pr-2">市值 / 損益</div>
                <div className="w-24 flex-shrink-0 text-center">操作</div>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {sortedInventory.length > 0 ? (
                  sortedInventory.map(({ stock: pos, perf }) => {
                    const valuation = resolveAssetValuation(pos);
                    const plColor =
                      valuation.isEstimated
                        ? 'text-[var(--warn)]'
                        : perf.netProfit > 0
                        ? 'text-[var(--gain)]'
                        : perf.netProfit < 0
                        ? 'text-[var(--loss)]'
                        : 'text-[var(--text-secondary)]';
                    const plBadge =
                      perf.netProfit > 0
                        ? { bg: 'var(--gain-soft)', text: 'var(--gain)', border: 'var(--gain-border)', Icon: TrendingUp }
                        : perf.netProfit < 0
                        ? { bg: 'var(--loss-soft)', text: 'var(--loss)', border: 'var(--loss-border)', Icon: TrendingDown }
                        : { bg: 'var(--bg-elevated)', text: 'var(--text-muted)', border: 'var(--border-subtle)', Icon: Minus };
                    const weightPct =
                      stats.totalMarketValue > 0 ? (perf.marketValue / stats.totalMarketValue) * 100 : 0;

                    return (
                      <div
                        key={pos.id}
                        className="flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-1.5 px-3.5 py-3 hover:bg-[var(--bg-surface-hover)] transition-colors group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1 basis-[calc(100%-7.5rem)] sm:basis-auto">
                          <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                            style={{
                              backgroundColor: plBadge.bg,
                              color: plBadge.text,
                              borderColor: plBadge.border,
                            }}
                          >
                            <plBadge.Icon size={16} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-[var(--text-primary)] text-sm truncate">
                                {pos.name}
                              </span>
                              {weightPct >= 1 && (
                                <span className="text-[10px] font-medium tabular-nums px-1.5 py-0.5 rounded-md bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] shrink-0">
                                  {weightPct.toFixed(0)}%
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate tabular-nums mt-0.5">
                              {pos.symbol} · {pos.shares?.toLocaleString()}股
                              {pos.currentPrice !== undefined && pos.currentPrice > 0 && (
                                <span className="hidden sm:inline">
                                  {' '}
                                  · 現價 ${pos.currentPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                                </span>
                              )}
                              {pos.avgCost !== undefined && pos.avgCost > 0 && (
                                <span className="hidden sm:inline">
                                  {' '}
                                  / 均價 ${pos.avgCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 sm:w-32 text-right sm:pr-1">
                          <div className="tabular-nums font-semibold text-sm whitespace-nowrap text-[var(--text-primary)]">
                            ${perf.marketValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </div>
                          <div className={`text-[11px] tabular-nums mt-0.5 whitespace-nowrap ${plColor}`}>
                            {valuation.source === 'COST_FALLBACK'
                              ? '尚無現價・成本估算'
                              : valuation.source === 'MISSING'
                              ? '缺股價與成本'
                              : `${perf.netProfit.toLocaleString(undefined, {
                                  signDisplay: 'always',
                                  maximumFractionDigits: 0,
                                })} (${perf.roi > 0 ? '+' : ''}${perf.roi.toFixed(1)}%)`}
                          </div>
                        </div>

                        <div className="w-full sm:w-24 shrink-0 flex items-center justify-end sm:justify-center gap-1 pt-1.5 sm:pt-0 border-t border-[var(--border-subtle)]/50 sm:border-t-0">
                          <button
                            type="button"
                            onClick={() => onUpdatePrices([pos.id])}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors"
                            title="更新現價"
                            aria-label={`更新 ${pos.name} 現價`}
                          >
                            <RefreshCw size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenModal(pos)}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] transition-colors"
                            title="編輯"
                            aria-label={`編輯 ${pos.name}`}
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(pos.id)}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--gain-soft)] hover:text-[var(--gain)] transition-colors"
                            title="刪除"
                            aria-label={`刪除 ${pos.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center py-12 text-[var(--text-muted)] text-sm">尚無庫存資料</div>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: DIVIDEND */}
      {activeTab === 'DIVIDEND' && (
        <div className="space-y-5 animate-fade-in">
          <div className="grid grid-cols-2 gap-3 md:gap-4">
            <Card className="p-4 md:p-5">
              <div className="text-[var(--text-secondary)] text-xs font-medium mb-1 truncate">
                本年已領股息
              </div>
              <div className="text-xl md:text-3xl font-bold tracking-tight text-[var(--gain)] tabular-nums truncate">
                +${dividendStats.realizedDividends.toLocaleString()}
              </div>
            </Card>
            <Card className="p-4 md:p-5">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[var(--text-secondary)] text-xs font-medium truncate">
                  預估年收股息
                </span>
                {dividendStats.estimatedYield !== null && (
                  <span className="text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-full bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn-border)] shrink-0">
                    殖利率 {dividendStats.estimatedYield.toFixed(1)}%
                  </span>
                )}
              </div>
              <div className="text-xl md:text-3xl font-bold tracking-tight text-[var(--warn)] tabular-nums truncate">
                +${Math.round(dividendStats.estimatedAnnualDividend).toLocaleString()}
              </div>
            </Card>
          </div>

          {pendingDividendEvents.length > 0 && (
            <Card className="p-0 overflow-hidden border-[var(--warn-border)]">
              <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn-border)] flex items-center justify-center">
                    <CheckSquare size={14} />
                  </span>
                  <span>待入帳股息（{pendingDividendEvents.length} 筆）</span>
                </h3>
                <Button
                  onClick={handleGenerateDividendTransactions}
                  disabled={enrichStatus.dividend.isUpdating || selectedPendingEvents.length === 0}
                  title={enrichStatus.dividend.isUpdating ? '股息資料掃描中，請稍候再產生交易' : undefined}
                  className="h-8 px-3 text-xs"
                >
                  {enrichStatus.dividend.isUpdating
                    ? '掃描中，請稍候...'
                    : `確認入帳 ${selectedPendingEvents.length} 筆（$${selectedPendingEvents
                        .reduce((s, e) => s + e.amount, 0)
                        .toLocaleString()}）`}
                </Button>
              </div>
              <div className="divide-y divide-[var(--border-subtle)] max-h-72 overflow-y-auto">
                {pendingDividendEvents.map(e => (
                  <label
                    key={e.key}
                    className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={!uncheckedEventKeys.has(e.key)}
                      onChange={() => toggleEventKey(e.key)}
                      className="w-4 h-4 accent-amber-500 shrink-0 rounded"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="font-semibold text-sm text-[var(--text-primary)] truncate">
                          {e.name}
                        </span>
                        <span className="text-xs font-normal text-[var(--text-muted)] tabular-nums shrink-0">
                          {e.symbol}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                        除息 {e.exDate}
                        {e.paymentDate ? ` · 發放 ${e.paymentDate}` : ''} · {e.shares.toLocaleString()}股 × $
                        {Number(e.dividendPerShare.toFixed(4))}
                      </p>
                    </div>
                    <p className="tabular-nums font-semibold text-sm text-[var(--gain)] shrink-0">
                      +${e.amount.toLocaleString()}
                    </p>
                  </label>
                ))}
              </div>
            </Card>
          )}

          {allDividendEvents.length === 0 && (
            <Card className="p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
                <Coins size={20} />
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">尚未掃描股息資料</p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                按右上方「更新股息資料」，系統會依 FinMind 官方配息資料，
                <br className="hidden md:block" />
                找出你持股的本年度除息事件並協助入帳。
              </p>
            </Card>
          )}

          {allDividendEvents.length > 0 && (
            <Card className="p-0 overflow-hidden">
              <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-[var(--gain-soft)] text-[var(--gain)] border border-[var(--gain-border)] flex items-center justify-center">
                    <Coins size={14} />
                  </span>
                  <span>股息紀錄（依除息月份）</span>
                </h3>
                <div className="flex items-center bg-[var(--bg-elevated)] p-0.5 rounded-lg border border-[var(--border-subtle)] text-[11px]">
                  {(
                    [
                      ['RECORDED', '已入帳'],
                      ['ALL', '全部'],
                      ['PENDING', '待入帳'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDividendLogFilter(key)}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        effectiveDividendFilter === key
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {dividendEventsByMonth.length > 0 ? (
                <div className="max-h-[32rem] overflow-y-auto divide-y divide-[var(--border-subtle)]">
                  {dividendEventsByMonth.map(group => (
                    <div key={group.month}>
                      <div className="px-4 py-2 bg-[var(--bg-elevated)] flex items-center justify-between sticky top-0">
                        <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                          {group.month.replace('-', ' 年 ')} 月
                        </span>
                        <span className="text-xs tabular-nums font-semibold text-[var(--gain)]">
                          +${group.total.toLocaleString()}
                        </span>
                      </div>
                      {group.events.map(e => (
                        <div
                          key={e.key}
                          className="flex items-center gap-3 px-4 py-2.5 border-t border-[var(--border-subtle)]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline gap-1.5 min-w-0">
                              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                {e.name}
                              </span>
                              <span className="text-xs font-normal text-[var(--text-muted)] tabular-nums shrink-0">
                                {e.symbol}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                              除息 {e.exDate}
                              {e.paymentDate ? ` · 發放 ${e.paymentDate}` : ''} · {e.shares.toLocaleString()}股 × $
                              {Number(e.dividendPerShare.toFixed(4))}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full font-medium border shrink-0 ${
                              e.recorded
                                ? 'bg-[var(--loss-soft)] text-[var(--loss)] border-[var(--loss-border)]'
                                : 'bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn-border)]'
                            }`}
                          >
                            {e.recorded ? '已入帳' : '待入帳'}
                          </span>
                          <p className="tabular-nums font-semibold text-sm text-[var(--gain)] shrink-0 w-20 text-right">
                            +${e.amount.toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                  目前此篩選條件下尚無股息紀錄
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: HISTORY */}
      {activeTab === 'HISTORY' && (
        <div className="animate-fade-in">
          <TransactionAnalysisView
            transactions={filteredStockTransactions}
            stockNameMap={stockNameMap}
            onToggleRecurring={onToggleRecurringTransaction}
            onBulkMarkRecurring={onBulkMarkRecurringTransactions}
            timeRangeSlot={
              <TimeRangeTabs
                timeRange={timeRange}
                setTimeRange={setTimeRange}
                customStart={customStart}
                setCustomStart={setCustomStart}
                customEnd={customEnd}
                setCustomEnd={setCustomEnd}
              />
            }
            filterSlot={
              <TransactionFilters
                filter={filter}
                setFilter={setFilter}
                dateRangeLabel={dateRangeLabel}
                placeholder="搜尋股票代號或名稱..."
              />
            }
          />
        </div>
      )}

      <InvestmentInputModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingAsset(null);
        }}
        onSave={handleSaveAsset}
        editingAsset={editingAsset}
      />
    </div>
  );
};
