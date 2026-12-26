// 全站統一的金額顯示格式：負號放在 $ 前面（-$909,403），一律取整數，
// 避免同一畫面出現 $-909,403 / -$978,403 / $12,157,325.4 三種寫法。
export const formatMoney = (n: number, options?: { showPlus?: boolean }): string => {
  if (!Number.isFinite(n)) return '—';
  const rounded = Math.round(n);
  const abs = Math.abs(rounded).toLocaleString();
  if (rounded < 0) return `-$${abs}`;
  if (options?.showPlus && rounded > 0) return `+$${abs}`;
  return `$${abs}`;
};

// 窄版小卡用的簡短格式（百萬以上取整數萬、十萬以下顯示到小數第一位），
// 供手機版 KPI 卡片避免數字被 truncate 截斷看不全。
export const formatMoneyCompact = (n: number, options?: { showPlus?: boolean }): string => {
  if (!Number.isFinite(n)) return '—';
  const rounded = Math.round(n);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : options?.showPlus && rounded > 0 ? '+' : '';
  let body: string;
  if (abs >= 100000000) {
    body = `${(abs / 100000000).toLocaleString(undefined, { maximumFractionDigits: 1 })}億`;
  } else if (abs >= 1000000) {
    body = `${Math.round(abs / 10000).toLocaleString()}萬`;
  } else if (abs >= 10000) {
    body = `${(abs / 10000).toLocaleString(undefined, { maximumFractionDigits: 1 })}萬`;
  } else {
    body = abs.toLocaleString();
  }
  return `${sign}$${body}`;
};

// 全站統一百分比格式（預設小數 1 位，異常數值回傳 —）
export const formatPercent = (
  value: number,
  options?: { decimals?: number; showPlus?: boolean }
): string => {
  if (!Number.isFinite(value)) return '—';
  const decimals = options?.decimals ?? 1;
  const fixed = Math.abs(value).toFixed(decimals);
  if (value < 0) return `-${fixed}%`;
  if (options?.showPlus && value > 0) return `+${fixed}%`;
  return `${fixed}%`;
};

// 全站統一日期格式：
// - ymd: 2026/12/27
// - md: 12月27日
// - relative: 今天 / 昨天 / 12月27日（跨年顯示 2025年12月27日）
export const formatDate = (
  input: string | number | Date | null | undefined,
  options?: { style?: 'ymd' | 'md' | 'relative'; now?: Date }
): string => {
  if (input === null || input === undefined || input === '') return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';

  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const style = options?.style ?? 'ymd';

  if (style === 'md') {
    return `${month}月${day}日`;
  }

  if (style === 'relative') {
    const now = options?.now ?? new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const targetStart = new Date(year, date.getMonth(), day).getTime();
    const diffDays = Math.round((todayStart - targetStart) / 86400000);
    if (diffDays === 0) return '今天';
    if (diffDays === 1) return '昨天';
    if (year !== now.getFullYear()) return `${year}年${month}月${day}日`;
    return `${month}月${day}日`;
  }

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}/${mm}/${dd}`;
};

export type MarketTone = 'gain' | 'loss' | 'neutral';

// 漲跌與損益語意格式（台股慣例：正數為 gain 紅漲，負數為 loss 綠跌）
export const formatChange = (
  value: number,
  options?: { mode?: 'money' | 'percent'; decimals?: number }
): { text: string; tone: MarketTone } => {
  if (!Number.isFinite(value)) {
    return { text: '—', tone: 'neutral' };
  }
  const mode = options?.mode ?? 'money';
  const tone: MarketTone = value > 0 ? 'gain' : value < 0 ? 'loss' : 'neutral';
  const text =
    mode === 'percent'
      ? formatPercent(value, { decimals: options?.decimals ?? 2, showPlus: true })
      : formatMoney(value, { showPlus: true });
  return { text, tone };
};

export const formatEmpty = (
  value: string | number | null | undefined,
  fallback = '—'
): string => {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string' && value.trim() === '') return fallback;
  if (typeof value === 'number' && !Number.isFinite(value)) return fallback;
  return String(value);
};
