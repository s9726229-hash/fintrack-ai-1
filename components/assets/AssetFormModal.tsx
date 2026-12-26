
import React, { useState } from 'react';
import { Modal, Input, Select, Button } from '../ui';
import { Asset, AssetType, Currency } from '../../types';
import { calculateLoanBalance } from '../../services/finance';
import { Wallet, TrendingUp, Landmark, Bitcoin, Home, CreditCard, Coins, Calendar, Calculator, ChevronDown } from 'lucide-react';

interface AssetFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  formData: Partial<Asset>;
  setFormData: (data: Partial<Asset>) => void;
  editingId: string | null;
  onSubmit: () => void;
  errors?: Record<string, string>;
  /** 現金/存款帳戶清單，供負債選擇每月扣款帳戶 */
  cashAccounts?: { id: string; name: string }[];
}

const TYPE_CONFIG: Record<AssetType, { icon: any, label: string, colorClass: string }> = {
  [AssetType.CASH]: { icon: Wallet, label: '現金/存款', colorClass: 'text-[var(--loss)]' },
  [AssetType.STOCK]: { icon: TrendingUp, label: '股票投資', colorClass: 'text-[var(--accent-text)]' },
  [AssetType.FUND]: { icon: Landmark, label: '共同基金', colorClass: 'text-violet-400' },
  [AssetType.CRYPTO]: { icon: Bitcoin, label: '加密貨幣', colorClass: 'text-[var(--warn)]' },
  [AssetType.REAL_ESTATE]: { icon: Home, label: '房地產', colorClass: 'text-sky-400' },
  [AssetType.DEBT]: { icon: CreditCard, label: '負債/貸款', colorClass: 'text-[var(--gain)]' },
  [AssetType.OTHER]: { icon: Coins, label: '其他資產', colorClass: 'text-[var(--text-secondary)]' },
};

export const AssetFormModal: React.FC<AssetFormModalProps> = ({
  isOpen, onClose, formData, setFormData, editingId, onSubmit, errors = {}, cashAccounts = []
}) => {
  const [showMoreTypes, setShowMoreTypes] = useState(false);
  const isAdvancedType =
    formData.type === AssetType.CRYPTO ||
    formData.type === AssetType.REAL_ESTATE ||
    formData.type === AssetType.OTHER;
    
  const handleAmountChange = (key: 'originalAmount' | 'exchangeRate', rawValue: string) => {
      const parsed = rawValue === '' ? undefined : parseFloat(rawValue);
      const safeVal = parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined;
      const newData: Partial<Asset> = { ...formData, [key]: safeVal };

      if (newData.currency !== Currency.TWD) {
          const org = newData.originalAmount || 0;
          const rate = newData.exchangeRate || 1;
          newData.amount = Math.round(org * rate);
      } else if (key === 'originalAmount') {
          if (formData.type !== AssetType.DEBT || !formData.startDate) {
              newData.amount = safeVal ?? 0;
          }
      }
      setFormData(newData);
  };

  const calculatedPreview = formData.type === AssetType.DEBT && formData.startDate && formData.originalAmount 
    ? calculateLoanBalance(formData as Asset) 
    : null;

  return (
    <Modal theme="warm" isOpen={isOpen} onClose={onClose} title={editingId ? "編輯資產" : "新增資產"}>
        <div className="space-y-6">
          <div>
            <label className="block text-sm text-[var(--text-secondary)] mb-2 font-medium">資產名稱 (Name)</label>
            <Input
                theme="warm"
                aria-label="資產名稱"
                aria-invalid={Boolean(errors.name)}
                value={formData.name || ''}
                onChange={e => setFormData({...formData, name: e.target.value})}
                placeholder="例如：薪轉戶、台積電 (2330)、富邦房貸..."
                className={`text-lg ${errors.name ? 'border-[var(--gain)]' : ''}`}
            />
            {errors.name && (
              <p role="alert" className="mt-1 text-xs text-[var(--gain)]">{errors.name}</p>
            )}
          </div>

          <div>
             <label className="block text-sm text-[var(--text-secondary)] mb-2 font-medium">資產類別</label>
             <div className="grid grid-cols-2 gap-2.5">
                {[
                    AssetType.CASH, AssetType.STOCK, AssetType.FUND, AssetType.DEBT
                ].map((type) => {
                    const config = TYPE_CONFIG[type];
                    const isSelected = formData.type === type;
                    const isDebt = type === AssetType.DEBT;
                    let bgClass = "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)]";
                    if (isSelected) {
                        if (isDebt) bgClass = "bg-[var(--gain-soft)] border-[var(--gain-border)] text-[var(--text-primary)]";
                        else bgClass = "bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)]";
                    }

                    return (
                        <button
                            key={type}
                            type="button"
                            onClick={() => setFormData({...formData, type: type})}
                            className={`flex items-center justify-center gap-2 p-3 min-h-[48px] rounded-xl border transition-all duration-200 group ${bgClass}`}
                        >
                            <config.icon size={18} className={`${isSelected ? (isDebt ? 'text-[var(--gain)]' : 'text-[var(--accent-text)]') : config.colorClass}`} />
                            <span className="text-xs font-semibold">{config.label}</span>
                        </button>
                    )
                })}
             </div>
             <button
               type="button"
               onClick={() => setShowMoreTypes(prev => !prev)}
               className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
             >
               <span>{showMoreTypes || isAdvancedType ? '收合更多類型' : '更多類型（房地產、加密貨幣、其他）'}</span>
               <ChevronDown size={13} className={`transition-transform ${showMoreTypes || isAdvancedType ? 'rotate-180' : ''}`} />
             </button>
             {(showMoreTypes || isAdvancedType) && (
               <div className="grid grid-cols-3 gap-2 mt-2 animate-fade-in">
                 {[AssetType.REAL_ESTATE, AssetType.CRYPTO, AssetType.OTHER].map(type => {
                   const config = TYPE_CONFIG[type];
                   const isSelected = formData.type === type;
                   return (
                     <button
                       key={type}
                       type="button"
                       onClick={() => setFormData({ ...formData, type })}
                       className={`flex items-center justify-center gap-1.5 p-2.5 min-h-[44px] rounded-xl border text-xs font-semibold transition-all ${
                         isSelected
                           ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)]'
                           : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                       }`}
                     >
                       <config.icon size={15} className={isSelected ? 'text-[var(--accent-text)]' : config.colorClass} />
                       <span>{config.label}</span>
                     </button>
                   );
                 })}
               </div>
             )}
          </div>

          <div className="relative border border-[var(--border-subtle)] rounded-xl p-4 bg-[var(--bg-elevated)]">
             <div className="absolute -top-3 left-3 bg-[var(--bg-surface)] px-2 text-xs font-bold text-amber-600 flex items-center gap-1">
                <Coins size={12}/> {formData.type === AssetType.DEBT ? '貸款原始金額' : '金額與幣別'}
             </div>
             <div className="flex gap-4">
                 <div className="w-1/3">
                    <label className="block text-[10px] text-[var(--text-secondary)] mb-1 uppercase">幣別</label>
                    <Select theme="warm" value={formData.currency} onChange={e => {
                        setFormData({...formData, currency: e.target.value as Currency});
                        if(e.target.value === Currency.TWD) handleAmountChange('exchangeRate', '1');
                    }} className="h-12">
                        {Object.values(Currency).map(c => <option key={c} value={c}>{c}</option>)}
                    </Select>
                 </div>
                 <div className="flex-1">
                    <label className="block text-[10px] text-[var(--text-secondary)] mb-1 uppercase">
                        {formData.type === AssetType.DEBT ? '原始貸款總額 (Original)' : `金額 (${formData.currency})`}
                    </label>
                    <Input
                        theme="warm"
                        type="number"
                        aria-label={formData.type === AssetType.DEBT ? '原始貸款總額' : '金額'}
                        aria-invalid={Boolean(errors.originalAmount)}
                        value={formData.originalAmount ?? ''}
                        onChange={e => handleAmountChange('originalAmount', e.target.value)}
                        className={`text-xl h-12 ${errors.originalAmount ? 'border-[var(--gain)]' : ''}`}
                        placeholder="0.00"
                    />
                    {errors.originalAmount && (
                      <p role="alert" className="mt-1 text-xs text-[var(--gain)]">{errors.originalAmount}</p>
                    )}
                 </div>
             </div>
             {formData.currency !== Currency.TWD && (
                 <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between animate-fade-in">
                    <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--text-secondary)]">匯率</span>
                        <Input
                            theme="warm"
                            type="number"
                            aria-label="匯率"
                            aria-invalid={Boolean(errors.exchangeRate)}
                            value={formData.exchangeRate ?? ''}
                            onChange={e => handleAmountChange('exchangeRate', e.target.value)}
                            className={`text-sm w-20 py-1 px-2 h-auto ${errors.exchangeRate ? 'border-[var(--gain)]' : ''}`}
                        />
                    </div>
                    <div className="text-right">
                        <span className="text-xs text-[var(--text-secondary)] mr-2">折合台幣</span>
                        <span className="text-base font-bold text-[var(--text-primary)] tabular-nums">NT$ {formData.amount?.toLocaleString()}</span>
                    </div>
                 </div>
             )}

             {formData.type === AssetType.DEBT && formData.startDate && (
                 <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between animate-fade-in">
                    <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1">
                        <Calculator size={12}/> 系統試算當前剩餘本金
                    </div>
                    <div className="text-right">
                        <span className="text-base font-bold text-[var(--gain)] tabular-nums">
                            ${calculatedPreview !== null ? calculatedPreview.toLocaleString() : '-'}
                        </span>
                    </div>
                 </div>
             )}
          </div>

          {formData.type === AssetType.DEBT && (
             <div className="bg-[var(--gain-soft)] p-4 rounded-xl border border-[var(--gain-border)] space-y-4 animate-fade-in">
                <h4 className="text-sm font-bold text-[var(--gain)] flex items-center gap-2">
                    <CreditCard size={16}/> 貸款詳細資訊
                </h4>
                <div>
                     <label className="block text-xs text-[var(--gain)] mb-1 flex items-center gap-1">
                         <Calendar size={12}/> 貸款起始日 (Start Date)
                     </label>
                     <Input
                        theme="warm"
                        type="date"
                        className="border-[var(--gain-border)] focus:border-[var(--gain)]"
                        value={formData.startDate || ''}
                        onChange={e => setFormData({...formData, startDate: e.target.value})}
                     />
                </div>
                <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] text-[var(--gain)] mb-1">年利率 (%)</label>
                      <Input
                        theme="warm"
                        className="border-[var(--gain-border)] focus:border-[var(--gain)]"
                        type="number"
                        value={formData.interestRate ?? ''}
                        onChange={e => {
                          const v = e.target.value === '' ? undefined : parseFloat(e.target.value);
                          setFormData({...formData, interestRate: v !== undefined && Number.isFinite(v) ? v : undefined});
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[var(--gain)] mb-1">總年期 (年)</label>
                      <Input
                        theme="warm"
                        className="border-[var(--gain-border)] focus:border-[var(--gain)]"
                        type="number"
                        value={formData.termYears || ''}
                        onChange={e => {
                          const v = e.target.value === '' ? undefined : parseFloat(e.target.value);
                          setFormData({...formData, termYears: v !== undefined && Number.isFinite(v) ? v : undefined});
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[var(--gain)] mb-1">寬限期 (年)</label>
                      <Input
                        theme="warm"
                        className="border-[var(--gain-border)] focus:border-[var(--gain)]"
                        type="number"
                        placeholder="0"
                        value={formData.interestOnlyPeriod || ''}
                        onChange={e => {
                          const v = e.target.value === '' ? 0 : parseFloat(e.target.value);
                          setFormData({...formData, interestOnlyPeriod: Number.isFinite(v) ? v : 0});
                        }}
                      />
                    </div>
                </div>
                {cashAccounts.length > 0 && (
                    <div>
                        <label className="block text-[10px] text-[var(--gain)] mb-1 flex items-center gap-1">
                            <Wallet size={12}/> 每月扣款帳戶（用於扣款帳戶餘額監控）
                        </label>
                        <Select
                            theme="warm"
                            className="border-[var(--gain-border)] focus:border-[var(--gain)]"
                            value={formData.paymentAccountId || ''}
                            onChange={e => setFormData({ ...formData, paymentAccountId: e.target.value || undefined })}
                        >
                            <option value="">未設定</option>
                            {cashAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </Select>
                    </div>
                )}
                <p className="text-[10px] text-[var(--gain)]">
                    * 系統將依據起始日自動攤提本金，您無需手動更新餘額。
                </p>
                {errors.interestOnlyPeriod && (
                  <p role="alert" className="text-xs text-[var(--gain)]">{errors.interestOnlyPeriod}</p>
                )}
             </div>
          )}

          <div className="pt-2">
            <Button theme="warm" className="w-full py-3.5 text-lg font-bold" onClick={onSubmit}>
                {editingId ? '儲存變更' : '確認新增資產'}
            </Button>
          </div>
        </div>
    </Modal>
  );
};
