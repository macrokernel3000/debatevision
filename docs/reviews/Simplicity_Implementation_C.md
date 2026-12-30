# 精簡實作 C：手機對決與卡片字典

日期：2026-12-30。此批未修改辯論黑板、抽牌 controller、歷史服務或資料格式；未提交或發布。

## 修改範圍

- `website/js/standalone/illustrated-entry.js`：手機對決開局先顯示紅藍兩角目前牌池摘要，不再生成首屏第二套十池按鈕。兩角都明確標示「換共用牌池」，按任一角打開既有手機卡池設定；原十池複選、單卡編輯及抽牌規則不變。選超過兩池摘要為「N 種共用牌池」，避免長名字撐版。桌機仍各自選紅藍牌池。
- `website/js/components/mobile-dashboard.js`：手機對決設定說明改成「紅藍雙方共用，可複選」，符合實際狀態語意。
- `website/js/standalone/dictionary-journey.js`：無卡且無收藏時不顯示收藏入口；有舊收藏時顯示低干擾「載入收藏」；有卡時才顯示收藏組合。面板展開後移除最後一張、且無收藏時，立即關閉面板與展開狀態。
- `website/styles/modes/dictionary-studio.css`：卡池選項縮成較矮的檔案格，保留木質圖書館風格、勾選狀態與全部十池；收藏改次要樣式，放牌桌為主要動作。空牌載入收藏只露載入選單與按鈕，名稱／儲存／刪除待有卡後顯示。
- 手機兩角間距規則由另一位 Agent 在其負責的 `duel-arena.css` 配合修改，本批未寫該檔。

## 狀態契約

手機原本抽紅藍兩角都取自 `selectedImportanceDecks` 共用聯集；桌機取自 `importanceSideDeckIds()` 各自指定卡池。本批不把手機偷偷改成獨立雙池，也不把桌機改成共用池。摘要直接讀手機原生勾選狀態，按鈕仍觸發原生設定，未新增平行 state 或遷移舊草稿／紀錄。跨裝置抽牌模型仍維持現行差異，文字已明確揭示，之後若要統一需另做資料契約設計。

## 驗證

- 三個修改 JS 語法檢查通過。
- `node scripts/check-architecture.mjs` 通過，未提高行數限制；包含玩法、資料、資產、歷史及黑板備份既有檢查。
- 既有 `node scripts/check-browser-smoke.mjs --dictionary-draw` 全項通過：320／390／768／1280 抽牌、手選保留、不重複、抽完停用、移除再抽、跨池選擇；390／1280 草稿重整、分頁隔離、舊收藏與釘選回放、損壞／儲存不足；三尺寸插畫；晚回寫不覆蓋新草稿。
- 獨立 Playwright CLI 真實操作：390 手機對決按紅角摘要開設定、加選物品，兩角都即時顯示「物品卡、名人卡」；全選十池後兩角顯示「10 種共用牌池」，390 截圖無橫向破版；回到預設並抽牌成功。1280 桌機仍為兩張名人卡和獨立換牌池。
- 字典390真實選物品池、隨機抽紙牌、收藏命名與儲存、放上牌桌；1280新文件空牌仍有「載入收藏」，可選剛存的收藏並成功還原紙牌。
- 額外邊界：清空本測試瀏覽器的測試收藏後，抽一張→打開收藏→移除最後一張，實測按鈕 hidden、aria-expanded=false、body 收藏開啟狀態 false、工具列 display:none。避免留下無法關掉的空命名面板。
- `git diff --check` 通過。

## 截圖與限制

實際截圖位於本機 `output/playwright/`：`simplicity-fix-duel-390-final.png`、`simplicity-fix-duel-all-pools-390.png`、`simplicity-fix-duel-1280.png`、`simplicity-fix-dictionary-390-final.png`、`simplicity-fix-dictionary-1280.png`。

這是瀏覽器驗證，沒有宣稱學生實際使用驗收。整站其餘 Agent 變更、生成頁面及快取版本由主 Agent 最後整合驗證與發布；本批不重做無關功能。
