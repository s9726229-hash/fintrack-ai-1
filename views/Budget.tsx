import React, { useMemo, useState } from 'react';
import { Transaction, BudgetConfig, RecurringItem } from '../types';
import { BUDGET_CATEGORIES, BUDGET_EXCLUDED_CATEGORIES } from '../constants';
import { Card, Button, Input, Modal, Select } from '../components/ui';
import { AlertTriangle, Plus, TrendingUp, Wallet, Calendar, Pencil, ChevronDown, Sparkles } from 'lucide-react';
import { formatMoney } from '../services/format';
import {
  applyCategoryMigration,
  findLegacyExpenseCategories,
  REMOVE_BUDGET_ONLY,
} from '../services/categoryMigration';

interface BudgetProps {
  transactions: Transaction[];
  recurring?: RecurringItem[];
  budgets: BudgetConfig[];
  onUpdateBudgets: (budgets: BudgetConfig[]) => void;
  onMigrateCategories?: (actions: Record<string, string>, mergeBudgetLimits: boolean) => void;
}

const EXCLUDED_BUDGET_SET = new Set<string>(BUDGET_EXCLUDED_CATEGORIES);
const STANDARD_BUDGET_SET = new Set<string>(BUDGET_CATEGORIES);

export const Budget: React.FC<BudgetProps> = ({
  transactions,
  recurring = [],
  budgets,
  onUpdateBudgets,
  onMigrateCategories,
}) => {
  const [modalMode, setModalMode] = useState<'ADD' | 'EDIT' | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [editAmount, setEditAmount] = useState<string>('');
  const [showIdleBudgets, setShowIdleBudgets] = useState(false);

  // Legacy category unified cleanup modal state
  const [isCleanupOpen, setIsCleanupOpen] = useState(false);
  const [cleanupSelected, setCleanupSelected] = useState<Record<string, boolean>>({});
  const [cleanupActions, setCleanupActions] = useState<Record<string, string>>({});
  const [mergeIntoCore, setMergeIntoCore] = useState(false);

  const {
    categorySpend,
    totalBudgetLimit,
    trackedSpend,
    largeExpenses,
    totalMonthExpense,
    daysRemaining,
    currentMonthNumber,
  } = useMemo(() => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);

    const catSpend: Record<string, number> = {};

    const monthTransactions = transactions.filter(t => {
      if (t.type !== 'EXPENSE') return false;
      const tDate = new Date(t.date);
      return tDate >= startOfMonth && tDate <= now;
    });

    monthTransactions.forEach(t => {
      catSpend[t.category] = (catSpend[t.category] || 0) + t.amount;
    });

    let trackedSpendSum = 0;
    let totalLimitSum = 0;
    budgets.forEach(b => {
      if (b.limit > 0) {
        totalLimitSum += b.limit;
        trackedSpendSum += catSpend[b.category] || 0;
      }
    });

    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const large = transactions
      .filter(
        t =>
          t.type === 'EXPENSE' &&
          new Date(t.date) >= thirtyDaysAgo &&
          !EXCLUDED_BUDGET_SET.has(t.category) &&
          !t.note?.includes('Auto-Executed')
      )
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    const totalMonthExp = Object.values(catSpend).reduce((sum, v) => sum + v, 0);

    return {
      categorySpend: catSpend,
      totalBudgetLimit: totalLimitSum,
      trackedSpend: trackedSpendSum,
      largeExpenses: large,
      totalMonthExpense: totalMonthExp,
      daysRemaining: remainingDays,
      currentMonthNumber: now.getMonth() + 1,
    };
  }, [transactions, budgets]);

  // 所有已設定預算上限 (>0) 的分類，依使用率由高到低排序
  const configuredBudgets = useMemo(() => {
    return budgets
      .filter(b => b.limit > 0)
      .map(b => {
        const spent = categorySpend[b.category] || 0;
        const percent = (spent / b.limit) * 100;
        return {
          category: b.category,
          limit: b.limit,
          spent,
          remaining: b.limit - spent,
          percent,
          isCustom: !STANDARD_BUDGET_SET.has(b.category),
        };
      })
      .sort((a, b) => b.percent - a.percent || b.spent - a.spent);
  }, [budgets, categorySpend]);

  // 主區：本月有支出的預算；若當月全數都是 0%（例如月初 1 號），則直接全部顯示
  const activeBudgets = useMemo(
    () => configuredBudgets.filter(b => b.spent > 0),
    [configuredBudgets]
  );
  const idleBudgets = useMemo(
    () => configuredBudgets.filter(b => b.spent === 0),
    [configuredBudgets]
  );
  const primaryBudgets = activeBudgets.length > 0 ? activeBudgets : configuredBudgets;
  const collapsibleIdleBudgets = activeBudgets.length > 0 ? idleBudgets : [];

  // 跨「預算 + 歷史支出 + 固定收支」偵測舊版／非標準分類
  const legacyCategories = useMemo(
    () => findLegacyExpenseCategories(budgets, transactions, recurring, categorySpend),
    [budgets, transactions, recurring, categorySpend]
  );

  const configuredSet = useMemo(
    () => new Set(configuredBudgets.map(b => b.category)),
    [configuredBudgets]
  );

  // 本月有消費 (>0) 但尚未設定預算的類別
  const unbudgetedSpentCategories = useMemo(() => {
    return Object.entries(categorySpend)
      .filter(
        ([cat, amount]) =>
          amount > 0 && !configuredSet.has(cat) && !EXCLUDED_BUDGET_SET.has(cat)
      )
      .map(([category, spent]) => ({ category, spent }))
      .sort((a, b) => b.spent - a.spent);
  }, [categorySpend, configuredSet]);

  const availableNewCategories = useMemo(() => {
    const unsetStandard = BUDGET_CATEGORIES.filter(c => !configuredSet.has(c));
    const unsetExtras = unbudgetedSpentCategories
      .map(u => u.category)
      .filter(c => !STANDARD_BUDGET_SET.has(c));
    return [...unsetStandard, ...unsetExtras];
  }, [configuredSet, unbudgetedSpentCategories]);

  // "其他" 分類佔比過高提示（>20%）
  const otherSpend = categorySpend['其他'] || 0;
  const otherRatio = totalMonthExpense > 0 ? otherSpend / totalMonthExpense : 0;
  const isOtherRatioHigh = otherRatio > 0.2;

  const openAddModal = (presetCategory?: string) => {
    const target = presetCategory || availableNewCategories[0] || '';
    if (!target) return;
    setSelectedCategory(target);
    setEditAmount('');
    setModalMode('ADD');
  };

  const openEditModal = (category: string, currentLimit: number) => {
    setSelectedCategory(category);
    setEditAmount(currentLimit > 0 ? String(currentLimit) : '');
    setModalMode('EDIT');
  };

  const openCleanupModal = () => {
    const initialSelected: Record<string, boolean> = {};
    const initialActions: Record<string, string> = {};
    legacyCategories.forEach(item => {
      initialSelected[item.category] = true;
      initialActions[item.category] = item.suggestedAction;
    });
    setCleanupSelected(initialSelected);
    setCleanupActions(initialActions);
    setMergeIntoCore(false);
    setIsCleanupOpen(true);
  };

  const selectedCleanupCount = useMemo(
    () => legacyCategories.filter(item => cleanupSelected[item.category]).length,
    [legacyCategories, cleanupSelected]
  );

  const handleConfirmCleanup = () => {
    const actionsToRun: Record<string, string> = {};
    legacyCategories.forEach(item => {
      if (cleanupSelected[item.category]) {
        actionsToRun[item.category] = cleanupActions[item.category] || item.suggestedAction;
      }
    });

    if (Object.keys(actionsToRun).length === 0) {
      setIsCleanupOpen(false);
      return;
    }

    if (onMigrateCategories) {
      onMigrateCategories(actionsToRun, mergeIntoCore);
    } else {
      const result = applyCategoryMigration({
        budgets,
        transactions,
        recurring,
        actions: actionsToRun,
        mergeBudgetLimits: mergeIntoCore,
      });
      onUpdateBudgets(result.budgets);
    }
    setIsCleanupOpen(false);
  };

  const handleSaveBudget = () => {
    if (!selectedCategory) return;
    const limit = parseInt(editAmount, 10);
    if (isNaN(limit) || limit < 0) return;

    const nextBudgets = budgets.filter(b => b.category !== selectedCategory);
    if (limit > 0) {
      nextBudgets.push({ category: selectedCategory, limit });
    }
    onUpdateBudgets(nextBudgets);
    setModalMode(null);
  };

  const handleRemoveBudget = () => {
    if (!selectedCategory) return;
    onUpdateBudgets(budgets.filter(b => b.category !== selectedCategory));
    setModalMode(null);
  };

  const totalPercent = totalBudgetLimit > 0 ? (trackedSpend / totalBudgetLimit) * 100 : 0;
  const totalRemaining = totalBudgetLimit - trackedSpend;
  const dailyAllowance = totalRemaining > 0 ? Math.floor(totalRemaining / daysRemaining) : 0;

  const totalBarColor =
    totalPercent > 100
      ? 'bg-[var(--gain)]'
      : totalPercent >= 80
      ? 'bg-[var(--warn)]'
      : 'bg-[var(--loss)]';

  const renderBudgetCard = (item: (typeof configuredBudgets)[number]) => {
    const isOver = item.percent > 100;
    const isWarn = item.percent >= 80 && !isOver;
    const barColor = isOver
      ? 'bg-[var(--gain)]'
      : isWarn
      ? 'bg-[var(--warn)]'
      : 'bg-[var(--loss)]';
    const badgeStyle = isOver
      ? 'bg-[var(--gain-soft)] text-[var(--gain)] border-[var(--gain-border)]'
      : isWarn
      ? 'bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn-border)]'
      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]';

    return (
      <button
        key={item.category}
        type="button"
        onClick={() => openEditModal(item.category, item.limit)}
        className={`text-left bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] p-4 rounded-2xl border transition-all shadow-[var(--shadow-card)] group ${
          isOver
            ? 'border-[var(--gain-border)]'
            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <h4 className="font-semibold text-[var(--text-primary)] text-base truncate">
              {item.category}
            </h4>
            {item.isCustom && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] shrink-0">
                舊分類
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full border ${badgeStyle}`}
            >
              {item.percent.toFixed(0)}%
            </span>
            <Pencil
              size={13}
              className="text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity"
            />
          </div>
        </div>

        <div className="h-1.5 w-full bg-[var(--bg-elevated)] rounded-full overflow-hidden mb-3">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
            style={{ width: `${Math.min(item.percent, 100)}%` }}
          />
        </div>

        <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
          <span className="text-[var(--text-secondary)]">
            {formatMoney(item.spent)}{' '}
            <span className="text-[var(--text-muted)]">/ {formatMoney(item.limit)}</span>
          </span>
          {item.remaining >= 0 ? (
            <span className="text-[var(--text-muted)]">剩 {formatMoney(item.remaining)}</span>
          ) : (
            <span className="text-[var(--gain)] font-semibold">
              超支 {formatMoney(Math.abs(item.remaining))}
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <div>
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            預算與分析
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            與收支記帳共用 9 大消費分類 • 追蹤剩餘額度與大額消費
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {legacyCategories.length > 0 && (
            <Button variant="secondary" onClick={openCleanupModal} className="px-3 md:px-3.5 text-xs md:text-sm">
              <Sparkles size={14} className="text-[var(--warn)]" />
              <span>整理舊分類 ({legacyCategories.length})</span>
            </Button>
          )}
          {availableNewCategories.length > 0 && (
            <Button onClick={() => openAddModal()} className="px-3.5 md:px-4">
              <Plus size={16} />
              <span>新增預算</span>
            </Button>
          )}
        </div>
      </div>

      {/* SECTION 1: Overall Budget Health */}
      <Card className="p-5 md:p-6">
        {totalBudgetLimit > 0 ? (
          <>
            <div className="flex flex-wrap justify-between items-end gap-3 mb-3">
              <div>
                <div className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5 mb-1">
                  <Wallet size={14} className="text-[var(--accent-text)]" />
                  <span>{currentMonthNumber} 月總預算執行率（已追蹤 {configuredBudgets.length} 類）</span>
                </div>
                <div className="text-2xl md:text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] tabular-nums">
                  {formatMoney(trackedSpend)}{' '}
                  <span className="text-sm md:text-base text-[var(--text-muted)] font-normal">
                    / {formatMoney(totalBudgetLimit)}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-sm font-bold tabular-nums ${
                    totalPercent > 100
                      ? 'bg-[var(--gain-soft)] text-[var(--gain)]'
                      : totalPercent >= 80
                      ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                      : 'bg-[var(--loss-soft)] text-[var(--loss)]'
                  }`}
                >
                  {totalPercent.toFixed(1)}%
                </span>
              </div>
            </div>

            <div className="h-2 w-full bg-[var(--bg-elevated)] rounded-full overflow-hidden">
              <div
                className={`h-full ${totalBarColor} rounded-full transition-all duration-500`}
                style={{ width: `${Math.min(totalPercent, 100)}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 mt-3.5 pt-3 border-t border-[var(--border-subtle)] text-xs">
              <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                <Calendar size={13} className="text-[var(--text-muted)]" />
                <span>本月剩餘 {daysRemaining} 天</span>
              </span>
              {totalRemaining >= 0 ? (
                <span className="text-[var(--text-secondary)] tabular-nums">
                  剩餘{' '}
                  <strong className="text-[var(--text-primary)] font-semibold">
                    {formatMoney(totalRemaining)}
                  </strong>
                  {' · '}日均可用{' '}
                  <strong className="text-[var(--loss)] font-semibold">
                    {formatMoney(dailyAllowance)}/天
                  </strong>
                </span>
              ) : (
                <span className="text-[var(--gain)] font-semibold tabular-nums">
                  已超支 {formatMoney(Math.abs(totalRemaining))}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 py-2">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">尚未設定分類預算</h3>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                挑選你想控管的變動消費（例如餐飲、購物、娛樂），即可追蹤每月進度與日均可用額度。
              </p>
            </div>
            {availableNewCategories.length > 0 && (
              <Button onClick={() => openAddModal()} className="shrink-0">
                <Plus size={15} />
                <span>設定第一個預算</span>
              </Button>
            )}
          </div>
        )}
      </Card>

      {/* Lightweight "其他" category alert */}
      {isOtherRatioHigh && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[var(--warn-soft)] border border-[var(--warn-border)] text-xs text-[var(--warn)]">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle size={15} className="shrink-0" />
            <span>
              本月「其他」支出 {formatMoney(otherSpend)}（佔 {(otherRatio * 100).toFixed(0)}%），建議細分歸類讓預算更準確。
            </span>
          </div>
        </div>
      )}

      {/* SECTION 2: Active Tracked Budgets */}
      {primaryBudgets.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {activeBudgets.length > 0 ? '本月已動用預算（依使用率排序）' : '已追蹤預算'}
            </h3>
            <span className="text-xs text-[var(--text-muted)]">點擊卡片可調整或移除</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
            {primaryBudgets.map(renderBudgetCard)}
          </div>
        </div>
      )}

      {/* SECTION 2.5: Idle (0%) Budgets — Collapsed by default */}
      {collapsibleIdleBudgets.length > 0 && (
        <Card className="p-0 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowIdleBudgets(v => !v)}
            aria-expanded={showIdleBudgets}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 md:px-5 text-left hover:bg-[var(--bg-surface-hover)] transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                本月尚無支出（0%）的預算
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] tabular-nums">
                {collapsibleIdleBudgets.length} 項
              </span>
            </div>
            <ChevronDown
              size={16}
              className={`text-[var(--text-muted)] shrink-0 transition-transform duration-200 ${
                showIdleBudgets ? 'rotate-180' : ''
              }`}
            />
          </button>
          {showIdleBudgets && (
            <div className="px-4 pb-4 md:px-5 md:pb-5 pt-3 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 animate-fade-in">
              {collapsibleIdleBudgets.map(renderBudgetCard)}
            </div>
          )}
        </Card>
      )}

      {/* SECTION 3: Unbudgeted Categories WITH Spending This Month */}
      {unbudgetedSpentCategories.length > 0 && (
        <Card className="p-4 md:p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              本月未設預算支出
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">點擊可快速設上限</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {unbudgetedSpentCategories.map(item => (
              <button
                key={item.category}
                type="button"
                onClick={() => openAddModal(item.category)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs transition-colors"
              >
                <span className="font-medium text-[var(--text-primary)]">{item.category}</span>
                <span className="tabular-nums text-[var(--text-secondary)]">
                  {formatMoney(item.spent)}
                </span>
                <span className="text-[var(--accent-text)] font-medium flex items-center gap-0.5">
                  <Plus size={12} />
                  設預算
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* SECTION 4: Top 5 Large Single Expenses (Last 30 Days) */}
      <Card className="p-5 md:p-6">
        <div className="flex items-baseline justify-between gap-2 flex-wrap mb-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <TrendingUp size={15} className="text-[var(--accent-text)]" />
            <span>近 30 天前 5 大單筆消費</span>
          </h3>
          <span className="text-xs text-[var(--text-muted)]">排除投資、還款與固定自動扣款</span>
        </div>

        <div className="space-y-2">
          {largeExpenses.length > 0 ? (
            largeExpenses.map(t => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-4 px-3.5 py-2.5 bg-[var(--bg-elevated)] rounded-xl border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                    {t.item}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                    {t.date} · {t.category}
                  </div>
                </div>
                <div className="font-semibold text-[var(--loss)] text-sm tabular-nums shrink-0">
                  -{formatMoney(t.amount)}
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-8 text-[var(--text-muted)] text-xs border border-dashed border-[var(--border-subtle)] rounded-xl">
              近 30 天無非固定大額消費紀錄
            </div>
          )}
        </div>
      </Card>

      {/* Add / Edit Budget Modal */}
      <Modal
        isOpen={modalMode !== null}
        onClose={() => setModalMode(null)}
        title={modalMode === 'EDIT' ? `編輯「${selectedCategory}」預算` : '新增分類預算'}
      >
        <div className="space-y-4">
          {modalMode === 'ADD' && (
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1.5">選擇分類</label>
              <Select
                aria-label="選擇預算分類"
                value={selectedCategory}
                onChange={e => setSelectedCategory(e.target.value)}
                className="h-11"
              >
                {availableNewCategories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                    {categorySpend[cat] ? `（本月已花 ${formatMoney(categorySpend[cat])}）` : ''}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
              每月預算上限 (TWD)
            </label>
            <Input
              type="number"
              aria-label="每月預算上限"
              value={editAmount}
              onChange={e => setEditAmount(e.target.value)}
              autoFocus
              placeholder="例如：12000"
              className="text-lg h-11"
            />
            <p className="text-xs text-[var(--text-muted)] mt-1.5">
              設定為 0 或點擊移除即可取消此分類的預算追蹤。
            </p>
          </div>

          <div className="flex gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalMode(null)} className="flex-1">
              取消
            </Button>
            {modalMode === 'EDIT' && (
              <Button variant="danger" onClick={handleRemoveBudget} className="shrink-0">
                移除預算
              </Button>
            )}
            <Button onClick={handleSaveBudget} disabled={!selectedCategory || !editAmount} className="flex-1">
              確認儲存
            </Button>
          </div>
        </div>
      </Modal>

      {/* Unified Legacy Category Cleanup Modal (Budgets + Transactions + Recurring) */}
      <Modal
        isOpen={isCleanupOpen}
        onClose={() => setIsCleanupOpen(false)}
        title="整理舊分類（同步預算與收支）"
      >
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            以下分類不在目前的 9 大消費標準分類內。選擇歸併目標後，會一次同步更新
            <strong className="text-[var(--text-primary)]">預算設定、歷史支出紀錄與固定收支規則</strong>
            ，讓全站分類完全對齊。
          </p>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {legacyCategories.map(item => {
              const checked = !!cleanupSelected[item.category];
              const actionValue = cleanupActions[item.category] || item.suggestedAction;
              return (
                <div
                  key={item.category}
                  className={`px-3.5 py-3 rounded-xl border transition-colors ${
                    checked
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={e =>
                          setCleanupSelected(prev => ({ ...prev, [item.category]: e.target.checked }))
                        }
                        className="mt-1 rounded shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5 flex-wrap">
                          <span className="whitespace-nowrap">{item.category}</span>
                          {item.isNonConsumption && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--warn-soft)] text-[var(--warn)] whitespace-nowrap">
                              非消費預算
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums flex flex-wrap gap-x-2">
                          {item.budgetLimit > 0 && <span>預算 {formatMoney(item.budgetLimit)}</span>}
                          <span>{item.transactionCount} 筆歷史支出</span>
                          {item.recurringCount > 0 && <span>{item.recurringCount} 筆固定收支</span>}
                        </div>
                      </div>
                    </label>

                    <div className="w-full sm:w-44 shrink-0 pl-6 sm:pl-0">
                      <Select
                        aria-label={`${item.category} 歸併目標`}
                        value={actionValue}
                        disabled={!checked}
                        onChange={e =>
                          setCleanupActions(prev => ({ ...prev, [item.category]: e.target.value }))
                        }
                        className="py-1.5 text-xs"
                      >
                        <option value={REMOVE_BUDGET_ONLY}>僅移除預算</option>
                        {!item.isNonConsumption &&
                          BUDGET_CATEGORIES.map(cat => (
                            <option key={cat} value={cat}>
                              歸併至「{cat}」
                            </option>
                          ))}
                      </Select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={mergeIntoCore}
              onChange={e => setMergeIntoCore(e.target.checked)}
              className="rounded accent-blue-500"
            />
            <span>同時將舊分類的預算額度加總至目標分類</span>
          </label>

          <div className="flex gap-2 pt-2">
            <Button variant="secondary" onClick={() => setIsCleanupOpen(false)} className="flex-1">
              取消
            </Button>
            <Button
              onClick={handleConfirmCleanup}
              disabled={selectedCleanupCount === 0}
              className="flex-1"
            >
              套用整理 ({selectedCleanupCount})
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
