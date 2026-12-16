import { describe, expect, it } from 'vitest';
import { Asset, AssetType, Currency, RecurringItem } from '../types';
import {
  calculateEstimatedMonthlyPayment,
  calculateMonthlyPaymentAt,
  computeDebtPlanning,
  estimateUnrecordedDebtPayments,
  simulatePrepayment,
} from './debtPlanning';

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
});
