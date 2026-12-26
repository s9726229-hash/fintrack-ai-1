import React, { useState, useEffect } from 'react';
import { Modal, Input, Button, Select } from '../ui';
import { Transaction } from '../../types';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../../constants';

interface TransactionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (t: Transaction) => void;
  editingData?: Transaction | null;
}

const getLocalTodayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export const AddTransactionModal: React.FC<TransactionFormModalProps> = ({ isOpen, onClose, onSubmit, editingData }) => {
  const [formData, setFormData] = useState<Partial<Transaction>>({
    type: 'EXPENSE',
    date: getLocalTodayStr(),
    category: '餐飲',
    item: '',
    amount: undefined,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isEditing = !!editingData;

  useEffect(() => {
    if (isOpen) {
      setErrors({});
      if (isEditing && editingData) {
        setFormData(editingData);
      } else {
        setFormData({
          type: 'EXPENSE',
          date: getLocalTodayStr(),
          category: '餐飲',
          item: '',
          amount: undefined,
        });
      }
    }
  }, [isOpen, editingData, isEditing]);

  const handleSubmit = () => {
    const nextErrors: Record<string, string> = {};
    if (!formData.date || !Number.isFinite(Date.parse(formData.date))) {
      nextErrors.date = '請選擇有效日期';
    }
    if (!formData.item?.trim()) {
      nextErrors.item = '請輸入項目名稱';
    }
    if (!Number.isFinite(formData.amount) || Number(formData.amount) <= 0) {
      nextErrors.amount = '請輸入大於 0 的金額';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const transactionData = {
      id: isEditing && editingData ? editingData.id : crypto.randomUUID(),
      date: formData.date || getLocalTodayStr(),
      amount: Number(formData.amount),
      category: formData.category || '其他',
      item: formData.item!.trim(),
      type: (formData.type || 'EXPENSE') as 'EXPENSE' | 'INCOME',
      source: isEditing && editingData ? editingData.source : 'MANUAL',
      note: formData.note,
      invoiceId: formData.invoiceId,
    };
    onSubmit(transactionData as Transaction);
    onClose();
  };

  return (
    <Modal theme="warm" isOpen={isOpen} onClose={onClose} title={isEditing ? '編輯紀錄' : '新增收支'}>
      <div className="space-y-6">
        <div className="space-y-4 animate-fade-in">
          <div className="grid grid-cols-2 gap-4">
            <div className="flex bg-[var(--bg-elevated)] rounded-lg p-1 border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, type: 'EXPENSE', category: '餐飲' })}
                className={`flex-1 py-1.5 text-sm rounded font-medium transition-all ${
                  formData.type === 'EXPENSE'
                    ? 'bg-[var(--loss-soft)] text-[var(--loss)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                支出
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, type: 'INCOME', category: '薪資' })}
                className={`flex-1 py-1.5 text-sm rounded font-medium transition-all ${
                  formData.type === 'INCOME'
                    ? 'bg-[var(--gain-soft)] text-[var(--gain)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                收入
              </button>
            </div>
            <div>
              <Input
                theme="warm"
                type="date"
                aria-label="日期"
                aria-invalid={Boolean(errors.date)}
                value={formData.date || ''}
                onChange={e => {
                  setFormData({ ...formData, date: e.target.value });
                  if (errors.date) setErrors(prev => ({ ...prev, date: '' }));
                }}
                className={`text-center ${errors.date ? 'border-[var(--gain)]' : ''}`}
              />
              {errors.date && (
                <p role="alert" className="mt-1 text-xs text-[var(--gain)]">
                  {errors.date}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">項目名稱</label>
            <Input
              theme="warm"
              aria-label="項目名稱"
              aria-invalid={Boolean(errors.item)}
              placeholder="例如：午餐、薪水"
              value={formData.item || ''}
              onChange={e => {
                setFormData({ ...formData, item: e.target.value });
                if (errors.item) setErrors(prev => ({ ...prev, item: '' }));
              }}
              className={`h-11 ${errors.item ? 'border-[var(--gain)]' : ''}`}
            />
            {errors.item && (
              <p role="alert" className="mt-1 text-xs text-[var(--gain)]">
                {errors.item}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">分類</label>
              <Select
                theme="warm"
                aria-label="分類"
                value={formData.category || '餐飲'}
                onChange={e => setFormData({ ...formData, category: e.target.value })}
                className="h-11"
              >
                {(() => {
                  const base = formData.type === 'EXPENSE' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
                  const options =
                    formData.category && !base.includes(formData.category)
                      ? [...base, formData.category]
                      : base;
                  return options.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ));
                })()}
              </Select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">金額</label>
              <Input
                theme="warm"
                type="number"
                aria-label="金額"
                aria-invalid={Boolean(errors.amount)}
                placeholder="0"
                className={`text-lg h-11 ${errors.amount ? 'border-[var(--gain)]' : ''}`}
                value={formData.amount ?? ''}
                onChange={e => {
                  const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                  setFormData({ ...formData, amount: val });
                  if (errors.amount) setErrors(prev => ({ ...prev, amount: '' }));
                }}
              />
              {errors.amount && (
                <p role="alert" className="mt-1 text-xs text-[var(--gain)]">
                  {errors.amount}
                </p>
              )}
            </div>
          </div>

          <div className="pt-2">
            <Button theme="warm" className="w-full py-3" onClick={handleSubmit}>
              {isEditing ? '儲存變更' : '確認新增'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
