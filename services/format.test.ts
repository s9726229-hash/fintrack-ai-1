import { describe, expect, it } from 'vitest';
import {
  formatChange,
  formatDate,
  formatEmpty,
  formatMoney,
  formatMoneyCompact,
  formatPercent,
} from './format';

describe('format utilities', () => {
  it('formats money with sign before dollar symbol and guards invalid numbers', () => {
    expect(formatMoney(12345.6)).toBe('$12,346');
    expect(formatMoney(-909403)).toBe('-$909,403');
    expect(formatMoney(500, { showPlus: true })).toBe('+$500');
    expect(formatMoney(0, { showPlus: true })).toBe('$0');
    expect(formatMoney(Number.NaN)).toBe('—');
  });

  it('formats compact money consistently', () => {
    expect(formatMoneyCompact(150000000)).toBe('$1.5億');
    expect(formatMoneyCompact(2500000)).toBe('$250萬');
    expect(formatMoneyCompact(-35400)).toBe('-$3.5萬');
    expect(formatMoneyCompact(8500)).toBe('$8,500');
    expect(formatMoneyCompact(Number.POSITIVE_INFINITY)).toBe('—');
  });

  it('formats percentages safely', () => {
    expect(formatPercent(12.345)).toBe('12.3%');
    expect(formatPercent(2.5, { decimals: 2, showPlus: true })).toBe('+2.50%');
    expect(formatPercent(-0.45, { decimals: 2 })).toBe('-0.45%');
    expect(formatPercent(Number.NaN)).toBe('—');
  });

  it('formats dates in ymd, md, and relative modes', () => {
    const now = new Date('2026-12-27T10:00:00+08:00');
    expect(formatDate('2026-12-27', { style: 'ymd' })).toBe('2026/12/27');
    expect(formatDate('2026-12-27', { style: 'md' })).toBe('12月27日');
    expect(formatDate('2026-12-27', { style: 'relative', now })).toBe('今天');
    expect(formatDate('2026-12-26', { style: 'relative', now })).toBe('昨天');
    expect(formatDate('2026-12-10', { style: 'relative', now })).toBe('12月10日');
    expect(formatDate('2025-12-10', { style: 'relative', now })).toBe('2025年12月10日');
    expect(formatDate('invalid-date')).toBe('—');
    expect(formatDate(null)).toBe('—');
  });

  it('formats market changes using Taiwan convention (positive=gain, negative=loss)', () => {
    expect(formatChange(1200)).toEqual({ text: '+$1,200', tone: 'gain' });
    expect(formatChange(-350)).toEqual({ text: '-$350', tone: 'loss' });
    expect(formatChange(0)).toEqual({ text: '$0', tone: 'neutral' });
    expect(formatChange(3.456, { mode: 'percent' })).toEqual({ text: '+3.46%', tone: 'gain' });
    expect(formatChange(Number.NaN)).toEqual({ text: '—', tone: 'neutral' });
  });

  it('formats empty values with fallback', () => {
    expect(formatEmpty('')).toBe('—');
    expect(formatEmpty('   ')).toBe('—');
    expect(formatEmpty(undefined)).toBe('—');
    expect(formatEmpty(Number.NaN)).toBe('—');
    expect(formatEmpty('台積電')).toBe('台積電');
    expect(formatEmpty(0)).toBe('0');
  });
});
