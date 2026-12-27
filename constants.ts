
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
  PWA_INSTALL_DISMISSED: 'ft_pwa_install_dismissed', // 裝置端是否已關閉 PWA 安裝引導
};

export const PORTABLE_STORAGE_KEYS = [
  'ft_assets', 'ft_transactions', 'ft_recurring', 'ft_recurring_executed',
  'ft_portfolio_history', 'ft_budgets', 'ft_stock_history', 'ft_stock_transactions',
  'ft_stock_fee_discount', 'ft_tech_params', 'ft_dividend_events', 'ft_dividend_scanned_at',
] as const;

export const DEVICE_STORAGE_KEYS = ['ft_theme', 'ft_google_client_id', 'ft_backup_status', 'ft_nas_url', 'ft_pwa_install_dismissed'] as const;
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

// 低飽和資產類別色點：現金青、股票藍灰、基金紫灰、房地產暖灰、加密灰金、負債紅
export const ASSET_TYPE_COLORS: Record<string, string> = {
  CASH: '#4E9F9B',
  STOCK: '#6B8299',
  FUND: '#8B7FA8',
  REAL_ESTATE: '#A89578',
  CRYPTO: '#C8A96A',
  DEBT: '#E5484D',
  OTHER: '#78808C',
};

// 低飽和消費分類色點：餐飲橙、交通藍、醫療粉紅、居住黃等
export const CATEGORY_DOT_COLORS: Record<string, string> = {
  餐飲: '#D48A5A',
  交通: '#5E8BB5',
  醫療: '#C97B8E',
  居住: '#C8A96A',
  購物: '#8B7FA8',
  娛樂: '#4E9F9B',
  帳單: '#6B8299',
  家庭: '#A89578',
  還款: '#E5484D',
  其他: '#78808C',
  薪資: '#30A46C',
  獎金: '#C8A96A',
  股息: '#4E9F9B',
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

// 資產類別語意徽章色票（低飽和色點風格，相容深色與亮色模式）
export const ASSET_TYPE_WARM_COLORS: Record<string, { text: string; bg: string; bar: string; border?: string }> = {
  CASH: { text: '#4E9F9B', bg: 'rgba(78, 159, 155, 0.14)', bar: '#4E9F9B', border: 'rgba(78, 159, 155, 0.30)' },
  STOCK: { text: '#6B8299', bg: 'rgba(107, 130, 153, 0.16)', bar: '#6B8299', border: 'rgba(107, 130, 153, 0.32)' },
  FUND: { text: '#8B7FA8', bg: 'rgba(139, 127, 168, 0.15)', bar: '#8B7FA8', border: 'rgba(139, 127, 168, 0.30)' },
  REAL_ESTATE: { text: '#A89578', bg: 'rgba(168, 149, 120, 0.15)', bar: '#A89578', border: 'rgba(168, 149, 120, 0.30)' },
  CRYPTO: { text: '#C8A96A', bg: 'rgba(200, 169, 106, 0.14)', bar: '#C8A96A', border: 'rgba(200, 169, 106, 0.30)' },
  DEBT: { text: 'var(--gain)', bg: 'var(--gain-soft)', bar: 'var(--gain)', border: 'var(--gain-border)' },
  OTHER: { text: 'var(--text-secondary)', bg: 'var(--bg-elevated)', bar: '#78808C', border: 'var(--border-subtle)' },
};
