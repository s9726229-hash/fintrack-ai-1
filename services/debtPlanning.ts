import { Asset, AssetType, Currency, RecurringItem, Transaction } from '../types';
import {
  calculateLoanBalance,
  getElapsedLoanMonths,
  getLoanGraceEndDate,
  parseLocalDate,
} from './finance';
import { isRecurringActive } from './recurringSchedule';

export interface DebtPaymentSummary {
  id: string;
  name: string;
  amount: number;
  estimatedPayment: number;
  postGracePayment: number;
  graceMonthsLeft: number | null;
}

export interface GraceImpact {
  name: string;
  graceEnd: Date;
  monthsLeft: number;
  jump: number;
  current: number;
  after: number;
}

export interface InterestItem {
  name: string;
  monthly: number;
  interestRate: number;
}

export interface ExcludedInterestDebt {
  id: string;
  name: string;
  reason: string;
}

export interface UnlinkedDebtItem {
  id: string;
  name: string;
  amount: number;
  monthlyPayment: number;
  dayOfMonth: number;
}

export interface AccountCheck {
  accountName: string;
  balance: number;
  totalPay: number;
  debtNames: string[];
  monthsCovered: number;
}

export interface DebtOverpayment {
  recId: string;
  debtName: string;
  diff: number;
}

export interface DebtPlanningSummary {
  debts: Asset[];
  allDebtPayments: DebtPaymentSummary[];
  totalMonthlyPayment: number;
  fixedIncome: number;
  fixedExpense: number;
  /** 尚未在固定收支中列帳的貸款月付總和 */
  unlinkedDebtMonthly: number;
  /** 含所有貸款月付後的實際每月固定支出（不重複計算已在固定收支的貸款） */
  effectiveFixedExpense: number;
  fixedBalance: number;
  graceImpacts: GraceImpact[];
  totalJump: number;
  postGraceBalance: number;
  liquidCash: number;
  runwayNow: number | null;
  runwayAfter: number | null;
  interestItems: InterestItem[];
  excludedInterestDebts: ExcludedInterestDebt[];
  monthlyInterest: number;
  accountChecks: AccountCheck[];
  overpayments: DebtOverpayment[];
  unlinkedDebts: UnlinkedDebtItem[];
}

export function isDebtCoveredByRecurring(debt: Asset, activeExpenseRecurring: RecurringItem[]): boolean {
  const syncId = `debt-sync:${debt.id}`;
  const debtName = (debt.name || '').trim();
  const baseDebtName = debtName.replace(/[（(][^）)]*[）)]/g, '').trim();
  return activeExpenseRecurring.some(r => {
    if (r.id === syncId) return true;
    const recName = (r.name || '').trim();
    if (!recName || !debtName) return false;
    return (
      debtName.includes(recName) ||
      recName.includes(debtName) ||
      (baseDebtName.length >= 2 && recName.includes(baseDebtName))
    );
  });
}

export function buildRecurringFromDebt(debt: UnlinkedDebtItem): RecurringItem {
  return {
    id: `debt-sync:${debt.id}`,
    name: debt.name,
    amount: debt.monthlyPayment,
    category: '還款',
    type: 'EXPENSE',
    frequency: 'MONTHLY',
    dayOfMonth: Math.max(1, Math.min(31, debt.dayOfMonth || 1)),
    status: 'ACTIVE',
  };
}

export type PrepaymentMode = 'REDUCE_PAYMENT' | 'SHORTEN_TERM';

export type PrepaymentSimulationResult =
  | { payoff: true; debtName: string }
  | {
      payoff: false;
      mode: PrepaymentMode;
      debtName: string;
      currentMonthly: number;
      newMonthly: number;
      monthlySaved: number;
      postGraceOld: number;
      postGraceNew: number;
      interestSaved: number;
      inGrace: boolean;
      oldMonths: number;
      newMonths: number;
      monthsSaved: number;
    };

function computeEqualPayment(principal: number, monthlyRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  if (monthlyRate === 0) return principal / months;
  const factor = Math.pow(1 + monthlyRate, months);
  return (principal * monthlyRate * factor) / (factor - 1);
}

/** 計算截至指定日期為止，剩餘的「本息攤還期數（月）」（寬限期內回傳完整攤還期數，已清償回傳 0） */
export function getRemainingAmortizationMonths(debt: Asset, at: Date = new Date()): number {
  if (!debt.termYears || debt.termYears <= 0) return 0;
  const totalMonths = Math.max(0, Math.round(debt.termYears * 12));
  const graceMonths = Math.max(0, Math.round((debt.interestOnlyPeriod || 0) * 12));
  const totalAmortMonths = totalMonths - graceMonths;
  if (totalAmortMonths <= 0) return 0;
  if (!debt.startDate) return totalAmortMonths;

  const elapsed = getElapsedLoanMonths(debt.startDate, at);
  if (elapsed === null || elapsed <= graceMonths) return totalAmortMonths;
  return Math.max(0, totalAmortMonths - (elapsed - graceMonths));
}

/** 寬限期剩餘月數（仍在寬限期內時至少回傳 1，避免最後一個月出現 0 與寬限中矛盾） */
export function getGraceMonthsLeft(debt: Asset, at: Date = new Date()): number {
  const graceEnd = getLoanGraceEndDate(debt);
  if (!graceEnd || at >= graceEnd) return 0;
  const diff = (graceEnd.getFullYear() - at.getFullYear()) * 12 + (graceEnd.getMonth() - at.getMonth());
  return Math.max(1, diff);
}

/**
 * 計算「本息平均攤還法（等額本息）」的寬限期後固定月付金：
 * - 若有原始貸款金額且餘額與攤提表一致（或尚在寬限期），直接依原始本金與完整攤還期數計算固定月付金；
 * - 若使用者手動調低過剩餘本金（如曾提前還本）或缺乏原始金額，改依目前剩餘本金與實際剩餘攤還期數重算。
 */
export function calculateEstimatedMonthlyPayment(debt: Asset, now: Date = new Date()): number {
  if (debt.type !== AssetType.DEBT || debt.interestRate === undefined || !debt.termYears || !debt.amount) {
    return 0;
  }
  const totalMonths = Math.max(0, Math.round(debt.termYears * 12));
  const graceMonths = Math.max(0, Math.round((debt.interestOnlyPeriod || 0) * 12));
  const totalAmortMonths = totalMonths - graceMonths;
  if (totalAmortMonths <= 0) return 0;

  const r = debt.interestRate / 100 / 12;
  if (!debt.startDate) {
    return computeEqualPayment(debt.amount, r, totalAmortMonths);
  }

  const remainingAmortNow = getRemainingAmortizationMonths(debt, now);
  if (remainingAmortNow <= 0) return 0;

  if (debt.originalAmount && debt.originalAmount > 0) {
    const rateMult =
      debt.currency && debt.currency !== Currency.TWD && debt.exchangeRate ? debt.exchangeRate : 1;
    const originalTwd = debt.originalAmount * rateMult;
    const expectedBalanceNow = calculateLoanBalance(debt, now);
    if (Math.abs(debt.amount - expectedBalanceNow) <= 5 || Math.abs(debt.amount - originalTwd) <= 5) {
      return computeEqualPayment(originalTwd, r, totalAmortMonths);
    }
  }

  return computeEqualPayment(debt.amount, r, remainingAmortNow);
}

// 寬限期內每月只繳利息，過寬限期後才是本息攤還——當月應繳金額要依「該月份」是否仍在寬限期計算
export function isInGracePeriod(debt: Asset, at: Date): boolean {
  const graceEnd = getLoanGraceEndDate(debt);
  if (!graceEnd) return false;
  return at < graceEnd;
}

export function calculateMonthlyPaymentAt(debt: Asset, at: Date, now: Date = at): number {
  if (debt.type !== AssetType.DEBT || debt.interestRate === undefined || !debt.termYears || !debt.amount) {
    return 0;
  }
  if (debt.startDate && getRemainingAmortizationMonths(debt, at) <= 0) {
    return 0;
  }
  if (isInGracePeriod(debt, at)) {
    return debt.amount * (debt.interestRate / 100 / 12);
  }
  return calculateEstimatedMonthlyPayment(debt, now);
}

// 計算單月尚未被記帳支出涵蓋的貸款預估金額，避免「固定收支已入帳的房貸/信貸」與「資產負債推算月付」雙重扣款
export function estimateUnrecordedDebtPayments(
  debts: Asset[],
  monthExpenseTxs: Transaction[],
  year: number,
  month: number
): number {
  let scheduledDebtPayments = 0;
  const midOfMonth = new Date(year, month, 15);
  debts.forEach(debt => {
    if (debt.startDate) {
      const start = parseLocalDate(debt.startDate);
      if (start && (start.getFullYear() < year || (start.getFullYear() === year && start.getMonth() <= month))) {
        scheduledDebtPayments += Math.round(calculateMonthlyPaymentAt(debt, midOfMonth));
      }
    } else {
      scheduledDebtPayments += Math.round(calculateMonthlyPaymentAt(debt, midOfMonth));
    }
  });
  if (scheduledDebtPayments <= 0) return 0;

  const debtBaseNames = debts
    .map(d => (d.name || '').replace(/[（(][^）)]*[）)]/g, '').trim())
    .filter(Boolean);
  const recordedDebtExpense = monthExpenseTxs
    .filter(t => t.category === '還款' || debtBaseNames.some(base => t.item.includes(base)))
    .reduce((sum, t) => sum + t.amount, 0);

  return Math.max(0, scheduledDebtPayments - recordedDebtExpense);
}

export function computeDebtPlanning(
  assets: Asset[],
  recurring: RecurringItem[],
  now: Date = new Date()
): DebtPlanningSummary {
  const debts = assets.filter(a => a.type === AssetType.DEBT);

  const allDebtPayments: DebtPaymentSummary[] = debts
    .map(debt => {
      const monthsLeft = getGraceMonthsLeft(debt, now);
      const graceMonthsLeft = monthsLeft > 0 ? monthsLeft : null;
      return {
        id: debt.id,
        name: debt.name,
        amount: debt.amount,
        estimatedPayment: Math.round(calculateMonthlyPaymentAt(debt, now, now)),
        postGracePayment: Math.round(calculateEstimatedMonthlyPayment(debt, now)),
        graceMonthsLeft,
      };
    })
    .sort((a, b) => b.estimatedPayment - a.estimatedPayment);

  const totalMonthlyPayment = allDebtPayments.reduce((sum, d) => sum + d.estimatedPayment, 0);

  let fixedIncome = 0;
  let fixedExpense = 0;
  const activeRecurring = (recurring || []).filter(isRecurringActive);
  activeRecurring.forEach(item => {
    const monthly = item.frequency === 'YEARLY' ? Math.round(item.amount / 12) : item.amount;
    if (item.type === 'INCOME') fixedIncome += monthly;
    else fixedExpense += monthly;
  });

  const activeExpenseRecurring = activeRecurring.filter(r => r.type === 'EXPENSE');
  const unlinkedDebts: UnlinkedDebtItem[] = debts
    .map(debt => {
      const monthlyPayment = Math.round(calculateMonthlyPaymentAt(debt, now, now));
      const parsedStart = debt.startDate ? parseLocalDate(debt.startDate) : null;
      return {
        debt,
        monthlyPayment,
        dayOfMonth: parsedStart ? parsedStart.getDate() : 1,
      };
    })
    .filter(({ debt, monthlyPayment }) => monthlyPayment > 0 && !isDebtCoveredByRecurring(debt, activeExpenseRecurring))
    .map(({ debt, monthlyPayment, dayOfMonth }) => ({
      id: debt.id,
      name: debt.name,
      amount: debt.amount,
      monthlyPayment,
      dayOfMonth,
    }));

  const unlinkedDebtMonthly = unlinkedDebts.reduce((sum, d) => sum + d.monthlyPayment, 0);
  const effectiveFixedExpense = fixedExpense + unlinkedDebtMonthly;
  const fixedBalance = fixedIncome - effectiveFixedExpense;

  const graceImpacts: GraceImpact[] = debts
    .flatMap(d => {
      const graceEnd = getLoanGraceEndDate(d);
      if (!graceEnd || graceEnd <= now) return [];
      const current = Math.round(calculateMonthlyPaymentAt(d, now, now));
      const after = Math.round(calculateEstimatedMonthlyPayment(d, now));
      if (after <= current) return [];
      const monthsLeft = getGraceMonthsLeft(d, now);
      return [{ name: d.name, graceEnd, monthsLeft, jump: after - current, current, after }];
    })
    .sort((a, b) => a.monthsLeft - b.monthsLeft);

  const totalJump = graceImpacts.reduce((s, g) => s + g.jump, 0);
  const postGraceBalance = fixedBalance - totalJump;

  const liquidCash = assets.filter(a => a.type === AssetType.CASH).reduce((s, a) => s + a.amount, 0);
  const runwayNow = fixedBalance < 0 ? liquidCash / -fixedBalance : null;
  const runwayAfter = postGraceBalance < 0 ? liquidCash / -postGraceBalance : null;

  const interestItems: InterestItem[] = [];
  const excludedInterestDebts: ExcludedInterestDebt[] = [];
  debts.forEach(d => {
    if (!d.amount || d.amount <= 0) {
      excludedInterestDebts.push({ id: d.id, name: d.name, reason: '剩餘本金為 $0' });
      return;
    }
    if (d.interestRate === undefined || d.interestRate === null || !Number.isFinite(d.interestRate)) {
      excludedInterestDebts.push({ id: d.id, name: d.name, reason: '尚未設定年利率' });
      return;
    }
    if (d.interestRate <= 0) {
      excludedInterestDebts.push({ id: d.id, name: d.name, reason: '年利率為 0%' });
      return;
    }
    const monthly = Math.round((d.amount * (d.interestRate / 100)) / 12);
    if (monthly <= 0) {
      excludedInterestDebts.push({ id: d.id, name: d.name, reason: '月息未滿 $1' });
      return;
    }
    interestItems.push({ name: d.name, monthly, interestRate: d.interestRate });
  });
  interestItems.sort((a, b) => b.monthly - a.monthly);
  const monthlyInterest = interestItems.reduce((s, i) => s + i.monthly, 0);

  const byAccount = new Map<
    string,
    { accountName: string; balance: number; totalPay: number; debtNames: string[] }
  >();
  debts.forEach(d => {
    if (!d.paymentAccountId) return;
    const acct = assets.find(a => a.id === d.paymentAccountId);
    if (!acct) return;
    const monthlyPay = Math.round(calculateMonthlyPaymentAt(d, now));
    if (monthlyPay <= 0) return;
    const entry = byAccount.get(acct.id) || {
      accountName: acct.name,
      balance: acct.amount,
      totalPay: 0,
      debtNames: [],
    };
    entry.totalPay += monthlyPay;
    entry.debtNames.push(d.name);
    byAccount.set(acct.id, entry);
  });
  const accountChecks: AccountCheck[] = Array.from(byAccount.values())
    .map(a => ({
      ...a,
      monthsCovered: Math.floor(a.balance / a.totalPay),
    }))
    .sort((a, b) => a.monthsCovered - b.monthsCovered);

  const activeExpenseRecurringForOverpay = activeExpenseRecurring.filter(r => r.name);
  const groupedByRec = new Map<
    string,
    { recMonthly: number; debtNames: string[]; totalMinPay: number }
  >();
  debts.forEach(d => {
    const minPay = Math.round(calculateMonthlyPaymentAt(d, now));
    if (minPay <= 0 || !d.name) return;
    const rec = activeExpenseRecurringForOverpay.find(
      r => r.id === `debt-sync:${d.id}` || d.name.includes(r.name) || r.name.includes(d.name)
    );
    if (!rec) return;
    const recMonthly = rec.frequency === 'YEARLY' ? Math.round(rec.amount / 12) : rec.amount;
    const existing = groupedByRec.get(rec.id) || { recMonthly, debtNames: [], totalMinPay: 0 };
    existing.debtNames.push(d.name);
    existing.totalMinPay += minPay;
    groupedByRec.set(rec.id, existing);
  });
  const overpayments: DebtOverpayment[] = Array.from(groupedByRec.entries())
    .map(([recId, group]) => ({
      recId,
      debtName: group.debtNames.join('、'),
      diff: group.recMonthly - group.totalMinPay,
    }))
    .filter(c => c.diff > 0);

  return {
    debts,
    allDebtPayments,
    totalMonthlyPayment,
    fixedIncome,
    fixedExpense,
    unlinkedDebtMonthly,
    effectiveFixedExpense,
    fixedBalance,
    graceImpacts,
    totalJump,
    postGraceBalance,
    liquidCash,
    runwayNow,
    runwayAfter,
    interestItems,
    excludedInterestDebts,
    monthlyInterest,
    accountChecks,
    overpayments,
    unlinkedDebts,
  };
}

export function simulatePrepayment(
  debt: Asset | undefined,
  prepayAmount: number,
  now: Date = new Date(),
  mode: PrepaymentMode = 'REDUCE_PAYMENT'
): PrepaymentSimulationResult | null {
  if (
    !debt ||
    !Number.isFinite(prepayAmount) ||
    prepayAmount <= 0 ||
    debt.interestRate === undefined ||
    !debt.termYears ||
    !debt.amount
  ) {
    return null;
  }
  if (prepayAmount >= debt.amount) {
    return { payoff: true, debtName: debt.name };
  }

  const r = debt.interestRate / 100 / 12;
  const remainingAmortMonths = getRemainingAmortizationMonths(debt, now);
  if (remainingAmortMonths <= 0) {
    return { payoff: true, debtName: debt.name };
  }

  const inGrace = isInGracePeriod(debt, now);
  const graceMonthsLeft = inGrace ? getGraceMonthsLeft(debt, now) : 0;
  const oldPayment = computeEqualPayment(debt.amount, r, remainingAmortMonths);
  const newPrincipal = debt.amount - prepayAmount;

  if (mode === 'SHORTEN_TERM') {
    let newMonths = remainingAmortMonths;
    if (r === 0) {
      newMonths = Math.max(1, Math.ceil(newPrincipal / oldPayment));
    } else {
      const ratio = (newPrincipal * r) / oldPayment;
      if (ratio >= 1) {
        newMonths = remainingAmortMonths;
      } else {
        newMonths = Math.max(1, Math.ceil(-Math.log(1 - ratio) / Math.log(1 + r)));
      }
    }
    const monthsSaved = Math.max(0, remainingAmortMonths - newMonths);
    const oldTotalPaid = oldPayment * remainingAmortMonths + debt.amount * r * graceMonthsLeft;
    const newTotalPaid = oldPayment * newMonths + newPrincipal * r * graceMonthsLeft + prepayAmount;
    const interestSaved = Math.max(0, Math.round(oldTotalPaid - newTotalPaid));
    const currentMonthly = inGrace ? Math.round(debt.amount * r) : Math.round(oldPayment);
    const newMonthly = inGrace ? Math.round(newPrincipal * r) : Math.round(oldPayment);

    return {
      payoff: false,
      mode,
      debtName: debt.name,
      currentMonthly,
      newMonthly,
      monthlySaved: Math.max(0, currentMonthly - newMonthly),
      postGraceOld: Math.round(oldPayment),
      postGraceNew: Math.round(oldPayment),
      interestSaved,
      inGrace,
      oldMonths: remainingAmortMonths,
      newMonths,
      monthsSaved,
    };
  }

  const newPayment = computeEqualPayment(newPrincipal, r, remainingAmortMonths);
  const interestSaved =
    (oldPayment - newPayment) * remainingAmortMonths - prepayAmount + prepayAmount * r * graceMonthsLeft;
  const currentMonthly = inGrace ? Math.round(debt.amount * r) : Math.round(oldPayment);
  const newMonthly = inGrace
    ? Math.round(newPrincipal * r)
    : Math.round(newPayment);

  return {
    payoff: false,
    mode,
    debtName: debt.name,
    currentMonthly,
    newMonthly,
    monthlySaved: Math.max(0, currentMonthly - newMonthly),
    postGraceOld: Math.round(oldPayment),
    postGraceNew: Math.round(newPayment),
    interestSaved: Math.max(0, Math.round(interestSaved)),
    inGrace,
    oldMonths: remainingAmortMonths,
    newMonths: remainingAmortMonths,
    monthsSaved: 0,
  };
}

export interface PlannedCashEvent {
  id: string;
  label: string;
  /** 正數代表額外大額支出（如醫療預備金），負數代表額外一次性入帳 */
  amount: number;
  /** 起始月份 YYYY-MM */
  startMonth: string;
  /** 分攤月數，預設 1（單月一次計入） */
  months?: number;
}

export interface CashFlowProjectionPoint {
  monthKey: string;
  label: string;
  income: number;
  dividend: number;
  baseExpense: number;
  debtJump: number;
  plannedEventExpense: number;
  netFlow: number;
  endingCash: number;
  isGraceJumpMonth: boolean;
}

export interface CashFlowProjectionResult {
  months: number;
  startingCash: number;
  points: CashFlowProjectionPoint[];
  minCash: number;
  minCashMonth: string | null;
  firstNegativeMonth: string | null;
  formulaNote: string;
}

function monthIndexFromKey(monthKey: string): number | null {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  if (m < 1 || m > 12) return null;
  return y * 12 + (m - 1);
}

/**
 * 未來 6–18 個月現金安全預測純函式：
 * 起始流動現金 + 逐月（固定收入[含該月年繳] + 預估月均股息 - 固定支出[含該月年繳] - 寬限期到期月付跳升 - 階段性大額支出）。
 * 寬限期跳升僅計入「較目前月付增加之差額」，避免與固定收支中已列帳的現行房貸/信貸重複扣款。
 */
export function projectCashFlowRunway({
  assets,
  recurring,
  months = 18,
  plannedEvents = [],
  includeEstimatedDividends = true,
  now = new Date(),
}: {
  assets: Asset[];
  recurring: RecurringItem[];
  months?: number;
  plannedEvents?: PlannedCashEvent[];
  includeEstimatedDividends?: boolean;
  now?: Date;
}): CashFlowProjectionResult {
  const safeMonths = Math.max(1, Math.min(36, Math.round(months)));
  const startingCash = assets
    .filter(a => a.type === AssetType.CASH)
    .reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

  const debts = assets.filter(a => a.type === AssetType.DEBT);
  const activeRecurring = (recurring || []).filter(isRecurringActive);
  const activeExpenseRecurring = activeRecurring.filter(r => r.type === 'EXPENSE');

  const baselineDebtPayments = new Map<string, number>();
  let unlinkedDebtBaseline = 0;
  debts.forEach(d => {
    const basePay = Math.round(calculateMonthlyPaymentAt(d, now, now));
    baselineDebtPayments.set(d.id, basePay);
    if (basePay > 0 && !isDebtCoveredByRecurring(d, activeExpenseRecurring)) {
      unlinkedDebtBaseline += basePay;
    }
  });

  const estimatedMonthlyDividend = includeEstimatedDividends
    ? Math.round(
        assets
          .filter(a => a.type === AssetType.STOCK && a.shares && a.dividendPerShare)
          .reduce((sum, a) => sum + (a.shares || 0) * (a.dividendPerShare || 0), 0) / 12
      )
    : 0;

  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth();

  let runningCash = startingCash;
  let minCash = startingCash;
  let minCashMonth: string | null = null;
  let firstNegativeMonth: string | null = null;

  const points: CashFlowProjectionPoint[] = [];

  for (let i = 0; i < safeMonths; i++) {
    const targetDate = new Date(baseYear, baseMonth + i, 15);
    const y = targetDate.getFullYear();
    const m = targetDate.getMonth() + 1; // 1..12
    const monthKey = `${y}-${String(m).padStart(2, '0')}`;
    const label = `${y}/${String(m).padStart(2, '0')}`;
    const currentIdx = y * 12 + (m - 1);

    let income = 0;
    let baseExpense = unlinkedDebtBaseline;
    activeRecurring.forEach(item => {
      const amount = Number(item.amount) || 0;
      if (amount <= 0) return;
      const appliesThisMonth =
        item.frequency === 'MONTHLY' || (item.frequency === 'YEARLY' && (item.monthOfYear ?? 1) === m);
      if (!appliesThisMonth) return;
      if (item.type === 'INCOME') income += amount;
      else baseExpense += amount;
    });

    let debtJump = 0;
    let isGraceJumpMonth = false;
    debts.forEach(d => {
      const basePay = baselineDebtPayments.get(d.id) ?? 0;
      const futurePay = Math.round(calculateMonthlyPaymentAt(d, targetDate, now));
      const diff = Math.max(0, futurePay - basePay);
      debtJump += diff;

      const graceEnd = getLoanGraceEndDate(d);
      if (graceEnd && graceEnd.getFullYear() === y && graceEnd.getMonth() + 1 === m && diff > 0) {
        isGraceJumpMonth = true;
      }
    });

    let plannedEventExpense = 0;
    plannedEvents.forEach(ev => {
      if (!Number.isFinite(ev.amount) || ev.amount === 0) return;
      const startIdx = monthIndexFromKey(ev.startMonth);
      if (startIdx === null) return;
      const span = Math.max(1, Math.round(ev.months ?? 1));
      if (currentIdx >= startIdx && currentIdx < startIdx + span) {
        plannedEventExpense += Math.round(ev.amount / span);
      }
    });

    const netFlow = income + estimatedMonthlyDividend - baseExpense - debtJump - plannedEventExpense;
    runningCash = Math.round(runningCash + netFlow);

    if (minCashMonth === null || runningCash < minCash) {
      minCash = runningCash;
      minCashMonth = monthKey;
    }
    if (firstNegativeMonth === null && runningCash < 0) {
      firstNegativeMonth = monthKey;
    }

    points.push({
      monthKey,
      label,
      income,
      dividend: estimatedMonthlyDividend,
      baseExpense,
      debtJump,
      plannedEventExpense,
      netFlow,
      endingCash: runningCash,
      isGraceJumpMonth,
    });
  }

  return {
    months: safeMonths,
    startingCash,
    points,
    minCash,
    minCashMonth,
    firstNegativeMonth,
    formulaNote:
      '月底現金 = 期初現金 + 固定收入(含年繳) + 預估月均股息 − 固定支出(含年繳與未列於固定收支之貸款月付) − 寬限期後月付跳升差額 − 階段性大額支出',
  };
}
