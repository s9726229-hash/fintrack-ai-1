
export const STORAGE_KEYS = {
  ASSETS: 'ft_assets',
  TRANSACTIONS: 'ft_transactions',
  RECURRING: 'ft_recurring',
  RECURRING_EXECUTED: 'ft_recurring_executed',
  HISTORY: 'ft_portfolio_history',
  BUDGETS: 'ft_budgets', // New V5.2
  STOCK_HISTORY: 'ft_stock_history', // New V5.9.3
  STOCK_TRANSACTIONS: 'ft_stock_transactions', // New V6.3.0
  FEE_DISCOUNT: 'ft_stock_fee_discount', // New V5.9.3
  TECH_PARAMS: 'ft_tech_params', // New V7.1.0
  DIVIDEND_EVENTS: 'ft_dividend_events', // New V7.10.0: 股息事件（獨立於 Asset，全賣出後仍保留）
  DIVIDEND_SCANNED_AT: 'ft_dividend_scanned_at', // New V7.10.0: 各股票代號上次掃描股息的時間，用來降低重複掃描
  THEME: 'ft_theme', // New: 'warm' | 'dark'，全站配色主題
};

export const PORTABLE_STORAGE_KEYS = [
  'ft_assets', 'ft_transactions', 'ft_recurring', 'ft_recurring_executed',
  'ft_portfolio_history', 'ft_budgets', 'ft_stock_history', 'ft_stock_transactions',
  'ft_stock_fee_discount', 'ft_tech_params', 'ft_dividend_events', 'ft_dividend_scanned_at',
] as const;

export const DEVICE_STORAGE_KEYS = ['ft_theme', 'ft_google_client_id', 'ft_backup_status', 'ft_nas_url'] as const;
export const SECRET_STORAGE_KEYS = ['ft_api_key', 'ft_finmind_token', 'ft_invos_token', 'ft_nas_pin'] as const;
export const REBUILDABLE_CACHE_KEYS = ['ft_dsslab_raw_cache'] as const;
export const UNSPECIFIED_STOCK_TRADE_TYPE = '未提供';

export const EXCHANGE_RATES_DEFAULT = {
  TWD: 1,
  USD: 32.5,
  JPY: 0.21,
};

export const EXPENSE_CATEGORIES = [
  '餐飲', '交通', '購物', '娛樂', '居住', '家庭', '帳單', '醫療', '還款', '其他'
];

export const BUDGET_EXCLUDED_CATEGORIES = ['投資', '還款'] as const;

export const BUDGET_CATEGORIES = EXPENSE_CATEGORIES.filter(
  c => !(BUDGET_EXCLUDED_CATEGORIES as readonly string[]).includes(c)
);

export const INCOME_CATEGORIES = [
  '薪資', '獎金', '股息', '兼職', '投資', '其他'
];

export const ASSET_TYPE_COLORS: Record<string, string> = {
  CASH: '#10b981', // Emerald
  STOCK: '#8b5cf6', // Violet
  FUND: '#ec4899', // Pink
  REAL_ESTATE: '#06b6d4', // Cyan
  CRYPTO: '#f59e0b', // Amber
  DEBT: '#ef4444', // Red
  OTHER: '#64748b', // Slate
};

export const ASSET_TYPE_LABELS: Record<string, string> = {
  CASH: '現金',
  STOCK: '股票',
  FUND: '基金',
  REAL_ESTATE: '房地產',
  CRYPTO: '加密貨幣',
  DEBT: '負債',
  OTHER: '其他',
};

// 資產類別語意徽章色票（相容深色財富風與亮色模式）
export const ASSET_TYPE_WARM_COLORS: Record<string, { text: string; bg: string; bar: string; border?: string }> = {
  CASH: { text: 'var(--loss)', bg: 'var(--loss-soft)', bar: 'var(--loss)', border: 'var(--loss-border)' },
  STOCK: { text: 'var(--accent-text)', bg: 'var(--accent-soft)', bar: 'var(--accent)', border: 'var(--accent-border)' },
  FUND: { text: '#A78BFA', bg: 'rgba(167, 139, 250, 0.14)', bar: '#A78BFA', border: 'rgba(167, 139, 250, 0.28)' },
  REAL_ESTATE: { text: '#38BDF8', bg: 'rgba(56, 189, 248, 0.14)', bar: '#38BDF8', border: 'rgba(56, 189, 248, 0.28)' },
  CRYPTO: { text: 'var(--warn)', bg: 'var(--warn-soft)', bar: 'var(--warn)', border: 'var(--warn-border)' },
  DEBT: { text: 'var(--gain)', bg: 'var(--gain-soft)', bar: 'var(--gain)', border: 'var(--gain-border)' },
  OTHER: { text: 'var(--text-secondary)', bg: 'var(--bg-elevated)', bar: 'var(--text-muted)', border: 'var(--border-subtle)' },
};
