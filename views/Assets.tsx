
import React, { useState, useEffect } from 'react';
import { Asset, AssetType, Currency, RecurringItem } from '../types';
import { calculateLoanBalance } from '../services/finance'; // Centralized function
import { Plus } from 'lucide-react';
import { Button, InfoHint, Tabs } from '../components/ui';

// New Components
import { AssetList } from '../components/assets/AssetList';
import { AssetFormModal } from '../components/assets/AssetFormModal';
import { DebtPlanningPanel } from '../components/assets/DebtPlanningPanel';

interface AssetsProps {
  assets: Asset[];
  recurring?: RecurringItem[];
  onAdd: (asset: Asset) => void;
  onUpdate: (asset: Asset) => void;
  onDelete: (id: string) => void;
  onSyncDebtToRecurring?: (item: RecurringItem) => void;
}

type FilterType = 'ALL' | 'INVEST' | 'CASH' | 'DEBT';

export const Assets: React.FC<AssetsProps> = ({
  assets,
  recurring = [],
  onAdd,
  onUpdate,
  onDelete,
  onSyncDebtToRecurring,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<Asset>>({});
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [filterType, setFilterType] = useState<FilterType>('ALL');

  useEffect(() => {
    const hash = window.location.hash.toLowerCase();
    if (hash === '#debt') {
      setFilterType('DEBT');
    } else if (hash === '#cash') {
      setFilterType('CASH');
    } else if (hash === '#invest') {
      setFilterType('INVEST');
    }
    if (hash === '#debt' || hash === '#cash' || hash === '#invest') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);



  const filteredAssets = assets.filter(asset => {
    if (filterType === 'ALL') return true;
    if (filterType === 'CASH') return asset.type === AssetType.CASH || asset.type === AssetType.OTHER;
    if (filterType === 'DEBT') return asset.type === AssetType.DEBT;
    if (filterType === 'INVEST') {
      return [AssetType.STOCK, AssetType.FUND, AssetType.CRYPTO, AssetType.REAL_ESTATE].includes(asset.type);
    }
    return true;
  });

  const handleEdit = (asset: Asset) => {
    setFormData(asset);
    setFormErrors({});
    setEditingId(asset.id);
    setIsModalOpen(true);
  };

  const handleAdd = () => {
    setFormData({
      type: AssetType.CASH,
      currency: Currency.TWD,
      exchangeRate: 1,
      amount: undefined,
      originalAmount: undefined,
      name: '',
      lastUpdated: Date.now()
    });
    setFormErrors({});
    setEditingId(null);
    setIsModalOpen(true);
  };

  const handleSubmit = () => {
    const errors: Record<string, string> = {};
    const trimmedName = formData.name?.trim() || '';
    if (!trimmedName) {
      errors.name = '請輸入資產名稱';
    }

    const hasOriginal =
      formData.originalAmount !== undefined && Number.isFinite(Number(formData.originalAmount));
    const parsedOriginal = hasOriginal ? Number(formData.originalAmount) : NaN;
    const isDebt = formData.type === AssetType.DEBT;

    if (isDebt) {
      if (!hasOriginal || parsedOriginal <= 0) {
        errors.originalAmount = '請輸入大於 0 的貸款本金，避免總負債顯示為 $0';
      }
      if (
        formData.termYears !== undefined &&
        formData.interestOnlyPeriod !== undefined &&
        formData.interestOnlyPeriod >= formData.termYears
      ) {
        errors.interestOnlyPeriod = '寬限期不可大於或等於總年期';
      }
    } else if (!hasOriginal || parsedOriginal < 0) {
      errors.originalAmount = '請輸入有效金額（不可小於 0）';
    }

    if (
      formData.currency &&
      formData.currency !== Currency.TWD &&
      (!Number.isFinite(Number(formData.exchangeRate)) || Number(formData.exchangeRate) <= 0)
    ) {
      errors.exchangeRate = '請輸入大於 0 的匯率';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    setFormErrors({});

    const safeOriginal = parsedOriginal;
    const safeRate = Number.isFinite(Number(formData.exchangeRate)) && Number(formData.exchangeRate) > 0
      ? Number(formData.exchangeRate)
      : 1;
    const safeInterestRate =
      formData.interestRate !== undefined && Number.isFinite(Number(formData.interestRate))
        ? Number(formData.interestRate)
        : undefined;
    const safeTermYears =
      formData.termYears !== undefined && Number.isFinite(Number(formData.termYears)) && Number(formData.termYears) > 0
        ? Number(formData.termYears)
        : undefined;
    const safeGracePeriod =
      formData.interestOnlyPeriod !== undefined && Number.isFinite(Number(formData.interestOnlyPeriod)) && Number(formData.interestOnlyPeriod) > 0
        ? Number(formData.interestOnlyPeriod)
        : 0;

    let finalAmount = Number.isFinite(Number(formData.amount)) ? Number(formData.amount) : 0;
    if (formData.type === AssetType.DEBT) {
        if (formData.startDate) {
            finalAmount = calculateLoanBalance({
                ...formData,
                originalAmount: safeOriginal,
                exchangeRate: safeRate,
                interestRate: safeInterestRate,
                termYears: safeTermYears,
                interestOnlyPeriod: safeGracePeriod,
            } as Asset);
        } else {
            finalAmount = Math.round(safeOriginal * (formData.currency !== Currency.TWD ? safeRate : 1));
        }
    } else if (formData.currency === Currency.TWD) {
        finalAmount = safeOriginal;
    } else {
        finalAmount = Math.round(safeOriginal * safeRate);
    }

    const asset: Asset = {
      id: editingId || crypto.randomUUID(),
      name: trimmedName,
      type: formData.type || AssetType.CASH,
      amount: finalAmount,
      originalAmount: safeOriginal,
      currency: formData.currency || Currency.TWD,
      exchangeRate: safeRate,
      lastUpdated: Date.now(),
      startDate: formData.startDate || undefined,
      interestRate: safeInterestRate,
      termYears: safeTermYears,
      interestOnlyPeriod: safeGracePeriod,
      paymentAccountId: formData.paymentAccountId,
    };

    if (editingId) onUpdate(asset);
    else onAdd(asset);
    setIsModalOpen(false);
  };

  const calculateDaysSinceUpdate = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex justify-between items-center gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)] truncate">
            資產管理
          </h2>
          <InfoHint label="資產快照說明">
            帳戶餘額採手動快照制，不隨日常記帳自動扣款。建議定期更新各帳戶餘額以維持淨值準確。
          </InfoHint>
        </div>
        <Button onClick={handleAdd} className="px-3.5 md:px-4 shrink-0">
          <Plus size={16} />
          <span className="hidden md:inline">新增資產</span>
        </Button>
      </div>

      <Tabs
        options={[
            { value: 'ALL', label: '全部' },
            { value: 'INVEST', label: '股票/基金' },
            { value: 'CASH', label: '現金/存款' },
            { value: 'DEBT', label: '負債/貸款' },
        ]}
        active={filterType}
        onChange={setFilterType}
      />

      {filterType === 'DEBT' && (
        <DebtPlanningPanel
          assets={assets}
          recurring={recurring}
          onSyncDebtToRecurring={onSyncDebtToRecurring}
        />
      )}

      <AssetList
        filteredAssets={filteredAssets}
        filterType={filterType}
        onEdit={handleEdit}
        onDelete={onDelete}
        calculateDaysSinceUpdate={calculateDaysSinceUpdate}
      />

      <AssetFormModal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); setFormErrors({}); }}
        formData={formData}
        setFormData={data => { setFormData(data); if (Object.keys(formErrors).length > 0) setFormErrors({}); }}
        editingId={editingId}
        onSubmit={handleSubmit}
        errors={formErrors}
        cashAccounts={assets.filter(a => a.type === AssetType.CASH).map(a => ({ id: a.id, name: a.name }))}
      />
    </div>
  );
};
