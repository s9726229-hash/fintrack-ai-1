# 綠聯 NAS（UGOS Pro）Docker 一鍵部署指南

本套件讓你把 **FinTrack AI** 直接部署在自家的綠聯 NAS 上：
- **電腦與手機打開同一個網址**，一鍵把備份存到 NAS 實體資料夾、或從 NAS 還原（自動保留最近 **30 份歷史快照**）。
- **內建發票存摺 MCP 代理**：透過 NAS 打開 FinTrack 時，手機與電腦都能直接同步雲端發票，不需再開啟本機 `npm run dev`。
- **安全設計**：備份 JSON 不含任何 API 憑證（`ft_finmind_token`、`ft_invos_token` 等）；伺服器端亦會主動攔截含敏感欄位的請求。

---

## 一、快速部署（綠聯 UGOS Pro Docker 介面）

### 步驟 1：把專案放進綠聯共享資料夾
1. 在綠聯 NAS 的檔案管理中，建立資料夾例如：`/docker/fintrack`。
2. 將本專案檔案完整複製（或透過 SSH `git clone`）到 `/docker/fintrack`。

### 步驟 2：在 UGOS Pro 建立 Docker 專案
1. 開啟 UGOS Pro 桌面 → **Docker** → 左側選擇 **專案（Project）** → 點擊 **新增**。
2. 專案名稱填 `fintrack-ai`，路徑選擇剛才的 `/docker/fintrack`。
3. 系統會自動讀取資料夾內的 `docker-compose.yml`（或直接貼上內容）：
   - 預設埠號：`3080:3080`（若衝突可改成 `8088:3080`）。
   - 備份掛載：`./nas-data:/data`（備份檔會存放在 `/docker/fintrack/nas-data/backups/`）。
   - 若只在家中區網或 Tailscale 使用，`FINTRACK_SYNC_PIN` 留空即可；若打算透過公開網址對外開放，建議填入一組自訂密碼。
4. 點擊 **立即部署**，等待約 1–2 分鐘建置映像檔並啟動。

### 步驟 3：驗證啟動成功
在同一個區網的電腦或手機瀏覽器開啟：
```text
http://<你的綠聯NAS內網IP>:3080
```
例如 `http://192.168.1.100:3080`：
1. 進入 **系統設定**，最上方會自動出現 **「NAS 備份與還原（綠聯 Docker）」** 卡片且顯示 `NAS 已連線`。
2. 按 **「立即備份到 NAS」** 後，可在綠聯檔案管理的 `/docker/fintrack/nas-data/backups/` 看到 `latest.json` 與帶時間戳記的歷史快照。
3. 進入 **收支記帳**，會直接出現 **「發票存摺同步」** 按鈕（填入唯讀金鑰後即可直接同步）。

---

## 二、讓 GitHub Pages 遠端直連綠聯 NAS（備份＋發票 MCP）

如果你平常想直接開啟最新版 **GitHub Pages**（`https://s9726229-hash.github.io/fintrack-ai-1/`），同時直接把備份讀寫回家裡綠聯 NAS、並透過 NAS 同步「發票存摺 MCP」，只要一次設定好 HTTPS 通道與密碼即可（之後 FinTrack 改版免重編 Docker）：

### 步驟 1：在 NAS 的 `docker-compose.yml` 開啟密碼與允許來源
在 `environment:` 填入兩行並重新部署容器：
```yaml
environment:
  - FINTRACK_SYNC_PIN=自訂一組強密碼
  - ALLOWED_ORIGINS=https://s9726229-hash.github.io
```
> 安全機制：伺服器偵測到跨網域請求時，會同時檢查 `Origin` 是否在 `ALLOWED_ORIGINS` 白名單內，且**強制要求**已設定並帶上正確的 `FINTRACK_SYNC_PIN`，否則一律拒絕；同一來源 IP 連續輸錯 10 次密碼會自動鎖定 15 分鐘（`HTTP 429`），防止外網暴力破解。

### 步驟 2：替 NAS 的 `3080` 埠套上免費 HTTPS（二選一）
因為 GitHub Pages 是 `https://`，瀏覽器不允許直接請求 `http://192.168.x.x:3080`，需替 `3080` 埠加上 HTTPS 入口（免開路由器 Port）：

#### 方式 A：Tailscale Funnel（免買網域、免開 VPN）
1. 在綠聯 NAS 安裝並登入 Tailscale，至 Tailscale 管理後台啟用 **MagicDNS** 與 **HTTPS Certificates**。
2. 在 NAS 執行：
   ```bash
   tailscale funnel --bg 3080
   ```
3. 取得 Tailscale 分配的免費 HTTPS 網址（例如 `https://ugreen-nas.tailxxxx.ts.net`）。

#### 方式 B：Cloudflare Tunnel（自有網域，免開 VPN）
1. 在綠聯 Docker 跑 `cloudflare/cloudflared` 容器，將自訂網域（如 `fintrack-nas.yourdomain.com`）指向 `http://fintrack-ai:3080` 或 `http://<NAS_IP>:3080`。
2. （可選）若要在外直接開 NAS 頁面當 PWA，也可在 Cloudflare Zero Trust 加上 Access 登入保護；注意若用於 GitHub Pages 跨網域 API 呼叫，Zero Trust 不可阻擋 `OPTIONS` 預檢請求（建議直接依賴 `ALLOWED_ORIGINS` ＋ `FINTRACK_SYNC_PIN`）。

### 步驟 3：在 GitHub Pages 系統設定完成綁定
1. 開啟 GitHub Pages 版 FinTrack → **系統設定** → **「NAS 備份與遠端代理（綠聯 Docker）」**。
2. 填入你的遠端 NAS **HTTPS 網址**與 **`FINTRACK_SYNC_PIN`**，點 **「儲存並測試連線」**。
3. 看到綠燈 **`遠端 NAS 已連線`** 後：
   - 可直接一鍵 **「立即備份到 NAS」** 與 **「從 NAS 預覽並還原」**；
   - 「API 金鑰設定」的發票存摺狀態會自動轉為 **`遠端 NAS 代理就緒`**，點 **「測試連線並檢視工具規格」** 通過後，就能在 **「收支記帳」** 直接點 **「發票存摺同步」**！

> 若僅想在外出時透過私人網路直開 NAS 頁面（不經過 GitHub Pages），也可直接用 **Tailscale** 連內網 `http://<NAS的Tailscale_IP>:3080`，完全不暴露公網。

---

## 三、備份檔案結構與日常更新

### 備份檔位置
所有備份都以純明文 JSON 存在 NAS 資料夾 `/docker/fintrack/nas-data/backups/`：
- `latest.json`：最新一次備份
- `fintrack-backup-YYYY-MM-DDTHH-MM-SS-MMMZ.json`：自動保留最近 30 份歷史快照（可在設定頁下拉選擇任一時間點還原）

### 版本更新方式
當 FinTrack 有新版本時：
1. 更新 `/docker/fintrack` 內的程式碼（`git pull` 或覆蓋新檔案，**不要刪除 `nas-data/`**）。
2. 在 UGOS Pro Docker 專案中點擊 **重新建置（Rebuild）並啟動** 即可，所有 NAS 備份檔都會完整保留。
