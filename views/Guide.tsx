import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface ReleaseEntry {
  version: string;
  title: string;
  badge?: string;
  summary: string;
  details: string[];
}

const RELEASES: ReleaseEntry[] = [
  {
    version: 'V8.3.0',
    title: 'V8.3.0 公司餐費補助沖銷',
    badge: 'Latest',
    summary: '公司門市發票每筆補助沖銷，未用完作廢、逐筆計算，統計與預算以自付計。',
    details: [
      '發票匯入自動辨識設定門市關鍵字，每筆補助上限可調（預設 60），支出保留原額，列表顯示原額－補助＝自付。',
      '記帳統計、總覽現金流與預算進度改以自付金額計算，不灌水餐飲支出。',
      '設定頁可開關規則、修改關鍵字與上限，並預覽補登歷史筆沖銷（以發票號碼去重，不重複沖銷）。',
      '備份保留補助欄位，舊備份匯入相容。',
    ],
  },
  {
    version: 'V8.2.0',
    title: 'V8.2.0 PWA 安裝體驗、霧金圖示與冷啟動開場動畫',
    summary: '全新霧金深底品牌圖示、iOS／Android 啟動畫面、冷啟動不阻塞開場動畫，以及低調安裝引導。',
    details: [
      '重新設計霧金上升曲線＋金幣圓環品牌圖示，完整產出 192／512／maskable 安全區／apple-touch-icon 180 並與導覽列共用視覺。',
      '補齊 manifest 啟動設定與主流 iPhone 的 apple-touch-startup-image，並於首幀鎖定深淺底色消除白底閃爍。',
      '新增 0.8 秒冷啟動開場動畫（霧金曲線描繪＋光暈擴散，支援深淺主題與 prefers-reduced-motion），完全不阻塞資料載入。',
      '總覽與設定頁新增低調「安裝 FinTrack」按鈕與 iOS Safari 加入主畫面圖文引導，已安裝後自動隱藏且可永久關閉不重複打擾。',
    ],
  },
  {
    version: 'V8.1.2',
    title: 'V8.1.2 PWA 快取更新強化與手動檢查更新',
    summary: '解除舊版快取卡死問題，導航改為網路優先並於設定頁新增「檢查更新」按鈕。',
    details: [
      'Service Worker 排除 index.html 靜態鎖死快取，改採 NetworkFirst 導航策略，並啟用自動接管與舊快取清理。',
      '開啟、回到前景與定時皆主動檢查更新；設定頁底部新增「檢查更新」按鈕可手動檢查並一鍵套用新版。',
    ],
  },
  {
    version: 'V8.1.1',
    title: 'V8.1.1 全站平放清單統一、PWA 新版提示與細節打磨',
    summary: '全站統一無卡平放清單與金額右緣對齊、加入新版更新提示，並精簡負債數字與通知遮擋。',
    details: [
      '修正 PWA 快取清理並新增「發現新版本，可立即更新」提示，確保部署新版後可安全一鍵套用且不遺失本機資料。',
      '全站清單統一「點整列編輯＋固定寬度刪除鈕」對齊金額右緣，通知移至底部避開標題與記帳浮動按鈕。',
      '股票總損益補上買賣手續費與證交稅組成說明，負債區消除重複數字並統一將公式收進 ⓘ。',
    ],
  },
  {
    version: 'V8.1.0',
    title: 'V8.1.0 視覺對比升級與現金跑道校正',
    summary: '優化霧金深淺主題對比、校正債務現金跑道公式，並強化行動端操作防誤觸。',
    details: [
      '現金跑道自動計入未列於固定收支的貸款月付，並支援一鍵同步至固定收支與提前還款縮短期數試算。',
      '總覽點選資產自動帶入篩選、固定收支新增到期前 3 天提醒，並加入刪除確認與重置輸入防護。',
    ],
  },
  {
    version: 'V8.0.0',
    title: 'V8.0.0 極簡介面重構與現金安全預測',
    summary: '行動端改為 5 頁籤導覽，新增未來 6–18 個月現金流安全預測。',
    details: [
      '總覽聚焦單一淨資產與重點提醒清單，跨頁統一股票估值與欄位驗證。',
    ],
  },
  {
    version: 'V7.16.0',
    title: 'V7.16.0 NAS 備份同步與加密連線設定包',
    summary: '支援家中 NAS 歷史快照備份、遠端發票同步，以及自訂密碼上鎖的換機設定包。',
    details: [
      'NAS 自動保留最近 30 份備份快照，與日常財務備份分離管理憑證。',
      '換新手機時可先解鎖加密設定包，再直接從 NAS 預覽還原全部帳目。',
    ],
  },
  {
    version: 'V7.15.0',
    title: 'V7.15.0 深淺雙主題與跨資料舊分類整理',
    summary: '全站統一 9 大消費分類，預算頁聚焦已動用分類並提供一鍵舊分類歸併。',
    details: [
      '將債務與規劃集中至「資產 → 負債/貸款」，股票庫存支援依市值、損益、報酬率排序。',
    ],
  },
  {
    version: 'V7.14.0',
    title: 'V7.14.0 發票存摺同步與數值口徑統一',
    summary: '支援發票存摺直連同步與關鍵字自動分類，統一全站未實現損益計算口徑。',
    details: [
      '收支記帳加入每頁 50 筆分頁，彈窗支援鍵盤 Esc 與點擊背景關閉。',
    ],
  },
  {
    version: 'V7.13.0',
    title: 'V7.13.0 固定收支暫停／結束與股息實收確認',
    summary: '固定項目可隨時暫停或結束，股息改為確認實收金額與日期後再入帳。',
    details: [
      '新增每週備份提醒，區分本機匯出與遠端備份時間紀錄。',
    ],
  },
  {
    version: 'V7.12.0',
    title: 'V7.12.0 安全備份預覽與刪除復原',
    summary: '匯入備份前完整預覽增減差異並具中斷復原保護，刪除項目可即時復原。',
    details: [
      '一般財務備份自動排除所有金鑰與連線設定，確保憑證不外洩。',
    ],
  },
];

const ReleaseRow: React.FC<{ entry: ReleaseEntry }> = ({ entry }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="py-3.5">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-expanded={open}
        className="w-full text-left flex items-start justify-between gap-3 group"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight">
              {entry.title}
            </h3>
            {entry.badge && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
                {entry.badge}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{entry.summary}</p>
        </div>
        <ChevronDown
          size={15}
          className={`text-[var(--text-muted)] shrink-0 mt-1 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <ul className="mt-2.5 pl-4 list-disc space-y-1 text-xs text-[var(--text-muted)] leading-relaxed animate-fade-in">
          {entry.details.map((line, idx) => (
            <li key={idx}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const GuideView: React.FC = () => {
  const [showHistory, setShowHistory] = useState(false);
  const [latest, ...older] = RELEASES;

  return (
    <div className="space-y-4 animate-fade-in">
      <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
        版本紀錄
      </h2>

      <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
        <ReleaseRow entry={latest} />
        {showHistory && older.map(entry => <ReleaseRow key={entry.version} entry={entry} />)}
      </div>

      <button
        type="button"
        onClick={() => setShowHistory(prev => !prev)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-text)] hover:underline min-h-[36px]"
      >
        <span>{showHistory ? '收合歷史版本' : `查看歷史版本（${older.length} 個版本）`}</span>
        <ChevronDown size={14} className={`transition-transform ${showHistory ? 'rotate-180' : ''}`} />
      </button>
    </div>
  );
};
