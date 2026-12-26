

import React, { useState, useMemo } from 'react';
import { Button, Modal, Input, Select } from '../components/ui';
import { RecurringItem } from '../types';
import {
  RefreshCw, CheckCircle2, ArrowUpRight, ArrowDownLeft, Activity,
  Calendar, Trash2, Settings2, CalendarClock, Plus, Clock, AlertTriangle
} from 'lucide-react';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../constants';
import { formatMoney } from '../services/format';
import { wasRecurringExecuted, recurringPeriod, isRecurringActive, getOverdueRecurringItems, getUpcomingRecurringItems } from '../services/recurringSchedule';

interface RecurringProps {
  items: RecurringItem[];
  executedLog: Record<string, string[]>;
  onAdd: (item: RecurringItem) => void;
  onUpdate: (item: RecurringItem) => void;
  onExecute: (item: RecurringItem, date: string) => void;
  onDelete: (id: string) => void;
}

const CATEGORY_KEYWORDS: Record<string, string> = {
  'netflix': '娛樂', 'spotify': '娛樂', 'youtube': '娛樂', 'disney': '娛樂', 'game': '娛樂', 'steam': '娛樂',
  '房租': '居住', '管理費': '居住',
  '水電': '帳單', '瓦斯': '帳單', '手機': '帳單', '網路': '帳單', '電信': '帳單', '信用卡': '帳單',
  '房貸': '還款', '信貸': '還款', '車貸': '還款',
  '健身': '醫療', '保險': '醫療', '健保': '醫療',
  '薪水': '薪資', '薪資': '薪資', '獎金': '獎金',
  '股息': '股息', '配息': '股息',
  '捷運': '交通', '月票': '交通',
  '老婆': '家庭', '家用': '家庭', '雜費': '家庭', '孝親': '家庭', '小孩': '家庭',
  '學費': '其他'
};

export const Recurring: React.FC<RecurringProps> = ({ items, executedLog, onAdd, onUpdate, onExecute, onDelete }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState<Partial<RecurringItem>>({
    type: 'EXPENSE',
    frequency: 'MONTHLY',
    dayOfMonth: 1,
    monthOfYear: 1
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});



  const stats = useMemo(() => {
    let income = 0;
    let expense = 0;
    items.filter(isRecurringActive).forEach(item => {
      const monthlyAmount = item.frequency === 'YEARLY' ? Math.round(item.amount / 12) : item.amount;
      if (item.type === 'INCOME') income += monthlyAmount;
      else expense += monthlyAmount;
    });
    return { 
      income, 
      expense, 
      balance: income - expense, 
      savingsRate: income > 0 ? ((income - expense) / income) * 100 : 0 
    };
  }, [items]);

  const healthAdvice = useMemo(() => {
    const { balance, savingsRate } = stats;
    if (balance < 0) {
      return { level: 'danger' as const, text: '固定支出已經超過固定收入，每月入不敷出。建議優先檢視非必要的訂閱或固定扣款項目，或設法增加收入來源。' };
    }
    if (savingsRate < 10) {
      return { level: 'warning' as const, text: '儲蓄率偏低，扣除固定支出後可運用的資金有限，一旦有臨時開銷容易吃緊。建議檢視是否有可以刪減的固定項目。' };
    }
    if (savingsRate < 20) {
      return { level: 'ok' as const, text: '財務狀況穩定，固定收支結構還算健康，仍有進一步優化儲蓄率的空間。' };
    }
    return { level: 'good' as const, text: '儲蓄率表現健康，固定收支結構良好，可以考慮把多餘的結餘配置到投資或緊急預備金。' };
  }, [stats]);

  const healthAdviceColor = {
    danger: 'text-red-600',
    warning: 'text-amber-600',
    ok: 'text-[var(--text-primary)]',
    good: 'text-[var(--loss)]',
  }[healthAdvice.level];

  const currentMonth = new Date().getMonth() + 1;

  const overdueItems = useMemo(
    () => getOverdueRecurringItems(items, executedLog),
    [items, executedLog]
  );

  const upcomingItems = useMemo(
    () => getUpcomingRecurringItems(items, executedLog, new Date(), 3),
    [items, executedLog]
  );

  const isExecuted = (id: string) => {
    const item = items.find(item => item.id === id);
    return item ? wasRecurringExecuted(item, executedLog[id] ?? []) : false;
  };

  const handleOpenModal = () => {
    setFormErrors({});
    setFormData({ 
        type: 'EXPENSE', 
        frequency: 'MONTHLY', 
        dayOfMonth: 1, 
        monthOfYear: currentMonth,
        category: '家庭' 
    });
    setIsModalOpen(true);
  };

  const handleNameBlur = () => {
    if (formData.name) {
      const lowerName = formData.name.toLowerCase();
      for (const key in CATEGORY_KEYWORDS) {
        if (lowerName.includes(key)) {
          setFormData(prev => ({ ...prev, category: CATEGORY_KEYWORDS[key] }));
          break;
        }
      }
    }
  };

  const handleSubmit = () => {
    const errors: Record<string, string> = {};
    if (!formData.name?.trim()) {
      errors.name = '請輸入項目名稱';
    }
    if (!Number.isFinite(formData.amount) || Number(formData.amount) <= 0) {
      errors.amount = '請輸入大於 0 的金額';
    }
    if (
      !Number.isInteger(formData.dayOfMonth) ||
      Number(formData.dayOfMonth) < 1 ||
      Number(formData.dayOfMonth) > 31
    ) {
      errors.dayOfMonth = '請輸入 1 至 31 的整數日期';
    }
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    setFormErrors({});
    (formData.id ? onUpdate : onAdd)({
        id: formData.id || crypto.randomUUID(),
        status: formData.status,
        name: formData.name!.trim(),
        amount: Number(formData.amount),
        category: formData.category || '其他',
        type: formData.type as 'EXPENSE' | 'INCOME',
        frequency: (formData.frequency as 'MONTHLY' | 'YEARLY') || 'MONTHLY',
        dayOfMonth: Number(formData.dayOfMonth) || 1,
        monthOfYear: formData.frequency === 'YEARLY' ? (Number(formData.monthOfYear) || 1) : undefined
    });
    setIsModalOpen(false);
  };



  return (
    <div className="space-y-5 animate-fade-in">
       <div className="flex justify-between items-center gap-3">
         <div>
            <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                固定收支
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">管理訂閱服務、房租與定期扣款項目</p>
         </div>
         <Button onClick={handleOpenModal} title="新增固定項目" className="px-3.5 md:px-4 shrink-0">
            <Plus size={16}/>
            <span className="hidden md:inline">新增固定項目</span>
         </Button>
       </div>

       {overdueItems.length > 0 && (
         <div
           role="alert"
           className="bg-[var(--warn-soft)] border border-[var(--warn-border)] rounded-2xl p-4 space-y-2.5"
         >
           <div className="flex items-center gap-2 text-sm font-semibold text-[var(--warn)]">
             <AlertTriangle size={16} className="shrink-0" />
             <span>有 {overdueItems.length} 筆固定收支已過預定日尚未入帳</span>
           </div>
           <div className="space-y-2">
             {overdueItems.map(({ item, dueDate }) => (
               <div
                 key={item.id}
                 className="flex items-center justify-between gap-3 bg-[var(--bg-surface)]/80 border border-[var(--border-subtle)] rounded-xl px-3 py-2 text-xs"
               >
                 <div className="min-w-0">
                   <span className="font-semibold text-[var(--text-primary)]">{item.name}</span>
                   <span className="text-[var(--text-secondary)] ml-2 tabular-nums">
                     預定 {dueDate} · {formatMoney(item.amount)}
                   </span>
                 </div>
                 <button
                   type="button"
                   onClick={() => onExecute(item, dueDate)}
                   className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white font-semibold whitespace-nowrap shrink-0 hover:bg-[var(--accent-hover)] transition-colors"
                 >
                   立即補記
                 </button>
               </div>
             ))}
           </div>
         </div>
       )}

       {upcomingItems.length > 0 && (
         <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-3.5 space-y-2">
           <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
             <Clock size={14} className="shrink-0" />
             <span>未來 3 天內即將到期（{upcomingItems.length} 筆）</span>
           </div>
           <div className="flex flex-wrap gap-2">
             {upcomingItems.map(({ item, dueDate, daysUntil }) => (
               <span
                 key={item.id}
                 className="inline-flex items-center gap-1.5 text-xs bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1 tabular-nums text-[var(--text-primary)]"
               >
                 <span>{item.name}</span>
                 <span className="text-[var(--text-muted)]">
                   {daysUntil} 天後 ({dueDate.slice(5)}) · {formatMoney(item.amount)}
                 </span>
               </span>
             ))}
           </div>
         </div>
       )}

       <div className="grid grid-cols-2 gap-3 md:gap-5">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 md:p-5 flex items-center justify-between shadow-[var(--shadow-card)]">
             <div className="min-w-0">
                <p className="text-[var(--text-secondary)] text-xs font-medium mb-1 truncate">每月固定總收入</p>
                <h3 className="text-lg md:text-3xl font-bold text-[var(--loss)] tabular-nums tracking-tight whitespace-nowrap">
                   ${stats.income.toLocaleString()}
                </h3>
             </div>
             <div className="hidden sm:flex w-10 h-10 rounded-xl bg-[var(--loss-soft)] items-center justify-center text-[var(--loss)] border border-[var(--loss-border)] shrink-0">
                <ArrowUpRight size={18} />
             </div>
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 md:p-5 flex items-center justify-between shadow-[var(--shadow-card)]">
             <div className="min-w-0">
                <p className="text-[var(--text-secondary)] text-xs font-medium mb-1 truncate">每月固定總支出</p>
                <h3 className="text-lg md:text-3xl font-bold text-[var(--gain)] tabular-nums tracking-tight whitespace-nowrap">
                   ${stats.expense.toLocaleString()}
                </h3>
             </div>
             <div className="hidden sm:flex w-10 h-10 rounded-xl bg-[var(--gain-soft)] items-center justify-center text-[var(--gain)] border border-[var(--gain-border)] shrink-0">
                <ArrowDownLeft size={18} />
             </div>
          </div>
       </div>

       <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 flex flex-col md:flex-row items-center gap-6 relative overflow-hidden shadow-[var(--shadow-card)]">
          <div className="flex-1 space-y-1 z-10 w-full">
             <div className="flex items-center gap-2.5 mb-2.5">
                <span className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] flex items-center justify-center">
                   <Activity size={14}/>
                </span>
                <h3 className="font-semibold text-[var(--text-primary)] text-base">固定收支結構診斷</h3>
             </div>
             <div className="flex gap-6 text-sm">
                <div>
                   <span className="text-[var(--text-secondary)] block text-xs">預估每月結餘</span>
                   <span className={`text-lg font-bold tabular-nums ${stats.balance >= 0 ? 'text-[var(--loss)]' : 'text-[var(--gain)]'}`}>
                      {formatMoney(stats.balance)}
                   </span>
                </div>
                <div>
                   <span className="text-[var(--text-secondary)] block text-xs">儲蓄率</span>
                   <span className={`text-lg font-bold tabular-nums ${stats.savingsRate > 20 ? 'text-[var(--loss)]' : stats.savingsRate >= 0 ? 'text-[var(--warn)]' : 'text-[var(--gain)]'}`}>
                      {stats.savingsRate.toFixed(1)}%
                   </span>
                </div>
             </div>
             <p className={`text-xs leading-relaxed mt-3 pt-3 border-t border-[var(--border-subtle)] ${healthAdviceColor}`}>
                {healthAdvice.text}
             </p>
          </div>
          <div className="absolute left-0 bottom-0 right-0 h-1 bg-gradient-to-r from-[var(--loss)] via-[var(--gain)] to-[var(--gain)] opacity-50"></div>
       </div>

       <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-5">
          {items.map(item => {
             const executed = isExecuted(item.id);
             const isYearlyDue = item.frequency === 'YEARLY' && item.monthOfYear === currentMonth;
             const dateLabel = item.frequency === 'YEARLY'
                ? `每年 ${item.monthOfYear} 月 ${item.dayOfMonth} 號`
                : `每月 ${item.dayOfMonth} 號`;

             // Calculate visual status
             const isOverdue = isRecurringActive(item) && !executed && recurringPeriod(item)?.due;

             return (
               <div key={item.id} className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden flex flex-col transition-all hover:border-[var(--border-strong)] ${executed ? 'opacity-80' : 'border-l-4 border-l-[var(--gain)]'}`}>
                  <div className="p-3 md:p-5 flex-1 relative">
                     <div className="flex justify-between items-start mb-2 md:mb-3">
                        <div className="flex gap-1 md:gap-2 min-w-0">
                            <span className="px-1.5 md:px-2.5 py-0.5 md:py-1 rounded-full text-[9px] md:text-[10px] font-bold bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] truncate">
                                {item.category}
                            </span>
                            {item.frequency === 'YEARLY' && (
                                <span className={`hidden sm:inline px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 ${isYearlyDue ? 'bg-amber-500/20 text-amber-700 border-amber-500/50' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'}`}>
                                    {isYearlyDue ? '本月到期' : '年繳'}
                                </span>
                            )}
                        </div>
                        <button
                           onClick={() => onDelete(item.id)}
                           aria-label={`刪除 ${item.name}`}
                           title="刪除"
                           className="p-1 md:p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--gain-soft)] hover:text-[var(--gain)] transition-all shrink-0"
                        >
                           <Trash2 size={15} className="md:hidden"/>
                           <Trash2 size={18} className="hidden md:block"/>
                        </button>
                     </div>

                     <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base md:text-xl font-bold text-[var(--text-primary)] truncate" title={item.name}>{item.name}</h3>
                        <div className={`text-lg md:text-2xl font-bold tabular-nums whitespace-nowrap shrink-0 sm:hidden ${item.type === 'INCOME' ? 'text-[var(--loss)]' : 'text-[var(--gain)]'}`}>
                           {item.type === 'INCOME' ? '+' : '-'}${item.amount.toLocaleString()}
                        </div>
                     </div>

                     <div className="flex items-center gap-1.5 text-[var(--text-secondary)] text-xs mt-1 sm:mb-3">
                        <Calendar size={12}/> {dateLabel}
                     </div>

                     <div className={`hidden sm:block text-xl md:text-2xl font-bold tabular-nums truncate ${item.type === 'INCOME' ? 'text-[var(--loss)]' : 'text-[var(--gain)]'}`}>
                        {item.type === 'INCOME' ? '+' : '-'}${item.amount.toLocaleString()}
                     </div>
                  </div>

                  <div className="flex items-center gap-2 px-3 pb-3 text-xs">
                    <button className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] whitespace-nowrap" aria-label={`編輯 ${item.name}`} onClick={() => { setFormData({ ...item }); setIsModalOpen(true); }}>編輯</button>
                    {item.status !== 'ENDED' && <>
                      <button className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] whitespace-nowrap" aria-label={`${isRecurringActive(item) ? '暫停' : '恢復'} ${item.name}`} onClick={() => onUpdate({ ...item, status: isRecurringActive(item) ? 'PAUSED' : 'ACTIVE' })}>{isRecurringActive(item) ? '暫停' : '恢復'}</button>
                      <button className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] whitespace-nowrap" aria-label={`結束 ${item.name}`} onClick={() => onUpdate({ ...item, status: 'ENDED' })}>結束</button>
                    </>}
                  </div>
                  {/* Status Bar */}
                  <div className={`p-1.5 md:p-2.5 border-t border-[var(--border-subtle)] flex items-center justify-center gap-1 md:gap-2 text-[10px] md:text-xs font-bold text-center ${executed ? 'bg-[var(--loss-soft)] text-[var(--loss)]' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`}>
                     {!isRecurringActive(item) ? <span>{item.status === 'ENDED' ? '已結束' : '已暫停'}</span> : executed ? (
                         <>
                            <CheckCircle2 size={12} className="shrink-0"/>
                            <span className="truncate md:hidden">已入帳</span>
                            <span className="hidden md:inline truncate">{item.frequency === 'YEARLY' ? '本年度已入帳' : '本月已入帳'}</span>
                         </>
                     ) : (
                         <>
                            <Clock size={12} className="shrink-0"/>
                            <span className="truncate md:hidden">{isOverdue ? '待排程' : '待入帳'}</span>
                            <span className="hidden md:inline truncate">{isOverdue ? '等待系統排程...' : '等待到期自動入帳'}</span>
                         </>
                     )}
                  </div>
               </div>
             );
          })}

          {items.length === 0 && (
             <div onClick={handleOpenModal} className="col-span-full border-2 border-dashed border-[var(--border-subtle)] rounded-2xl h-40 flex flex-col items-center justify-center text-[var(--text-secondary)] hover:text-[var(--gain)] hover:border-[var(--gain-border)] hover:bg-[var(--bg-elevated)] cursor-pointer transition-all gap-2">
                <RefreshCw size={24} className="mb-2"/>
                <p>尚無固定項目，點擊新增</p>
             </div>
          )}
       </div>

       <Modal theme="warm" isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={formData.id ? '編輯固定項目' : '新增固定項目'}>
          <div className="space-y-6">
             <p className="text-xs text-[var(--text-secondary)]">修改不會更動歷史帳目。暫停／結束不再自動入帳；恢復只處理本期，不補過去月份。結束後如需再次使用，請新增項目。頻率變更請結束舊項目後新增。</p>
             <div>
                <label className="block text-sm text-[var(--text-secondary)] mb-2 font-medium">項目名稱 (Name)</label>
                <Input
                    theme="warm"
                    placeholder="例如：Netflix、房貸、年繳保費..."
                    aria-label="項目名稱"
                    aria-invalid={Boolean(formErrors.name)}
                    value={formData.name || ''}
                    onChange={e => {
                      setFormData({...formData, name: e.target.value});
                      if (formErrors.name) setFormErrors(prev => ({ ...prev, name: '' }));
                    }}
                    onBlur={handleNameBlur}
                    className={`text-lg ${formErrors.name ? 'border-[var(--gain)]' : ''}`}
                />
                {formErrors.name && (
                  <p role="alert" className="mt-1 text-xs text-[var(--gain)]">{formErrors.name}</p>
                )}
             </div>

             <div>
                <label className="block text-sm text-[var(--text-secondary)] mb-2 font-medium">收支類型 (Type)</label>
                <div className="grid grid-cols-2 gap-3">
                    <button
                        onClick={() => setFormData({...formData, type: 'EXPENSE'})}
                        className={`flex flex-col items-center justify-center p-4 rounded-xl border transition-all duration-200 group ${
                            formData.type === 'EXPENSE'
                            ? 'bg-[var(--loss-soft)] border-[var(--loss)] text-[var(--text-primary)] shadow-[0_0_10px_rgba(107,144,128,0.2)]'
                            : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)]'
                        }`}
                    >
                        <ArrowDownLeft size={24} className={`mb-2 ${formData.type === 'EXPENSE' ? 'text-[var(--loss)]' : 'text-[var(--text-muted)]'} group-hover:scale-105 transition-transform`} />
                        <span className="text-sm font-semibold">固定支出 (Expense)</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setFormData({...formData, type: 'INCOME'})}
                        className={`flex flex-col items-center justify-center p-4 rounded-xl border transition-all duration-200 group ${
                            formData.type === 'INCOME'
                            ? 'bg-[var(--gain-soft)] border-[var(--gain-border)] text-[var(--text-primary)]'
                            : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)]'
                        }`}
                    >
                        <ArrowUpRight size={24} className={`mb-2 ${formData.type === 'INCOME' ? 'text-[var(--gain)]' : 'text-[var(--text-muted)]'} group-hover:scale-105 transition-transform`} />
                        <span className="text-sm font-semibold">固定收入 (Income)</span>
                    </button>
                </div>
             </div>

             <div className="relative border border-[var(--border-subtle)] rounded-xl p-4 bg-[var(--bg-elevated)]">
                 <div className="absolute -top-3 left-3 bg-[var(--bg-surface)] px-2 text-xs font-bold text-[var(--gain)] flex items-center gap-1">
                    <Settings2 size={12}/> 設定細節
                 </div>

                 <div className="grid grid-cols-2 gap-4 mb-4">
                     <div>
                        <label className="block text-[10px] text-[var(--text-secondary)] mb-1 uppercase">頻率</label>
                        <Select
                            theme="warm"
                            value={formData.frequency}
                            disabled={!!formData.id}
                            onChange={e => setFormData({...formData, frequency: e.target.value as 'MONTHLY' | 'YEARLY'})}
                            className="h-12"
                        >
                            <option value="MONTHLY">每月 (Monthly)</option>
                            <option value="YEARLY">每年 (Yearly)</option>
                        </Select>
                     </div>
                     <div>
                        <label className="block text-[10px] text-[var(--text-secondary)] mb-1 uppercase">金額</label>
                        <Input
                            theme="warm"
                            type="number"
                            aria-label="金額"
                            aria-invalid={Boolean(formErrors.amount)}
                            value={formData.amount ?? ''}
                            onChange={e => {
                              const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                              setFormData({...formData, amount: val});
                              if (formErrors.amount) setFormErrors(prev => ({ ...prev, amount: '' }));
                            }}
                            className={`text-xl h-12 ${formErrors.amount ? 'border-[var(--gain)]' : ''}`}
                            placeholder="0"
                        />
                        {formErrors.amount && (
                          <p role="alert" className="mt-1 text-xs text-[var(--gain)]">{formErrors.amount}</p>
                        )}
                     </div>
                 </div>

                 <div className="pt-3 border-t border-[var(--border-subtle)]">
                    <label className="block text-[10px] text-[var(--text-secondary)] mb-2 uppercase flex items-center gap-2">
                        <CalendarClock size={12}/> 扣款/入帳日
                    </label>
                    <div className="flex gap-2">
                        {formData.frequency === 'YEARLY' && (
                            <div className="w-1/2">
                                <Select
                                    theme="warm"
                                    value={formData.monthOfYear}
                                    onChange={e => setFormData({...formData, monthOfYear: parseFloat(e.target.value)})}
                                >
                                    {Array.from({length: 12}, (_, i) => i + 1).map(m => (
                                        <option key={m} value={m}>{m} 月</option>
                                    ))}
                                </Select>
                            </div>
                        )}
                        <div className="relative flex-1">
                            <Input
                                theme="warm"
                                type="number"
                                aria-label="扣款日"
                                aria-invalid={Boolean(formErrors.dayOfMonth)}
                                placeholder="1-31"
                                value={formData.dayOfMonth ?? ''}
                                onChange={e => {
                                  const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                                  setFormData({...formData, dayOfMonth: val});
                                  if (formErrors.dayOfMonth) setFormErrors(prev => ({ ...prev, dayOfMonth: '' }));
                                }}
                                className={`pr-8 ${formErrors.dayOfMonth ? 'border-[var(--gain)]' : ''}`}
                            />
                            <span className="absolute right-3 top-2.5 text-[var(--text-secondary)] text-xs font-bold">日</span>
                        </div>
                    </div>
                    {formErrors.dayOfMonth && (
                      <p role="alert" className="mt-1 text-xs text-[var(--gain)]">{formErrors.dayOfMonth}</p>
                    )}
                 </div>
             </div>

             <div>
               <label className="block text-sm text-[var(--text-secondary)] mb-2 font-medium">類別 (Category)</label>
               <Select
                  theme="warm"
                  value={formData.category}
                  onChange={e => setFormData({...formData, category: e.target.value})}
                  className="h-12 text-lg"
               >
                  <option value="">請選擇類別</option>
                  {(() => {
                     const base = formData.type === 'EXPENSE' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
                     const options = formData.category && !base.includes(formData.category)
                        ? [...base, formData.category]
                        : base;
                     return options.map(c => (
                        <option key={c} value={c}>{c}</option>
                     ));
                  })()}
               </Select>
             </div>

             <Button theme="warm" className="w-full py-3.5 text-lg font-bold mt-2" onClick={handleSubmit}>
                {formData.id ? '儲存修改' : '確認新增'}
             </Button>
          </div>
       </Modal>
    </div>
  );
};
