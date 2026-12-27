import React, { useMemo, useState } from 'react';
import { ChevronDown, CheckCircle2 } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Asset, RecurringItem } from '../../types';
import { InfoHint, Input, Select, Tabs } from '../ui';
import { formatMoney, formatMoneyCompact } from '../../services/format';
import { getElapsedLoanMonths } from '../../services/finance';
import {
  buildRecurringFromDebt,
  computeDebtPlanning,
  projectCashFlowRunway,
  simulatePrepayment,
  type PrepaymentMode,
} from '../../services/debtPlanning';

interface DebtPlanningPanelProps {
  assets: Asset[];
  recurring: RecurringItem[];
  defaultOpen?: boolean;
  onSyncDebtToRecurring?: (item: RecurringItem) => void;
}

type DebtTab = 'OVERVIEW' | 'RISK' | 'SIM';

export const DebtPlanningPanel: React.FC<DebtPlanningPanelProps> = ({
  assets,
  recurring,
  defaultOpen = true,
  onSyncDebtToRecurring,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const [activeDebtTab, setActiveDebtTab] = useState<DebtTab>('OVERVIEW');
  const [showStressTest, setShowStressTest] = useState(false);
  const [simDebtId, setSimDebtId] = useState<string>('');
  const [simAmount, setSimAmount] = useState<string>('');
  const [simMode, setSimMode] = useState<PrepaymentMode>('REDUCE_PAYMENT');
  const [horizonMonths, setHorizonMonths] = useState<6 | 12 | 18>(18);
  const [stressAmount, setStressAmount] = useState<string>('');
  const [stressStartMonth, setStressStartMonth] = useState<string>(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [stressSpan, setStressSpan] = useState<string>('1');

  const planning = useMemo(() => computeDebtPlanning(assets, recurring), [assets, recurring]);

  const debtMetaById = useMemo(() => {
    const map = new Map<string, { interestRate?: number; remainingMonths: number | null }>();
    const now = new Date();
    planning.debts.forEach(d => {
      let remainingMonths: number | null = null;
      if (d.termYears && d.termYears > 0) {
        const totalMonths = Math.round(d.termYears * 12);
        const elapsed = (d.startDate ? getElapsedLoanMonths(d.startDate, now) : 0) ?? 0;
        remainingMonths = Math.max(0, totalMonths - elapsed);
      }
      map.set(d.id, { interestRate: d.interestRate, remainingMonths });
    });
    return map;
  }, [planning.debts]);

  const cashProjection = useMemo(() => {
    const parsedAmt = parseFloat(stressAmount);
    const parsedSpan = Math.max(1, Math.min(12, Math.round(parseFloat(stressSpan) || 1)));
    const plannedEvents =
      Number.isFinite(parsedAmt) && parsedAmt > 0 && stressStartMonth
        ? [{ id: 'stress-1', label: '階段性大額支出', amount: parsedAmt, startMonth: stressStartMonth, months: parsedSpan }]
        : [];
    return projectCashFlowRunway({
      assets,
      recurring,
      months: horizonMonths,
      plannedEvents,
      includeEstimatedDividends: true,
    });
  }, [assets, recurring, horizonMonths, stressAmount, stressStartMonth, stressSpan]);

  const prepaySimulation = useMemo(() => {
    const debt = planning.debts.find(d => d.id === simDebtId);
    return simulatePrepayment(debt, parseFloat(simAmount), new Date(), simMode);
  }, [simDebtId, simAmount, simMode, planning.debts]);

  if (planning.allDebtPayments.length === 0) {
    return null;
  }

  const minAccountMonths =
    planning.accountChecks.length > 0 ? planning.accountChecks[0].monthsCovered : null;
  const minGraceLeft =
    planning.graceImpacts.length > 0
      ? Math.min(...planning.graceImpacts.map(g => g.monthsLeft))
      : null;

  const pressureRatio =
    planning.fixedIncome > 0 ? (planning.totalMonthlyPayment / planning.fixedIncome) * 100 : null;

  return (
    <section className="border-y border-[var(--border-subtle)] py-3 space-y-3">
      {/* 標題與展開收合 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            className="flex items-center gap-1.5 text-left min-h-[36px] text-sm font-semibold text-[var(--text-primary)] tracking-tight"
          >
            <span>債務與規劃</span>
            <ChevronDown
              size={16}
              className={`text-[var(--text-muted)] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </button>
          <InfoHint label="債務規劃計算說明">
            <div className="space-y-1.5">
              <p>
                <strong>現金跑道公式：</strong>流動現金（{formatMoney(planning.liquidCash)}）÷ 每月固定現金缺口（固定總支出{' '}
                {formatMoney(planning.effectiveFixedExpense)} − 固定月收入 {formatMoney(planning.fixedIncome)}）。
              </p>
              <p>
                採計啟用中之固定收支月均值（固定支出 {formatMoney(planning.fixedExpense)}
                {planning.unlinkedDebtMonthly > 0
                  ? ` ＋ 未列於固定收支之貸款月付 ${formatMoney(planning.unlinkedDebtMonthly)}`
                  : ''}
                ，年繳按 ÷12 攤提
                {planning.totalJump > 0 ? `；寬限後加計月付跳升 ${formatMoney(planning.totalJump)}` : ''}）。
              </p>
              {planning.excludedInterestDebts.length > 0 && (
                <p>
                  <strong>未計入利息：</strong>
                  {planning.excludedInterestDebts.map(ex => `${ex.name}（${ex.reason}）`).join('、')}
                </p>
              )}
            </div>
          </InfoHint>
        </div>
      </div>

      {/* 一行彙總：月繳總額・利息／月・寬限倒數・最短扣款剩餘月數 */}
      <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-xs tabular-nums text-[var(--text-secondary)]">
        <span>
          月繳 <strong className="text-[var(--text-primary)]">{formatMoney(planning.totalMonthlyPayment)}</strong>
        </span>
        {planning.monthlyInterest > 0 && (
          <>
            <span className="text-[var(--text-muted)]">·</span>
            <span>
              利息{' '}
              <strong
                className={
                  planning.fixedIncome > 0 && planning.monthlyInterest / planning.fixedIncome > 0.3
                    ? 'text-[var(--warn)]'
                    : 'text-[var(--text-primary)]'
                }
              >
                {formatMoney(planning.monthlyInterest)}/月
              </strong>
            </span>
          </>
        )}
        {minGraceLeft !== null && (
          <>
            <span className="text-[var(--text-muted)]">·</span>
            <span>
              寬限剩{' '}
              <strong className={minGraceLeft < 12 ? 'text-[var(--warn)]' : 'text-[var(--text-primary)]'}>
                {minGraceLeft} 月
              </strong>
            </span>
          </>
        )}
        {minAccountMonths !== null && (
          <>
            <span className="text-[var(--text-muted)]">·</span>
            <span>
              扣款最短{' '}
              <strong
                className={
                  minAccountMonths < 6
                    ? 'text-[var(--gain)]'
                    : minAccountMonths < 12
                    ? 'text-[var(--warn)]'
                    : 'text-[var(--text-primary)]'
                }
              >
                {minAccountMonths} 月
              </strong>
            </span>
          </>
        )}
      </div>

      {open && (
        <div className="space-y-3 animate-fade-in">
          <Tabs
            options={[
              { value: 'OVERVIEW' as DebtTab, label: '還款總覽' },
              { value: 'RISK' as DebtTab, label: '風險與帳戶' },
              { value: 'SIM' as DebtTab, label: '提前還款' },
            ]}
            active={activeDebtTab}
            onChange={setActiveDebtTab}
          />

          {activeDebtTab === 'OVERVIEW' && (
            <div className="space-y-3">
              {pressureRatio !== null && (
                <div className="flex items-center justify-between gap-2 flex-wrap text-xs tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    還款壓力：每月應繳 <strong className="text-[var(--text-primary)]">{formatMoney(planning.totalMonthlyPayment)}</strong> ÷ 固定收入{' '}
                    <strong className="text-[var(--text-primary)]">{formatMoney(planning.fixedIncome)}</strong>
                  </span>
                  <span
                    className={`font-bold ${
                      pressureRatio > 40
                        ? 'text-[var(--gain)]'
                        : pressureRatio > 30
                        ? 'text-[var(--warn)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {pressureRatio.toFixed(1)}%
                  </span>
                </div>
              )}

              {planning.unlinkedDebts.length > 0 ? (
                <div
                  role="alert"
                  className="bg-[var(--warn-soft)] border border-[var(--warn-border)] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap"
                >
                  <span className="text-xs font-medium text-[var(--warn)]">
                    {planning.unlinkedDebts.length} 筆貸款尚未加入固定收支
                  </span>
                  {onSyncDebtToRecurring && (
                    <button
                      type="button"
                      onClick={() => {
                        planning.unlinkedDebts.forEach(d => {
                          onSyncDebtToRecurring(buildRecurringFromDebt(d));
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold whitespace-nowrap hover:bg-[var(--btn-primary-hover)] transition-colors"
                    >
                      一鍵同步貸款月付至固定收支
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-[var(--loss)]">
                  <CheckCircle2 size={13} className="shrink-0" />
                  <span>貸款月付皆已同步至固定收支</span>
                </div>
              )}

              {/* 逐筆貸款平放清單：名稱｜利率・剩餘期數｜月付 */}
              <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {planning.allDebtPayments.map(debt => {
                  const meta = debtMetaById.get(debt.id);
                  return (
                    <div
                      key={debt.id}
                      className="min-h-[52px] flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-sm text-[var(--text-primary)] truncate">
                            {debt.name}
                          </span>
                          {debt.graceMonthsLeft !== null && (
                            <span className="text-[10px] font-semibold text-[var(--warn)] whitespace-nowrap shrink-0">
                              寬限 {debt.graceMonthsLeft} 月
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5 truncate">
                          {meta?.interestRate !== undefined ? `利率 ${meta.interestRate}%` : '未設利率'}
                          {meta?.remainingMonths !== null && meta?.remainingMonths !== undefined
                            ? ` · 剩 ${meta.remainingMonths} 期`
                            : ''}
                          {debt.graceMonthsLeft !== null && debt.postGracePayment > 0
                            ? ` · 寬限後 ${formatMoney(debt.postGracePayment)}`
                            : ''}
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <span className="font-semibold text-sm text-[var(--gain)] whitespace-nowrap">
                          {debt.estimatedPayment > 0 ? `${formatMoney(debt.estimatedPayment)}/月` : '未設定'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 吸收原「利息成本」分頁：只留一行利息彙總 + ⓘ 明細 */}
              {planning.monthlyInterest > 0 && (
                <div className="flex items-center justify-between gap-2 pt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                  <div className="flex items-center gap-1">
                    <span>年息預估約 {formatMoney(planning.monthlyInterest * 12)}</span>
                    <InfoHint label="各筆利息明細">
                      <div className="space-y-1">
                        {planning.interestItems.map(i => (
                          <div key={i.name} className="flex items-center justify-between gap-4">
                            <span>
                              {i.name}（{i.interestRate}%）
                            </span>
                            <span className="tabular-nums text-[var(--gain)] font-medium">
                              {formatMoney(i.monthly)}/月
                            </span>
                          </div>
                        ))}
                      </div>
                    </InfoHint>
                  </div>
                  {planning.fixedIncome > 0 && (
                    <span className="text-[var(--text-muted)]">
                      佔固定收入 {((planning.monthlyInterest / planning.fixedIncome) * 100).toFixed(1)}%
                    </span>
                  )}
                </div>
              )}

              {planning.overpayments.length > 0 && (
                <div className="text-xs text-[var(--loss)] space-y-1">
                  {planning.overpayments.map(o => (
                    <p key={o.recId}>
                      ✓ 「{o.debtName}」每月多還 <strong className="tabular-nums">{formatMoney(o.diff)}</strong> 加速降本金
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeDebtTab === 'RISK' && (
            <div className="space-y-4 animate-fade-in">
              {/* 寬限衝擊（有寬限期才顯示） */}
              {planning.graceImpacts.length > 0 && (
                <div className="space-y-1.5">
                  {planning.graceImpacts.map(g => (
                    <div
                      key={g.name}
                      className="bg-[var(--warn-soft)] border border-[var(--warn-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--text-primary)] leading-relaxed tabular-nums"
                    >
                      「{g.name}」寬限至 {g.graceEnd.getFullYear()}-{String(g.graceEnd.getMonth() + 1).padStart(2, '0')}（剩 {g.monthsLeft} 月），月付 {formatMoney(g.current)} →{' '}
                      <strong className="text-[var(--gain)]">{formatMoney(g.after)}</strong>（+{formatMoney(g.jump)}）
                    </div>
                  ))}
                </div>
              )}

              {/* 未來現金跑道預測 */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">現金安全預測</span>
                    <InfoHint label="現金跑道公式">
                      公式：流動現金（{formatMoney(planning.liquidCash)}）÷ 每月固定缺口（固定總支出{' '}
                      {formatMoney(planning.effectiveFixedExpense)} − 固定收入 {formatMoney(planning.fixedIncome)}），含貸款月付與預估股息。
                    </InfoHint>
                  </div>
                  <div className="flex items-center gap-1">
                    {([6, 12, 18] as const).map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setHorizonMonths(m)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                          horizonMonths === m
                            ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {m}月
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 text-xs tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    最低預估現金{' '}
                    <strong className={cashProjection.minCash < 0 ? 'text-[var(--gain)]' : 'text-[var(--text-primary)]'}>
                      {formatMoney(cashProjection.minCash)}
                    </strong>
                    {cashProjection.minCashMonth ? `（${cashProjection.minCashMonth}）` : ''}
                  </span>
                  <span className={cashProjection.firstNegativeMonth ? 'text-[var(--gain)] font-semibold' : 'text-[var(--loss)] font-medium'}>
                    {cashProjection.firstNegativeMonth ? `${cashProjection.firstNegativeMonth} 轉負` : `${horizonMonths} 月安全`}
                  </span>
                </div>

                <div className="h-36 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={cashProjection.points} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                        tickLine={false}
                        axisLine={false}
                        minTickGap={24}
                      />
                      <YAxis
                        tickFormatter={v => formatMoneyCompact(Number(v))}
                        tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                        tickLine={false}
                        axisLine={false}
                        width={52}
                      />
                      <ReferenceLine y={0} stroke="var(--gain)" strokeDasharray="3 3" />
                      <Tooltip
                        formatter={(val: any) => [formatMoney(Number(val)), '月底預估現金']}
                        contentStyle={{
                          backgroundColor: 'var(--chart-tooltip-bg)',
                          borderColor: 'var(--border-strong)',
                          borderRadius: '0.75rem',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="endingCash"
                        stroke={cashProjection.minCash < 0 ? 'var(--gain)' : 'var(--text-primary)'}
                        strokeWidth={2}
                        fill={cashProjection.minCash < 0 ? 'var(--gain-soft)' : 'var(--accent-soft)'}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  公式：流動現金 {formatMoney(planning.liquidCash)} ÷（固定支出 {formatMoney(planning.effectiveFixedExpense)} − 固定收入 {formatMoney(planning.fixedIncome)}）
                </p>

                {/* 摺疊式大額支出壓力測試 */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowStressTest(prev => !prev)}
                    aria-expanded={showStressTest}
                    className="flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline min-h-[36px]"
                  >
                    <span>階段性大額支出壓力測試</span>
                    <ChevronDown size={14} className={`transition-transform ${showStressTest ? 'rotate-180' : ''}`} />
                  </button>
                  {showStressTest && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 animate-fade-in">
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] mb-1">總支出金額</label>
                        <Input
                          type="number"
                          aria-label="壓力測試大額支出金額"
                          placeholder="例：200000"
                          value={stressAmount}
                          onChange={e => setStressAmount(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] mb-1">開始月份</label>
                        <Input
                          type="month"
                          aria-label="壓力測試開始月份"
                          value={stressStartMonth}
                          onChange={e => setStressStartMonth(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] mb-1">分攤月數</label>
                        <Select
                          aria-label="壓力測試分攤月數"
                          value={stressSpan}
                          onChange={e => setStressSpan(e.target.value)}
                        >
                          <option value="1">單月一次</option>
                          <option value="3">分 3 個月</option>
                          <option value="6">分 6 個月</option>
                          <option value="12">分 12 個月</option>
                        </Select>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 扣款帳戶監控（平放清單，只給最短者警示色點） */}
              <div className="border-t border-[var(--border-subtle)] pt-3 space-y-1.5">
                <div className="text-xs font-semibold text-[var(--text-primary)]">扣款帳戶</div>
                {planning.accountChecks.length > 0 ? (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {planning.accountChecks.map((a, idx) => {
                      const isShortestWarning = idx === 0 && a.monthsCovered < 12;
                      return (
                        <div
                          key={a.accountName}
                          className="min-h-[48px] flex items-center justify-between gap-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {isShortestWarning && (
                                <span
                                  aria-hidden="true"
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    a.monthsCovered < 6 ? 'bg-[var(--gain)]' : 'bg-[var(--warn)]'
                                  }`}
                                />
                              )}
                              <span className="font-medium text-sm text-[var(--text-primary)] truncate">
                                {a.accountName}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] tabular-nums truncate mt-0.5">
                              月扣 {formatMoney(a.totalPay)}（{a.debtNames.join('、')}）
                            </div>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <div className="text-sm font-semibold text-[var(--text-primary)]">
                              {formatMoney(a.balance)}
                            </div>
                            <div
                              className={`text-[11px] font-medium ${
                                a.monthsCovered < 6
                                  ? 'text-[var(--gain)]'
                                  : a.monthsCovered < 12
                                  ? 'text-[var(--warn)]'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              可扣 {a.monthsCovered} 個月
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    編輯貸款指定「每月扣款帳戶」後，即可在此監控可扣月數。
                  </p>
                )}
              </div>
            </div>
          )}

          {activeDebtTab === 'SIM' && (
            <div className="space-y-3 animate-fade-in">
              <div className="inline-flex bg-[var(--bg-elevated)] p-1 rounded-xl border border-[var(--border-subtle)] gap-1">
                {([
                  ['REDUCE_PAYMENT', '降低月付'],
                  ['SHORTEN_TERM', '縮短期數'],
                ] as const).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSimMode(m)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      simMode === m
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2.5 flex-wrap">
                <Select
                  value={simDebtId}
                  onChange={e => setSimDebtId(e.target.value)}
                  className="flex-1 min-w-[140px]"
                >
                  <option value="">選擇貸款...</option>
                  {planning.debts
                    .filter(d => d.interestRate !== undefined && d.termYears)
                    .map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name}（{formatMoney(d.amount)}）
                      </option>
                    ))}
                </Select>
                <Input
                  type="number"
                  placeholder="提前還款金額"
                  aria-label="提前還款金額"
                  value={simAmount}
                  onChange={e => setSimAmount(e.target.value)}
                  className="flex-1 min-w-[140px]"
                />
              </div>
              {prepaySimulation ? (
                prepaySimulation.payoff ? (
                  <p className="text-sm text-[var(--loss)]">
                    此金額已足以清償「{prepaySimulation.debtName}」全部剩餘本金。
                  </p>
                ) : (
                  <div className="border-t border-[var(--border-subtle)] pt-3 text-sm text-[var(--text-primary)] space-y-1 leading-relaxed">
                    {prepaySimulation.mode === 'SHORTEN_TERM' ? (
                      <p>
                        維持月付 <span className="tabular-nums font-semibold">{formatMoney(prepaySimulation.postGraceNew)}</span>，剩餘期數從{' '}
                        <span className="tabular-nums">{prepaySimulation.oldMonths}</span> 期縮短至{' '}
                        <span className="font-bold text-[var(--loss)] tabular-nums">
                          {prepaySimulation.newMonths} 期
                        </span>
                        （提早 <strong className="text-[var(--loss)] tabular-nums">{prepaySimulation.monthsSaved} 個月</strong>）
                      </p>
                    ) : (
                      <>
                        <p>
                          「{prepaySimulation.debtName}」月付{' '}
                          <span className="tabular-nums">{formatMoney(prepaySimulation.currentMonthly)}</span> →{' '}
                          <span className="font-bold text-[var(--loss)] tabular-nums">
                            {formatMoney(prepaySimulation.newMonthly)}
                          </span>
                          （月省 <strong className="text-[var(--loss)] tabular-nums">{formatMoney(prepaySimulation.monthlySaved)}</strong>）
                        </p>
                        {prepaySimulation.inGrace && (
                          <p className="text-xs text-[var(--text-secondary)]">
                            寬限期後 {formatMoney(prepaySimulation.postGraceOld)} →{' '}
                            <span className="text-[var(--loss)] font-semibold tabular-nums">
                              {formatMoney(prepaySimulation.postGraceNew)}
                            </span>
                          </p>
                        )}
                      </>
                    )}
                    <p>
                      至清償為止總利息約可省下{' '}
                      <span className="font-bold text-[var(--loss)] tabular-nums">
                        {formatMoney(prepaySimulation.interestSaved)}
                      </span>
                    </p>
                  </div>
                )
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  選擇貸款並輸入金額，立即試算月付變化與可省總利息。
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
