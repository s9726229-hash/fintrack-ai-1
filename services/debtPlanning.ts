import { Asset, AssetType, RecurringItem, Transaction } from '../types';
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
  fixedBalance: number;
  graceImpacts: GraceImpact[];
  totalJump: number;
  postGraceBalance: number;
  liquidCash: number;
  runwayNow: number | null;
  runwayAfter: number | null;
  interestItems: InterestItem[];
  monthlyInterest: number;
  accountChecks: AccountCheck[];
  overpayments: DebtOverpayment[];
}

export type PrepaymentSimulationResult =
  | { payoff: true; debtName: string }
  | {
      payoff: false;
      debtName: string;
      currentMonthly: number;
      newMonthly: number;
      monthlySaved: number;
      postGraceOld: number;
      postGraceNew: number;
      interestSaved: number;
      inGrace: boolean;
    };

export function calculateEstimatedMonthlyPayment(debt: Asset): number {
  if (debt.type !== AssetType.DEBT || debt.interestRate === undefined || !debt.termYears || !debt.amount) {
    return 0;
  }
  const graceYears = debt.interestOnlyPeriod || 0;
  const remainingYears = debt.termYears - graceYears;
  if (remainingYears <= 0) return 0;
  const p = debt.amount;
  const r = debt.interestRate / 100 / 12;
  const n = remainingYears * 12;
  if (r === 0) return p / n;
  return (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
}

// 寬限期內每月只繳利息，過寬限期後才是本息攤還——當月應繳金額要依「該月份」是否仍在寬限期計算
export function isInGracePeriod(debt: Asset, at: Date): boolean {
  if (!debt.startDate || !debt.interestOnlyPeriod) return false;
  const graceEnd = new Date(debt.startDate);
  graceEnd.setFullYear(graceEnd.getFullYear() + debt.interestOnlyPeriod);
  return at < graceEnd;
}

export function calculateMonthlyPaymentAt(debt: Asset, at: Date): number {
  if (debt.type !== AssetType.DEBT || debt.interestRate === undefined || !debt.termYears || !debt.amount) {
    return 0;
  }
  if (isInGracePeriod(debt, at)) {
    return debt.amount * (debt.interestRate / 100 / 12);
  }
  return calculateEstimatedMonthlyPayment(debt);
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
      const start = new Date(debt.startDate);
      if (start.getFullYear() < year || (start.getFullYear() === year && start.getMonth() <= month)) {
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
      let graceMonthsLeft: number | null = null;
      if (debt.startDate && debt.interestOnlyPeriod) {
        const start = new Date(debt.startDate);
        const graceEnd = new Date(start.setFullYear(start.getFullYear() + debt.interestOnlyPeriod));
        if (graceEnd > now) {
          graceMonthsLeft =
            (graceEnd.getFullYear() - now.getFullYear()) * 12 + (graceEnd.getMonth() - now.getMonth());
        }
      }
      return {
        id: debt.id,
        name: debt.name,
        amount: debt.amount,
        estimatedPayment: Math.round(calculateMonthlyPaymentAt(debt, now)),
        postGracePayment: Math.round(calculateEstimatedMonthlyPayment(debt)),
        graceMonthsLeft,
      };
    })
    .sort((a, b) => b.estimatedPayment - a.estimatedPayment);

  const totalMonthlyPayment = allDebtPayments.reduce((sum, d) => sum + d.estimatedPayment, 0);

  let fixedIncome = 0;
  let fixedExpense = 0;
  (recurring || []).filter(isRecurringActive).forEach(item => {
    const monthly = item.frequency === 'YEARLY' ? Math.round(item.amount / 12) : item.amount;
    if (item.type === 'INCOME') fixedIncome += monthly;
    else fixedExpense += monthly;
  });
  const fixedBalance = fixedIncome - fixedExpense;

  const graceImpacts: GraceImpact[] = debts
    .flatMap(d => {
      if (!d.startDate || !d.interestOnlyPeriod) return [];
      const graceEnd = new Date(d.startDate);
      graceEnd.setFullYear(graceEnd.getFullYear() + d.interestOnlyPeriod);
      if (graceEnd <= now) return [];
      const current = Math.round(calculateMonthlyPaymentAt(d, now));
      const after = Math.round(calculateEstimatedMonthlyPayment(d));
      if (after <= current) return [];
      const monthsLeft =
        (graceEnd.getFullYear() - now.getFullYear()) * 12 + (graceEnd.getMonth() - now.getMonth());
      return [{ name: d.name, graceEnd, monthsLeft, jump: after - current, current, after }];
    })
    .sort((a, b) => a.monthsLeft - b.monthsLeft);

  const totalJump = graceImpacts.reduce((s, g) => s + g.jump, 0);
  const postGraceBalance = fixedBalance - totalJump;

  const liquidCash = assets.filter(a => a.type === AssetType.CASH).reduce((s, a) => s + a.amount, 0);
  const runwayNow = fixedBalance < 0 ? liquidCash / -fixedBalance : null;
  const runwayAfter = postGraceBalance < 0 ? liquidCash / -postGraceBalance : null;

  const interestItems: InterestItem[] = debts
    .filter(d => d.interestRate && d.amount)
    .map(d => ({ name: d.name, monthly: Math.round((d.amount * (d.interestRate! / 100)) / 12) }))
    .filter(i => i.monthly > 0)
    .sort((a, b) => b.monthly - a.monthly);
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

  const activeExpenseRecurring = (recurring || []).filter(
    r => isRecurringActive(r) && r.type === 'EXPENSE' && r.name
  );
  const groupedByRec = new Map<
    string,
    { recMonthly: number; debtNames: string[]; totalMinPay: number }
  >();
  debts.forEach(d => {
    const minPay = Math.round(calculateMonthlyPaymentAt(d, now));
    if (minPay <= 0 || !d.name) return;
    const rec = activeExpenseRecurring.find(r => d.name.includes(r.name) || r.name.includes(d.name));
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
    fixedBalance,
    graceImpacts,
    totalJump,
    postGraceBalance,
    liquidCash,
    runwayNow,
    runwayAfter,
    interestItems,
    monthlyInterest,
    accountChecks,
    overpayments,
  };
}

export function simulatePrepayment(
  debt: Asset | undefined,
  prepayAmount: number,
  now: Date = new Date()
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
  const graceYears = debt.interestOnlyPeriod || 0;
  const n = Math.max(1, Math.round((debt.termYears - graceYears) * 12));
  const pmt = (p: number) => (r === 0 ? p / n : (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
  const oldPayment = pmt(debt.amount);
  const newPayment = pmt(debt.amount - prepayAmount);

  let graceMonthsLeft = 0;
  if (debt.startDate && debt.interestOnlyPeriod) {
    const graceEnd = new Date(debt.startDate);
    graceEnd.setFullYear(graceEnd.getFullYear() + debt.interestOnlyPeriod);
    if (graceEnd > now) {
      graceMonthsLeft =
        (graceEnd.getFullYear() - now.getFullYear()) * 12 + (graceEnd.getMonth() - now.getMonth());
    }
  }
  const interestSaved = (oldPayment - newPayment) * n - prepayAmount + prepayAmount * r * graceMonthsLeft;
  const currentMonthly = Math.round(calculateMonthlyPaymentAt(debt, now));
  const newMonthly =
    graceMonthsLeft > 0 ? Math.round((debt.amount - prepayAmount) * r) : Math.round(newPayment);

  return {
    payoff: false,
    debtName: debt.name,
    currentMonthly,
    newMonthly,
    monthlySaved: currentMonthly - newMonthly,
    postGraceOld: Math.round(oldPayment),
    postGraceNew: Math.round(newPayment),
    interestSaved: Math.round(interestSaved),
    inGrace: graceMonthsLeft > 0,
  };
}
