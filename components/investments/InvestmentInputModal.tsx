import React, { useState, useEffect } from 'react';
import { Modal, Button, Input } from '../ui';
import { Asset, AssetType, Currency } from '../../types';
import { lookupStockName } from '../../services/stock';

interface InvestmentInputModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (asset: Asset) => void;
  editingAsset: Asset | null;
}

export const InvestmentInputModal: React.FC<InvestmentInputModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingAsset,
}) => {
  const [formData, setFormData] = useState<Partial<Asset>>({});
  const [lookupName, setLookupName] = useState<string | null>(null);
  const [isLooking, setIsLooking] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (isOpen) {
      setErrors({});
      setFormData(
        editingAsset || {
          type: AssetType.STOCK,
          currency: Currency.TWD,
          exchangeRate: 1,
        }
      );
      setLookupName(
        editingAsset?.name && editingAsset.name !== editingAsset.symbol ? editingAsset.name : null
      );
    }
  }, [isOpen, editingAsset]);

  const handleSymbolBlur = async (symbol: string) => {
    const s = symbol.trim();
    if (!s) return;
    setIsLooking(true);
    const name = await lookupStockName(s);
    setIsLooking(false);
    if (name) {
      setLookupName(name);
      setFormData(prev => ({ ...prev, name }));
    } else {
      setLookupName(null);
    }
  };

  const handleSave = () => {
    const nextErrors: Record<string, string> = {};
    const symbol = formData.symbol?.trim() || '';
    const shares = Number(formData.shares);
    const avgCost = Number(formData.avgCost);

    if (!symbol) {
      nextErrors.symbol = '請輸入股票代號';
    }
    if (!Number.isFinite(shares) || shares <= 0) {
      nextErrors.shares = '請輸入大於 0 的持有股數';
    }
    if (!Number.isFinite(avgCost) || avgCost <= 0) {
      nextErrors.avgCost = '請輸入大於 0 的平均成本';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const currentPrice = formData.currentPrice ?? editingAsset?.currentPrice;
    const recalculatedAmount = Math.round(
      shares * (currentPrice && currentPrice > 0 ? currentPrice : avgCost)
    );

    const finalAsset: Asset = {
      ...editingAsset,
      ...formData,
      id: editingAsset?.id || crypto.randomUUID(),
      name: formData.name || symbol,
      type: AssetType.STOCK,
      currency: Currency.TWD,
      exchangeRate: 1,
      lastUpdated: Date.now(),
      symbol,
      shares,
      avgCost,
      currentPrice,
      amount: recalculatedAmount,
    } as Asset;

    onSave(finalAsset);
    onClose();
  };

  const handleFieldChange = (field: keyof Asset, value: string | number | undefined) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editingAsset ? '編輯持股' : '新增持股'}>
      <div className="space-y-4">
        <p className="text-xs text-[var(--text-secondary)]">
          輸入股票代號後會自動查詢名稱；最新市價可於庫存總覽點擊「更新全部現價」取得。
        </p>
        <div>
          <label className="block text-xs text-[var(--text-secondary)] mb-1.5">股票代號</label>
          <Input
            autoFocus
            aria-label="股票代號"
            aria-invalid={Boolean(errors.symbol)}
            value={formData.symbol || ''}
            onChange={e => {
              handleFieldChange('symbol', e.target.value);
              setLookupName(null);
            }}
            onBlur={e => handleSymbolBlur(e.target.value)}
            placeholder="例如：2330 或 00878"
            className={errors.symbol ? 'border-[var(--gain)]' : ''}
          />
          {errors.symbol && (
            <p role="alert" className="mt-1 text-xs text-[var(--gain)]">
              {errors.symbol}
            </p>
          )}
          <div className="h-5 mt-1">
            {isLooking && <p className="text-xs text-[var(--text-muted)]">查詢中...</p>}
            {!isLooking && lookupName && (
              <p className="text-xs text-[var(--loss)] font-semibold">✓ {lookupName}</p>
            )}
            {!isLooking && !lookupName && formData.symbol && (
              <p className="text-xs text-[var(--text-muted)]">（找不到股票名稱，將以代號儲存）</p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">持有股數</label>
            <Input
              type="number"
              aria-label="持有股數"
              aria-invalid={Boolean(errors.shares)}
              value={formData.shares ?? ''}
              onChange={e =>
                handleFieldChange('shares', e.target.value === '' ? undefined : Number(e.target.value))
              }
              placeholder="1000"
              className={errors.shares ? 'border-[var(--gain)]' : ''}
            />
            {errors.shares && (
              <p role="alert" className="mt-1 text-xs text-[var(--gain)]">
                {errors.shares}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">平均成本</label>
            <Input
              type="number"
              aria-label="平均成本"
              aria-invalid={Boolean(errors.avgCost)}
              value={formData.avgCost ?? ''}
              onChange={e =>
                handleFieldChange('avgCost', e.target.value === '' ? undefined : Number(e.target.value))
              }
              placeholder="650.0"
              className={errors.avgCost ? 'border-[var(--gain)]' : ''}
            />
            {errors.avgCost && (
              <p role="alert" className="mt-1 text-xs text-[var(--gain)]">
                {errors.avgCost}
              </p>
            )}
          </div>
        </div>

        <div className="pt-2 flex gap-2">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            取消
          </Button>
          <Button onClick={handleSave} className="flex-1">
            {editingAsset ? '儲存變更' : '確認新增'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
