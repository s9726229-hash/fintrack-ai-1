import { describe, expect, it } from 'vitest';
import type { RecurringItem } from '../types';
import { getOverdueRecurringItems, getUpcomingRecurringItems, localMonthKey, planRecurring } from './recurringSchedule';

const item: RecurringItem = { id: 'rent', name: '租金', amount: 100, category: '居住', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 31 };
describe('recurring periods', () => {
  it('never schedules paused or ended items and preserves the execution log', () => {
    for (const status of ['PAUSED', 'ENDED'] as const) {
      const result = planRecurring([{ ...item, status }], { rent: ['2026-01'] }, [], new Date(2026, 1, 28));
      expect(result.additions).toEqual([]);
      expect(result.nextLog).toEqual({ rent: ['2026-01'] });
    }
  });
  it('respects an existing annual execution when reading a monthly item', () => {
    const result = planRecurring([{ ...item, frequency: 'MONTHLY' }], { rent: ['2026'] }, [], new Date(2026, 1, 28));
    expect(result.additions).toEqual([]);
  });
  it('clamps month-end in both leap and ordinary February', () => {
    expect(planRecurring([item], {}, [], new Date(2026, 1, 28)).additions[0].date).toBe('2026-02-28');
    expect(planRecurring([item], {}, [], new Date(2024, 1, 29)).additions[0].date).toBe('2024-02-29');
    expect(planRecurring([item], {}, [], new Date(2026, 1, 27)).additions).toEqual([]);
  });
  it('recognizes legacy annual logs across later months, but not next year', () => {
    const annual = { ...item, frequency: 'YEARLY' as const, monthOfYear: 7 };
    expect(planRecurring([annual], { rent: ['2026-07'] }, [], new Date(2026, 8, 9)).additions).toEqual([]);
    expect(planRecurring([annual], { rent: ['2026-07'] }, [], new Date(2027, 8, 9)).additions).toHaveLength(1);
  });
  it('uses local month and retries interrupted logging without duplicating transactions', () => {
    const today = new Date(2026, 8, 1);
    expect(localMonthKey(today)).toBe('2026-09');
    const dueItem = { ...item, dayOfMonth: 1 };
    const first = planRecurring([dueItem], {}, [], today);
    const retry = planRecurring([dueItem], {}, first.additions, today);
    expect(retry.additions).toEqual([]);
    expect(retry.nextLog.rent).toEqual(['2026-09']);
    expect(planRecurring([dueItem], first.nextLog, first.additions, today).additions).toEqual([]);
  });

  it('lists overdue active recurring items sorted by descending amount', () => {
    const today = new Date(2026, 8, 20);
    const items: RecurringItem[] = [
      { id: 'small', name: '串流', amount: 390, category: '娛樂', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 5 },
      { id: 'big', name: '房貸', amount: 32000, category: '還款', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 15 },
      { id: 'done', name: '電信', amount: 999, category: '帳單', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 10 },
      { id: 'future', name: '管理費', amount: 3000, category: '居住', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 28 },
      { id: 'paused', name: '暫停項目', amount: 50000, category: '其他', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 1, status: 'PAUSED' },
    ];
    const overdue = getOverdueRecurringItems(items, { done: ['2026-09'] }, today);
    expect(overdue.map(o => o.item.id)).toEqual(['big', 'small']);
    expect(overdue[0].dueDate).toBe('2026-09-15');
  });

  it('lists upcoming recurring items due within 3 days and excludes already executed ones', () => {
    const today = new Date(2026, 8, 12); // Sep 12
    const items: RecurringItem[] = [
      { id: 'soon1', name: '信貸扣款', amount: 15000, category: '還款', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 14 },
      { id: 'soonDone', name: '已提前入帳', amount: 5000, category: '帳單', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 13 },
      { id: 'far', name: '月底租金', amount: 25000, category: '居住', type: 'EXPENSE', frequency: 'MONTHLY', dayOfMonth: 28 },
    ];
    const upcoming = getUpcomingRecurringItems(items, { soonDone: ['2026-09'] }, today, 3);
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0].item.id).toBe('soon1');
    expect(upcoming[0].daysUntil).toBe(2);
  });
});
