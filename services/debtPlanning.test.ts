import { describe, expect, it } from 'vitest';
import { Asset, AssetType, Currency, RecurringItem } from '../types';
import {
  buildRecurringFromDebt,
  calculateEstimatedMonthlyPayment,
  calculateMonthlyPaymentAt,
  computeDebtPlanning,
  estimateUnrecordedDebtPayments,
  getRemainingAmortizationMonths,
  isInGracePeriod,
  projectCashFlowRunway,
  simulatePrepayment,
} from './debtPlanning';
import { calculateLoanBalance } from './finance';

const makeCash = (overrides: Partial<Asset> = {}): Asset => ({
  id: 'cash-1',
  name: '薪轉帳戶',
  type: AssetType.CASH,
  amount: 100_000,
  originalAmount: 100_000,
  currency: Currency.TWD,
  exchangeRate: 1,
  lastUpdated: Date.now(),
  ...overrides,
});

const makeDebt = (overrides: Partial<Asset> = {}): Asset => ({
  id: 'debt-1',
  name: '房屋貸款',
  type: AssetType.DEBT,
  amount: 6_000_000,
  originalAmount: 6_000_000,
  currency: Currency.TWD,
  exchangeRate: 1,
  lastUpdated: Date.now(),
  startDate: '2025-01-01',
  interestRate: 2.4,
  termYears: 30,
  interestOnlyPeriod: 2,
  paymentAccountId: 'cash-1',
  ...overrides,
});

describe('debtPlanning service', () => {
  it('computes interest-only payment during grace period and amortized payment after', () => {
    const debt = makeDebt();
    const duringGrace = new Date('2026-06-15');
    const afterGrace = new Date('2027-06-15');

    expect(Math.round(calculateMonthlyPaymentAt(debt, duringGrace))).toBe(12_000);
    const amortized = Math.round(calculateEstimatedMonthlyPayment(debt));
    expect(Math.round(calculateMonthlyPaymentAt(debt, afterGrace))).toBe(amortized);
    expect(amortized).toBeGreaterThan(20_000);
  });

  it('tracks grace period impact, payment account coverage, and overpayment feedback', () => {
    const now = new Date('2026-06-15');
    const assets: Asset[] = [
      makeCash({ amount: 50_000 }), // covers 4 months of 12,000 -> < 6 months warning
      makeDebt(),
    ];
    const recurring: RecurringItem[] = [
      { id: 'r1', name: '薪資', amount: 80_000, category: '薪資', type: 'INCOME', dayOfMonth: 5, frequency: 'MONTHLY' },
      { id: 'r2', name: '房屋貸款', amount: 15_000, category: '還款', type: 'EXPENSE', dayOfMonth: 10, frequency: 'MONTHLY' },
    ];

    const summary = computeDebtPlanning(assets, recurring, now);
    expect(summary.totalMonthlyPayment).toBe(12_000);
    expect(summary.graceImpacts).toHaveLength(1);
    expect(summary.graceImpacts[0].monthsLeft).toBe(7);
    expect(summary.accountChecks[0].monthsCovered).toBe(4);
    expect(summary.overpayments).toEqual([
      { recId: 'r2', debtName: '房屋貸款', diff: 3_000 },
    ]);
  });

  it('avoids double counting already recorded debt payments in monthly expense estimation', () => {
    const debt = makeDebt();
    const unrecorded = estimateUnrecordedDebtPayments(
      [debt],
      [{ id: 't1', date: '2026-06-10', amount: 12_000, category: '還款', item: '房屋貸款', type: 'EXPENSE' }],
      2026,
      5
    );
    expect(unrecorded).toBe(0);
  });

  it('simulates partial prepayment savings and full payoff', () => {
    const debt = makeDebt({ interestOnlyPeriod: 0 });
    const partial = simulatePrepayment(debt, 1_000_000, new Date('2026-06-15'));
    expect(partial && !partial.payoff).toBe(true);
    if (partial && !partial.payoff) {
      expect(partial.monthlySaved).toBeGreaterThan(0);
      expect(partial.interestSaved).toBeGreaterThan(0);
    }

    const payoff = simulatePrepayment(debt, 6_000_000, new Date('2026-06-15'));
    expect(payoff).toEqual({ payoff: true, debtName: '房屋貸款' });
  });

  it('keeps fixed equal monthly payment and accurate remaining-term prepayment savings for mid-term loans', () => {
    const now = new Date(2026, 11, 25); // 36 months after 2023-12-25 -> 48 months left of 84
    const baseLoan = makeDebt({
      name: '個人信貸',
      startDate: '2023-12-25',
      originalAmount: 1_000_000,
      termYears: 7,
      interestRate: 2.4,
      interestOnlyPeriod: 0,
    });
    const currentBalance = calculateLoanBalance(baseLoan, now);
    expect(currentBalance).toBe(591_886);
    const midTermDebt = { ...baseLoan, amount: currentBalance };

    // Equal monthly payment must remain ~12,945 (NOT re-amortized over full 84 months = 7,661)
    expect(getRemainingAmortizationMonths(midTermDebt, now)).toBe(48);
    expect(Math.round(calculateEstimatedMonthlyPayment(midTermDebt, now))).toBe(12_945);
    expect(Math.round(calculateMonthlyPaymentAt(midTermDebt, now, now))).toBe(12_945);

    // Prepaying 200,000 over remaining 48 months saves ~4,374/mo and ~9,951 total interest
    const sim = simulatePrepayment(midTermDebt, 200_000, now);
    expect(sim && !sim.payoff).toBe(true);
    if (sim && !sim.payoff) {
      expect(sim.currentMonthly).toBe(12_945);
      expect(sim.newMonthly).toBe(8_571);
      expect(sim.monthlySaved).toBe(4_374);
      expect(sim.interestSaved).toBeGreaterThan(9_800);
      expect(sim.interestSaved).toBeLessThan(10_100);
    }

    // Paid-off loan returns 0 payment
    expect(calculateMonthlyPaymentAt(midTermDebt, new Date(2031, 0, 1), new Date(2031, 0, 1))).toBe(0);
  });

  it('handles fractional grace periods and final-month grace boundary without negative prepayment savings', () => {
    const debt = makeDebt({
      startDate: '2025-06-30',
      originalAmount: 6_000_000,
      amount: 6_000_000,
      termYears: 30,
      interestRate: 2.4,
      interestOnlyPeriod: 1.5, // Grace ends 2026-12-30
    });

    const finalGraceWeek = new Date(2026, 11, 23); // 2026-12-23, 7 days before graceEnd
    expect(isInGracePeriod(debt, finalGraceWeek)).toBe(true);

    const sim = simulatePrepayment(debt, 1_000_000, finalGraceWeek);
    expect(sim && !sim.payoff).toBe(true);
    if (sim && !sim.payoff) {
      expect(sim.inGrace).toBe(true);
      expect(sim.currentMonthly).toBe(12_000);
      expect(sim.newMonthly).toBe(10_000);
      expect(sim.monthlySaved).toBe(2_000);
      expect(sim.interestSaved).toBeGreaterThan(0);
    }
  });

  it('projects 6-18 month cash runway including grace-period jump, annual bills, dividends, and planned expenses', () => {
    const now = new Date(2026, 0, 15); // 2026-01-15
    const cash: Asset = {
      id: 'cash-1',
      name: '現金帳戶',
      type: AssetType.CASH,
      amount: 200_000,
      originalAmount: 200_000,
      currency: Currency.TWD,
      exchangeRate: 1,
      lastUpdated: now.getTime(),
    };
    const stock: Asset = {
      id: 'stock-1',
      name: '高息 ETF',
      symbol: '00999',
      type: AssetType.STOCK,
      amount: 100_000,
      originalAmount: 100_000,
      currency: Currency.TWD,
      exchangeRate: 1,
      shares: 1000,
      dividendPerShare: 12, // 12,000/yr -> 1,000/mo
      lastUpdated: now.getTime(),
    };
    const graceDebt = makeDebt({
      id: 'mortgage-1',
      startDate: '2025-07-01',
      originalAmount: 6_000_000,
      amount: 6_000_000,
      termYears: 30,
      interestRate: 2.4,
      interestOnlyPeriod: 1, // Grace ends 2026-07-01
    });

    const recurring: RecurringItem[] = [
      { id: 'sal', name: '薪資', amount: 80_000, category: '薪資', type: 'INCOME', frequency: 'MONTHLY', dayOfMonth: 5 },
      { id: 'exp', name: '生活與現有房貸', amount: 75_000, category: '居住', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 10 },
      { id: 'tax', name: '年繳保費', amount: 60_000, category: '醫療', type: 'EXPENSE', frequency: 'YEARLY', monthOfYear: 5, dayOfMonth: 15 },
    ];

    const projection = projectCashFlowRunway({
      assets: [cash, stock, graceDebt],
      recurring,
      months: 12,
      plannedEvents: [
        { id: 'med', label: '階段性醫療預備金', amount: 240_000, startMonth: '2026-03', months: 3 },
      ],
      includeEstimatedDividends: true,
      now,
    });

    expect(projection.points).toHaveLength(12);
    expect(projection.startingCash).toBe(200_000);
    // Month 2026-03 has 80,000 planned expense (240k / 3)
    const mar = projection.points.find(p => p.monthKey === '2026-03')!;
    expect(mar.plannedEventExpense).toBe(80_000);
    expect(mar.dividend).toBe(1_000);
    // Month 2026-05 has annual expense 60,000 + monthly 75,000 + unlinked mortgage grace interest 12,000
    const may = projection.points.find(p => p.monthKey === '2026-05')!;
    expect(may.baseExpense).toBe(147_000);
    // Month 2026-07 triggers grace period end jump
    const jul = projection.points.find(p => p.monthKey === '2026-07')!;
    expect(jul.isGraceJumpMonth).toBe(true);
    expect(jul.debtJump).toBeGreaterThan(10_000);
    expect(projection.minCashMonth).not.toBeNull();
    expect(projection.firstNegativeMonth).not.toBeNull();
    expect(projection.formulaNote).toContain('月底現金');
  });

  it('includes unlinked debt payments in cash runway, detects unlinked debts, and explains excluded interest items', () => {
    const now = new Date(2026, 5, 15);
    const cash: Asset = {
      id: 'c1',
      name: '活存',
      type: AssetType.CASH,
      amount: 120_000,
      originalAmount: 120_000,
      currency: Currency.TWD,
      exchangeRate: 1,
      lastUpdated: now.getTime(),
    };
    const personalLoan = makeDebt({
      id: 'pl-1',
      name: '假資料信貸',
      startDate: '2026-01-10',
      originalAmount: 1_000_000,
      amount: 1_000_000,
      termYears: 5,
      interestRate: 3.0,
      interestOnlyPeriod: 0,
    });
    const zeroRateLoan = makeDebt({
      id: 'zr-1',
      name: '零利率分期',
      startDate: '2026-01-01',
      originalAmount: 120_000,
      amount: 120_000,
      termYears: 2,
      interestRate: 0,
      interestOnlyPeriod: 0,
    });
    const recurring: RecurringItem[] = [
      { id: 'sal', name: '月薪', amount: 50_000, category: '薪資', type: 'INCOME', frequency: 'MONTHLY', dayOfMonth: 5 },
      { id: 'rent', name: '房租', amount: 35_000, category: '居住', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 1 },
    ];

    const summary = computeDebtPlanning([cash, personalLoan, zeroRateLoan], recurring, now);
    // Unlinked debts (both loans not in recurring) must be added into effectiveFixedExpense
    expect(summary.unlinkedDebts).toHaveLength(2);
    expect(summary.unlinkedDebtMonthly).toBeGreaterThan(20_000);
    expect(summary.effectiveFixedExpense).toBe(35_000 + summary.unlinkedDebtMonthly);
    // Cash runway must turn finite because 50k - (35k + 22k+) < 0
    expect(summary.fixedBalance).toBeLessThan(0);
    expect(summary.runwayNow).not.toBeNull();
    // Interest exclusions explain 0% loan and include rate on rated loan
    expect(summary.interestItems[0].interestRate).toBe(3.0);
    expect(summary.excludedInterestDebts).toEqual([
      { id: 'zr-1', name: '零利率分期', reason: '年利率為 0%' },
    ]);

    // Syncing once removes personalLoan from unlinkedDebts without double-counting
    const syncedItem = buildRecurringFromDebt(summary.unlinkedDebts[0]);
    expect(syncedItem.id).toBe('debt-sync:pl-1');
    const afterSync = computeDebtPlanning([cash, personalLoan, zeroRateLoan], [...recurring, syncedItem], now);
    expect(afterSync.unlinkedDebts.map(d => d.id)).toEqual(['zr-1']);
    expect(afterSync.effectiveFixedExpense).toBe(summary.effectiveFixedExpense);
  });

  it('supports SHORTEN_TERM prepayment mode saving more interest than REDUCE_PAYMENT', () => {
    const now = new Date(2026, 0, 15);
    const debt = makeDebt({
      startDate: '2025-01-01',
      originalAmount: 1_000_000,
      amount: 900_000,
      termYears: 10,
      interestRate: 2.5,
      interestOnlyPeriod: 0,
    });
    const reducePay = simulatePrepayment(debt, 200_000, now, 'REDUCE_PAYMENT');
    const shortenTerm = simulatePrepayment(debt, 200_000, now, 'SHORTEN_TERM');
    expect(reducePay && !reducePay.payoff && shortenTerm && !shortenTerm.payoff).toBe(true);
    if (reducePay && !reducePay.payoff && shortenTerm && !shortenTerm.payoff) {
      expect(shortenTerm.monthsSaved).toBeGreaterThan(20);
      expect(shortenTerm.newMonths).toBeLessThan(shortenTerm.oldMonths);
      expect(shortenTerm.interestSaved).toBeGreaterThan(reducePay.interestSaved);
    }
  });
});
