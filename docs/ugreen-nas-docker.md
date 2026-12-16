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

## 二、手機在外面如何安全連回家？（兩種推薦方式）

綠聯官方的 UGREENlink 主要對應 UGOS Pro 系統界面，不直接轉發自訂 Docker 埠；外出用手機存取 FinTrack 建議使用以下任一種**免開路由器 Port** 的安全方案：

### 方式 A：Tailscale（最推薦、隱私最高）
1. 在綠聯 Docker 跑一個 `tailscale/tailscale` 容器並登入免費帳號。
2. 手機安裝 Tailscale App 並開啟連線。
3. 手機瀏覽器開啟 `http://<NAS的Tailscale_IP>:3080`，即可像在家裡一樣使用，且外網完全掃描不到你的服務。

### 方式 B：Cloudflare Tunnel（免開 VPN，支援 HTTPS + PWA 安裝）
1. 在綠聯 Docker 跑 `cloudflare/cloudflared` 容器，將自訂網域（如 `fintrack.yourdomain.com`）指向 `http://fintrack-ai:3080` 或 `http://<NAS_IP>:3080`。
2. **強烈建議**：
   - 在 Cloudflare Zero Trust 加上 Access 登入保護（例如只允許自己的 Email 驗證碼登入）；
   - 並在 `docker-compose.yml` 設定 `FINTRACK_SYNC_PIN=你的密碼`，雙重保護備份讀寫端點。
3. 透過 HTTPS 網址開啟後，iPhone／Android 也能直接「加入主畫面」當成原生 App 使用！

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
