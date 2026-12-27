import type { Transaction } from '../types';

export interface MealSubsidySettings { enabled: boolean; keyword: string; cap: number; }
export const DEFAULT_MEAL_SUBSIDY: MealSubsidySettings = {
  enabled: true,
  keyword: '全家便利商店股份有限公司苗栗縣第二六門市部',
  cap: 60,
};
const KEY = 'ft_meal_subsidy';

export const getMealSubsidySettings = (): MealSubsidySettings => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_MEAL_SUBSIDY };
    const p = JSON.parse(raw);
    return {
      enabled: p.enabled !== false,
      keyword: typeof p.keyword === 'string' && p.keyword.trim() ? p.keyword : DEFAULT_MEAL_SUBSIDY.keyword,
      cap: Number.isFinite(p.cap) && p.cap >= 0 ? p.cap : DEFAULT_MEAL_SUBSIDY.cap,
    };
  } catch { return { ...DEFAULT_MEAL_SUBSIDY }; }
};
export const saveMealSubsidySettings = (s: MealSubsidySettings) => {
  localStorage.setItem(KEY, JSON.stringify(s));
};

/** 每筆補助 = min(金額, 上限)，未用完作廢、逐筆不合併 */
export const computeSubsidy = (amount: number, cap: number): number =>
  Math.max(0, Math.min(amount, cap));

export const matchesSubsidyStore = (item: string, keyword: string): boolean =>
  !!keyword.trim() && item.includes(keyword.trim());

/** 匯入時套用：符合門市關鍵字才加 subsidy 欄位 */
export const applyMealSubsidy = (t: Transaction, s: MealSubsidySettings = getMealSubsidySettings()): Transaction => {
  if (!s.enabled || t.type !== 'EXPENSE' || !matchesSubsidyStore(t.item, s.keyword)) return t;
  const subsidy = computeSubsidy(t.amount, s.cap);
  return subsidy > 0 ? { ...t, subsidy } : t;
};

/** 統計/預算/現金流用的自付金額 */
export const effectiveAmount = (t: Transaction): number =>
  t.type === 'EXPENSE' ? Math.max(0, t.amount - (t.subsidy ?? 0)) : t.amount;

/** 歷史補登候選：符合門市、尚無補助；以 invoiceId 去重（同發票只算一筆） */
export const findSubsidyBackfill = (txs: Transaction[], s: MealSubsidySettings = getMealSubsidySettings()) => {
  const seen = new Set<string>();
  const candidates: { id: string; subsidy: number }[] = [];
  for (const t of txs) {
    if (t.type !== 'EXPENSE' || t.subsidy !== undefined || !matchesSubsidyStore(t.item, s.keyword)) continue;
    const key = t.invoiceId || t.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const subsidy = computeSubsidy(t.amount, s.cap);
    if (subsidy > 0) candidates.push({ id: t.id, subsidy });
  }
  return { candidates, count: candidates.length, totalSubsidy: candidates.reduce((a, c) => a + c.subsidy, 0) };
};

export const applySubsidyBackfill = (txs: Transaction[], candidates: { id: string; subsidy: number }[]): Transaction[] => {
  const map = new Map(candidates.map(c => [c.id, c.subsidy]));
  return txs.map(t => (map.has(t.id) && t.subsidy === undefined ? { ...t, subsidy: map.get(t.id) } : t));
};
