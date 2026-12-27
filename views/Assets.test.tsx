import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Assets } from './Assets';
import { Asset, AssetType, Currency } from '../types';

describe('Assets view debt planning integration', () => {
  afterEach(() => {
    cleanup();
    window.location.hash = '';
  });

  const sampleAssets: Asset[] = [
    {
      id: 'cash-1',
      name: '薪轉帳戶',
      type: AssetType.CASH,
      amount: 120_000,
      originalAmount: 120_000,
      currency: Currency.TWD,
      exchangeRate: 1,
      lastUpdated: Date.now(),
    },
    {
      id: 'debt-1',
      name: '信貸 A',
      type: AssetType.DEBT,
      amount: 500_000,
      originalAmount: 500_000,
      currency: Currency.TWD,
      exchangeRate: 1,
      lastUpdated: Date.now(),
      startDate: '2025-01-01',
      interestRate: 2.5,
      termYears: 7,
      paymentAccountId: 'cash-1',
    },
  ];

  it('shows DebtPlanningPanel inside the DEBT tab and supports prepayment simulation', () => {
    render(
      <Assets
        assets={sampleAssets}
        recurring={[]}
        onAdd={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    // Not shown on ALL tab
    expect(screen.queryByText('債務與規劃')).not.toBeInTheDocument();

    // Switch to DEBT tab
    fireEvent.click(screen.getByRole('button', { name: '負債/貸款' }));
    expect(screen.getByText('債務與規劃')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '還款總覽' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '風險與帳戶' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '提前還款' })).toBeInTheDocument();

    // Run prepayment simulation
    fireEvent.click(screen.getByRole('button', { name: '提前還款' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'debt-1' } });
    fireEvent.change(screen.getByLabelText('提前還款金額'), { target: { value: '100000' } });
    expect(screen.getByText(/至清償為止總利息約可省下/)).toBeInTheDocument();
  });

  it('opens DEBT tab directly when arriving with #debt hash', () => {
    window.location.hash = 'debt';
    render(
      <Assets
        assets={sampleAssets}
        recurring={[]}
        onAdd={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByText('債務與規劃')).toBeInTheDocument();
  });

  it('shows field validation error instead of silently saving $0 debt when principal is empty', () => {
    const onAdd = vi.fn();
    render(
      <Assets
        assets={sampleAssets}
        recurring={[]}
        onAdd={onAdd}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /新增資產/ }));
    fireEvent.change(screen.getByLabelText('資產名稱'), { target: { value: '測試房貸' } });
    // Select DEBT type inside modal (last button named 負債/貸款 is the type card)
    const debtButtons = screen.getAllByRole('button', { name: '負債/貸款' });
    fireEvent.click(debtButtons[debtButtons.length - 1]);
    fireEvent.click(screen.getByRole('button', { name: '確認新增資產' }));

    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('請輸入大於 0 的貸款本金');
    // Preserves entered name
    expect((screen.getByLabelText('資產名稱') as HTMLInputElement).value).toBe('測試房貸');
  });

  it('requires delete confirmation and supports syncing unlinked debt to recurring', () => {
    const onDelete = vi.fn();
    const onSync = vi.fn();
    window.location.hash = 'debt';
    render(
      <Assets
        assets={sampleAssets}
        recurring={[{ id: 'sal', name: '月薪', amount: 80_000, category: '薪資', type: 'INCOME', frequency: 'MONTHLY', dayOfMonth: 5 }]}
        onAdd={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={onDelete}
        onSyncDebtToRecurring={onSync}
      />
    );

    // Shows debt pressure percentage and reveals numerator/denominator inside InfoHint
    expect(screen.getByText('還款壓力')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '還款壓力算法' }));
    expect(screen.getByText(/÷ 固定收入/)).toBeInTheDocument();

    // One-click sync unlinked debt to recurring
    fireEvent.click(screen.getByRole('button', { name: '一鍵同步貸款月付至固定收支' }));
    expect(onSync).toHaveBeenCalledTimes(1);
    expect(onSync.mock.calls[0][0].id).toBe('debt-sync:debt-1');

    // Delete requires confirmation dialog before invoking onDelete
    fireEvent.click(screen.getByRole('button', { name: '刪除 信貸 A' }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByText('確認刪除資產')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '確認刪除' }));
    expect(onDelete).toHaveBeenCalledWith('debt-1');
  });
});
