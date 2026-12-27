import React from 'react';
import { needsBackupReminder, readBackupStatus } from '../services/backup/status';

function formatShortDate(iso?: string): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString('zh-TW');
  } catch {
    return null;
  }
}

export function BackupStatusPanel({
  compact = false,
  onOpenSettings,
}: {
  compact?: boolean;
  onOpenSettings?: () => void;
}) {
  const status = readBackupStatus(localStorage);
  const reminder = needsBackupReminder(status);
  if (compact && !reminder) return null;

  const exportedDate = formatShortDate(status.exportedAt);
  const cloudDate = formatShortDate(status.cloudAt);
  const nasDate = formatShortDate(status.nasAt);

  if (compact) {
    return (
      <div
        className="rounded-xl border border-[var(--warn-border)] bg-[var(--warn-soft)] px-3.5 py-2.5 text-xs text-[var(--warn)] flex items-center justify-between gap-3"
        aria-label="備份狀態"
      >
        <span>尚未備份或已逾 7 天，建議定期匯出。</span>
        {onOpenSettings && (
          <button type="button" className="font-semibold underline shrink-0" onClick={onOpenSettings}>
            前往備份
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1 text-xs tabular-nums" aria-label="備份狀態">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[var(--text-secondary)]">本地備份</span>
        <span className={reminder ? 'text-[var(--warn)] font-semibold' : 'text-[var(--loss)] font-medium'}>
          {exportedDate ? `最近匯出 ${exportedDate}` : '尚未匯出 ⚠'}
        </span>
      </div>
      {(cloudDate || nasDate) && (
        <div className="flex items-center justify-between gap-2 text-[var(--text-muted)]">
          <span>遠端備份</span>
          <span>
            {[cloudDate ? `雲端 ${cloudDate}` : null, nasDate ? `NAS ${nasDate}` : null]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      )}
    </div>
  );
}
