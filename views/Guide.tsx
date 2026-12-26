import React, { useState } from 'react';
import {
  ListTree, GitMerge, Sparkles, Activity, ShieldCheck, Cpu,
  Settings2, Eye, LayoutTemplate, TrendingUp, Zap, RefreshCw, BarChart2, GitBranch, Target, Receipt, HardDrive, Lock, ChevronDown
} from 'lucide-react';

const FeatureSection = ({ title, date, color, children }: { title: string; date?: string; color: string; children?: React.ReactNode }) => (
    <div className="relative pl-8">
        <div className="absolute -left-[7px] top-2 w-3 h-3 bg-[var(--accent)] border-2 border-[var(--bg-canvas)] rounded-full shadow-[0_0_0_4px_var(--accent-soft)]"></div>
        <div className="flex items-baseline gap-3 mb-4 flex-wrap">
            <h3 className={`text-base font-semibold tracking-tight ${color}`}>{title}</h3>
            {date && <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] tabular-nums">{date}</span>}
        </div>
        <div className="space-y-5 bg-[var(--bg-surface)] p-5 md:p-6 rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-card)]">{children}</div>
    </div>
);

const FeatureItem = ({ icon: Icon, title, description }: { icon: any; title: string; description: string | React.ReactNode }) => (
    <div className="flex items-start gap-3.5">
        <div className="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] text-[var(--accent-text)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
           <Icon size={16} />
        </div>
        <div>
            <h4 className="font-semibold text-[var(--text-primary)] text-sm">{title}</h4>
            <div className="text-xs md:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">{description}</div>
        </div>
    </div>
);

export const GuideView: React.FC = () => {
  const [showHistory, setShowHistory] = useState(false);

  return (
    <div className="animate-fade-in">
      <div className="mb-8">
        <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            版本紀錄
        </h2>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">最新核心更新摘要與歷史版本紀錄</p>
      </div>

      <div className="relative border-l border-[var(--border-subtle)] space-y-8 ml-2 mt-6">

        <FeatureSection title="V8.1.0 霧金極簡色彩升級、債務現金跑道校正與行動體驗打磨" date="Latest" color="text-[var(--accent-text)]">
            <FeatureItem icon={Sparkles} title="霧金主色（#C8A96A）、低飽和分類色點與高對比輔助字" description="卡片與邊框調整為 #111318 / #23262D，提亮輔助文字與亮色模式對比；總覽與記帳配置條改為多段低飽和分類色點，狀態色統一為琥珀、紅、綠，設定頁 Google 按鈕風格一致化並摺疊進階同步區。" />
            <FeatureItem icon={Activity} title="現金跑道納入未列帳貸款月付、一鍵同步與縮短期數模擬" description="自動將未列於固定收支的貸款月付（如信貸）納入現金跑道與 6–18 個月預測，還款壓力與利息佔比標示分子分母，支援一鍵同步貸款月付至固定收支（防重複）、扣款日前 3 天提醒，以及提前還款「縮短期數（月付不變）」模式。" />
            <FeatureItem icon={ShieldCheck} title="多項實測 Bug 修復與防誤觸安全強化" description="修正舊分類整理對話框直排破損、頂部 Toast 不再遮擋「＋ 記一筆」、總覽點選資產自動帶入篩選、本月金流圖配色統一、新增記帳月份左右箭頭與股票搜尋、資產刪除確認框與設定重置輸入 RESET 防護。" />
        </FeatureSection>

        <div className="pl-8">
          <button
            type="button"
            onClick={() => setShowHistory(prev => !prev)}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <span>{showHistory ? '收合歷史版本' : '查看歷史版本（V8.0.0 及更早）'}</span>
            <ChevronDown size={14} className={`transition-transform ${showHistory ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {showHistory && (
          <div className="space-y-10 animate-fade-in">
        <FeatureSection title="V8.0.0 極簡財富介面重構、P0 數據校正與 6–18 個月現金安全預測" color="text-[var(--text-primary)]">
            <FeatureItem icon={LayoutTemplate} title="極簡視覺與 5 頁籤導覽" description="手機收斂為 5 頁籤（總覽、資產、股票、記帳、更多），總覽改為單一淨資產主角與清單化介面。" />
            <FeatureItem icon={Cpu} title="Tailwind 正式建置與領域狀態拆分" description="移除外部 CDN 與舊色碼橋接，依領域拆分狀態架構並補齊跨頁股票估值與欄位驗證。" />
        </FeatureSection>

        <FeatureSection title="V7.16.0 綠聯 NAS 遠端備份同步、發票 MCP 遠端代理與加密連線設定包" color="text-amber-600">
            <FeatureItem icon={HardDrive} title="綠聯 NAS Docker 一鍵套件與 GitHub Pages 遠端直連" description="新增零依賴 Node NAS 伺服器（server/index.mjs）與 Docker Compose 套件，自動保留最近 30 份歷史備份快照；支援 ALLOWED_ORIGINS 白名單 CORS 與強制 FINTRACK_SYNC_PIN 驗證，讓 GitHub Pages 透過 HTTPS（如 Tailscale Funnel／Cloudflare Tunnel）直連家裡 NAS 讀寫備份，改版免重編 Docker。" />
            <FeatureItem icon={Receipt} title="發票存摺 MCP 遠端代理與批次入帳優化" description="設定遠端 NAS 代理後，在 GitHub Pages 與手機都能直接同步發票存摺雲端發票；修復非同步偵測代理就緒時按鈕未即時顯示的問題，並將發票確認匯入改為單次批次寫入，提升入帳速度與穩定度。" />
            <FeatureItem icon={Lock} title="AES-256-GCM 加密連線設定包（跨裝置一鍵還原）" description="獨立於日常財務備份，支援以自訂密碼（PBKDF2-SHA256 31 萬次迭代 ＋ AES-256-GCM 認證加密）打包 NAS 網址、同步密碼、發票存摺金鑰與 FinMind Token，可下載加密檔或複製單行密文；換新裝置貼上解鎖即自動連上 NAS，一鍵還原所有帳目。" />
            <FeatureItem icon={ShieldCheck} title="PIN 暴力破解限速與區網 HTTP 相容補強" description="NAS API 端點新增同一來源 IP 連續輸錯 10 次密碼自動鎖定 15 分鐘（HTTP 429）防護，伺服器端亦拒收含敏感憑證欄位的備份上傳；補齊區網純 HTTP 環境的 UUID 與 SHA-256 相容實作。" />
        </FeatureSection>

        <FeatureSection title="V7.15.0 深色財富風 UI 重塑、儀表板／預算／股票全面瘦身" color="text-amber-600">
            <FeatureItem icon={Sparkles} title="深色優先財富風設計系統與全站細線圖示" description="導入語意 CSS 變數 Design Tokens，預設改為高對比深炭黑財富主題（同時升級清爽亮色切換），導入桌機 max-w-6xl 空間節奏、Inter 緊字距數字排版與 1.75px 細線微圓角玻璃圖示徽章。" />
            <FeatureItem icon={LayoutTemplate} title="儀表板瘦身與債務規劃移至資產負債頁" description="移除重複的白話摘要與橘色快速記帳橫幅，改為頁首「＋ 記一筆」完整記帳彈窗、動態重點提醒列與精簡總預算條；完整「債務與規劃（含寬限跑道與提前還款模擬）」搬移至「資產管理 → 負債／貸款」，並完整保留深入圖表 5 分頁。" />
            <FeatureItem icon={Target} title="全站分類統一與跨資料一鍵整理舊分類" description="統一收支記帳與預算的 9 大消費標準分類（含居住、家庭，外加還款）；預算頁只聚焦本月已動用預算並補上剩餘天數與日均可用額度、預設收合 0% 卡片，並提供跨預算／歷史支出／固定收支的一鍵舊分類歸併工具。" />
            <FeatureItem icon={TrendingUp} title="股票投資頁減法、排序與除錯" description="依分頁動態顯示操作按鈕、交易統計由 5 卡精簡為 3 卡、庫存明細補齊現價／均價／佔比並支援依市值／損益／報酬率排序、股息紀錄預設去重並顯示預估平均殖利率；同時修復過期紅點跨分頁懸空與編輯股數未重算市值問題。" />
        </FeatureSection>

        <FeatureSection title="V7.14.0 發票存摺 MCP 直連、數值口徑統一與架構瘦身" color="text-amber-600">
            <FeatureItem icon={Receipt} title="發票存摺 MCP 本機一鍵同步" description="透過本機 Vite 代理（/api/invos-mcp）直接串接發票存摺遠端 MCP，免去收信下載 CSV 附檔步驟。支援本期／上期／近兩期自動分頁抓取、發票號碼正規化去重、內建關鍵字智慧分類，並沿用既有的發票匯入預覽與逐筆編輯流程；inv_ 唯讀金鑰僅存於本機、不寫入備份。" />
            <FeatureItem icon={TrendingUp} title="全站數值口徑與財務圖表校正" description="統一儀表板、資產管理與股票投資的未實現損益口徑（含買賣手續費與證交稅）；修正月度／年度收支圖表重複計入已記帳貸款的問題、合併多筆房貸的多還本金估算，並修正 100% 預算誤判為超支的門檻。" />
            <FeatureItem icon={Eye} title="預算管理、收支分頁與介面打磨" description="預算與分析完整顯示所有已設自訂類別並支援一鍵移除；修復股息入帳按鈕對比度與每股配息小數位；收支記帳加入每頁 50 筆分頁；資產管理改為依類別分組排序與金額取整；彈窗支援 Escape 與背景點擊關閉，並修正手機版分頁捲軸。" />
            <FeatureItem icon={ShieldCheck} title="移除失效 AI 與舊 DSS 殘留程式碼" description="清除已停用的 Gemini AI 模組、孤兒頁、13 個暫存／廢棄檔與 3 個未使用套件，並精簡 stock.ts 超過 70% 的舊 DSS 死碼（完整保留 Schema 1 備份向下相容），主程式 bundle 顯著縮減。" />
        </FeatureSection>

        <FeatureSection title="V7.13.0 每週記帳與備份提醒" color="text-amber-600">
            <FeatureItem icon={RefreshCw} title="固定收支可編輯、暫停與結束" description="修改名稱、金額或日期不更動歷史帳目；暫停／結束項目不再自動入帳，也不計入固定收支預估。恢復只處理本期，不補過去月份。既有項目的頻率保留不變，如需改頻率請結束後新增。" />
            <FeatureItem icon={TrendingUp} title="股息先確認實收再入帳" description="勾選股息後，確認實收金額與日期才建立交易。未提供發放日需自行填寫，不再使用除息日代替。新股息依交易紀錄判斷入帳狀態，刪除後可重新確認；舊版已入帳標記仍保留。" />
            <FeatureItem icon={ShieldCheck} title="備份操作時間與每週提醒" description="總覽及設定提示超過 7 天未匯出／備份；區分手動匯出和雲端備份成功時間，下載後仍請確認檔案保存。匯入通知區分憑證、本機設定、停用的技術參數及未知欄位。Google Drive 明確標示為手動備份與還原，不是即時同步。" />
        </FeatureSection>

        <FeatureSection title="V7.12.3 記帳可靠性與刪除復原" color="text-amber-600">
            <FeatureItem icon={RefreshCw} title="固定收支按期防重" description="年繳每年只入帳一次，月底不存在的日期改用當月最後一天；使用本地月份避免時區誤差。月繳僅補本月到期項目，年繳補本年度到期項目，程式開啟時執行。已存在的歷史重複帳目需另行核對。" />
            <FeatureItem icon={ShieldCheck} title="刪除可復原與正確更新提示" description="資產、收支及固定項目刪除後，可逐筆復原最近 10 筆。復原紀錄僅保留於本次開啟期間，關閉提示或開始完整取代會清除。股票更新分列成功、無資料與失敗筆數，並修正 0% 貸款利率與記帳輸入檢查。" />
        </FeatureSection>

        <FeatureSection title="V7.12.2 股息與現價改用 FinMind 官方資料" color="text-amber-600">
            <FeatureItem icon={RefreshCw} title="「更新股息資料」不再需要 Gemini 金鑰" description="股息掃描本來就只讀 FinMind 官方股利資料集（TaiwanStockDividend），但按鈕仍檢查已無處可設定的 Gemini 金鑰而永遠停用；現已解除，原「AI 分析股息」更名為「更新股息資料」。" />
            <FeatureItem icon={TrendingUp} title="現價改抓 FinMind 官方日線收盤價" description="「更新全部現價」原本靠 Gemini 搜尋，在 AI 停用後只會靜默失敗、價格完全沒更新；改為讀取 FinMind TaiwanStockPrice 最新收盤價與官方股票名稱（為日線收盤價，非盤中即時報價）。" />
        </FeatureSection>

        <FeatureSection title="V7.12.1 舊版備份相容性修正" color="text-rose-600">
            <FeatureItem icon={RefreshCw} title="舊版股票資料可安全匯入" description="舊版備份若缺少股票歷史損益與持倉明細，會以 0 與空清單補齊；空白交易種類則標記為「未提供」，讓資料可通過預覽並執行完整取代。" />
            <FeatureItem icon={ShieldCheck} title="保留嚴格驗證與憑證隔離" description="只修補已知的舊版缺值；格式錯誤或非數值內容仍會拒絕匯入。舊備份中的 Gemini API Key 與 FinMind Token 仍會忽略，不會寫回裝置。" />
        </FeatureSection>

        <FeatureSection title="V7.12.0 備份安全與可復原完整取代" color="text-rose-600">
            <FeatureItem icon={ShieldCheck} title="備份排除 API 憑證" description="本機與 Google Drive 共用具版本的備份格式，且不包含 Gemini API Key 與 FinMind Token。Google Drive 備份仍為明文 JSON，換裝置後需重新設定 API 憑證。" />
            <FeatureItem icon={GitMerge} title="預覽後完整取代財務資料" description="本機檔案與 Google Drive 還原會先解析、遷移並驗證，再預覽各類財務資料的增加、減少與歸零項目；只有使用者確認後才以備份快照完整取代目前財務資料。" />
            <FeatureItem icon={RefreshCw} title="中斷匯入復原保護" description="匯入前先下載不含 API 憑證的目前資料備份，並以 IndexedDB 復原日誌保護取代流程；若寫入途中中斷，下次啟動會先阻擋背景寫入並提供回復匯入前資料。" />
        </FeatureSection>

        <FeatureSection title="V7.11.0 財務規劃工具：寬限期衝擊、現金跑道、提前還款模擬" color="text-cyan-600">
            <FeatureItem icon={Target} title="寬限期衝擊預警與現金跑道" description="Dashboard 新增規劃區：明列每筆貸款寬限期結束日與月付跳升金額、寬限後固定結餘預估，並以「流動現金 ÷ 每月淨流出」計算現金跑道（現在 vs 寬限後）。" />
            <FeatureItem icon={Activity} title="利息成本儀表與提前還款模擬" description="顯示每月/每年利息總額與佔固定收入比例，各貸款利息明細；提前還款模擬器可試算月付變化與至清償為止可省下的總利息。" />
            <FeatureItem icon={ShieldCheck} title="扣款帳戶餘額監控" description="負債可指定每月扣款帳戶（資產管理→編輯負債），Dashboard 監控帳戶餘額還能扣幾個月，低於 6 個月時警示。" />
            <FeatureItem icon={Sparkles} title="風險提示、還款類別與多還本金回饋" description="財務摘要新增配置風險（股票/槓桿佔比）與淨資產轉正推估；新增「還款」支出類別（排除於預算監控）；固定還款高於最低應繳時顯示加速還本的正向回饋。房貸寬限期內月付改依實際利息計算。" />
        </FeatureSection>

        <FeatureSection title="V7.10.0 股息自動入帳 & 全站 UI/UX 打磨" color="text-emerald-600">
            <FeatureItem icon={Sparkles} title="股息入帳引導" description="「股息分析」分頁依 FinMind 實際配息資料偵測本年度除息事件，列出待入帳股息並可勾選一鍵產生收支記帳的股息交易；已入帳紀錄依除息月份持續顯示，不再因產生交易而消失。" />
            <FeatureItem icon={RefreshCw} title="庫存總覽新增「更新全部現價」" description="不必再逐檔點更新，一鍵批次刷新全部持股現價（純現價更新，不含技術分析）。" />
            <FeatureItem icon={Eye} title="介面一致性與可及性提升" description="金額格式全站統一（負號前置、一律取整）；股息分頁補上空狀態引導與按鈕停用原因說明；低對比小字提亮、最小字級提升至 11px；手機版操作按鈕加大觸控範圍並拉開「刪除」間距；導覽按鈕補上無障礙標籤。" />
        </FeatureSection>

        <FeatureSection title="V7.9.0 財務管理獨立版：股票 DSS 分析家族搬遷至 DSS Lab" color="text-sky-600">
            <FeatureItem icon={GitBranch} title="股票 DSS 分析拆分為獨立專案" description="DSS 實驗室、選股掃描、回測分析、技術監控等股票量化分析功能已搬遷至獨立的 DSS Lab 專案（另行部署），FinTrackAI 本體專注於財務管理與股票庫存/交易/股息記錄。" />
            <FeatureItem icon={ShieldCheck} title="精簡本體、移除孤兒程式碼" description="移除本體內已無畫面使用的 DSS 相關程式碼與死碼，降低維護複雜度；股票交易資料可透過匯出/匯入備份 JSON 單向帶入 DSS Lab 使用。" />
        </FeatureSection>

        <div className="relative pl-8">
            <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl px-4 py-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                以下為 <span className="font-bold text-[var(--text-primary)]">分拆前歷史紀錄</span>：V7.6.x 及更早版本描述的 DSS 分析、選股掃描、技術監控等功能，現已搬遷至獨立的 DSS Lab 專案，不再存在於 FinTrackAI 本體。
            </div>
        </div>

        <FeatureSection title="V7.6.7 醞釀優先順序修正 & 決策流程圖" color="text-violet-600">
            <FeatureItem icon={Zap} title="乖離過熱優先於斜率買進" description="修正醞釀邏輯：乖離已達停利門檻時，不再因為斜率剛好上升就誤判為「醞釀買進」，改為優先顯示「醞釀停利/高位勿追」，避免乖離過熱、籌碼轉空卻顯示買進提示的矛盾畫面。" />
            <FeatureItem icon={GitBranch} title="技術說明新增「決策流程圖」分頁" description="技術說明頁拆成「文字說明」與「決策流程圖」兩分頁，流程圖以5階段呈現完整判斷順序（大盤模式→技術面初判→籌碼面共振/背離→停損層覆寫→醞釀訊號分析），箭頭標示觸發條件，並提示「醞釀」僅代表尚無確切訊號。" />
        </FeatureSection>

        <FeatureSection title="V7.6.6 醞釀邏輯修正 & 大盤指數顯示" color="text-violet-600">
            <FeatureItem icon={Zap} title="醞釀訊號改為任一條件達標即觸發" description="醞釀買進/醞釀停利不再要求乖離率優先進入門檻區，乖離、RSI、斜率任一項先達標即提示醞釀方向，並修正左側欄位背景燈色與醞釀條件小標的對齊問題。SELL 方向文字依是否持股分流：持股顯示「醞釀停利」，未持股（選股掃描）顯示「高位勿追」。" />
            <FeatureItem icon={BarChart2} title="欄位底色統一綠/紅二色" description="月乖離、乖離斜率、外資/投信買賣、融資增減六欄背景色統一為「正向(偏多)綠底、負向(偏空)紅底」，移除多餘的橙/琥珀色階；融資增減的背景判斷改用與籌碼燈號相同的「有無減少」條件，不再用 ±2% 門檻。訊號(籌碼)欄移除背景色，維持原本無底色。" />
            <FeatureItem icon={TrendingUp} title="大盤加權指數即時顯示" description="股票投資與選股掃描頁面的大盤模式燈號旁，新增顯示加權指數收盤點位、漲跌點數與百分比，跟個股「當前價格」同樣排版，分析/自動更新時同步刷新。" />
        </FeatureSection>

        <FeatureSection title="V7.6.5 訊號條件語意 & 欄位背景燈色" date="Recent" color="text-violet-600">
            <FeatureItem icon={Zap} title="觸發條件改顯示門檻值" description="技術訊號（強買/買進/停利/強制停利/停損/風險預警/順勢加碼）的條件小字從顯示當前數值改為對應參數門檻（如「乖離 ≥ +25%」），語意一致，方便對照設定頁。TREND_ADD 加碼條件依大/小型股分別取 biasMin～biasMax 與 RSI 範圍。" />
            <FeatureItem icon={BarChart2} title="訊號欄位背景燈色" description="投資組合與選股掃描的「訊號(技術)」與「訊號(籌碼)」欄位新增背景燈色：技術面依訊號嚴重度上色（停損→玫紅、強制停利→紅、停利/預警→琥珀/橙、買進→翠綠、加碼/籌碼共振→天藍）；籌碼面依 chipHint 標的語意上色，與右側訊號燈號視覺統一。" />
        </FeatureSection>

        <FeatureSection title="V7.6.4 籌碼疑慮暗化醞釀燈號" color="text-violet-600">
            <FeatureItem icon={Zap} title="NONE 訊號下籌碼疑慮提前顯示" description="技術面未到門檻但籌碼面有異常時，選股掃描與技術監控會顯示暗化版的接近訊號徽章（如 🟠 籌碼疑慮、🔴 法人棄守），並附上條件小標（已成立亮燈、未成立暗燈），取代原本的「無訊號觀察中」。觸發條件：外資連賣≥3日＋融資增幅≥2%（籌碼疑慮）；外資連賣≥3日＋投信連賣≥3日（法人棄守）。" />
            <FeatureItem icon={BarChart2} title="醞釀停利標籤語意更正" description="analyzeBrewing 的 SELL 類型 hint target 從「醞釀停利」改為「高位勿追」，選股掃描不再需要複寫標籤，前後語意一致。" />
        </FeatureSection>

        <FeatureSection title="V7.6.3 選股過熱語意 & 技術說明補完" date="Recent" color="text-violet-600">
            <FeatureItem icon={Zap} title="選股「高位勿追」燈號" description="乖離達停利門檻但斜率未轉跌時，選股掃描改顯示「高位勿追」取代「醞釀停利」，語意更直覺。停利門檻同時作為過熱判斷基準，可在設定頁調整。" />
            <FeatureItem icon={BarChart2} title="技術說明新增選股燈號章節" description="技術說明頁新增「選股掃描燈號」完整對照表，涵蓋高位勿追、高位過熱、極度過熱、嚴重過熱、籌碼疑慮、法人棄守等六種訊號的觸發條件、對應參數與籌碼規則。" />
            <FeatureItem icon={Sparkles} title="無訊號統一顯示「無訊號觀察中」" description="選股掃描與技術監控在無訊號時統一顯示「無訊號觀察中」，取代原本不一致的「👀 觀察中」與「--」。" />
        </FeatureSection>

        <FeatureSection title="V7.6.2 新增持股自動帶入中文名" date="Recent" color="text-sky-600">
            <FeatureItem icon={Sparkles} title="股票代號自動查詢中文名稱" description="新增持股時輸入代號後游標離開，自動透過 FinMind TaiwanStockInfo 查詢並填入中文股票名稱（如輸入 2303 自動顯示「聯電」），查不到時以代號儲存。" />
        </FeatureSection>

        <FeatureSection title="V7.6.1 加碼參數開放設定 & README 中文化" date="Recent" color="text-emerald-600">
            <FeatureItem icon={TrendingUp} title="順勢加碼（TREND_ADD）參數可調" description="上市/上櫃順勢加碼的乖離範圍（biasMin/biasMax）與 RSI 範圍（rsiMin/rsiMax）從 hardcoded 改為可在設定頁調整，冷卻期原本已可調整。" />
            <FeatureItem icon={BarChart2} title="README 全面中文化" description="README 改為繁體中文，新增 DSS V5.0 燈號對照表、技術棧說明、選股掃描/投資組合功能描述。" />
        </FeatureSection>

        <FeatureSection title="V7.6.0 DSS 決策引擎強化 & 系統穩定" date="Previous" color="text-violet-600">
            <FeatureItem
                icon={Zap}
                title="DSS V5.0 籌碼共振完整實作"
                description="全面實作 Track 2 籌碼共振/背離邏輯：技術偏多 + 外資投信連買≥3日 → 升級 STRONG_LAYOUT；技術偏多 + 外資連賣 + 融資大增 → 降級 WATCH_DIVERGE；技術偏弱 + 外資投信雙賣超 → 強制 SELL。"
            />
            <FeatureItem
                icon={TrendingUp}
                title="乖離斜率視窗擴展 & 計算修正"
                description="乖離斜率計算從固定 4 天擴展至 10 天視窗，連增/連降天數最多可顯示 9 棒。修正 hardcoded index 問題，改用動態 lastIdx，並為 checkSlopeDeteriorated 加入邊界保護。"
            />
            <FeatureItem
                icon={BarChart2}
                title="選股掃描燈號語意重新對應"
                description="選股掃描（無持倉）的燈號標籤全面調整：停利類訊號改為「高位過熱 勿追」、「嚴重過熱 切勿追高」；加碼類改為「積極進場」、「超跌布局」；籌碼背離改為「籌碼疑慮 暫緩進場」。"
            />
            <FeatureItem
                icon={RefreshCw}
                title="自動更新計時器架構修正"
                description="修正兩頁面（投資組合/選股掃描）同時 always-mounted 造成雙重 API 呼叫的問題，透過 isActiveView prop 確保只有當前顯示的頁面觸發更新。新增 storage 事件監聽實現跨頁開關即時同步。更新時間戳改為分析完成後才寫入。"
            />
            <FeatureItem
                icon={Sparkles}
                title="FORCE_SELL 籌碼共振提示 & 程式碼精簡"
                description="強制停利訊號遇到籌碼共振（外資投信同時連買≥3日）時，維持原訊號但在條件小框附加「⚡ 籌碼共振 可考慮布局」提示。同時消除 institutionalCache 冗餘讀取，移除無效的 WATCH 死碼。"
            />
        </FeatureSection>

        <FeatureSection title="V7.5.0 財務儀表板全面升級" date="Archived" color="text-amber-600">
            <FeatureItem 
                icon={LayoutTemplate}
                title="版面精簡與資訊整合" 
                description="移除原先佔據大量版面的獨立圓環倒數圖，將「寬限期警告」精煉成卡片徽章（Badge），並採用全寬卡片網格（Grid）重新排版負債清單，大幅提升首頁空間利用率與閱讀動線。"
            />
            <FeatureItem 
                icon={Activity}
                title="月度與年度收支結算" 
                description="新增「歷史月度收支」與「歷史年度收支」雙向直條圖。系統會自動追溯包含薪資、股票損益、一般消費以及「自動預估的各項貸款每月應繳本息」，讓真實現金流餘裕一目了然。"
            />
            <FeatureItem 
                icon={Sparkles}
                title="資產趨勢與除錯優化" 
                description="在資產趨勢圖中補齊了「淨資產」的藍色面積趨勢線。同時修復了技術監控頁面因快取舊版字串格式的 signalHint 而導致的畫面崩潰問題，提升系統強健度。"
            />
        </FeatureSection>

        <FeatureSection title="V7.4.0 自動化與精準監控" date="Recent" color="text-sky-600">
            <FeatureItem 
                icon={Activity}
                title="即時連動與自動掃描" 
                description="當使用者在「技術設定」儲存參數後，系統會自動標記狀態，並在切換回「觀察清單」或「投資組合」時背景自動觸發重新掃描，確保所有「文字訊號」與「底色高亮」零時差同步。"
            />
            <FeatureItem 
                icon={ShieldCheck}
                title="新股資料相容性強化" 
                description="優化底層量化引擎，將歷史資料的最小運算天數門檻從 60 天放寬至 23 天。讓剛上市滿一個月的新股（如 IPO 或新發行 ETF）也能透過 20MA 及乖離率順利算出短線轉折訊號，不因缺乏季線而無法運算。"
            />
            <FeatureItem 
                icon={LayoutTemplate}
                title="凍結標題列 UI 優化" 
                description="針對「投資組合技術監控」與「選股掃描觀察清單」加入 Sticky Header，在標的數量過多而向下捲動時，表頭會自動固定於頂端，提升大數據瀏覽體驗。"
            />
        </FeatureSection>

        <FeatureSection title="V7.3.0 雙引擎量化分析" date="Recent" color="text-indigo-600">
            <FeatureItem 
                icon={Cpu}
                title="投資組合技術監控" 
                description="全新實作投資組合專屬的量化分析儀表板，自動對持股庫存進行技術面評估（20MA、60MA、Bias20、乖離斜率連增與 RSI 等），將庫存健檢與資金控管完美結合。"
            />
            <FeatureItem 
                icon={Eye}
                title="選股掃描與觀察清單" 
                description="實作獨立的自選股分頁，透過 Yahoo Finance 即時撈取歷史報價並套用 AI 選股邏輯，輔助判斷最佳買賣點。加入大盤環境偵測（多頭/防禦/保守模式）動態調節訊號。"
            />
            <FeatureItem 
                icon={Settings2}
                title="技術參數後台" 
                description="將原先寫死的指標閥值全面解放！使用者可自由設定「乖離率停損停利門檻」、「乖離斜率買進條件」、「RSI 觸發門檻」與「大/小型股判定市值」，賦予極大化的個人交易彈性。"
            />
        </FeatureSection>

        <FeatureSection title="V7.2.0 PWA & 資料架構升級" date="Previous" color="text-emerald-600">
            <FeatureItem 
                icon={Sparkles}
                title="PWA 漸進式網頁應用" 
                description="全面支援 PWA 安裝，讓網頁應用可直接安裝為手機或電腦桌面的獨立 App，支援離線快取並提供更流暢的原生操作體驗。"
            />
            <FeatureItem 
                icon={GitMerge}
                title="交易紀錄與庫存整合" 
                description="強化 CSV 匯入機制，完整讀取股票中文名稱，並將收支記帳與股票資產深度綁定，達成全方位的個人財務管理。"
            />
        </FeatureSection>
          </div>
        )}

      </div>
    </div>
  );
};
