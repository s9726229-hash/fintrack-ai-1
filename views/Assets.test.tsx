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
    expect(screen.getByRole('button', { name: '提前還款模擬' })).toBeInTheDocument();

    // Run prepayment simulation
    fireEvent.click(screen.getByRole('button', { name: '提前還款模擬' }));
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
});
