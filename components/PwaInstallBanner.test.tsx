import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PwaInstallBanner } from './PwaInstallBanner';
import type { PwaInstallState } from '../hooks/usePwaInstall';

function makeState(overrides: Partial<PwaInstallState> = {}): PwaInstallState {
  return {
    isStandalone: false,
    canPromptInstall: false,
    isIosSafari: false,
    isDismissed: false,
    promptInstall: vi.fn().mockResolvedValue('accepted'),
    dismiss: vi.fn(),
    ...overrides,
  };
}

describe('PwaInstallBanner', () => {
  it('renders native install banner and triggers promptInstall and dismiss', () => {
    const install = makeState({ canPromptInstall: true });
    render(<PwaInstallBanner install={install} />);

    expect(screen.getByText('安裝 FinTrack 到主畫面')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '安裝' }));
    expect(install.promptInstall).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '關閉安裝提示' }));
    expect(install.dismiss).toHaveBeenCalledTimes(1);
  });

  it('renders iOS Safari visual guide when isIosSafari is true', () => {
    const install = makeState({ isIosSafari: true });
    render(<PwaInstallBanner install={install} />);

    expect(screen.getByText('將 FinTrack 加入主畫面')).toBeInTheDocument();
    expect(screen.getByText(/點底部「分享」/)).toBeInTheDocument();
    expect(screen.getByText(/選「加入主畫面」/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '關閉加入主畫面引導' }));
    expect(install.dismiss).toHaveBeenCalledTimes(1);
  });

  it('renders nothing in standalone mode or when dismissed', () => {
    const { container: c1 } = render(
      <PwaInstallBanner install={makeState({ canPromptInstall: true, isStandalone: true })} />
    );
    expect(c1.firstChild).toBeNull();

    const { container: c2 } = render(
      <PwaInstallBanner install={makeState({ isIosSafari: true, isDismissed: true })} />
    );
    expect(c2.firstChild).toBeNull();
  });
});
