# 各活動獨立模板

後續已加入完整遊戲場景、插畫圖層與逐步操作，最新功能及驗證見 [插畫與操作流程試玩](Illustrated_Playtest_2026-11-29.md)。共用遊戲外框為 `website/styles/components/game-shell.css`，各活動仍各自維護結果場景。

## 目標與範圍

以現實召喚的專屬操作流程為基準，讓每個活動的主要工作畫面擁有自己的版面。八個活動在同一 Git 專案內分別維護，各自載入模板，抽牌、卡池、鎖定、紀錄及回放沿用共用服務。

本輪起點為 `162ed1b`，建立七份活動專屬樣式，保留已有的現實召喚模板。另把異境冒險、隱喻羅盤、誰更重要的畫面產生器分開，讓之後的活動修改有獨立入口。

## 八個工作項目

以下檔案均相對於 `website/`。產生後的 `play/<活動>/index.html` 不直接手改。

| 活動 | 專屬畫面 | 畫面程式入口 | 專屬樣式 |
| --- | --- | --- | --- |
| 異境冒險 | 探險任務桌、場景、裝備檔案與隊伍名冊 | `js/standalone/expedition-table.js` | `styles/modes/expedition-room.css` |
| 現實召喚 | 任務書、祭壇、角色召喚與逐步發言 | `js/standalone/summon-room.js`、`summon-table.js` | `styles/modes/summon-room.css` |
| 銷售密令 | 客戶需求單、洽談桌、四步推銷流程、商品展示台與購買收據 | `js/standalone/sales-room.js` | `styles/modes/sales-showroom.css` |
| 隱喻羅盤 | 三段命題、牌義閱讀、推敲步驟與卡牌檔案 | `js/standalone/metaphor-table.js` | `styles/modes/metaphor-workshop.css` |
| 誰更重要 | 中央判定席、紅藍辯護台與比較標準 | `js/standalone/duel-table.js` | `styles/modes/duel-arena.css` |
| 推理解密 | 密封檔案與候選證據桌 | `js/standalone/inference-journey.js`、`js/components/secret-place.js` | `styles/modes/inference-room.css` |
| 辯論黑板 | 準備單、舞台黑板、紅藍講台與同步計時 | `js/standalone/forum-journey.js`、`debate-board.js`、`debate-dual-stopwatch.js` | `styles/modes/debate-forum.css` |
| 卡片字典 | 木抽屜、檢索卡架與綠色收藏桌 | `js/standalone/dictionary-journey.js`、`js/components/card-dictionary.js` | `styles/modes/dictionary-studio.css` |

異境冒險等三個討論活動仍由 `js/standalone/discussion-room.js` 負責共用頁面導覽。頁面產生器會先載入該活動的獨立畫面程式，再啟動共用導覽。

## 教育功能與相容性

- 抽牌活動繼續使用原有卡池、數量、鎖定、重抽、釘選、歷史回放與匯出。新模板排版使用原有按鈕及事件，不複製另一套儲存格式。
- 推理解密繼續保密答案、排除候選及揭曉後記錄。
- 辯論黑板保留其辯題、席位與計時功能，卡片字典保留手選及儲存卡組。這兩項工具本身沒有與抽牌活動相同的整套鎖牌操作。
- 歷史及釘選仍存在目前瀏覽器。換裝置需匯出資料；這次沒有新增帳號或雲端同步。
- 獨立模板限於新版活動網址，原本的 `?mode=` 操作入口保留。舊快取的新版活動 HTML 若尚未帶入獨立 renderer，共用導覽會補載對應檔案；新頁面同步更新共用程式版本標記。
- 奇想島地圖仍是既有獨立入口，本輪七份模板未改其地圖與背包。

## 建置與驗證

修改來源後執行 `node scripts/build-seo.mjs` 重建八個活動頁。

- 架構檢查已通過，包含資料、圖片、SEO、抽牌、歷史及局部重抽。
- 三尺寸八活動 Chrome 回歸通過（390×844、768×1024、1280×800），另通過三個討論活動的舊快取頁面補載模板及抽牌回歸。
- 瀏覽器測試加入活動模板標記、樣式載入及結果水平溢出檢查。`--screenshots` 可把手機與桌面畫面存到忽略追蹤的 `local/qa/activity-templates/`。
- 已完成針對性 Astra 審閱並修正樣式優先度、舊快取補載及截圖目標選擇。已目視核對探險、紅藍對決、隱喻、銷售、推理、黑板、字典的代表性手機或桌面截圖；隱喻標題對比修正後另擷取手機截圖確認。

## 後續開發與回復

每次從上表指定的活動檔案開始改動。若動到抽卡或紀錄，才查共用服務並回歸相鄰活動。八個工作項目可分派協作者，各自限定檔案範圍，再由一人整合頁面產生器。

本輪以獨立 Git 提交保存，回復時對該提交建立 revert 並重新驗證。發布前仍需真人試玩、實體手機及投影確認。本輪成果在本機分支保存，可用 README 的 5178 預覽方式開啟各活動。
