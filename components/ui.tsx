import React, { PropsWithChildren, useState, useId } from 'react';
import { Info } from 'lucide-react';
import { formatMoney, formatMoneyCompact, MarketTone } from '../services/format';

/**
 * 僅保留給真正需要視覺框的情境（警示、彈窗內容、獨立空狀態、設定紅區）。
 * 一般清單與區塊一律改用平放＋分隔線，不再用 Card 包覆。
 */
export const Card = ({
  children,
  className = '',
  onClick,
  theme: _theme = 'dark',
  ...rest
}: PropsWithChildren<{
  className?: string;
  onClick?: () => void;
  theme?: 'dark' | 'warm';
  [key: string]: any;
}>) => {
  return (
    <div
      className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-[var(--shadow-card)] p-4 md:p-6 ${className}`}
      onClick={onClick}
      {...rest}
    >
      {children}
    </div>
  );
};

/**
 * 全站共用 ⓘ 說明展開元件：將公式、快照說明、操作步驟與技術名詞收折於點擊展開。
 */
export const InfoHint = ({
  label = '查看說明',
  children,
  className = '',
}: {
  label?: string;
  children: React.ReactNode;
  className?: string;
}) => {
  const [open, setOpen] = useState(false);
  const [topPx, setTopPx] = useState<number | null>(null);
  const btnRef = React.useRef<HTMLButtonElement>(null);
  const contentId = useId();

  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setTopPx(Math.min(window.innerHeight - 140, Math.max(16, rect.bottom + 8)));
    }
    setOpen(prev => !prev);
  };

  return (
    <span className={`relative inline-flex items-center align-middle ${className}`}>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-expanded={open}
        aria-controls={contentId}
        className="inline-flex items-center justify-center w-7 h-7 -my-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors shrink-0"
      >
        <Info size={14} />
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-[60]"
            onClick={e => {
              e.stopPropagation();
              setOpen(false);
            }}
          />
          <div
            id={contentId}
            role="note"
            onClick={e => e.stopPropagation()}
            style={topPx !== null ? { top: `${topPx}px` } : undefined}
            className="fixed left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-sm z-[62] p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl text-xs text-[var(--text-secondary)] leading-relaxed font-normal whitespace-normal animate-fade-in"
          >
            {children}
          </div>
        </>
      )}
    </span>
  );
};

/**
 * 全站平放區塊標題：統一標題左緣、ⓘ 說明與右側操作對齊。
 */
export const SectionHeader = ({
  title,
  info,
  infoLabel,
  action,
  className = '',
}: {
  title: React.ReactNode;
  info?: React.ReactNode;
  infoLabel?: string;
  action?: React.ReactNode;
  className?: string;
}) => {
  const [infoOpen, setInfoOpen] = useState(false);
  const infoId = useId();
  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between gap-2 min-h-[32px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight truncate">
            {title}
          </h2>
          {info && (
            <button
              type="button"
              onClick={() => setInfoOpen(prev => !prev)}
              aria-label={infoLabel || '查看說明'}
              aria-expanded={infoOpen}
              aria-controls={infoId}
              className="inline-flex items-center justify-center w-7 h-7 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors shrink-0"
            >
              <Info size={14} />
            </button>
          )}
        </div>
        {action && <div className="shrink-0 flex items-center gap-1.5">{action}</div>}
      </div>
      {info && infoOpen && (
        <div
          id={infoId}
          role="note"
          className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] leading-relaxed animate-fade-in"
        >
          {info}
        </div>
      )}
    </div>
  );
};

// 全站統一的「分頁列」樣式
export interface TabOption<T extends string = string> {
  value: T;
  label: string;
}

export const Tabs = <T extends string = string>({
  options,
  active,
  onChange,
  rightSlot,
}: {
  options: TabOption<T>[];
  active: T;
  onChange: (value: T) => void;
  rightSlot?: React.ReactNode;
}) => {
  return (
    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] flex-wrap gap-y-2">
      <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
        {options.map(opt => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`px-0.5 py-3 text-sm border-b-2 transition-all whitespace-nowrap shrink-0 min-h-[44px] ${
              active === opt.value
                ? 'text-[var(--accent-text)] border-[var(--accent)] font-semibold'
                : 'text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] font-medium'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
      {rightSlot && <div className="relative flex items-center gap-2 shrink-0">{rightSlot}</div>}
    </div>
  );
};

export const Button = ({
  children,
  onClick,
  variant = 'primary',
  theme: _theme = 'dark',
  className = '',
  disabled = false,
  loading = false,
  as: Component = 'button',
  ...rest
}: {
  children?: React.ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  theme?: 'dark' | 'warm';
  className?: string;
  disabled?: boolean;
  loading?: boolean;
  as?: React.ElementType;
  [x: string]: any;
}) => {
  const baseStyle =
    'px-4 py-2 min-h-[40px] rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed';
  const variants = {
    primary:
      'bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)]',
    secondary:
      'bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
    danger:
      'bg-[var(--gain-soft)] hover:brightness-110 text-[var(--gain)] border border-[var(--gain-border)]',
    ghost:
      'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]',
  };

  const props = {
    ...rest,
    onClick,
    disabled: disabled || loading,
    className: `${baseStyle} ${variants[variant]} ${className}`,
  };

  if (Component !== 'button') {
    delete (props as any).disabled;
  }

  return (
    <Component {...props}>
      {loading && (
        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
      )}
      {children}
    </Component>
  );
};

export const Input = ({
  onChange,
  value,
  type,
  theme: _theme = 'dark',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { theme?: 'dark' | 'warm' }) => {
  const isNumeric = type === 'number';
  const [localValue, setLocalValue] = React.useState(value !== undefined ? String(value) : '');

  React.useEffect(() => {
    if (value !== undefined) setLocalValue(String(value));
  }, [value]);

  const themeClass =
    'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] transition-all';

  if (isNumeric) {
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      setLocalValue(raw);
      if (raw.trim() === '') {
        const synth = { ...e, target: { ...e.target, value: '', valueAsNumber: Number.NaN } };
        onChange?.(synth as React.ChangeEvent<HTMLInputElement>);
        return;
      }
      const num = parseFloat(raw);
      if (!isNaN(num)) {
        const synth = { ...e, target: { ...e.target, value: String(num), valueAsNumber: num } };
        onChange?.(synth as React.ChangeEvent<HTMLInputElement>);
      }
    };
    return (
      <input
        {...props}
        type="text"
        inputMode="decimal"
        value={localValue}
        onChange={handleChange}
        className={`w-full rounded-xl px-3.5 py-2 text-sm ${themeClass} ${props.className || ''}`}
      />
    );
  }

  return (
    <input
      {...props}
      type={type}
      value={value}
      onChange={onChange}
      className={`w-full rounded-xl px-3.5 py-2 text-sm ${themeClass} ${props.className || ''}`}
    />
  );
};

export const Select = ({
  theme: _theme = 'dark',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { theme?: 'dark' | 'warm' }) => {
  const themeClass =
    'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] transition-all';
  return (
    <select
      {...props}
      className={`w-full rounded-xl px-3.5 py-2 text-sm ${themeClass} ${props.className || ''}`}
    >
      {props.children}
    </select>
  );
};

export const Badge = ({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'gain' | 'loss' | 'warn';
  className?: string;
}) => {
  const styles: Record<string, string> = {
    neutral: 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
    accent: 'bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent-border)]',
    gain: 'bg-[var(--gain-soft)] text-[var(--gain)] border-[var(--gain-border)]',
    loss: 'bg-[var(--loss-soft)] text-[var(--loss)] border-[var(--loss-border)]',
    warn: 'bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn-border)]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${styles[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

export const Amount = ({
  value,
  compact = false,
  showPlus = false,
  tone = 'default',
  className = '',
}: {
  value: number;
  compact?: boolean;
  showPlus?: boolean;
  /** default: 中性文字；market: 依台股紅漲綠跌上色；muted: 次要文字 */
  tone?: 'default' | 'market' | 'muted' | MarketTone;
  className?: string;
}) => {
  const formatted = compact
    ? formatMoneyCompact(value, { showPlus })
    : formatMoney(value, { showPlus });

  let colorClass = 'text-[var(--text-primary)]';
  if (tone === 'muted') {
    colorClass = 'text-[var(--text-secondary)]';
  } else if (tone === 'gain' || (tone === 'market' && Number.isFinite(value) && value > 0)) {
    colorClass = 'text-[var(--gain)]';
  } else if (tone === 'loss' || (tone === 'market' && Number.isFinite(value) && value < 0)) {
    colorClass = 'text-[var(--loss)]';
  }

  return <span className={`tabular-nums whitespace-nowrap ${colorClass} ${className}`}>{formatted}</span>;
};

export const EmptyState = ({
  icon,
  title,
  description,
  action,
  className = '',
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-10 px-4 ${className}`}
    >
      {icon && (
        <div className="w-11 h-11 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] flex items-center justify-center mb-3">
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold text-[var(--text-primary)]">{title}</p>
      {description && (
        <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-xs leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};

export const ListRow = ({
  leading,
  title,
  subtitle,
  trailing,
  onClick,
  className = '',
}: {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}) => {
  const interactive = Boolean(onClick);
  return (
    <div
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        interactive
          ? e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={`min-h-[44px] flex items-center justify-between gap-3 py-3 px-1 border-b border-[var(--border-subtle)] last:border-b-0 ${
        interactive
          ? 'cursor-pointer hover:bg-[var(--bg-surface-hover)] rounded-xl px-2 -mx-1 transition-colors'
          : ''
      } ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {leading && <div className="shrink-0">{leading}</div>}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-[var(--text-primary)] truncate">{title}</div>
          {subtitle && (
            <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{subtitle}</div>
          )}
        </div>
      </div>
      {trailing && <div className="shrink-0 text-right">{trailing}</div>}
    </div>
  );
};

export const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  theme: _theme = 'dark',
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children?: React.ReactNode;
  theme?: 'dark' | 'warm';
}) => {
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-2xl w-full max-w-lg shadow-2xl animate-fade-in max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center px-6 py-4 border-b border-[var(--border-subtle)] shrink-0">
          <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
          >
            ✕
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};
