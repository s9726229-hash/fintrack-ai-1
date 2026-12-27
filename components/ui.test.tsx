import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Amount, Badge, Card, EmptyState, InfoHint, ListRow, SectionHeader } from './ui';

describe('shared UI primitives', () => {
  it('renders Amount with tabular-nums and Taiwan market colors', () => {
    const { rerender } = render(<Amount value={1500} showPlus tone="market" />);
    const positive = screen.getByText('+$1,500');
    expect(positive.className).toContain('tabular-nums');
    expect(positive.className).toContain('text-[var(--gain)]');

    rerender(<Amount value={-800} tone="market" />);
    const negative = screen.getByText('-$800');
    expect(negative.className).toContain('text-[var(--loss)]');

    rerender(<Amount value={Number.NaN} tone="market" />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('renders Badge, EmptyState, and interactive ListRow', () => {
    const onClick = vi.fn();
    render(
      <div>
        <Badge tone="accent">固定</Badge>
        <EmptyState title="尚無資料" description="點擊新增開始記帳" />
        <ListRow title="台積電" subtitle="2330" trailing="$1,000" onClick={onClick} />
      </div>
    );

    expect(screen.getByText('固定')).toBeInTheDocument();
    expect(screen.getByText('尚無資料')).toBeInTheDocument();
    expect(screen.getByText('點擊新增開始記帳')).toBeInTheDocument();

    const row = screen.getByRole('button', { name: /台積電/ });
    fireEvent.click(row);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('uses mobile p-4 and desktop md:p-6 padding on Card and toggles InfoHint / SectionHeader info', () => {
    const { container } = render(
      <div>
        <Card>卡片內容</Card>
        <InfoHint label="公式說明">每月本息攤還公式</InfoHint>
        <SectionHeader title="資產總覽" info="快照制說明文字" infoLabel="資產說明" />
      </div>
    );

    const card = container.querySelector('.rounded-2xl');
    expect(card?.className).toContain('p-4');
    expect(card?.className).toContain('md:p-6');

    expect(screen.queryByText('每月本息攤還公式')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '公式說明' }));
    expect(screen.getByText('每月本息攤還公式')).toBeInTheDocument();

    expect(screen.queryByText('快照制說明文字')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '資產說明' }));
    expect(screen.getByText('快照制說明文字')).toBeInTheDocument();
  });
});
