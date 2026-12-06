# Fill Personal Health Monitor V1

iPad 優先、兼容 iPhone 的本機健康監控 PWA。資料庫使用 IndexedDB，個人健康資料不會由應用程式主動上傳。

## 專案內容

- `index.html` / `styles.css`：響應式介面
- `app.js`：IndexedDB、Garmin 匯入、手動記錄、趨勢圖、備份還原
- `manifest.webmanifest` / `sw.js`：PWA 安裝資訊與離線快取
- `assets/`：主畫面圖示
- `Fill_Garmin_InitialData.json`：另行提供的初始 Garmin 歷史資料（不要放在公開網站根目錄）

## 目前 V1 功能

1. Garmin Connect 原始 JSON 匯入。
2. Garmin ZIP 匯入（尋找 ZIP 內 `data.json`；使用瀏覽器 `DecompressionStream('deflate-raw')`）。
3. 睡眠、HRV、靜息心率、SpO2、呼吸、壓力、步數等日資料呈現。
4. 活動記錄、跑步距離與週跑量趨勢。
5. 手動新增空腹、餐後 1h / 2h、隨機血糖。
6. 手動新增化驗結果與每日生活日誌。
7. 完整 JSON 備份、還原。
8. iPad / iPhone 響應式介面、首次載入後離線快取。

## 在 iPad 安裝為 PWA

PWA 與 Service Worker 需要 HTTPS 安全來源。單純從「檔案」App 點開 `index.html`，不會得到完整的 PWA 安裝與離線能力。

建議部署方式：
1. 將本資料夾內的**應用程式檔案**放到你控制的 HTTPS 靜態網站。
2. 不要把個人 Garmin 初始資料 JSON、備份檔或任何健康資料放入公開網站目錄。
3. iPad 使用 Safari 開啟 HTTPS 網址，先完成一次載入。
4. Safari 分享 →「加入主畫面」。
5. 之後可從主畫面啟動；已快取的應用程式外殼可離線使用。

靜態網站只提供程式碼，不代表健康資料上傳。健康記錄由 IndexedDB 保存在當前裝置瀏覽器來源下。不要在不同網域／網址之間切換，否則會看到不同的本機資料庫。

## 首次匯入現有 Garmin 歷史資料

本次提供的 `Fill_Garmin_InitialData.json` 是從你提供的 Garmin 匯出包中抽取並標準化的匯入檔：
- 98 筆每日健康資料
- 119 筆活動資料
- 日期範圍：2026-08-31 至 2026-12-06

在 PWA 的「資料」頁選取此 JSON 檔匯入。後續可直接匯入 Garmin 原始 ZIP / JSON。

## 備份與隱私

- iPhone 與 iPad 的 IndexedDB 不會自動同步。
- 請定期在「資料」頁匯出完整備份，將檔案保存在「檔案」App 的本機位置。
- 若需要在兩台裝置間搬移資料，在目的裝置還原備份檔。
- iOS 可能管理網站儲存空間；不要將 IndexedDB 當成唯一備份。
- 應用程式不含登入、追蹤分析或雲端 API。

## 已知限制 / 下一版候選

- ZIP 解壓依賴現代 Safari 的 `DecompressionStream`；若不支援，請先解壓 `data.json` 再匯入。
- Garmin 不會自動同步，需手動匯出及匯入。
- 睡眠／運動關聯分析目前是描述性摘要，滯後分析、溫度分組及更多個人基線算法列入 V1.1。
- 化驗結果目前以手動輸入為主，尚無 OCR。
- 圖表使用內建 SVG，無第三方 CDN 依賴。

## 健康使用聲明

本應用僅用於個人資料整理與趨勢觀察。Garmin 指標為穿戴裝置估算值，不能替代醫療檢查。血糖及化驗資料應按測量方式與臨床背景解讀；應由醫療專業人員評估異常結果。本應用不提供診斷或治療建議。
