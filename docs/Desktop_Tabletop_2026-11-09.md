# 辯語視界｜桌面任務桌 2026-11-09

這一版在本機分支 `codex/desktop-tabletop`。尚未推送，也未改正式 GitHub Pages、ChatGPT Sites、ChatGPT Pages 或 DNS。

## 怎麼玩

1. 在右側「挑一張活動牌」選擇玩法。場景、選中框與三張教學卡會一起更新。
2. 從左到右讀「準備 → 進行 → 發言或回顧」的三張卡。點教學標題可收合；切換活動仍會保留這次的收合狀態。
3. 點「前往本局操作」直接到該活動的控制區。推理解密、辯論黑板、卡片字典各有自己的入口。

桌面從 561px 開始，較窄的平板上下排列；手機沿用原介面。教學卡文字在 `data/content/介面文字.csv`，以 `desktop.guide.<活動 ID>.<1–3>.title/body` 查找。修改後跑 `node scripts/build-lexicons.mjs`。桌面樣式在 `website/styles/components/tabletop.css`；活動切換和教學更新在 `website/js/components/mode-shell.js`。

[HEART 政策島](https://puma.taipei/heart-island) 的參考點是可探索的地圖與簡短導覽：讓玩家先挑一格，再理解這格能做什麼。辯語視界用有編號的活動牌實作這個入口。插畫沿用專案的場景 WebP，八張活動牌使用現有縮圖；三張教學卡使用內嵌向量圖。沒有新增遠端素材、字型、3D 框架或動畫依賴。切場與發牌的動畫只做短位移和淡入，支援系統減少動態設定。

## 實體桌遊構想（延後）

建議先用「誰更重要」測一局：一張流程卡、兩疊可混搭的題材牌、紅藍方標記，以及一張觀眾投票卡。兩隊各抽一張、各用 30 秒提出比較標準、互問一次，再由觀眾投票。先用現有卡牌內容印黑白紙樣；請一桌第一次玩的人只看三步就開局，記錄哪一步需要主持人補充，以及投票理由是否真的在比較標準。等一局能自己跑起來，再決定卡面字數、圖稿與盒內配件。這次交付的是線上原型，尚未印製或試玩實體版。

## 網站操作可靠度複查

- 抽卡動畫期間切換活動、改設定、回放或重置，會取消未完成的抽卡。牌池不足時保留上一局及鎖定，並顯示補卡提示。更換活動或重置後，清掉上一局的鎖定。
- 求生、冒險、召喚、銷售、隱喻、對決的紀錄回放會恢復原本的卡組與結果畫面。回放不寫入新紀錄；要在回放後重抽，可以在還原的牌上重新設定鎖定。冒險版可以只改一隊，桌面與手機都有該隊的重抽按鈕。
- 推理解密只在公布後才寫入紀錄，回放顯示當時答案。卡片字典是手選工具，「儲存成這場」會留下可回放的選牌紀錄；辯論黑板測試的是辯題和席位介面。
- 加強的瀏覽器檢查使用實際手機按鈕與桌面操作，涵蓋抽牌、鎖定、重抽、回放、牌池不足、抽牌時切換、重置、重整後回放釘選紀錄，並收集 JavaScript 執行錯誤。手機隱喻羅盤在命題下方顯示三張精簡卡與可按的鎖頭。

## 驗證與託管

- `node scripts/check-architecture.mjs`：資料來源與生成物、圖片、SEO、八個活動入口、核心玩法、紀錄回放和局部重抽。
- `node scripts/check-browser-smoke.mjs`：Chrome 390、768、1280px × 八個活動；桌面三卡、收合後切換、重開教學、操作入口、鍵盤焦點、抽卡完成、圖片、尺寸邊界、紀錄匯出和圖片編輯器。
- 預覽檢查另以實際鍵盤收合、減少動態與桌面畫面做確認。沒有做 Safari、實機手機或教室投影測試。

先維持現行託管。Git 保留原始碼；未來可以單獨更換網站主機。Sites 支援符合資格的自訂網域，但移轉前要以實際 Sites 預覽確認靜態頁相容性：維持 `/website/`、八個活動網址和原有網址行為、canonical、sitemap、robots、Search Console 驗證與 HTTP 狀態。若原網址全部維持，只換主機通常不需重建 Google 索引；網址若變，則須準備逐頁永久轉址與新 sitemap，等 Google 重新抓取。請參考 [Google：只換主機](https://developers.google.com/search/docs/crawling-indexing/site-move-no-url-changes)、[Google：更換網址](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes) 和 [OpenAI：Sites 自訂網域](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites#h_6ac30f463c)。
