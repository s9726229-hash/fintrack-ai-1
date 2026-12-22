
import React, { useState, useEffect } from 'react';
import { Asset, AssetType, Currency, RecurringItem } from '../types';
import { calculateLoanBalance } from '../services/finance'; // Centralized function
import { Plus } from 'lucide-react';
import { Button, Tabs } from '../components/ui';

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
}

type FilterType = 'ALL' | 'INVEST' | 'CASH' | 'DEBT';

export const Assets: React.FC<AssetsProps> = ({ assets, recurring = [], onAdd, onUpdate, onDelete }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<Asset>>({});
  const [filterType, setFilterType] = useState<FilterType>('ALL');

  useEffect(() => {
    if (window.location.hash === '#debt') {
      setFilterType('DEBT');
      // Optional: Clear hash after using it so a refresh doesn't force it again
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
    setEditingId(asset.id);
    setIsModalOpen(true);
  };

  const handleAdd = () => {
    setFormData({
      type: AssetType.CASH,
      currency: Currency.TWD,
      exchangeRate: 1,
      amount: 0,
      originalAmount: 0,
      name: '',
      lastUpdated: Date.now()
    });
    setEditingId(null);
    setIsModalOpen(true);
  };

  const handleSubmit = () => {
    if (!formData.name || formData.originalAmount === undefined) return;

    const safeOriginal = Number.isFinite(Number(formData.originalAmount)) ? Number(formData.originalAmount) : 0;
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
      name: formData.name,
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
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            資產管理
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">追蹤現金、投資與負債淨值總覽</p>
        </div>
        <Button onClick={handleAdd} className="px-3.5 md:px-4">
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
        <DebtPlanningPanel assets={assets} recurring={recurring} />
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
        onClose={() => setIsModalOpen(false)} 
        formData={formData} 
        setFormData={setFormData} 
        editingId={editingId}
        onSubmit={handleSubmit}
        cashAccounts={assets.filter(a => a.type === AssetType.CASH).map(a => ({ id: a.id, name: a.name }))}
      />
    </div>
  );
};
