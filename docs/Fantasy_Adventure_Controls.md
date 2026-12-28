# 奇幻冒險：抽選介面調整

沿用 `item-survival` 路徑與儲存鍵，將對外名稱、首頁活動卡、導覽及 SEO 標題統一改為「奇幻冒險」，保留既有紀錄。

- 求生／組隊探險移除裝飾符號。玩法與職業／工具統一亮金色選中、深綠未選，保留 `aria-pressed` 及鍵盤焦點。
- 職業與工具可同時選取；沿用原本至少一個卡池的規則。
- 原右上「隨身裝備」移到卡池按鈕下方，改名「抽選數量」。組隊模式仍顯示「探險隊伍」，避免把隊伍數誤認成每隊卡數。
- 抽完後在牌桌下方直接顯示紀錄，新增「歷史紀錄 ↓」捷徑；手機最近場次放在釘選之前。連結包含目前頁面路徑，避免 `<base>` 把錨點導回首頁。

## 驗收

`node scripts/check-browser-smoke.mjs --expedition-results` 通過 390／768／1280、兩玩法、雙卡池複選、原生選中色值、數量位置、抽後可見紀錄、捷徑實點、最近／釘選回放、重新整理及舊出發紀錄相容。架構／資料契約、站內連結與 Git 差異檢查通過。

Astra 另獨立實點及看圖，發現共用樣式覆蓋選色與錨點跳錯頁，均已修正並複驗。截圖與詳細記錄位於本機忽略目錄 `local/qa/fantasy-controls/`。沒有宣稱測過實體手機。

本次沒有變更抽牌規則。數量沿用既有控制：切換到組隊並更改隊伍數，求生的共用抽選數字也會更新，畫面會顯示實際數量；組隊另保有隊伍數。沒有新增兩套設定草稿或變更儲存格式。

## 維護

來源為 `data/content/玩法設定.csv`、`SEO設定.csv`、`data/modes/異境求生.json`，修改後執行 `build-lexicons` 與 `build-seo`；不要直接改產出頁。版面在 `expedition-room.css`、控制在 `illustrated-entry.js`、牌桌捷徑在 `expedition-table.js`。這款專屬樣式須高於後載入的共用 `game-shell.css`；測試包含實際色值，避免只看 class 而漏掉覆蓋。

可使用既有 Sites v32 回復整站，或正常還原本次 Git 提交再發布；紀錄格式相容。

## 正式發布

已發布既有公開 Sites v33，原生狀態 `succeeded`。正式網址 `https://debatevision.kerneldebate.com/website/play/item-survival/` 再跑同一套 `--expedition-results`，390／768／1280 全部通過；包含配色、位置、實點歷史捷徑及回放。

本機執行提交 `65b51b421741af1c161ceb38bdb8387f5b9283ce`，Sites 來源 `beeb439af3f33014eed83c862408a1dd409cdb4a`；版本 `appgprj_6af365ba6b9081918676d112442e6e0f~appgver_1858a5783a7c8191bc516ed9cce34991`，部署 `appgdep_6b323f801dd4819182971b4e986930b3`。沒有改網址、權限或儲存格式。
