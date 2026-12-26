import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, CreditCard, Target } from 'lucide-react';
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
import { Card, Input, Select } from '../ui';
import { formatMoney, formatMoneyCompact } from '../../services/format';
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

type DebtTab = 'OVERVIEW' | 'GRACE' | 'INTEREST' | 'ACCOUNT' | 'SIM';

export const DebtPlanningPanel: React.FC<DebtPlanningPanelProps> = ({
  assets,
  recurring,
  defaultOpen = true,
  onSyncDebtToRecurring,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const [activeDebtTab, setActiveDebtTab] = useState<DebtTab>('OVERVIEW');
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
  const runwayY = planning.runwayNow !== null ? planning.runwayNow / 12 : null;
  const effectiveRunwayY =
    runwayY !== null
      ? runwayY
      : planning.runwayAfter !== null && planning.totalJump > 0
      ? planning.runwayAfter / 12
      : null;

  const tiles: {
    tab: DebtTab;
    label: string;
    value: string;
    sub?: string;
    tone: 'red' | 'amber' | 'normal';
  }[] = [
    {
      tab: 'OVERVIEW',
      label: '總計應繳',
      value: `${formatMoney(planning.totalMonthlyPayment)}/月`,
      tone: 'normal',
    },
    {
      tab: 'INTEREST',
      label: '每月利息',
      value: planning.monthlyInterest > 0 ? formatMoney(planning.monthlyInterest) : '—',
      tone:
        planning.fixedIncome > 0 && planning.monthlyInterest / planning.fixedIncome > 0.3
          ? 'amber'
          : 'normal',
    },
    {
      tab: 'GRACE',
      label: '現金跑道',
      value: runwayY !== null ? `${runwayY.toFixed(1)} 年` : '無耗損',
      sub:
        planning.runwayAfter !== null && planning.totalJump > 0
          ? `寬限後 ${(planning.runwayAfter / 12).toFixed(1)} 年`
          : undefined,
      tone:
        effectiveRunwayY !== null && effectiveRunwayY < 1
          ? 'red'
          : effectiveRunwayY !== null && effectiveRunwayY < 3
          ? 'amber'
          : 'normal',
    },
    {
      tab: 'ACCOUNT',
      label: '扣款帳戶',
      value: minAccountMonths !== null ? `剩 ${minAccountMonths} 個月` : '未設定',
      tone:
        minAccountMonths !== null && minAccountMonths < 6
          ? 'red'
          : minAccountMonths !== null && minAccountMonths < 12
          ? 'amber'
          : 'normal',
    },
    {
      tab: 'GRACE',
      label: '寬限倒數',
      value: minGraceLeft !== null ? `${minGraceLeft} 個月` : '無',
      tone: minGraceLeft !== null && minGraceLeft < 12 ? 'amber' : 'normal',
    },
  ];

  return (
    <Card className="p-0 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 md:px-6 md:py-4 text-left hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[var(--warn-soft)] border border-[var(--warn-border)] text-[var(--warn)] flex items-center justify-center shrink-0">
            <Target size={16} />
          </div>
          <div className="min-w-0 flex items-baseline gap-2.5 flex-wrap">
            <h3 className="font-semibold text-[var(--text-primary)] text-sm md:text-base tracking-tight">
              債務與規劃
            </h3>
            <span className="text-xs text-[var(--text-muted)]">
              每月應繳 {formatMoney(planning.totalMonthlyPayment)} · 含寬限衝擊、扣款監控與提前還款試算
            </span>
          </div>
        </div>
        <ChevronDown
          size={18}
          className={`text-[var(--text-muted)] shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="px-4 pb-5 md:px-6 md:pb-6 border-t border-[var(--border-subtle)] pt-4 animate-fade-in">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 mb-4">
            {tiles.map((t, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setActiveDebtTab(t.tab)}
                aria-label={`${t.label} ${t.value}`}
                className={`text-left rounded-xl p-3 border transition-all cursor-pointer hover:border-[var(--border-strong)] ${
                  i === 4 ? 'col-span-2 md:col-span-1' : ''
                } ${
                  t.tone === 'red'
                    ? 'bg-[var(--gain-soft)] border-[var(--gain-border)]'
                    : t.tone === 'amber'
                    ? 'bg-[var(--warn-soft)] border-[var(--warn-border)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                }`}
              >
                <p className="text-[11px] text-[var(--text-muted)] mb-0.5">{t.label}</p>
                <p
                  className={`font-bold text-sm tabular-nums ${
                    t.tone === 'red'
                      ? 'text-[var(--gain)]'
                      : t.tone === 'amber'
                      ? 'text-[var(--warn)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {t.value}
                </p>
                {t.sub && <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{t.sub}</p>}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap bg-[var(--bg-elevated)] rounded-xl p-1 border border-[var(--border-subtle)] gap-1 mb-4">
            {(
              [
                ['OVERVIEW', '還款總覽'],
                ['GRACE', '寬限與跑道'],
                ['INTEREST', '利息成本'],
                ['ACCOUNT', '扣款帳戶'],
                ['SIM', '提前還款模擬'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setActiveDebtTab(k)}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                  activeDebtTab === k
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeDebtTab === 'OVERVIEW' && (
            <>
              {planning.fixedIncome > 0 && (
                <div className="mb-3 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 flex-wrap text-xs tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    還款壓力：每月應繳 <strong className="text-[var(--text-primary)]">{formatMoney(planning.totalMonthlyPayment)}</strong> ÷ 固定收入 <strong className="text-[var(--text-primary)]">{formatMoney(planning.fixedIncome)}</strong>
                  </span>
                  <span
                    className={`font-bold ${
                      planning.totalMonthlyPayment / planning.fixedIncome > 0.4
                        ? 'text-[var(--gain)]'
                        : planning.totalMonthlyPayment / planning.fixedIncome > 0.3
                        ? 'text-[var(--warn)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {((planning.totalMonthlyPayment / planning.fixedIncome) * 100).toFixed(1)}%
                  </span>
                </div>
              )}

              {planning.unlinkedDebts.length > 0 && (
                <div
                  role="alert"
                  className="mb-3 bg-[var(--warn-soft)] border border-[var(--warn-border)] rounded-xl px-4 py-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[var(--warn)]">
                      有 {planning.unlinkedDebts.length} 筆貸款尚未加入「固定收支」（已自動計入現金跑道支出）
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
                  <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {planning.unlinkedDebts
                      .map(d => `${d.name}（${formatMoney(d.monthlyPayment)}/月・每月 ${d.dayOfMonth} 日）`)
                      .join('、')}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {planning.allDebtPayments.map(debt => (
                  <div
                    key={debt.id}
                    className="flex items-center justify-between gap-2 bg-[var(--bg-elevated)] p-3.5 rounded-xl border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-xl bg-[var(--gain-soft)] flex items-center justify-center shrink-0">
                        <CreditCard size={14} className="text-[var(--gain)]" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-semibold text-[var(--text-primary)] text-sm whitespace-nowrap">{debt.name}</p>
                          {debt.graceMonthsLeft !== null && (
                            <div className="flex items-center gap-1 bg-[var(--warn-soft)] px-1.5 py-0.5 rounded-md border border-[var(--warn-border)] shrink-0">
                              <AlertTriangle size={10} className="text-[var(--warn)] shrink-0" />
                              <span className="text-[10px] font-semibold text-[var(--warn)] whitespace-nowrap">
                                寬限 {debt.graceMonthsLeft} 月
                              </span>
                            </div>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap mt-0.5">
                          總額: ${debt.amount.toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end text-right shrink-0">
                      <div className="flex items-baseline gap-1 whitespace-nowrap">
                        <span className="font-bold text-[var(--gain)] text-base tabular-nums">
                          {debt.estimatedPayment > 0 ? `$${debt.estimatedPayment.toLocaleString()}` : '未設定'}
                        </span>
                        {debt.estimatedPayment > 0 && (
                          <span className="text-[10px] text-[var(--text-muted)]">/月</span>
                        )}
                      </div>
                      {debt.graceMonthsLeft !== null && debt.postGracePayment > 0 && (
                        <span className="text-[11px] text-[var(--warn)] tabular-nums whitespace-nowrap">
                          寬限後 ${debt.postGracePayment.toLocaleString()}/月
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {planning.overpayments.length > 0 && (
                <div className="mt-4 bg-[var(--loss-soft)] border border-[var(--loss-border)] rounded-xl px-4 py-3 space-y-1">
                  {planning.overpayments.map(o => (
                    <p key={o.recId} className="text-xs text-[var(--loss)] leading-relaxed">
                      ✓ 你為「{o.debtName}」每月實際還款比最低應繳多{' '}
                      <span className="font-bold tabular-nums">{formatMoney(o.diff)}</span>
                      ，多出的部分正在加速清償本金。
                    </p>
                  ))}
                </div>
              )}
            </>
          )}

          {activeDebtTab === 'GRACE' && (
            <div className="space-y-4 animate-fade-in">
              {planning.graceImpacts.length > 0 ? (
                planning.graceImpacts.map(g => (
                  <div
                    key={g.name}
                    className="bg-[var(--warn-soft)] border border-[var(--warn-border)] rounded-xl px-4 py-3 text-sm text-[var(--text-primary)] leading-relaxed"
                  >
                    「{g.name}」寬限期至{' '}
                    <span className="text-[var(--warn)] font-semibold tabular-nums">
                      {g.graceEnd.getFullYear()}-{String(g.graceEnd.getMonth() + 1).padStart(2, '0')}
                    </span>
                    （剩 {g.monthsLeft} 個月），屆時月付{' '}
                    <span className="tabular-nums">{formatMoney(g.current)}</span> →{' '}
                    <span className="font-bold text-[var(--gain)] tabular-nums">{formatMoney(g.after)}</span>
                    （每月增加{' '}
                    <span className="font-bold text-[var(--gain)] tabular-nums">{formatMoney(g.jump)}</span>）。
                  </div>
                ))
              ) : (
                <p className="text-sm text-[var(--text-muted)]">目前沒有仍在寬限期的貸款。</p>
              )}
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-[var(--bg-elevated)] rounded-xl p-3.5 border border-[var(--border-subtle)]">
                  <p className="text-xs text-[var(--text-muted)] mb-1">每月固定結餘（現在）</p>
                  <p
                    className={`font-bold text-lg tabular-nums ${
                      planning.fixedBalance >= 0 ? 'text-[var(--loss)]' : 'text-[var(--gain)]'
                    }`}
                  >
                    {formatMoney(planning.fixedBalance)}
                  </p>
                </div>
                {planning.totalJump > 0 && (
                  <div className="bg-[var(--bg-elevated)] rounded-xl p-3.5 border border-[var(--border-subtle)]">
                    <p className="text-xs text-[var(--text-muted)] mb-1">寬限期結束後（預估）</p>
                    <p
                      className={`font-bold text-lg tabular-nums ${
                        planning.postGraceBalance >= 0 ? 'text-[var(--loss)]' : 'text-[var(--gain)]'
                      }`}
                    >
                      {formatMoney(planning.postGraceBalance)}
                    </p>
                  </div>
                )}
              </div>
              <div className="text-sm text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border-subtle)] pt-3">
                流動現金 <span className="tabular-nums text-[var(--text-primary)] font-medium">{formatMoney(planning.liquidCash)}</span>。
                {planning.runwayNow !== null ? (
                  <>
                    以目前固定結餘估算，現金跑道約{' '}
                    <span
                      className={`font-bold tabular-nums ${
                        planning.runwayNow < 12
                          ? 'text-[var(--gain)]'
                          : planning.runwayNow < 36
                          ? 'text-[var(--warn)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {(planning.runwayNow / 12).toFixed(1)} 年
                    </span>
                    {planning.runwayAfter !== null && planning.totalJump > 0 && (
                      <>
                        ；寬限期結束後將縮短為約{' '}
                        <span
                          className={`font-bold tabular-nums ${
                            planning.runwayAfter < 12
                              ? 'text-[var(--gain)]'
                              : planning.runwayAfter < 36
                              ? 'text-[var(--warn)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {(planning.runwayAfter / 12).toFixed(1)} 年
                        </span>
                      </>
                    )}
                    。
                  </>
                ) : planning.runwayAfter !== null && planning.totalJump > 0 ? (
                  <>
                    目前固定收支為正，但寬限期結束後固定結餘轉負，屆時現金跑道約{' '}
                    <span
                      className={`font-bold tabular-nums ${
                        planning.runwayAfter < 12
                          ? 'text-[var(--gain)]'
                          : planning.runwayAfter < 36
                          ? 'text-[var(--warn)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {(planning.runwayAfter / 12).toFixed(1)} 年
                    </span>
                    ，建議提前預留安全準備金。
                  </>
                ) : (
                  <>目前固定收支為正，現金不會因固定開銷而耗損。</>
                )}
              </div>
              <div className="bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5 text-[11px] text-[var(--text-secondary)] leading-relaxed tabular-nums">
                計算公式：流動現金（{formatMoney(planning.liquidCash)}）÷ 每月固定現金缺口（固定總支出 {formatMoney(planning.effectiveFixedExpense)} − 固定月收入 {formatMoney(planning.fixedIncome)}）。採計期間為啟用中之固定收支月均值（固定支出 {formatMoney(planning.fixedExpense)}{planning.unlinkedDebtMonthly > 0 ? ` ＋ 未列於固定收支之貸款月付 ${formatMoney(planning.unlinkedDebtMonthly)}` : ''}，年繳按 ÷12 攤提{planning.totalJump > 0 ? `；寬限期後再加計月付跳升 ${formatMoney(planning.totalJump)}` : ''}）。
              </div>

              {/* 未來 6–18 個月現金安全預測曲線 ＋ 階段性大額支出壓力測試 */}
              <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      未來現金安全預測
                    </h4>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      整合固定收支（含年繳）、寬限期跳升與預估股息
                    </p>
                  </div>
                  <div className="flex items-center gap-1 bg-[var(--bg-elevated)] p-1 rounded-lg border border-[var(--border-subtle)]">
                    {([6, 12, 18] as const).map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setHorizonMonths(m)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                          horizonMonths === m
                            ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {m}個月
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="bg-[var(--bg-elevated)] rounded-xl p-3 border border-[var(--border-subtle)]">
                    <div className="text-[11px] text-[var(--text-muted)] mb-0.5">
                      期間最低預估現金
                    </div>
                    <div
                      className={`text-base font-bold tabular-nums ${
                        cashProjection.minCash < 0
                          ? 'text-[var(--gain)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatMoney(cashProjection.minCash)}
                    </div>
                    {cashProjection.minCashMonth && (
                      <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5">
                        發生於 {cashProjection.minCashMonth}
                      </div>
                    )}
                  </div>
                  <div className="bg-[var(--bg-elevated)] rounded-xl p-3 border border-[var(--border-subtle)]">
                    <div className="text-[11px] text-[var(--text-muted)] mb-0.5">警戒狀態</div>
                    <div
                      className={`text-base font-bold tabular-nums ${
                        cashProjection.firstNegativeMonth
                          ? 'text-[var(--gain)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {cashProjection.firstNegativeMonth
                        ? `${cashProjection.firstNegativeMonth} 轉負`
                        : '現金維持正數'}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {cashProjection.firstNegativeMonth
                        ? '建議提前預留資金或調整支出'
                        : `未來 ${horizonMonths} 個月安全`}
                    </div>
                  </div>
                </div>

                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={cashProjection.points}
                      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    >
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
                        width={54}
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

                {/* 階段性大額支出壓力測試（例如醫療預備金） */}
                <div className="bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] rounded-xl p-3 space-y-2.5">
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    壓力測試：預估階段性大額支出（選填，不影響真實帳務）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] text-[var(--text-muted)] mb-1">
                        總支出金額（如醫療預備金）
                      </label>
                      <Input
                        type="number"
                        aria-label="壓力測試大額支出金額"
                        placeholder="例：200000"
                        value={stressAmount}
                        onChange={e => setStressAmount(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[var(--text-muted)] mb-1">
                        開始月份
                      </label>
                      <Input
                        type="month"
                        aria-label="壓力測試開始月份"
                        value={stressStartMonth}
                        onChange={e => setStressStartMonth(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[var(--text-muted)] mb-1">
                        分攤月數
                      </label>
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
                </div>
              </div>
            </div>
          )}

          {activeDebtTab === 'INTEREST' && (
            <div className="space-y-4 animate-fade-in">
              {planning.monthlyInterest > 0 ? (
                <>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="bg-[var(--bg-elevated)] rounded-xl p-3.5 border border-[var(--border-subtle)]">
                      <p className="text-xs text-[var(--text-muted)] mb-1">每月利息（近似）</p>
                      <p className="font-bold text-lg text-[var(--gain)] tabular-nums">
                        {formatMoney(planning.monthlyInterest)}
                      </p>
                    </div>
                    <div className="bg-[var(--bg-elevated)] rounded-xl p-3.5 border border-[var(--border-subtle)]">
                      <p className="text-xs text-[var(--text-muted)] mb-1">一年約</p>
                      <p className="font-bold text-lg text-[var(--gain)] tabular-nums">
                        {formatMoney(planning.monthlyInterest * 12)}
                      </p>
                    </div>
                  </div>
                  {planning.fixedIncome > 0 && (
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed tabular-nums">
                      利息佔固定收入：每月利息 {formatMoney(planning.monthlyInterest)} ÷ 固定收入 {formatMoney(planning.fixedIncome)} ={' '}
                      <span
                        className={`font-bold tabular-nums ${
                          planning.monthlyInterest / planning.fixedIncome > 0.3
                            ? 'text-[var(--gain)]'
                            : 'text-[var(--warn)]'
                        }`}
                      >
                        {((planning.monthlyInterest / planning.fixedIncome) * 100).toFixed(1)}%
                      </span>
                      ——這是評估賣股還債或提前還款的基準成本。
                    </p>
                  )}
                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                    {planning.interestItems.map(i => (
                      <div key={i.name} className="flex items-center justify-between text-xs">
                        <span className="text-[var(--text-secondary)]">
                          {i.name}
                          <span className="text-[var(--text-muted)] ml-1.5 tabular-nums">
                            （年利率 {i.interestRate}%）
                          </span>
                        </span>
                        <span className="text-[var(--gain)] tabular-nums font-medium">
                          {formatMoney(i.monthly)}/月
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">貸款尚未設定利率，無法估算利息成本。</p>
              )}
              {planning.excludedInterestDebts.length > 0 && (
                <div className="bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--text-secondary)] space-y-1">
                  <div className="font-semibold text-[var(--text-primary)]">未計入利息估算的貸款</div>
                  {planning.excludedInterestDebts.map(ex => (
                    <div key={ex.id} className="flex items-center justify-between gap-2">
                      <span>{ex.name}</span>
                      <span className="text-[var(--text-muted)]">{ex.reason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeDebtTab === 'ACCOUNT' && (
            <div className="animate-fade-in">
              {planning.accountChecks.length > 0 ? (
                <div className="space-y-3">
                  {planning.accountChecks.map(a => (
                    <div
                      key={a.accountName}
                      className={`rounded-xl px-4 py-3 border ${
                        a.monthsCovered < 6
                          ? 'bg-[var(--gain-soft)] border-[var(--gain-border)]'
                          : a.monthsCovered < 12
                          ? 'bg-[var(--warn-soft)] border-[var(--warn-border)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-[var(--text-primary)]">{a.accountName}</span>
                        <span className="text-[var(--text-primary)] tabular-nums font-medium">
                          {formatMoney(a.balance)}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        每月扣 <span className="tabular-nums">{formatMoney(a.totalPay)}</span>（
                        {a.debtNames.join('、')}） → 約可再扣{' '}
                        <span
                          className={`font-bold tabular-nums ${
                            a.monthsCovered < 6
                              ? 'text-[var(--gain)]'
                              : a.monthsCovered < 12
                              ? 'text-[var(--warn)]'
                              : 'text-[var(--loss)]'
                          }`}
                        >
                          {a.monthsCovered} 個月
                        </span>
                        {a.monthsCovered < 6 && (
                          <span className="text-[var(--gain)]">，餘額偏低，請留意補足以免扣款失敗</span>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">
                  尚未為貸款指定扣款帳戶。編輯下方負債（例如信貸、房貸），選擇「每月扣款帳戶」後，這裡會監控帳戶餘額還能扣幾個月。
                </p>
              )}
            </div>
          )}

          {activeDebtTab === 'SIM' && (
            <div className="space-y-4 animate-fade-in">
              <div className="inline-flex bg-[var(--bg-elevated)] p-1 rounded-xl border border-[var(--border-subtle)] gap-1">
                {([
                  ['REDUCE_PAYMENT', '降低月付（年期不變）'],
                  ['SHORTEN_TERM', '縮短期數（月付不變）'],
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
              <div className="flex gap-3 flex-wrap">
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
                    這筆金額已足以清償「{prepaySimulation.debtName}」全部剩餘本金。
                  </p>
                ) : (
                  <div className="bg-[var(--loss-soft)] border border-[var(--loss-border)] rounded-xl px-4 py-3 text-sm text-[var(--text-primary)] space-y-1.5 leading-relaxed">
                    {prepaySimulation.mode === 'SHORTEN_TERM' ? (
                      <p>
                        維持月付 <span className="tabular-nums font-semibold">{formatMoney(prepaySimulation.postGraceNew)}</span>，剩餘期數從{' '}
                        <span className="tabular-nums">{prepaySimulation.oldMonths}</span> 期縮短至{' '}
                        <span className="font-bold text-[var(--loss)] tabular-nums">
                          {prepaySimulation.newMonths} 期
                        </span>
                        （提早{' '}
                        <span className="font-bold text-[var(--loss)] tabular-nums">
                          {prepaySimulation.monthsSaved} 個月
                        </span>
                        清償）
                      </p>
                    ) : (
                      <>
                        <p>
                          「{prepaySimulation.debtName}」當月月付{' '}
                          <span className="tabular-nums">{formatMoney(prepaySimulation.currentMonthly)}</span> →{' '}
                          <span className="font-bold text-[var(--loss)] tabular-nums">
                            {formatMoney(prepaySimulation.newMonthly)}
                          </span>
                          （每月減少{' '}
                          <span className="font-bold text-[var(--loss)] tabular-nums">
                            {formatMoney(prepaySimulation.monthlySaved)}
                          </span>
                          ）
                        </p>
                        {prepaySimulation.inGrace && (
                          <p className="text-xs text-[var(--text-secondary)]">
                            寬限期後月付 {formatMoney(prepaySimulation.postGraceOld)} →{' '}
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
                  選擇貸款並輸入金額，試算月付變化與可省下的總利息。例如：拿一部分股票獲利提前還信貸。
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
