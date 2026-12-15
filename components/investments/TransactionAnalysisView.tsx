import React, { useMemo } from 'react';
import { StockTransaction } from '../../types';
import { TransactionHistoryList } from './TransactionHistoryList';
import { Card } from '../ui';
import { BadgePercent, ArrowRightLeft, Repeat, Calculator, TrendingUp } from 'lucide-react';

interface TransactionAnalysisViewProps {
    transactions: StockTransaction[];
    stockNameMap: Record<string, string>;
    onToggleRecurring?: (id: string) => void;
    onBulkMarkRecurring?: (ids: string[]) => void;
    timeRangeSlot?: React.ReactNode;
    filterSlot?: React.ReactNode;
}

const StatCard = ({ title, value, icon: Icon, colorClass, isCurrency = true, unit = '', isHighlight = false }: { title: string, value: number, icon: any, colorClass:string, isCurrency?: boolean, unit?: string, isHighlight?: boolean }) => {
    // Taiwan Stock Habit styling for highlighted card; non-highlight currency cards stay neutral/muted so negative cashflow or fee drag isn't confused with red profit
    const valueColor = isHighlight
        ? (value >= 0 ? 'text-[#C4523A]' : 'text-[#6B9080]')
        : (!isCurrency || value >= 0 ? 'text-[#3D3428]' : 'text-[#8A7A63]');

    return (
    <Card theme="warm" className={`p-3 md:p-4 ${isHighlight ? 'shadow-sm relative overflow-hidden' : ''}`}>
        <div className="flex justify-between items-start mb-1 md:mb-2 relative z-10">
            <span className="text-[10px] md:text-xs font-bold uppercase text-[#A69B87] truncate">{title}</span>
            <Icon size={14} className={`shrink-0 md:hidden ${colorClass}`} />
            <Icon size={16} className={`shrink-0 hidden md:block ${colorClass}`} />
        </div>
        <div className={`text-base md:text-2xl font-bold font-mono relative z-10 truncate ${valueColor}`}>
            {isCurrency ? (
                <>
                    {value > 0 ? '+' : value < 0 ? '-' : ''}
                    {`$${Math.abs(value).toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
                </>
            ) : (
                <>
                    {value > 0 && isHighlight ? '+' : ''}{value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    {unit && <span className="text-xs md:text-sm ml-1">{unit}</span>}
                </>
            )}
        </div>
        {isHighlight && (
            <div className={`absolute -bottom-4 -right-4 opacity-[0.06] pointer-events-none ${value >= 0 ? 'text-[#C4523A]' : 'text-[#6B9080]'}`}>
                <Icon size={80} />
            </div>
        )}
    </Card>
)};

export const TransactionAnalysisView: React.FC<TransactionAnalysisViewProps> = ({
    transactions,
    stockNameMap,
    onToggleRecurring,
    onBulkMarkRecurring,
    timeRangeSlot,
    filterSlot,
}) => {

    const stats = useMemo(() => {
        let realizedProfit = 0;
        let totalCostBasis = 0;

        transactions.forEach(tx => {
            if (tx.side === 'SELL' && tx.realizedProfit) {
                realizedProfit += tx.realizedProfit;
                totalCostBasis += (tx.amount - tx.realizedProfit);
            }
        });

        const totalFees = transactions.reduce((sum, tx) => sum + tx.fees, 0);
        const netCashFlow = transactions.reduce((sum, tx) => sum + (tx.amount || 0), 0);
        const tradeCount = transactions.length;

        const intervalROI = totalCostBasis > 0 ? (realizedProfit / totalCostBasis) * 100 : 0;

        return {
            realizedProfit,
            intervalROI,
            netCashFlow,
            totalFees,
            tradeCount
        };
    }, [transactions]);

    return (
        <div className="space-y-6">
            {timeRangeSlot}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 md:gap-4">
                <StatCard title="區間實現總盈虧" value={stats.realizedProfit} icon={BadgePercent} colorClass={stats.realizedProfit >= 0 ? 'text-[#C4523A]' : 'text-[#6B9080]'} isHighlight />
                <StatCard title="區間實現報酬率" value={stats.intervalROI} icon={TrendingUp} colorClass={stats.intervalROI >= 0 ? 'text-[#C4523A]' : 'text-[#6B9080]'} isCurrency={false} unit="%" isHighlight />
                <StatCard title="區間淨現金流" value={stats.netCashFlow} icon={ArrowRightLeft} colorClass={stats.netCashFlow >= 0 ? 'text-sky-600' : 'text-orange-500'} />
                <StatCard title="成本損耗 (費用+稅)" value={stats.totalFees * -1} icon={Calculator} colorClass="text-[#A69B87]" />
                <StatCard title="總交易次數" value={stats.tradeCount} icon={Repeat} isCurrency={false} colorClass="text-[#A69B87]" unit="筆"/>
            </div>

            {filterSlot}

            <TransactionHistoryList transactions={transactions} stockNameMap={stockNameMap} onToggleRecurring={onToggleRecurring} onBulkMarkRecurring={onBulkMarkRecurring} />
        </div>
    );
};
