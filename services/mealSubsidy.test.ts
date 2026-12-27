import { describe, it, expect } from 'vitest';
import { computeSubsidy, effectiveAmount, applyMealSubsidy, findSubsidyBackfill, applySubsidyBackfill, DEFAULT_MEAL_SUBSIDY } from './mealSubsidy';
import type { Transaction } from '../types';

const tx = (p: Partial<Transaction>): Transaction => ({ id: '1', date: '2026-12-01', amount: 140, category: '餐飲', item: `[發票] ${DEFAULT_MEAL_SUBSIDY.keyword}`, type: 'EXPENSE', ...p });

describe('mealSubsidy', () => {
  it('40 元筆自付 0、140 元筆自付 80', () => {
    expect(computeSubsidy(40, 60)).toBe(40);
    expect(effectiveAmount(tx({ amount: 40, subsidy: 40 }))).toBe(0);
    expect(computeSubsidy(140, 60)).toBe(60);
    expect(effectiveAmount(tx({ amount: 140, subsidy: 60 }))).toBe(80);
  });
  it('同日兩筆逐筆算不合併', () => {
    const a = applyMealSubsidy(tx({ id: 'a', amount: 40 }), DEFAULT_MEAL_SUBSIDY);
    const b = applyMealSubsidy(tx({ id: 'b', amount: 140 }), DEFAULT_MEAL_SUBSIDY);
    expect(effectiveAmount(a) + effectiveAmount(b)).toBe(80);
  });
  it('其他門市不補助、關閉時不補助', () => {
    expect(applyMealSubsidy(tx({ item: '[發票] 全家便利商店股份有限公司台北市第３２６門市部' }), DEFAULT_MEAL_SUBSIDY).subsidy).toBeUndefined();
    expect(applyMealSubsidy(tx({}), { ...DEFAULT_MEAL_SUBSIDY, enabled: false }).subsidy).toBeUndefined();
  });
  it('歷史補登預覽與 invoiceId 去重、不可重複沖銷', () => {
    const txs = [tx({ id: 'a', invoiceId: 'AA1', amount: 140 }), tx({ id: 'b', invoiceId: 'AA1', amount: 140 }), tx({ id: 'c', invoiceId: 'AA2', amount: 40 }), tx({ id: 'd', invoiceId: 'AA3', amount: 100, subsidy: 60 })];
    const { candidates, count, totalSubsidy } = findSubsidyBackfill(txs, DEFAULT_MEAL_SUBSIDY);
    expect(count).toBe(2);
    expect(totalSubsidy).toBe(100);
    const applied = applySubsidyBackfill(txs, candidates);
    expect(applied[0].subsidy).toBe(60);
    expect(findSubsidyBackfill(applied, DEFAULT_MEAL_SUBSIDY).count).toBe(1); // 僅剩重複發票那筆未沖銷
  });
});
