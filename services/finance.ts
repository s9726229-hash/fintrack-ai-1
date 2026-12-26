
import { Asset, AssetType, Currency } from '../types';

export type ValuationSource = 'LIVE_PRICE' | 'COST_FALLBACK' | 'MANUAL' | 'MISSING';

export interface AssetValuation {
    value: number;
    source: ValuationSource;
    effectivePrice?: number;
    isEstimated: boolean;
}

/**
 * Single source of truth for asset valuation across Dashboard, Assets, and Investments.
 * Stock fallback policy:
 *   1. shares > 0 && currentPrice > 0 => Math.round(shares * currentPrice) (LIVE_PRICE)
 *   2. shares > 0 && avgCost > 0      => Math.round(shares * avgCost) (COST_FALLBACK, isEstimated=true)
 *   3. amount > 0                     => Math.round(amount) (MANUAL, isEstimated=true)
 *   4. otherwise                      => 0 (MISSING, isEstimated=true)
 */
export const resolveAssetValuation = (asset: Partial<Asset>): AssetValuation => {
    if (asset.type !== AssetType.STOCK) {
        const val = Number.isFinite(Number(asset.amount)) ? Math.round(Number(asset.amount)) : 0;
        return { value: val, source: 'MANUAL', isEstimated: false };
    }

    const shares = Number(asset.shares) || 0;
    const currentPrice = Number(asset.currentPrice) || 0;
    const avgCost = Number(asset.avgCost) || 0;
    const manualAmount = Number(asset.amount) || 0;

    if (shares > 0 && currentPrice > 0) {
        return {
            value: Math.round(shares * currentPrice),
            source: 'LIVE_PRICE',
            effectivePrice: currentPrice,
            isEstimated: false,
        };
    }

    if (shares > 0 && avgCost > 0) {
        return {
            value: Math.round(shares * avgCost),
            source: 'COST_FALLBACK',
            effectivePrice: avgCost,
            isEstimated: true,
        };
    }

    if (manualAmount > 0) {
        return {
            value: Math.round(manualAmount),
            source: 'MANUAL',
            isEstimated: true,
        };
    }

    return {
        value: 0,
        source: 'MISSING',
        isEstimated: true,
    };
};

/**
 * Parses YYYY-MM-DD as a local calendar date (avoiding UTC midnight timezone shift).
 */
export const parseLocalDate = (dateStr: string): Date | null => {
    const trimmed = dateStr.trim();
    const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
    if (match) {
        const year = Number(match[1]);
        const month = Number(match[2]) - 1;
        const day = Number(match[3]);
        const d = new Date(year, month, day);
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const fallback = new Date(trimmed);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
};

/**
 * Adds an integer number of months to a local date, clamping day-of-month to month end.
 */
export const addMonths = (date: Date, months: number): Date => {
    const wholeMonths = Math.round(months);
    const targetMonthIndex = date.getFullYear() * 12 + date.getMonth() + wholeMonths;
    const targetYear = Math.floor(targetMonthIndex / 12);
    const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
    const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    return new Date(targetYear, targetMonth, Math.min(date.getDate(), lastDayOfTargetMonth));
};

/**
 * Counts whole billing cycles elapsed between startDate and `at`,
 * taking day-of-month into account so payment isn't deducted before the due day.
 */
export const getElapsedLoanMonths = (startDateStr: string, at: Date = new Date()): number | null => {
    const start = parseLocalDate(startDateStr);
    if (!start) return null;
    let months = (at.getFullYear() - start.getFullYear()) * 12 + (at.getMonth() - start.getMonth());
    if (at.getDate() < start.getDate()) {
        months -= 1;
    }
    return months;
};

/**
 * Computes the exact grace period end date, supporting fractional years (e.g. 1.5 -> 18 months).
 */
export const getLoanGraceEndDate = (asset: Partial<Asset>): Date | null => {
    if (!asset.startDate || !asset.interestOnlyPeriod || asset.interestOnlyPeriod <= 0) return null;
    const start = parseLocalDate(asset.startDate);
    if (!start) return null;
    return addMonths(start, Math.round(asset.interestOnlyPeriod * 12));
};

/**
 * Calculates the remaining loan balance (in TWD) using Taiwan's standard
 * Equal Principal & Interest (本息平均攤還法) amortization formula.
 * This is the single source of truth for loan calculations across the app.
 */
export const calculateLoanBalance = (asset: Partial<Asset>, at: Date = new Date()): number => {
    if (asset.type !== AssetType.DEBT) {
        return asset.amount || 0;
    }

    const rateMultiplier =
        asset.currency && asset.currency !== Currency.TWD && asset.exchangeRate
            ? asset.exchangeRate
            : 1;

    if (!asset.startDate || !asset.originalAmount) {
        if (asset.amount && asset.amount > 0) return asset.amount;
        return Math.round((asset.originalAmount || 0) * rateMultiplier);
    }

    const principalTwd = asset.originalAmount * rateMultiplier;
    const annualRate = asset.interestRate ?? 2; // Preserve an explicitly entered 0%.
    const totalYears = asset.termYears || 20;
    const graceYears = asset.interestOnlyPeriod || 0;

    const monthsPassed = getElapsedLoanMonths(asset.startDate, at);
    if (monthsPassed === null || monthsPassed < 0) return Math.round(principalTwd);

    const totalMonths = Math.max(0, Math.round(totalYears * 12));
    const graceMonths = Math.max(0, Math.round(graceYears * 12));

    // Phase 1: Grace Period (Interest Only). Principal does not decrease.
    if (monthsPassed <= graceMonths) {
        return Math.round(principalTwd);
    }

    // Phase 2: Repayment Period (本息平均攤還 Amortization).
    const monthlyRate = (annualRate / 100) / 12;
    const totalAmortizationMonths = totalMonths - graceMonths;
    if (totalAmortizationMonths <= 0) return 0;

    const paymentsMade = monthsPassed - graceMonths;

    // If all payments have been made, the loan is paid off.
    if (paymentsMade >= totalAmortizationMonths) return 0;

    // Handle 0% interest rate as a special case (linear reduction).
    if (monthlyRate === 0) {
        return Math.round(principalTwd * (1 - (paymentsMade / totalAmortizationMonths)));
    }

    // Standard equal-payment amortization formula for remaining balance.
    const factorN = Math.pow(1 + monthlyRate, totalAmortizationMonths);
    const factorP = Math.pow(1 + monthlyRate, paymentsMade);

    const remaining = principalTwd * (factorN - factorP) / (factorN - 1);

    return Math.round(remaining);
};
