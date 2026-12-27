
import React, { useState } from 'react';
import { Asset, AssetType, Currency } from '../../types';
import { ASSET_TYPE_WARM_COLORS, ASSET_TYPE_LABELS } from '../../constants';
import { Trash2, AlertCircle, Wallet, TrendingUp, Landmark, Building2, Coins, CreditCard, MoreHorizontal } from 'lucide-react';
import { formatMoney } from '../../services/format';
import { calculateStockPerformance } from '../../services/stock';
import { resolveAssetValuation } from '../../services/finance';
import { Button, Modal } from '../ui';

interface AssetListProps {
  filteredAssets: Asset[];
  filterType: string;
  onEdit: (asset: Asset) => void;
  onDelete: (id: string) => void;
  calculateDaysSinceUpdate: (timestamp: number) => number;
}

const ASSET_TYPE_ICONS: Record<string, React.ElementType> = {
  CASH: Wallet,
  STOCK: TrendingUp,
  FUND: Landmark,
  REAL_ESTATE: Building2,
  CRYPTO: Coins,
  DEBT: CreditCard,
  OTHER: MoreHorizontal,
};

export const AssetList: React.FC<AssetListProps> = ({
  filteredAssets, filterType, onEdit, onDelete, calculateDaysSinceUpdate
}) => {
  const [pendingDelete, setPendingDelete] = useState<Asset | null>(null);
  const formatDate = (timestamp: number | undefined) => {
    if (!timestamp) return '-';
    try {
        return new Date(timestamp).toLocaleDateString('sv-SE').slice(5); // MM-DD，固定簡短格式，不分裝置
    } catch {
        return '-';
    }
  };

  const TYPE_ORDER: Record<string, number> = {
    [AssetType.CASH]: 1,
    [AssetType.STOCK]: 2,
    [AssetType.FUND]: 3,
    [AssetType.REAL_ESTATE]: 4,
    [AssetType.CRYPTO]: 5,
    [AssetType.OTHER]: 6,
    [AssetType.DEBT]: 7,
  };

  const sortedAssets = filterType === 'ALL'
    ? [...filteredAssets].sort((a, b) => {
        const typeDiff = (TYPE_ORDER[a.type] ?? 99) - (TYPE_ORDER[b.type] ?? 99);
        return typeDiff !== 0 ? typeDiff : resolveAssetValuation(b).value - resolveAssetValuation(a).value;
      })
    : [...filteredAssets].sort((a, b) => resolveAssetValuation(b).value - resolveAssetValuation(a).value);

  const subtotalAssets = filteredAssets
    .filter(a => a.type !== AssetType.DEBT)
    .reduce((sum, a) => sum + resolveAssetValuation(a).value, 0);
  const subtotalDebt = filteredAssets
    .filter(a => a.type === AssetType.DEBT)
    .reduce((sum, a) => sum + resolveAssetValuation(a).value, 0);
  const subtotalNet = subtotalAssets - subtotalDebt;
  const showAssetsCard = subtotalAssets > 0;
  const showDebtCard = subtotalDebt > 0;
  const showNetCard = filterType === 'ALL' && showAssetsCard && showDebtCard;
  const visibleSummaryCount = [showAssetsCard, showDebtCard, showNetCard].filter(Boolean).length;

  return (
    <div className="space-y-2">
         {filteredAssets.length > 0 && visibleSummaryCount > 0 && (
             <div
               className={`grid gap-3 py-3 border-b border-[var(--border-subtle)] ${
                 visibleSummaryCount === 1
                   ? 'grid-cols-1'
                   : visibleSummaryCount === 2
                   ? 'grid-cols-2'
                   : 'grid-cols-3'
               }`}
             >
                 {showAssetsCard && (
                     <div className="min-w-0">
                         <div className="text-[var(--text-muted)] text-[11px] font-medium truncate">資產小計</div>
                         <div className="text-sm sm:text-base font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap mt-0.5">{formatMoney(subtotalAssets)}</div>
                     </div>
                 )}
                 {showDebtCard && (
                     <div className="min-w-0">
                         <div className="text-[var(--text-muted)] text-[11px] font-medium truncate">負債小計</div>
                         <div className="text-sm sm:text-base font-bold text-[var(--gain)] tabular-nums whitespace-nowrap mt-0.5">{formatMoney(-subtotalDebt)}</div>
                     </div>
                 )}
                 {showNetCard && (
                     <div className="min-w-0">
                         <div className="text-[var(--text-muted)] text-[11px] font-medium truncate">淨值小計</div>
                         <div className={`text-sm sm:text-base font-bold tabular-nums whitespace-nowrap mt-0.5 ${subtotalNet < 0 ? 'text-[var(--gain)]' : 'text-[var(--text-primary)]'}`}>
                             {formatMoney(subtotalNet)}
                         </div>
                     </div>
                 )}
             </div>
         )}

         <div className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
            {sortedAssets.map(asset => {
                const daysOld = calculateDaysSinceUpdate(asset.lastUpdated);
                const isStale = daysOld > 14;
                const warmColor = ASSET_TYPE_WARM_COLORS[asset.type] || ASSET_TYPE_WARM_COLORS.OTHER;
                const TypeIcon = ASSET_TYPE_ICONS[asset.type] || MoreHorizontal;
                const hasProgress = asset.type === AssetType.DEBT && !!asset.originalAmount && asset.originalAmount > 0;
                return (
                    <div
                        key={asset.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onEdit(asset)}
                        onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onEdit(asset);
                            }
                        }}
                        aria-label={`編輯 ${asset.name}`}
                        className="min-h-[60px] flex items-center gap-2.5 py-2.5 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer group"
                    >
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                          style={{ backgroundColor: warmColor.bg, color: warmColor.text, borderColor: warmColor.border || 'var(--border-subtle)' }}
                        >
                            <TypeIcon size={16}/>
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-[var(--text-primary)] text-sm truncate">{asset.name}</span>
                                {isStale && asset.type !== AssetType.DEBT && <AlertCircle size={12} className="text-amber-500 shrink-0" />}
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)] truncate tabular-nums mt-0.5">
                                {ASSET_TYPE_LABELS[asset.type]} · {formatDate(asset.lastUpdated)}
                                {asset.currency !== Currency.TWD && ` · ${asset.currency} ${asset.originalAmount?.toLocaleString()}`}
                            </div>
                            {hasProgress && <DebtProgressBar asset={asset} className="mt-1" />}
                        </div>
                        <div className="shrink-0 text-right">
                            <AssetAmountCell asset={asset} />
                        </div>
                        <button
                            type="button"
                            onClick={e => {
                                e.stopPropagation();
                                setPendingDelete(asset);
                            }}
                            className="w-11 h-11 -mr-1.5 rounded-xl shrink-0 flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--gain-soft)] hover:text-[var(--gain)] transition-colors"
                            title="刪除"
                            aria-label={`刪除 ${asset.name}`}
                        >
                            <Trash2 size={15}/>
                        </button>
                    </div>
                );
            })}
            {filteredAssets.length === 0 && (
                <div className="text-center py-10 text-[var(--text-secondary)] text-sm">尚無資產，點右上角新增</div>
            )}
         </div>
         <Modal
           isOpen={pendingDelete !== null}
           onClose={() => setPendingDelete(null)}
           title="確認刪除資產"
         >
           {pendingDelete && (
             <div className="space-y-4">
               <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                 確定要刪除「<strong className="text-[var(--text-primary)]">{pendingDelete.name}</strong>」（{formatMoney(resolveAssetValuation(pendingDelete).value)}）嗎？刪除後將自淨資產與對應規劃中移除，並可於頂部通知點擊「復原刪除」。
               </p>
               <div className="flex gap-2 pt-2">
                 <Button variant="secondary" onClick={() => setPendingDelete(null)} className="flex-1">
                   取消
                 </Button>
                 <Button
                   variant="danger"
                   onClick={() => {
                     onDelete(pendingDelete.id);
                     setPendingDelete(null);
                   }}
                   className="flex-1"
                 >
                   確認刪除
                 </Button>
               </div>
             </div>
           )}
         </Modal>
      </div>
  );
};

// 還款進度百分比（0~100，處理負債反而變大的邊界情況）
const debtPaidPercent = (asset: Asset) => {
  const paid = asset.originalAmount! - asset.amount;
  const percent = paid >= 0 ? (paid / asset.originalAmount!) * 100 : 0;
  return Math.min(100, Math.max(0, percent));
};

// 進度條 + 百分比，放在名稱下方次要說明行
const DebtProgressBar: React.FC<{ asset: Asset; className?: string }> = ({ asset, className = '' }) => {
  const percent = debtPaidPercent(asset);
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <div className="w-20 sm:w-16 bg-[var(--bg-elevated)] rounded-full h-1.5 overflow-hidden shrink-0">
        <div className="bg-[var(--gain)] h-1.5 rounded-full" style={{ width: `${percent}%` }}></div>
      </div>
      <span className="text-[11px] text-[var(--text-secondary)] font-medium whitespace-nowrap">已還 {percent.toFixed(1)}%</span>
    </div>
  );
};

// 金額欄：固定字級（不分裝置），一般資產用主文字色，負債用負債分類色；
// 持有投資顯示未實現損益 badge（紅賺綠賠），另起一行避免跟金額擠在一起。
const AssetAmountCell: React.FC<{ asset: Asset }> = ({ asset }) => {
  const amountColor = asset.type === AssetType.DEBT ? 'text-[var(--gain)]' : 'text-[var(--text-primary)]';
  const valuation = resolveAssetValuation(asset);

  const investBadge =
    asset.type === AssetType.STOCK && valuation.source === 'COST_FALLBACK' ? (
      <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap bg-[var(--warn-soft)] text-[var(--warn)]">
        尚無現價・成本估算
      </span>
    ) : asset.type === AssetType.STOCK && valuation.source === 'MISSING' ? (
      <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap bg-[var(--warn-soft)] text-[var(--warn)]">
        缺股價與成本
      </span>
    ) : (asset.type === AssetType.STOCK || asset.type === AssetType.FUND) && asset.avgCost && asset.shares
    ? (() => {
        let unrealized: number;
        let roi: number;
        if (asset.type === AssetType.STOCK) {
          const perf = calculateStockPerformance(asset);
          unrealized = perf.netProfit;
          roi = perf.roi;
        } else {
          const totalCost = asset.avgCost! * asset.shares!;
          unrealized = valuation.value - totalCost;
          roi = totalCost > 0 ? (unrealized / totalCost) * 100 : 0;
        }
        const isProfit = unrealized >= 0;
        return (
          <span className={`text-[10px] px-1.5 py-0.5 rounded tabular-nums font-bold whitespace-nowrap ${isProfit ? 'bg-[var(--gain-soft)] text-[var(--gain)]' : 'bg-[var(--loss-soft)] text-[var(--loss)]'}`}>
            {isProfit ? '+$' : '-$'}{Math.abs(unrealized).toLocaleString(undefined, { maximumFractionDigits: 0 })} ({isProfit ? '+' : ''}{roi.toFixed(1)}%)
          </span>
        );
      })()
    : null;

  return (
    <div>
      <span className={`tabular-nums font-bold leading-none text-sm whitespace-nowrap ${amountColor}`}>
        {asset.type === AssetType.DEBT ? '-' : ''}${Math.round(valuation.value).toLocaleString()}
      </span>
      {investBadge && <div className="mt-1 flex justify-end">{investBadge}</div>}
    </div>
  );
};
