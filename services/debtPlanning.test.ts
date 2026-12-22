import { describe, expect, it } from 'vitest';
import { Asset, AssetType, Currency, RecurringItem } from '../types';
import {
  calculateEstimatedMonthlyPayment,
  calculateMonthlyPaymentAt,
  computeDebtPlanning,
  estimateUnrecordedDebtPayments,
  getRemainingAmortizationMonths,
  isInGracePeriod,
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
});
