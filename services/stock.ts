import { Asset, StockPerformanceResult, StockTransaction, Transaction, DividendEvent } from "../types";
import { getFeeDiscount, getFinMindToken } from "./storage";
import { UNSPECIFIED_STOCK_TRADE_TYPE } from "../constants";
import { resolveAssetValuation } from "./finance";

// ============================================================
// FinMind Session-Level Cache (一個 Session 只打一次 FinMind)
// ============================================================
const FINMIND_BASE = 'https://api.finmindtrade.com/api/v4/data';

// K線歷史快取 (symbol → close陣列)
const klineCache: Record<string, { closes: number[], timestamp: number }> = {};

/** 台股是否開盤中（台灣時間 09:00–13:30，週一至週五） */
const isTWSEMarketOpen = (): boolean => {
    const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
    const day = now.getDay();
    if (day === 0 || day === 6) return false;
    const minutes = now.getHours() * 60 + now.getMinutes();
    return minutes >= 9 * 60 && minutes < 13 * 60 + 30;
};

// 開盤中鎖住快取（24hr），收盤後 6hr TTL 讓 15:00 後自然刷新
const getFinMindTTL = (): number =>
    isTWSEMarketOpen() ? 24 * 60 * 60 * 1000 : 6 * 60 * 60 * 1000;

// 股票中文名稱對照快取，一個 Session 只打一次 FinMind
let stockNameMap: Map<string, string> = new Map();
let stockInfoLoaded = false;

// 側欄 FinMind 燈號依真實請求結果更新：連線/回應失敗才轉紅，查無資料（空結果）不算連線異常
const dispatchFinMindStatus = (status: 'online' | 'offline') => {
    try {
        window.dispatchEvent(new CustomEvent('api-status-change', { detail: { api: 'finmind', status } }));
    } catch { /* SSR/測試環境無 window 時忽略 */ }
};

/** 通用 FinMind fetch，自動帶 token（若有）*/
const finmindFetch = async (params: Record<string, string>): Promise<any[] | null> => {
    const token = getFinMindToken();
    const url = new URL(FINMIND_BASE);
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    if (token) url.searchParams.set('token', token);
    try {
        const res = await fetch(url.toString());
        if (!res.ok) {
            dispatchFinMindStatus('offline');
            return null;
        }
        const json = await res.json();
        dispatchFinMindStatus('online');
        return Array.isArray(json.data) && json.data.length > 0 ? json.data : null;
    } catch {
        dispatchFinMindStatus('offline');
        return null;
    }
};

/** 股票基本資料載入中的 Promise（避免多檔股票同時觸發多次重複 FinMind 請求） */
let stockInfoLoadingPromise: Promise<void> | null = null;

/** 載入股票中文名稱表，一個 Session 只成功打一次 FinMind；失敗則下次呼叫會重試 */
const loadStockInfoMap = async (): Promise<void> => {
    if (stockInfoLoaded) return;
    if (stockInfoLoadingPromise) return stockInfoLoadingPromise;

    stockInfoLoadingPromise = (async () => {
        try {
            const data = await finmindFetch({ dataset: 'TaiwanStockInfo' });
            if (!data) return;
            const nameMap = new Map<string, string>();
            data.forEach((d: any) => {
                if (d.stock_id && d.stock_name) nameMap.set(d.stock_id, d.stock_name);
            });
            stockNameMap = nameMap;
            stockInfoLoaded = true;
        } catch { /* 失敗則不標記，下次呼叫會重試 */ }
        finally {
            stockInfoLoadingPromise = null;
        }
    })();

    return stockInfoLoadingPromise;
};

/** 查詢股票中文名稱（需先載入 stockInfoMap） */
export const lookupStockName = async (symbol: string): Promise<string | null> => {
    await loadStockInfoMap();
    return stockNameMap.get(symbol) ?? null;
};

/** 抓個股近90日K線（Session快取，一天只打一次 FinMind）*/
const fetchFinMindHistory = async (symbol: string): Promise<number[] | null> => {
    const now = Date.now();
    if (klineCache[symbol] && (now - klineCache[symbol].timestamp < getFinMindTTL())) {
        return klineCache[symbol].closes;
    }
    const startDate = new Date(now - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const data = await finmindFetch({ dataset: 'TaiwanStockPrice', data_id: symbol, start_date: startDate });
    if (!data) return null;
    const closes = data.map((d: any) => Number(d.close)).filter((v: number) => v > 0);
    if (closes.length === 0) return null;
    klineCache[symbol] = { closes, timestamp: now };
    return closes;
};

/**
 * Calculates detailed performance metrics for a single stock asset.
 * Follows precise Taiwanese stock market fee and tax rules.
 */
export const calculateStockPerformance = (stock: Asset, transactions: Transaction[] = []): StockPerformanceResult => {
    const shares = Number(stock.shares) || 0;
    const avgCost = Number(stock.avgCost) || 0;
    const currentPrice = Number(stock.currentPrice) || 0;

    let totalDividends = 0;
    if (stock.symbol && transactions.length > 0) {
        totalDividends = transactions
            .filter(t => t.type === 'DIVIDEND' && (t.item.includes(stock.symbol!) || t.note?.includes(stock.symbol!)))
            .reduce((sum, t) => sum + t.amount, 0);
    }

    if (shares === 0 || avgCost === 0) {
        return { totalCost: 0, marketValue: 0, estimatedReturn: 0, netProfit: 0, roi: 0, buyFee: 0, sellFee: 0, tax: 0, totalDividends };
    }

    const feeDiscount = getFeeDiscount();
    const feeRate = 0.001425;
    const minFee = 20;

    const isActuallyEtf = typeof stock.isEtf === 'boolean' ? stock.isEtf : (stock.symbol?.startsWith('00') || false);
    const taxRate = isActuallyEtf ? 0.001 : 0.003;

    const calculateFee = (price: number) => {
        const fee = Math.floor(price * shares * feeRate * feeDiscount);
        return fee < minFee ? minFee : fee;
    };

    const buyValue = avgCost * shares;
    const buyFee = calculateFee(avgCost);
    const totalCost = buyValue + buyFee;

    const valuation = resolveAssetValuation(stock);
    if (valuation.source !== 'LIVE_PRICE') {
        return {
            totalCost,
            marketValue: valuation.value,
            estimatedReturn: valuation.value,
            netProfit: 0,
            roi: 0,
            buyFee,
            sellFee: 0,
            tax: 0,
            totalDividends,
        };
    }

    const marketValue = currentPrice * shares;
    const sellFee = calculateFee(currentPrice);
    const tax = Math.floor(marketValue * taxRate);

    const estimatedReturn = marketValue - sellFee - tax;
    const netProfit = estimatedReturn - totalCost;
    const roi = totalCost > 0 ? (netProfit / totalCost) * 100 : 0;

    return {
        totalCost,
        marketValue,
        estimatedReturn,
        netProfit,
        roi,
        buyFee,
        sellFee,
        tax,
        totalDividends,
    };
};

/**
 * 以 FinMind 官方日線（TaiwanStockPrice）最新收盤價 + 官方股票名稱更新庫存基本資料。
 * 注意：FinMind 提供的是日線收盤價，不是盤中即時報價。
 */
export const enrichStockBasicInfo = async (stock: Asset): Promise<Partial<Asset> | null> => {
    if (!stock.symbol) return null;

    const [closes, officialName] = await Promise.all([
        fetchFinMindHistory(stock.symbol),
        lookupStockName(stock.symbol),
    ]);

    const latestClose = closes && closes.length > 0 ? closes[closes.length - 1] : 0;
    if (!(latestClose > 0)) {
        console.warn(`FinMind 查無 ${stock.symbol} 的收盤價，保留既有現價。`);
        return null;
    }

    return {
        name: officialName || stock.name || stock.symbol,
        currentPrice: latestClose,
    };
};

/** 從 FinMind 官方股利資料（TaiwanStockDividend）計算近12個月合計現金股利(TTM DPS)、配息頻率、最近除息/發放日，以及本年度所有除息事件清單 */
const fetchFinMindDividendTTM = async (symbol: string): Promise<{ dividendPerShare: number; dividendFrequency: string; exDate?: string; paymentDate?: string; eventsThisYear: DividendEvent[] } | null> => {
    const startDate = new Date();
    startDate.setFullYear(startDate.getFullYear() - 2);
    const data = await finmindFetch({ dataset: 'TaiwanStockDividend', data_id: symbol, start_date: startDate.toISOString().split('T')[0] });
    if (!data) return null;

    // FinMind 對同一次除息偶爾會有重複列（例如公告更正、補登），依除息日去重避免同一筆股息被算兩次
    const dedupedByExDate = new Map<string, any>();
    data.forEach((d: any) => {
        const exDateStr = d.CashExDividendTradingDate;
        const cash = Number(d.CashEarningsDistribution) || 0;
        if (!exDateStr || cash <= 0) return;
        dedupedByExDate.set(exDateStr, d);
    });
    const validEntries = Array.from(dedupedByExDate.values());

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 366);
    const ttmEntries = validEntries.filter((d: any) => new Date(d.CashExDividendTradingDate) >= cutoff);

    const currentYear = new Date().getFullYear();
    const eventsThisYear: DividendEvent[] = validEntries
        .filter((d: any) => new Date(d.CashExDividendTradingDate).getFullYear() === currentYear)
        .map((d: any) => ({
            exDate: d.CashExDividendTradingDate,
            paymentDate: d.CashDividendPaymentDate || undefined,
            dividendPerShare: Number(d.CashEarningsDistribution),
        }))
        .sort((a, b) => a.exDate.localeCompare(b.exDate));

    if (ttmEntries.length === 0) return { dividendPerShare: 0, dividendFrequency: 'N/A', eventsThisYear };

    const dividendPerShare = Math.round(ttmEntries.reduce((sum: number, d: any) => sum + Number(d.CashEarningsDistribution), 0) * 1000) / 1000;
    const count = ttmEntries.length;
    const dividendFrequency = count >= 10 ? 'monthly' : count >= 4 ? 'quarterly' : count >= 2 ? 'semi-annual' : 'annual';

    const latest = [...ttmEntries].sort((a: any, b: any) => a.CashExDividendTradingDate.localeCompare(b.CashExDividendTradingDate)).pop();

    return {
        dividendPerShare,
        dividendFrequency,
        exDate: latest?.CashExDividendTradingDate || undefined,
        paymentDate: latest?.CashDividendPaymentDate || undefined,
        eventsThisYear,
    };
};

/** 合併新抓到的本年度除息事件與既有紀錄，保留已標記入帳(recorded)的狀態 */
const mergeDividendEvents = (existing: DividendEvent[] | undefined, fresh: DividendEvent[]): DividendEvent[] | undefined => {
    if (fresh.length === 0) return existing;
    const existingMap = new Map((existing || []).map(e => [e.exDate, e]));
    return fresh.map(e => ({ ...e, recorded: existingMap.get(e.exDate)?.recorded ?? false }));
};

/** 依除息日回推當時實際持有的股數（用交易紀錄逐筆加減，避免用目前股數誤算過去的股息金額） */
export const getSharesHeldAtDate = (symbol: string, date: string, stockTransactions: StockTransaction[]): number => {
    return stockTransactions
        .filter(tx => tx.symbol === symbol && tx.date <= date)
        .reduce((shares, tx) => shares + (tx.side === 'BUY' ? tx.shares : -tx.shares), 0);
};

/**
 * 抓取單一股票代號本年度所有除息事件，並與既有紀錄合併（保留已標記入帳的 recorded 狀態）。
 * 獨立於 Asset/庫存之外，即使股票已全數賣出、Asset 物件已不存在，仍可持續追蹤該年度的股息事件。
 */
export const fetchDividendEventsForSymbol = async (symbol: string, existingEvents: DividendEvent[] | undefined): Promise<DividendEvent[] | null> => {
    const finmindResult = await fetchFinMindDividendTTM(symbol);
    if (!finmindResult) return null;
    return mergeDividendEvents(existingEvents, finmindResult.eventsThisYear) ?? [];
};

/**
 * 以 FinMind 官方股利資料集（TaiwanStockDividend）補上近 12 個月現金股利、配息頻率與最近除息/發放日。
 */
export const enrichStockDividendInfo = async (stock: Asset): Promise<Partial<Asset> | null> => {
    if (!stock.symbol) return null;

    const finmindResult = await fetchFinMindDividendTTM(stock.symbol);
    if (!finmindResult) return null;

    const { eventsThisYear, ...ttmInfo } = finmindResult;
    return ttmInfo;
};

/**
 * Parses a CSV string of Taiwanese stock brokerage transaction history.
 */
export const parseStockTransactionCSV = (csvText: string): { transactions: StockTransaction[], error: string | null } => {
  const transactions: StockTransaction[] = [];
  const lines = csvText.split('\n').map(line => line.trim()).filter(line => line);
  if (lines.length < 2) return { transactions: [], error: "CSV 檔案是空的或缺少標題列 (Header)。" };
  const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
  const findColumnIndex = (keywords: string[]): number => {
    for (const keyword of keywords) { const index = headers.findIndex(header => header.includes(keyword)); if (index !== -1) return index; }
    return -1;
  };
  const columnMap = { date: findColumnIndex(['成交日期']), symbol: findColumnIndex(['股票代號']), name: findColumnIndex(['股票名稱', '商品名稱']), side: findColumnIndex(['買賣別', '買賣']), tradeType: findColumnIndex(['交易種類', '交易別']), shares: findColumnIndex(['成交數量', '股數', '成交股數']), price: findColumnIndex(['成交價', '成交單價', '成交價格']), amount: findColumnIndex(['應收付帳款', '收付金額', '發生金額']), realizedProfit: findColumnIndex(['損益']), fee: findColumnIndex(['手續費']), tax: findColumnIndex(['交易稅']), };
  const requiredFields: { key: keyof typeof columnMap; name: string }[] = [ { key: 'date', name: '成交日期' }, { key: 'symbol', name: '股票代號' }, { key: 'side', name: '買賣別' }, { key: 'shares', name: '成交數量' }, { key: 'price', name: '成交價' }, { key: 'amount', name: '應收付帳款' }, ];
  const missingColumns = requiredFields.filter(field => columnMap[field.key] === -1);
  if (missingColumns.length > 0) { const missingNames = missingColumns.map(field => field.name); return { transactions: [], error: `CSV 檔案缺少必要的欄位，請檢查是否包含：${missingNames.join('、')}` }; }
  const cleanNumber = (str: string | undefined): number => { if (!str) return 0; const cleaned = str.replace(/"/g, '').replace(/,/g, ''); const num = parseFloat(cleaned); return isNaN(num) ? 0 : num; };
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('小計') || line.includes('總計')) continue;
    const parts = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
    try {
      const symbol = parts[columnMap.symbol]?.trim().replace(/"/g, '');
      const dateStr = parts[columnMap.date]?.trim().replace(/"/g, '');
      if (!symbol || !dateStr || !dateStr.match(/^\d{4}\/?\d{2}\/?\d{2}/)) continue;
      const sideText = parts[columnMap.side].trim().replace(/"/g, '');
      const side: 'BUY' | 'SELL' = sideText.includes('買') ? 'BUY' : 'SELL';
      const fees = columnMap.fee !== -1 ? cleanNumber(parts[columnMap.fee]) : 0;
      const tax = columnMap.tax !== -1 ? cleanNumber(parts[columnMap.tax]) : 0;
      const totalFees = fees + tax;
      const realizedProfitValue: number | undefined = side === 'SELL' ? (columnMap.realizedProfit !== -1 ? cleanNumber(parts[columnMap.realizedProfit]) : 0) : 0;
      const stockName = columnMap.name !== -1 ? parts[columnMap.name]?.trim().replace(/"/g, '') : undefined;
      const tradeType = columnMap.tradeType !== -1
        ? parts[columnMap.tradeType]?.trim().replace(/"/g, '')
        : '';
      transactions.push({ id: crypto.randomUUID(), date: dateStr.replace(/\//g, '-'), symbol: symbol, name: stockName, side: side, tradeType: tradeType || UNSPECIFIED_STOCK_TRADE_TYPE, shares: cleanNumber(parts[columnMap.shares]), price: cleanNumber(parts[columnMap.price]), fees: totalFees, realizedProfit: realizedProfitValue, amount: cleanNumber(parts[columnMap.amount]), });
    } catch (error) { console.warn(`Skipping invalid row during CSV parse: ${line}`, error); }
  }
  return { transactions, error: null };
};

export const parseStockInventoryCSV = (csvText: string): { assets: Partial<Asset>[], error: string | null } => {
    const assets: Partial<Asset>[] = [];
    const lines = csvText.split('\n').map(line => line.trim()).filter(line => line);
    if (lines.length < 2) return { assets: [], error: "CSV 檔案是空的或缺少標題列 (Header)。" };
    const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
    const findColumnIndex = (keywords: string[]): number => { for (const keyword of keywords) { const index = headers.findIndex(header => header.includes(keyword)); if (index !== -1) return index; } return -1; };
    const columnMap = { symbol: findColumnIndex(['股票代號']), name: findColumnIndex(['股票名稱']), shares: findColumnIndex(['合計庫存數量']), avgCost: findColumnIndex(['成本均價']), currentPrice: findColumnIndex(['現價']), };
    const requiredFields = ['symbol', 'name', 'shares', 'avgCost', 'currentPrice'];
    const missingColumns = requiredFields.filter(field => columnMap[field as keyof typeof columnMap] === -1);
    if (missingColumns.length > 0) return { assets: [], error: `CSV 缺少必要欄位: ${missingColumns.join(', ')}` };
    const cleanNumber = (str: string | undefined): number => { if (!str) return 0; const cleaned = str.replace(/"/g, '').replace(/,/g, ''); const num = parseFloat(cleaned); return isNaN(num) ? 0 : num; };
    const formatSymbol = (str: string | undefined): string => { if (!str) return ''; let cleaned = str.replace(/"/g, '').trim(); const dotIndex = cleaned.indexOf('.'); if (dotIndex !== -1) cleaned = cleaned.substring(0, dotIndex); return cleaned; };
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i]; const parts = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
        try {
            const symbol = formatSymbol(parts[columnMap.symbol]); if (!symbol) continue;
            assets.push({ symbol: symbol, name: parts[columnMap.name]?.trim().replace(/"/g, ''), shares: cleanNumber(parts[columnMap.shares]), avgCost: cleanNumber(parts[columnMap.avgCost]), currentPrice: cleanNumber(parts[columnMap.currentPrice]), });
        } catch (error) { console.warn(`Skipping invalid inventory row: ${line}`, error); }
    }
    return { assets, error: null };
};

export const fetchFinMindUsage = async (): Promise<{ user_count: number, api_request_limit: number } | null> => {
    const token = getFinMindToken();
    if (!token) return null;
    try {
        const res = await fetch("https://api.web.finmindtrade.com/v2/user_info", {
            headers: { "Authorization": `Bearer ${token}` }
        });
        if (!res.ok) return null;
        const json = await res.json();
        if (json.user_count !== undefined && json.api_request_limit !== undefined) {
            return {
                user_count: json.user_count,
                api_request_limit: json.api_request_limit
            };
        }
        return null;
    } catch {
        return null;
    }
};

/**
 * 依「同標的、間隔約一個月、扣款日相近、金額相近」的規律，偵測疑似定期定額的 BUY 交易。
 * 僅回傳候選清單供使用者確認勾選，不會自動套用標記。
 */
export const detectRecurringCandidates = (transactions: StockTransaction[]): StockTransaction[] => {
    const buysBySymbol = new Map<string, StockTransaction[]>();
    for (const t of transactions) {
        if (t.side !== 'BUY') continue;
        if (!buysBySymbol.has(t.symbol)) buysBySymbol.set(t.symbol, []);
        buysBySymbol.get(t.symbol)!.push(t);
    }

    const candidates: StockTransaction[] = [];
    for (const list of buysBySymbol.values()) {
        if (list.length < 3) continue;
        const sorted = [...list].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        let run: StockTransaction[] = [sorted[0]];
        const flushRun = () => { if (run.length >= 3) candidates.push(...run); };

        for (let i = 1; i < sorted.length; i++) {
            const prev = run[run.length - 1];
            const cur = sorted[i];
            const dayDiff = (new Date(cur.date).getTime() - new Date(prev.date).getTime()) / (1000 * 60 * 60 * 24);
            const isMonthlyGap = dayDiff >= 20 && dayDiff <= 40;
            const sameDayOfMonth = Math.abs(new Date(cur.date).getDate() - new Date(prev.date).getDate()) <= 3;
            const prevAmount = Math.abs(prev.amount);
            const amountClose = prevAmount > 0 && Math.abs(Math.abs(cur.amount) - prevAmount) / prevAmount <= 0.08;

            if (isMonthlyGap && sameDayOfMonth && amountClose) {
                run.push(cur);
            } else {
                flushRun();
                run = [cur];
            }
        }
        flushRun();
    }
    return candidates;
};
