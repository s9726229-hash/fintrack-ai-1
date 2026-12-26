import { describe, expect, it } from 'vitest';
import { calculateStockPerformance, parseStockTransactionCSV } from './stock';
import { Asset, AssetType, Currency } from '../types';

describe('parseStockTransactionCSV', () => {
  it('uses a safe explicit label when the broker CSV has no trade-type column', () => {
    const result = parseStockTransactionCSV([
      '成交日期,股票代號,買賣別,成交數量,成交價,應收付帳款',
      '2026/08/01,0000,買,1,100,-100',
    ].join('\n'));

    expect(result.error).toBeNull();
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].tradeType).toBe('未提供');
  });

  it('preserves the broker trade type when the optional column is present', () => {
    const result = parseStockTransactionCSV([
      '成交日期,股票代號,買賣別,交易種類,成交數量,成交價,應收付帳款',
      '2026/08/01,0000,買,盤中零股,1,100,-100',
    ].join('\n'));

    expect(result.error).toBeNull();
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].tradeType).toBe('盤中零股');
  });
});

describe('calculateStockPerformance fallback consistency', () => {
  it('falls back to cost valuation without fake -100% loss when currentPrice is missing', () => {
    const stock: Asset = {
      id: 's1',
      name: '假資料科技',
      symbol: '9999',
      type: AssetType.STOCK,
      currency: Currency.TWD,
      exchangeRate: 1,
      shares: 1000,
      avgCost: 100,
      currentPrice: 0,
      amount: 100_000,
      lastUpdated: Date.now(),
    };
    const perf = calculateStockPerformance(stock, []);
    expect(perf.marketValue).toBe(100_000);
    expect(perf.netProfit).toBe(0);
    expect(perf.roi).toBe(0);
  });
});
