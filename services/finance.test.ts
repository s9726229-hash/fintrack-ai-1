import { afterEach, describe, expect, it, vi } from 'vitest';
import { calculateLoanBalance, getLoanGraceEndDate, resolveAssetValuation } from './finance';
import { AssetType, Currency } from '../types';

afterEach(() => { vi.useRealTimers(); });

describe('finance loan balance (本息平均攤還法)', () => {
  it('preserves zero-interest linear amortization and grace periods', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 15));
    const loan = { type: AssetType.DEBT, startDate: '2025-01-01', originalAmount: 120000, termYears: 10, interestRate: 0 };
    expect(calculateLoanBalance(loan)).toBe(108000);
    expect(calculateLoanBalance({ ...loan, interestOnlyPeriod: 2 })).toBe(120000);
    expect(calculateLoanBalance({ ...loan, interestRate: undefined })).toBeGreaterThan(108000);
  });

  it('respects billing day-of-month and calculates exact mid-term amortized balance', () => {
    const loan = {
      type: AssetType.DEBT,
      startDate: '2023-12-25',
      originalAmount: 1_000_000,
      termYears: 7,
      interestRate: 2.4,
      interestOnlyPeriod: 0,
    };

    // Before due day (Dec 10): only 35 payments elapsed
    const beforeDueDay = calculateLoanBalance(loan, new Date(2026, 11, 10));
    // On due day (Dec 25): 36 payments elapsed -> exact standard equal-payment balance = 591,886
    const onDueDay = calculateLoanBalance(loan, new Date(2026, 11, 25));

    expect(beforeDueDay).toBeGreaterThan(onDueDay);
    expect(onDueDay).toBe(591_886);
  });

  it('supports fractional grace periods, foreign currency conversion, and debts without startDate', () => {
    const fractionalGrace = {
      type: AssetType.DEBT,
      startDate: '2025-01-15',
      originalAmount: 6_000_000,
      termYears: 30,
      interestRate: 2.4,
      interestOnlyPeriod: 1.5, // 18 months -> 2026-07-15
    };
    const graceEnd = getLoanGraceEndDate(fractionalGrace);
    expect(graceEnd?.getFullYear()).toBe(2026);
    expect(graceEnd?.getMonth()).toBe(6); // July (0-indexed)

    // Still in grace at month 15
    expect(calculateLoanBalance(fractionalGrace, new Date(2026, 3, 20))).toBe(6_000_000);
    // Past grace at month 19
    expect(calculateLoanBalance(fractionalGrace, new Date(2026, 7, 20))).toBeLessThan(6_000_000);

    // Foreign currency debt converts to TWD
    const usdDebt = {
      type: AssetType.DEBT,
      currency: Currency.USD,
      exchangeRate: 32,
      originalAmount: 10_000,
      amount: 0,
    };
    expect(calculateLoanBalance(usdDebt)).toBe(320_000);
  });

  it('resolves stock valuation consistently across live, cost fallback, manual, and missing states', () => {
    expect(
      resolveAssetValuation({
        type: AssetType.STOCK,
        shares: 1000,
        avgCost: 500,
        currentPrice: 620,
        amount: 0,
      })
    ).toEqual({ value: 620_000, source: 'LIVE_PRICE', effectivePrice: 620, isEstimated: false });

    expect(
      resolveAssetValuation({
        type: AssetType.STOCK,
        shares: 1000,
        avgCost: 500,
        currentPrice: 0,
        amount: 0,
      })
    ).toEqual({ value: 500_000, source: 'COST_FALLBACK', effectivePrice: 500, isEstimated: true });

    expect(
      resolveAssetValuation({
        type: AssetType.STOCK,
        shares: 0,
        avgCost: 0,
        amount: 88_000,
      })
    ).toEqual({ value: 88_000, source: 'MANUAL', isEstimated: true });

    expect(
      resolveAssetValuation({
        type: AssetType.STOCK,
        shares: 0,
        avgCost: 0,
        amount: 0,
      })
    ).toEqual({ value: 0, source: 'MISSING', isEstimated: true });
  });
});
