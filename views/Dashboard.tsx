import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Card, Button } from '../components/ui';
import { AddTransactionModal } from '../components/transactions/TransactionModals';
import { Asset, Transaction, AssetType, RecurringItem, BudgetConfig, ViewState, StockTransaction } from '../types';
import {
  TrendingUp,
  AlertTriangle,
  Wallet,
  CreditCard,
  BarChart3,
  Target,
  ChevronDown,
  Plus,
  ChevronRight,
  Bell,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
  AreaChart,
  Area,
} from 'recharts';
import { ASSET_TYPE_COLORS, ASSET_TYPE_LABELS } from '../constants';
import { getHistory } from '../services/storage';
import { resolveAssetValuation } from '../services/finance';
import { formatMoney } from '../services/format';
import { needsBackupReminder, readBackupStatus } from '../services/backup/status';
import { computeDebtPlanning, estimateUnrecordedDebtPayments } from '../services/debtPlanning';

const CollapsibleSection: React.FC<{
  title: string;
  icon: React.ReactNode;
  accentClass: string;
  defaultOpen?: boolean;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, icon, accentClass, defaultOpen = true, subtitle, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card className="p-0 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 md:px-6 md:py-4 text-left hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-8 h-8 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 ${accentClass}`}>
            {icon}
          </div>
          <div className="min-w-0 flex items-baseline gap-2.5 flex-wrap">
            <h3 className="font-semibold text-[var(--text-primary)] text-sm md:text-base tracking-tight">{title}</h3>
            {subtitle && <span className="text-xs text-[var(--text-muted)]">{subtitle}</span>}
          </div>
        </div>
        <ChevronDown
          size={18}
          className={`text-[var(--text-muted)] shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="px-4 pb-5 md:px-6 md:pb-6 border-t border-[var(--border-subtle)] pt-5 animate-fade-in">
          {children}
        </div>
      )}
    </Card>
  );
};

interface DashboardProps {
  assets: Asset[];
  transactions: Transaction[];
  recurring: RecurringItem[];
  budgets: BudgetConfig[];
  stockTransactions: StockTransaction[];
  onChangeView: (view: ViewState) => void;
  onAddTransaction: (t: Transaction) => void;
}

interface DashboardAlert {
  id: string;
  tone: 'red' | 'amber';
  text: string;
  actionLabel: string;
  onAction: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  assets,
  transactions,
  recurring,
  budgets,
  stockTransactions,
  onChangeView,
  onAddTransaction,
}) => {
  const [netWorth, setNetWorth] = useState(0);
  const [totalAssets, setTotalAssets] = useState(0);
  const [totalDebt, setTotalDebt] = useState(0);
  const [isAddTxOpen, setIsAddTxOpen] = useState(false);

  const [activeMainChart, setActiveMainChart] = useState<
    'WATERFALL' | 'TREND' | 'CASH_FLOW' | 'MONTHLY_INCOME' | 'ANNUAL_INCOME'
  >('TREND');
  const [historyData, setHistoryData] = useState<any[]>([]);

  const openDebtView = useCallback(() => {
    window.location.hash = 'debt';
    onChangeView('ASSETS');
  }, [onChangeView]);

  useEffect(() => {
    let assetsVal = 0;
    let liabilitiesVal = 0;

    assets.forEach(a => {
      const val = resolveAssetValuation(a).value;
      if (a.type === AssetType.DEBT) {
        liabilitiesVal += val;
      } else {
        assetsVal += val;
      }
    });

    setNetWorth(assetsVal - liabilitiesVal);
    setTotalAssets(assetsVal);
    setTotalDebt(liabilitiesVal);
  }, [assets]);

  useEffect(() => {
    const history = getHistory();
    const dailyMap = new Map<string, any>();
    history.forEach(h => {
      const dist = h.assetDistribution || {};
      const debt = dist[AssetType.DEBT] || 0;
      const cash = (dist[AssetType.CASH] || 0) + (dist[AssetType.OTHER] || 0);
      const stock = dist[AssetType.STOCK] || 0;
      const fund =
        (dist[AssetType.FUND] || 0) + (dist[AssetType.CRYPTO] || 0) + (dist[AssetType.REAL_ESTATE] || 0);

      let tAssets = h.totalAssets;
      if (tAssets === 0 && h.netWorth !== 0) {
        tAssets = cash + stock + fund;
      }
      dailyMap.set(h.date, {
        date: h.date.substring(5),
        fullDate: h.date,
        totalAssets: Math.round(tAssets),
        totalDebt: Math.round(debt),
        netWorth: Math.round(h.netWorth),
        cash: Math.round(cash),
        stock: Math.round(stock),
        fund: Math.round(fund),
      });
    });

    const processed = Array.from(dailyMap.values())
      .sort((a, b) => new Date(a.fullDate).getTime() - new Date(b.fullDate).getTime())
      .slice(-180);
    const todayFullDate = new Date().toISOString().split('T')[0];
    const todayIndex = processed.findIndex(p => p.fullDate === todayFullDate);
    const currentCash = assets
      .filter(a => a.type === AssetType.CASH || a.type === AssetType.OTHER)
      .reduce((sum, a) => sum + resolveAssetValuation(a).value, 0);
    const currentStock = assets
      .filter(a => a.type === AssetType.STOCK)
      .reduce((sum, a) => sum + resolveAssetValuation(a).value, 0);
    const currentFund = assets
      .filter(a => [AssetType.FUND, AssetType.CRYPTO, AssetType.REAL_ESTATE].includes(a.type))
      .reduce((sum, a) => sum + resolveAssetValuation(a).value, 0);

    if (todayIndex !== -1) {
      processed[todayIndex].totalAssets = Math.round(totalAssets);
      processed[todayIndex].totalDebt = Math.round(totalDebt);
      processed[todayIndex].netWorth = Math.round(netWorth);
      processed[todayIndex].cash = Math.round(currentCash);
      processed[todayIndex].stock = Math.round(currentStock);
      processed[todayIndex].fund = Math.round(currentFund);
    } else {
      processed.push({
        date: todayFullDate.substring(5),
        fullDate: todayFullDate,
        totalAssets: Math.round(totalAssets),
        totalDebt: Math.round(totalDebt),
        netWorth: Math.round(netWorth),
        cash: Math.round(currentCash),
        stock: Math.round(currentStock),
        fund: Math.round(currentFund),
      });
    }
    setHistoryData([...processed]);
  }, [totalAssets, totalDebt, netWorth, assets]);

  const dataByType = useMemo(
    () =>
      Object.values(AssetType)
        .map(type => {
          if (type === AssetType.DEBT) return { name: ASSET_TYPE_LABELS[type], typeCode: type, value: 0 };
          const value = assets
            .filter(a => a.type === type)
            .reduce((sum, a) => sum + resolveAssetValuation(a).value, 0);
          return { name: ASSET_TYPE_LABELS[type] || type, typeCode: type, value };
        })
        .filter(d => d.value > 0)
        .sort((a, b) => b.value - a.value),
    [assets]
  );

  // Derived Data for Charts & Summary
  const now = useMemo(() => new Date(), []);
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // 1. Monthly Cash Flow Data (preserved for 深入圖表分析)
  const expenseCategories = useMemo(() => {
    return Array.from(new Set(transactions.filter(t => t.type === 'EXPENSE').map(t => t.category)));
  }, [transactions]);

  const cashFlowData = useMemo(() => {
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;

      const dayTxs = transactions.filter(t => t.date === dateStr);
      const income = dayTxs.filter(t => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0);
      const expenseTxs = dayTxs.filter(t => t.type === 'EXPENSE');
      const expense = expenseTxs.reduce((s, t) => s + t.amount, 0);
      const dividend = dayTxs.filter(t => t.type === 'DIVIDEND').reduce((s, t) => s + t.amount, 0);

      const dayStockTxs = stockTransactions?.filter(t => t.date === dateStr && t.side === 'SELL') || [];
      const stockProfit = dayStockTxs.reduce((s, t) => s + (t.realizedProfit || 0), 0);

      const totalStockIncome = dividend + stockProfit;

      const result: any = {
        date: String(i + 1),
        net: income + totalStockIncome - expense,
        income,
        expense,
        stockIncome: totalStockIncome,
      };

      expenseCategories.forEach(cat => {
        const catTotal = expenseTxs.filter(t => t.category === cat).reduce((s, t) => s + t.amount, 0);
        if (catTotal > 0) result[`exp_${cat}`] = -catTotal;
      });

      return result;
    });
  }, [transactions, stockTransactions, currentMonth, currentYear, expenseCategories]);

  // 1.5 Historical Monthly Net Income (preserved for 深入圖表分析)
  const historicalMonthlyIncomeData = useMemo(() => {
    const data = [];
    const numMonths = 6;
    const debts = assets.filter(a => a.type === AssetType.DEBT);
    for (let i = numMonths - 1; i >= 0; i--) {
      const targetDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const year = targetDate.getFullYear();
      const month = targetDate.getMonth();
      const monthStr = `${year}-${String(month + 1).padStart(2, '0')}`;

      const monthTxs = transactions.filter(t => {
        const d = new Date(t.date);
        return d.getFullYear() === year && d.getMonth() === month;
      });
      const income = monthTxs.filter(t => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0);
      const monthExpenseTxs = monthTxs.filter(t => t.type === 'EXPENSE');
      const expense = monthExpenseTxs.reduce((s, t) => s + t.amount, 0);

      const dividend = monthTxs.filter(t => t.type === 'DIVIDEND').reduce((s, t) => s + t.amount, 0);
      const monthStockTxs =
        stockTransactions?.filter(t => {
          if (t.side !== 'SELL') return false;
          const d = new Date(t.date);
          return d.getFullYear() === year && d.getMonth() === month;
        }) || [];
      const stockProfit = monthStockTxs.reduce((s, t) => s + (t.realizedProfit || 0), 0);
      const stockIncome = dividend + stockProfit;

      const debtPayments = estimateUnrecordedDebtPayments(debts, monthExpenseTxs, year, month);
      const totalExpense = expense + debtPayments;
      const netIncome = income + stockIncome - totalExpense;

      data.push({
        month: monthStr,
        netIncome,
        income,
        stockIncome,
        expense,
        debtPayments,
      });
    }
    return data;
  }, [transactions, stockTransactions, assets, now]);

  // 1.6 Historical Annual Net Income (preserved for 深入圖表分析)
  const historicalAnnualIncomeData = useMemo(() => {
    const data = [];
    const numYears = 3;
    const debts = assets.filter(a => a.type === AssetType.DEBT);
    for (let i = numYears - 1; i >= 0; i--) {
      const year = now.getFullYear() - i;
      const yearStr = `${year}年`;

      const yearTxs = transactions.filter(t => new Date(t.date).getFullYear() === year);
      const income = yearTxs.filter(t => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0);
      const yearExpenseTxs = yearTxs.filter(t => t.type === 'EXPENSE');
      const expense = yearExpenseTxs.reduce((s, t) => s + t.amount, 0);

      const dividend = yearTxs.filter(t => t.type === 'DIVIDEND').reduce((s, t) => s + t.amount, 0);
      const yearStockTxs =
        stockTransactions?.filter(t => t.side === 'SELL' && new Date(t.date).getFullYear() === year) || [];
      const stockProfit = yearStockTxs.reduce((s, t) => s + (t.realizedProfit || 0), 0);
      const stockIncome = dividend + stockProfit;

      let debtPayments = 0;
      const endMonth = now.getFullYear() === year ? now.getMonth() : 11;
      for (let mo = 0; mo <= endMonth; mo++) {
        const monthExpTxs = yearExpenseTxs.filter(t => new Date(t.date).getMonth() === mo);
        debtPayments += estimateUnrecordedDebtPayments(debts, monthExpTxs, year, mo);
      }

      const totalExpense = expense + debtPayments;
      const netIncome = income + stockIncome - totalExpense;

      data.push({
        year: yearStr,
        netIncome,
        income,
        stockIncome,
        expense,
        debtPayments,
      });
    }
    return data;
  }, [transactions, stockTransactions, assets, now]);

  // 2. 本月現金流核心數字
  const monthlyCashFlow = useMemo(() => {
    const thisTxs = transactions.filter(t => {
      const d = new Date(t.date);
      return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    });
    const income = thisTxs
      .filter(t => t.type === 'INCOME' || t.type === 'DIVIDEND')
      .reduce((s, t) => s + t.amount, 0);
    const expense = thisTxs.filter(t => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
    const netFlow = income - expense;
    const savingsRate = income > 0 ? (netFlow / income) * 100 : null;
    return {
      income,
      expense,
      netFlow,
      savingsRate,
      hasData: thisTxs.length > 0,
    };
  }, [transactions, currentYear, currentMonth]);

  // 3. 債務摘要與風險訊號
  const debtSummary = useMemo(() => computeDebtPlanning(assets, recurring, now), [assets, recurring, now]);

  // 4. 本月精簡預算進度
  const budgetSummary = useMemo(() => {
    const activeBudgets = (budgets || []).filter(b => b.limit > 0);
    if (activeBudgets.length === 0) {
      return {
        totalSpent: 0,
        totalLimit: 0,
        percentage: 0,
        flagged: [] as { name: string; spent: number; limit: number; percentage: number }[],
      };
    }
    const currentMonthExpenses = transactions.filter(t => {
      if (t.type !== 'EXPENSE') return false;
      const txDate = new Date(t.date);
      return txDate.getFullYear() === currentYear && txDate.getMonth() === currentMonth;
    });

    let totalSpent = 0;
    let totalLimit = 0;
    const items = activeBudgets.map(b => {
      const spent = currentMonthExpenses
        .filter(t => t.category === b.category)
        .reduce((sum, t) => sum + t.amount, 0);
      totalSpent += spent;
      totalLimit += b.limit;
      return {
        name: b.category,
        spent,
        limit: b.limit,
        percentage: (spent / b.limit) * 100,
      };
    });

    const flagged = items.filter(i => i.percentage >= 80).sort((a, b) => b.percentage - a.percentage);
    return {
      totalSpent,
      totalLimit,
      percentage: totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0,
      flagged,
    };
  }, [budgets, transactions, currentYear, currentMonth]);

  // 5. 動態提醒列
  const alerts = useMemo<DashboardAlert[]>(() => {
    const list: DashboardAlert[] = [];

    if (needsBackupReminder(readBackupStatus(localStorage))) {
      list.push({
        id: 'backup',
        tone: 'amber',
        text: '備份提醒：尚未備份或距離上次備份已滿 7 天',
        actionLabel: '前往備份',
        onAction: () => onChangeView('SETTINGS'),
      });
    }

    const overBudget = budgetSummary.flagged.filter(b => b.percentage > 100);
    if (overBudget.length > 0) {
      const names = overBudget.slice(0, 3).map(b => `「${b.name}」`).join('、');
      const extra = overBudget.length > 3 ? `等 ${overBudget.length} 項` : '';
      list.push({
        id: 'budget-over',
        tone: 'red',
        text: `預算超支：${names}${extra}已超過本月上限`,
        actionLabel: '查看預算',
        onAction: () => onChangeView('BUDGET'),
      });
    }

    const lowAccount = debtSummary.accountChecks.find(a => a.monthsCovered < 6);
    if (lowAccount) {
      list.push({
        id: 'debt-account',
        tone: 'red',
        text: `扣款帳戶偏低：「${lowAccount.accountName}」約可再扣 ${lowAccount.monthsCovered} 個月`,
        actionLabel: '檢視負債',
        onAction: openDebtView,
      });
    }

    const urgentGrace = debtSummary.graceImpacts.find(g => g.monthsLeft < 12);
    if (urgentGrace) {
      list.push({
        id: 'debt-grace',
        tone: 'amber',
        text: `寬限期倒數：「${urgentGrace.name}」剩 ${urgentGrace.monthsLeft} 個月到期（月付將增 ${formatMoney(urgentGrace.jump)}）`,
        actionLabel: '債務規劃',
        onAction: openDebtView,
      });
    }

    return list;
  }, [budgetSummary.flagged, debtSummary.accountChecks, debtSummary.graceImpacts, onChangeView, openDebtView]);

  // 6. Net Worth Trend (vs ~30 days ago)
  const netWorthTrend = useMemo(() => {
    if (historyData.length < 2) return null;
    const todayEntry = historyData[historyData.length - 1];
    const targetDate = new Date(todayEntry.fullDate);
    targetDate.setDate(targetDate.getDate() - 30);
    const targetStr = targetDate.toISOString().split('T')[0];
    let baseline = null;
    for (let i = historyData.length - 1; i >= 0; i--) {
      if (historyData[i].fullDate <= targetStr) {
        baseline = historyData[i];
        break;
      }
    }
    if (!baseline || baseline.fullDate === todayEntry.fullDate) return null;
    const diff = todayEntry.netWorth - baseline.netWorth;
    const pct = baseline.netWorth !== 0 ? (diff / Math.abs(baseline.netWorth)) * 100 : null;
    return { diff, pct };
  }, [historyData]);

  // 7. Monthly Net Income Trend (this month vs last month)
  const monthlyIncomeTrend = useMemo(() => {
    if (historicalMonthlyIncomeData.length < 2) return null;
    const cur = historicalMonthlyIncomeData[historicalMonthlyIncomeData.length - 1];
    const prev = historicalMonthlyIncomeData[historicalMonthlyIncomeData.length - 2];
    const diff = cur.netIncome - prev.netIncome;
    const pct = prev.netIncome !== 0 ? (diff / Math.abs(prev.netIncome)) * 100 : null;
    return { diff, pct };
  }, [historicalMonthlyIncomeData]);

  const sparklineColor = netWorthTrend && netWorthTrend.diff < 0 ? '#FB7185' : '#34D399';

  return (
    <div className="space-y-5 animate-fade-in">
      {/* 0. 頁面標題列 + 記一筆快捷鈕 */}
      <div className="flex justify-between items-center gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            總覽儀表板
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            淨資產、現金流與關鍵提醒一覽
          </p>
        </div>
        <Button onClick={() => setIsAddTxOpen(true)} className="px-3.5 md:px-4 shrink-0">
          <Plus size={16} />
          <span>記一筆</span>
        </Button>
      </div>

      {/* 1. 動態提醒列（只在有待處理提醒時出現） */}
      {alerts.length > 0 && (
        <div
          aria-label="重點提醒"
          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden shadow-[var(--shadow-card)]"
        >
          {alerts.map(alert => (
            <div
              key={alert.id}
              className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs md:text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                    alert.tone === 'red'
                      ? 'bg-[var(--gain-soft)] text-[var(--gain)]'
                      : 'bg-[var(--warn-soft)] text-[var(--warn)]'
                  }`}
                >
                  {alert.tone === 'red' ? <AlertTriangle size={13} /> : <Bell size={13} />}
                </span>
                <span className="text-[var(--text-primary)] leading-snug">{alert.text}</span>
              </div>
              <button
                type="button"
                onClick={alert.onAction}
                className="shrink-0 text-xs font-semibold text-[var(--accent-text)] hover:underline flex items-center gap-0.5"
              >
                {alert.actionLabel}
                <ChevronRight size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 2. Financial Pulse — 淨資產趨勢 + 本月現金流 Hero 雙卡 */}
      <div className="grid grid-cols-2 gap-3 md:gap-5">
        <Card
          className={`relative overflow-hidden cursor-pointer hover:border-[var(--border-strong)] transition-all p-4 md:p-6 ${
            netWorth < 0 ? 'border-[var(--gain-border)]' : ''
          }`}
          onClick={() => onChangeView('ASSETS')}
        >
          <div
            className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full opacity-20 blur-3xl"
            style={{ background: netWorth < 0 ? 'var(--gain)' : 'var(--accent)' }}
          />
          <div className="relative">
            <div className="text-xs font-medium mb-2 flex items-center justify-between flex-wrap gap-1.5 text-[var(--text-secondary)]">
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                {netWorth < 0 ? (
                  <AlertTriangle size={14} className="text-[var(--gain)] shrink-0" />
                ) : (
                  <TrendingUp size={14} className="text-[var(--accent-text)] shrink-0" />
                )}
                <span>淨資產趨勢</span>
              </span>
              {netWorthTrend && (
                <span
                  className={`text-[11px] tabular-nums font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                    netWorthTrend.diff > 0
                      ? 'bg-[var(--loss-soft)] text-[var(--loss)]'
                      : netWorthTrend.diff < 0
                      ? 'bg-[var(--gain-soft)] text-[var(--gain)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                  }`}
                >
                  {netWorthTrend.diff > 0 ? '▲' : netWorthTrend.diff < 0 ? '▼' : ''}
                  {netWorthTrend.pct !== null && ` ${Math.abs(netWorthTrend.pct).toFixed(1)}%`}
                </span>
              )}
            </div>

            <div
              className={`text-xl md:text-[34px] md:leading-tight font-bold tracking-[-0.03em] tabular-nums mb-1 ${
                netWorth < 0 ? 'text-[var(--gain)]' : 'text-[var(--text-primary)]'
              }`}
            >
              {formatMoney(netWorth)}
            </div>

            <p className="hidden md:block text-xs text-[var(--text-muted)] mb-3">
              {netWorth < 0 ? '負債大於資產，建議檢視還款計畫' : '資產 − 負債 · 手動快照制'}
              {netWorthTrend && ' · 近 30 天'}
            </p>

            {historyData.length >= 2 ? (
              <div className="hidden md:block h-16 -mx-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={historyData.slice(-30)} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
                    <defs>
                      <linearGradient id="pulseNetWorth" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={sparklineColor} stopOpacity={0.32} />
                        <stop offset="95%" stopColor={sparklineColor} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <Area
                      type="monotone"
                      dataKey="netWorth"
                      stroke={sparklineColor}
                      strokeWidth={2}
                      fill="url(#pulseNetWorth)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="hidden md:flex text-xs text-[var(--text-muted)] h-16 items-center">
                累積更多天數的資料後將顯示趨勢圖
              </p>
            )}
          </div>
        </Card>

        <Card
          className="relative overflow-hidden cursor-pointer hover:border-[var(--border-strong)] transition-all p-4 md:p-6"
          onClick={() => onChangeView('TRANSACTIONS')}
        >
          <div className="text-xs font-medium mb-2 flex items-center justify-between gap-2 text-[var(--text-secondary)]">
            <span className="flex items-center gap-1.5 truncate">
              <Wallet size={14} className="text-[var(--accent-text)] shrink-0" />
              <span className="truncate">本月現金流</span>
            </span>
            {monthlyCashFlow.hasData && (
              <span className="hidden md:inline text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                {currentMonth + 1} 月 · {monthlyCashFlow.netFlow >= 0 ? '淨流入' : '淨流出'}
              </span>
            )}
          </div>

          {monthlyCashFlow.hasData ? (
            <>
              <div
                className={`text-xl md:text-[34px] md:leading-tight font-bold tracking-[-0.03em] tabular-nums mb-1 md:mb-4 ${
                  monthlyCashFlow.netFlow >= 0 ? 'text-[var(--loss)]' : 'text-[var(--gain)]'
                }`}
              >
                {monthlyCashFlow.netFlow >= 0 ? '+' : '-'}
                {formatMoney(Math.abs(monthlyCashFlow.netFlow))}
              </div>

              <div className="hidden md:block space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs text-[var(--text-muted)] w-8 shrink-0">收入</span>
                  <div className="flex-1 h-1.5 bg-[var(--bg-elevated)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--loss)] rounded-full transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          (monthlyCashFlow.income / Math.max(monthlyCashFlow.income, monthlyCashFlow.expense, 1)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs tabular-nums font-medium text-[var(--text-primary)] w-24 text-right shrink-0">
                    {formatMoney(monthlyCashFlow.income)}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-xs text-[var(--text-muted)] w-8 shrink-0">支出</span>
                  <div className="flex-1 h-1.5 bg-[var(--bg-elevated)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--gain)] rounded-full transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          (monthlyCashFlow.expense / Math.max(monthlyCashFlow.income, monthlyCashFlow.expense, 1)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs tabular-nums font-medium text-[var(--text-primary)] w-24 text-right shrink-0">
                    {formatMoney(monthlyCashFlow.expense)}
                  </span>
                </div>
              </div>

              {monthlyCashFlow.savingsRate !== null && (
                <div className="hidden md:flex items-center justify-between text-xs text-[var(--text-muted)] mt-3.5 pt-3 border-t border-[var(--border-subtle)]">
                  <span>本月儲蓄率</span>
                  <span
                    className={`tabular-nums font-semibold ${
                      monthlyCashFlow.savingsRate >= 20
                        ? 'text-[var(--loss)]'
                        : monthlyCashFlow.savingsRate >= 0
                        ? 'text-[var(--warn)]'
                        : 'text-[var(--gain)]'
                    }`}
                  >
                    {monthlyCashFlow.savingsRate.toFixed(1)}%
                  </span>
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-[var(--text-muted)] py-2 md:py-8">本月尚無記帳資料</p>
          )}
        </Card>
      </div>

      {/* 3. Key Metrics Strip（總資產 / 總負債含每月應繳摘要） */}
      <div className="grid grid-cols-2 gap-3 md:gap-5">
        <button
          type="button"
          onClick={() => onChangeView('ASSETS')}
          className="text-left bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-2xl px-4 py-3.5 transition-all shadow-[var(--shadow-card)]"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
              <Wallet size={13} className="text-[var(--loss)] shrink-0" /> <span>總資產</span>
            </div>
            <ChevronRight size={14} className="text-[var(--text-muted)] hidden sm:block" />
          </div>
          <div className="text-base md:text-xl font-bold text-[var(--text-primary)] tracking-tight tabular-nums">
            {formatMoney(totalAssets)}
          </div>
          {totalAssets > 0 && (
            <div className="hidden md:flex gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)] flex-wrap mt-2">
              {dataByType.slice(0, 3).map(d => (
                <div key={d.typeCode} className="flex items-center gap-1.5">
                  <div
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: ASSET_TYPE_COLORS[d.typeCode] || '#94a3b8' }}
                  />
                  <span>
                    {d.name} {((d.value / totalAssets) * 100).toFixed(0)}%
                  </span>
                </div>
              ))}
              {dataByType.length > 3 && <span>...</span>}
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={openDebtView}
          className="text-left bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-2xl px-4 py-3.5 transition-all shadow-[var(--shadow-card)]"
        >
          <div className="flex items-start justify-between gap-2 mb-1">
            <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
              <CreditCard size={13} className="text-[var(--gain)] shrink-0" /> <span>總負債</span>
            </div>
            {debtSummary.totalMonthlyPayment > 0 ? (
              <span className="hidden sm:inline-flex text-[11px] font-medium text-[var(--text-secondary)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5 tabular-nums shrink-0">
                月繳 {formatMoney(debtSummary.totalMonthlyPayment)}
              </span>
            ) : (
              <ChevronRight size={14} className="text-[var(--text-muted)] hidden sm:block" />
            )}
          </div>
          <div className="text-base md:text-xl font-bold text-[var(--gain)] tracking-tight tabular-nums">
            {formatMoney(totalDebt)}
          </div>
          {totalDebt > 0 && (
            <div className="hidden md:flex gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)] flex-wrap mt-2">
              {assets
                .filter(a => a.type === AssetType.DEBT)
                .sort((a, b) => b.amount - a.amount)
                .slice(0, 3)
                .map(d => (
                  <div key={d.id} className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--gain)] shrink-0" />
                    <span>
                      {d.name} {((d.amount / totalDebt) * 100).toFixed(0)}%
                    </span>
                  </div>
                ))}
              {assets.filter(a => a.type === AssetType.DEBT).length > 3 && <span>...</span>}
            </div>
          )}
        </button>
      </div>

      {/* 4. 精簡版預算概況（只顯示總進度與 ≥80% 警戒／超支項目） */}
      {budgetSummary.totalLimit > 0 && (
        <Card
          onClick={() => onChangeView('BUDGET')}
          className="cursor-pointer hover:border-[var(--border-strong)] transition-all p-4 md:p-5"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Target size={15} className="text-[var(--warn)] shrink-0" />
              <span>{currentMonth + 1} 月預算進度</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs tabular-nums">
              <span
                className={
                  budgetSummary.percentage > 100
                    ? 'text-[var(--gain)] font-semibold'
                    : budgetSummary.percentage >= 80
                    ? 'text-[var(--warn)] font-semibold'
                    : 'text-[var(--text-secondary)]'
                }
              >
                {formatMoney(budgetSummary.totalSpent)} / {formatMoney(budgetSummary.totalLimit)}（
                {budgetSummary.percentage.toFixed(0)}%）
              </span>
              <ChevronRight size={14} className="text-[var(--text-muted)]" />
            </div>
          </div>

          <div className="h-1.5 bg-[var(--bg-elevated)] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                budgetSummary.percentage > 100
                  ? 'bg-[var(--gain)]'
                  : budgetSummary.percentage >= 80
                  ? 'bg-[var(--warn)]'
                  : 'bg-[var(--loss)]'
              }`}
              style={{ width: `${Math.min(100, budgetSummary.percentage)}%` }}
            />
          </div>

          {budgetSummary.flagged.length > 0 ? (
            <div className="flex flex-wrap gap-2 mt-3">
              {budgetSummary.flagged.map(item => {
                const over = item.percentage > 100;
                return (
                  <span
                    key={item.name}
                    className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border tabular-nums ${
                      over
                        ? 'bg-[var(--gain-soft)] border-[var(--gain-border)] text-[var(--gain)] font-semibold'
                        : 'bg-[var(--warn-soft)] border-[var(--warn-border)] text-[var(--warn)]'
                    }`}
                  >
                    <span>{item.name}</span>
                    <span>{item.percentage.toFixed(0)}%</span>
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)] mt-2.5">各預算類別皆在安全範圍內</p>
          )}
        </Card>
      )}

      {/* 5. 深入圖表分析（完整保留原本 5 個分頁） */}
      <CollapsibleSection
        title={
          activeMainChart === 'WATERFALL'
            ? '資產配置演進'
            : activeMainChart === 'TREND'
            ? '總資產與負債趨勢'
            : activeMainChart === 'MONTHLY_INCOME'
            ? '歷史月度淨收益'
            : activeMainChart === 'ANNUAL_INCOME'
            ? '歷史年度淨收益'
            : '本月金流與分類'
        }
        icon={<BarChart3 size={16} />}
        accentClass="text-[var(--accent-text)]"
        defaultOpen={false}
        subtitle={
          activeMainChart === 'WATERFALL'
            ? '各類資產的成長貢獻'
            : activeMainChart === 'TREND'
            ? '歷史資產累積與淨值變化'
            : activeMainChart === 'MONTHLY_INCOME'
            ? '每月最終結算之正負收益'
            : activeMainChart === 'ANNUAL_INCOME'
            ? '年度最終結算之正負收益'
            : '每日收入與支出分佈 (含股票收益)'
        }
      >
        <div className="h-[380px] flex flex-col">
          <div className="flex flex-col md:flex-row justify-end items-start md:items-center mb-4 gap-3">
            {activeMainChart === 'MONTHLY_INCOME' && monthlyIncomeTrend && (
              <span
                className={`text-xs tabular-nums font-semibold flex items-center gap-1 mr-auto px-2.5 py-1 rounded-full ${
                  monthlyIncomeTrend.diff > 0
                    ? 'bg-[var(--loss-soft)] text-[var(--loss)]'
                    : monthlyIncomeTrend.diff < 0
                    ? 'bg-[var(--gain-soft)] text-[var(--gain)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                }`}
              >
                本月 vs 上月：
                {monthlyIncomeTrend.diff > 0 ? '▲' : monthlyIncomeTrend.diff < 0 ? '▼' : ''}
                {Math.abs(monthlyIncomeTrend.diff).toLocaleString()}
                {monthlyIncomeTrend.pct !== null &&
                  ` (${monthlyIncomeTrend.diff >= 0 ? '+' : '-'}${Math.abs(monthlyIncomeTrend.pct).toFixed(1)}%)`}
              </span>
            )}
            <div className="flex flex-wrap bg-[var(--bg-elevated)] rounded-xl p-1 border border-[var(--border-subtle)] gap-1 w-full md:w-auto">
              {(
                [
                  ['TREND', '資產趨勢'],
                  ['WATERFALL', '資產演進'],
                  ['CASH_FLOW', '本月金流'],
                  ['MONTHLY_INCOME', '月度收支'],
                  ['ANNUAL_INCOME', '年度收支'],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveMainChart(tabKey)}
                  className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                    activeMainChart === tabKey
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-subtle)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 w-full min-h-0">
            {activeMainChart === 'WATERFALL' ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorCash" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.04} />
                    </linearGradient>
                    <linearGradient id="colorStock" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#818CF8" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#818CF8" stopOpacity={0.04} />
                    </linearGradient>
                    <linearGradient id="colorFund" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#C084FC" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#C084FC" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickCount={5}
                    dy={10}
                  />
                  <YAxis
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={val => `${(val / 10000).toFixed(0)}萬`}
                    width={55}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--chart-tooltip-bg)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: '12px',
                      boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
                    }}
                    labelStyle={{ color: 'var(--text-secondary)', fontSize: '11px', marginBottom: '4px' }}
                    itemStyle={{ color: 'var(--text-primary)', fontSize: '12px', padding: '1px 0' }}
                    formatter={(val: number, name: string) => [
                      `NT$ ${val.toLocaleString()}`,
                      name === 'cash' ? '現金' : name === 'stock' ? '股票' : name === 'fund' ? '基金/其他' : name,
                    ]}
                  />
                  <Area type="monotone" dataKey="cash" name="現金" stroke="#38BDF8" strokeWidth={2} fill="url(#colorCash)" />
                  <Area type="monotone" dataKey="stock" name="股票" stroke="#818CF8" strokeWidth={2} fill="url(#colorStock)" />
                  <Area type="monotone" dataKey="fund" name="基金/其他" stroke="#C084FC" strokeWidth={2} fill="url(#colorFund)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : activeMainChart === 'TREND' ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorDashAssets" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#34D399" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#34D399" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorDashDebt" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FB7185" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#FB7185" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorDashNet" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#60A5FA" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#60A5FA" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                    minTickGap={20}
                  />
                  <YAxis
                    yAxisId="left"
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={val => `${(val / 10000).toFixed(0)}萬`}
                    width={60}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--chart-tooltip-bg)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: '12px',
                      boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
                    }}
                    labelStyle={{ color: 'var(--text-secondary)', fontSize: '11px', marginBottom: '4px' }}
                    itemStyle={{ color: 'var(--text-primary)', fontSize: '12px' }}
                    formatter={(value: number, name: string) => [formatMoney(value), name]}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="totalAssets"
                    name="總資產"
                    stroke="#34D399"
                    fill="url(#colorDashAssets)"
                    strokeWidth={2}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="totalDebt"
                    name="總負債"
                    stroke="#FB7185"
                    fill="url(#colorDashDebt)"
                    strokeWidth={2}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="netWorth"
                    name="淨資產"
                    stroke="#60A5FA"
                    fill="url(#colorDashNet)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : activeMainChart === 'MONTHLY_INCOME' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={historicalMonthlyIncomeData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="month"
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                  />
                  <YAxis
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={val => `${(val / 10000).toFixed(0)}萬`}
                    width={60}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--bg-elevated)', opacity: 0.45 }}
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        const isPositive = data.netIncome >= 0;
                        return (
                          <div className="bg-[var(--chart-tooltip-bg)] border border-[var(--border-strong)] p-3.5 rounded-xl shadow-2xl text-xs min-w-[170px] tabular-nums">
                            <p className="font-semibold text-[var(--text-primary)] mb-2 border-b border-[var(--border-subtle)] pb-1.5">
                              {label}
                            </p>
                            <div className="flex justify-between gap-4 mb-1">
                              <span className="text-[var(--text-secondary)]">一般收入</span>
                              <span className="text-[var(--loss)]">+${data.income.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between gap-4 mb-1">
                              <span className="text-[var(--text-secondary)]">股票收益</span>
                              <span className={data.stockIncome >= 0 ? 'text-[var(--loss)]' : 'text-[var(--gain)]'}>
                                {data.stockIncome >= 0 ? '+' : '-'}${Math.abs(data.stockIncome).toLocaleString()}
                              </span>
                            </div>
                            <div className="flex justify-between gap-4 mb-1">
                              <span className="text-[var(--text-secondary)]">一般支出</span>
                              <span className="text-[var(--gain)]">-${data.expense.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between gap-4 mb-2">
                              <span className="text-[var(--text-secondary)]">未入帳貸款預估</span>
                              <span className="text-[var(--gain)]">
                                {data.debtPayments > 0 ? `-$${data.debtPayments.toLocaleString()}` : '$0'}
                              </span>
                            </div>
                            <div className="flex justify-between gap-4 pt-2 border-t border-[var(--border-subtle)] font-bold">
                              <span className="text-[var(--text-primary)]">當月淨收益</span>
                              <span className={isPositive ? 'text-[var(--loss)]' : 'text-[var(--gain)]'}>
                                {isPositive ? '+' : '-'}${Math.abs(data.netIncome).toLocaleString()}
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <ReferenceLine y={0} stroke="var(--border-strong)" strokeWidth={1.5} />
                  <Bar dataKey="netIncome" radius={[6, 6, 6, 6]} maxBarSize={52}>
                    {historicalMonthlyIncomeData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.netIncome >= 0 ? '#34D399' : '#FB7185'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : activeMainChart === 'ANNUAL_INCOME' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={historicalAnnualIncomeData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="year"
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                  />
                  <YAxis
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={val => `${(val / 10000).toFixed(0)}萬`}
                    width={60}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--bg-elevated)', opacity: 0.45 }}
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        const isPositive = data.netIncome >= 0;
                        return (
                          <div className="bg-[var(--chart-tooltip-bg)] border border-[var(--border-strong)] p-3.5 rounded-xl shadow-2xl text-xs min-w-[170px] tabular-nums">
                            <p className="font-semibold text-[var(--text-primary)] mb-2 border-b border-[var(--border-subtle)] pb-1.5">
                              {label}
                            </p>
                            <div className="flex justify-between gap-4 mb-1">
                              <span className="text-[var(--text-secondary)]">一般收入</span>
                              <span className="text-[var(--loss)]">+${data.income.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between gap-4 mb-1">
                              <span className="text-[var(--text-secondary)]">股票收益</span>
                              <span className={data.stockIncome >= 0 ? 'text-[var(--loss)]' : 'text-[var(--gain)]'}>
                                {data.stockIncome >= 0 ? '+' : '-'}${Math.abs(data.stockIncome).toLocaleString()}
                              </span>
                            </div>
                            <div className="flex justify-between gap-4 mb-1">
                              <span className="text-[var(--text-secondary)]">一般支出</span>
                              <span className="text-[var(--gain)]">-${data.expense.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between gap-4 mb-2">
                              <span className="text-[var(--text-secondary)]">未入帳貸款預估</span>
                              <span className="text-[var(--gain)]">
                                {data.debtPayments > 0 ? `-$${data.debtPayments.toLocaleString()}` : '$0'}
                              </span>
                            </div>
                            <div className="flex justify-between gap-4 pt-2 border-t border-[var(--border-subtle)] font-bold">
                              <span className="text-[var(--text-primary)]">年度淨收益</span>
                              <span className={isPositive ? 'text-[var(--loss)]' : 'text-[var(--gain)]'}>
                                {isPositive ? '+' : '-'}${Math.abs(data.netIncome).toLocaleString()}
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <ReferenceLine y={0} stroke="var(--border-strong)" strokeWidth={1.5} />
                  <Bar dataKey="netIncome" radius={[6, 6, 6, 6]} maxBarSize={52}>
                    {historicalAnnualIncomeData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.netIncome >= 0 ? '#34D399' : '#FB7185'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashFlowData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="date" stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={val =>
                      Math.abs(val) >= 10000
                        ? `${(val / 10000).toFixed(0)}萬`
                        : Math.abs(val) >= 1000
                        ? `${(val / 1000).toFixed(0)}千`
                        : `$${val}`
                    }
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--bg-elevated)', opacity: 0.45 }}
                    contentStyle={{
                      backgroundColor: 'var(--chart-tooltip-bg)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: '12px',
                      boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
                    }}
                    labelStyle={{ color: 'var(--text-secondary)', fontSize: '11px', marginBottom: '4px' }}
                    itemStyle={{ color: 'var(--text-primary)', fontSize: '12px' }}
                    labelFormatter={label => `${currentMonth + 1}月${label}日`}
                    formatter={(value: number, name: string) => {
                      const isExp = name.startsWith('exp_');
                      const displayName = isExp
                        ? name.replace('exp_', '')
                        : name === 'income'
                        ? '一般收入'
                        : name === 'stockIncome'
                        ? '股票收益'
                        : name;
                      return [`$${Math.abs(value).toLocaleString()}`, displayName];
                    }}
                  />
                  <ReferenceLine y={0} stroke="var(--border-strong)" />
                  <Bar dataKey="income" name="income" stackId="a" fill="#FB7185" radius={[0, 0, 0, 0]} maxBarSize={36} />
                  <Bar
                    dataKey="stockIncome"
                    name="stockIncome"
                    stackId="a"
                    fill="#F59E0B"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  />
                  {expenseCategories.map((cat, idx) => {
                    const colors = [
                      '#34D399',
                      '#2DD4BF',
                      '#38BDF8',
                      '#60A5FA',
                      '#818CF8',
                      '#A78BFA',
                      '#F472B6',
                      '#FB923C',
                    ];
                    return (
                      <Bar
                        key={cat}
                        dataKey={`exp_${cat}`}
                        name={`exp_${cat}`}
                        stackId="b"
                        fill={colors[idx % colors.length]}
                        radius={idx === 0 ? [0, 0, 4, 4] : [0, 0, 0, 0]}
                        maxBarSize={36}
                      />
                    );
                  })}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </CollapsibleSection>

      <AddTransactionModal
        isOpen={isAddTxOpen}
        onClose={() => setIsAddTxOpen(false)}
        onSubmit={onAddTransaction}
      />
    </div>
  );
};
