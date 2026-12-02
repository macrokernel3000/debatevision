# DebateVision 辯論世界

Every Thought Begins with a Question. 思想始於思考。

DebateVision 是一個思辨教育活動網站。它用牌組、情境、角色、問題與抽卡機制，快速產生課堂討論、口語表達與辯論暖身活動。

## AI 與協作者請先讀

請先讀：

```text
AI_START_HERE.md
```

它是本專案的第一入口，說明新增卡牌、玩法、文案、圖片時應該遵守的固定流程。

## 使用方式

「奇想島探險」可從活動首頁進入，也可直接預覽 `website/island.html`。地點集中在 `data/maps/wonder-island.js`。`pin` 是地名位置，`boundary` 是地界與點擊範圍，座標都從地圖左上角以百分比計算。

新增地點時，在 `missions` 填入三個可獨立遊玩的任務。底圖上已有的地景用 `art` 指定任務頁的取景中心。獨立地景可用 `tile.image` 指定插畫，再用 `tile.bounds` 填入左、上、寬、高四個百分比。探險背包每次進入地點時會重新開始。

### Windows 本機預覽

在此專案資料夾開啟 PowerShell，執行：

```powershell
python -m http.server 5178 --bind 127.0.0.1
```

出現 `Serving HTTP` 後，用桌面瀏覽器開啟 <http://127.0.0.1:5178/website/>。
預覽期間讓 PowerShell 保持開啟；按 Ctrl+C 可停止。若瀏覽器顯示連線失敗，先確認該視窗是否仍在執行；
若出現連接埠已使用，可用原本的預覽，或把指令和網址中的 5178 一起改成 5179。

桌面「任務桌」的設計、測試與後續實體試玩計畫見 [桌面任務桌交接](docs/Desktop_Tabletop_2026-11-09.md)。

### 專屬遊戲頁

從活動首頁選擇活動後，會進入 `website/play/<活動代號>/`。各頁有自己的主視覺、開場提問和可收合的玩法指引，並共用原本的卡池與活動紀錄。同一瀏覽器可以在新、舊介面回放同一筆紀錄。

「玩法指引與難度」提供起手玩法、可選的進階挑戰，以及聽別人解釋時可以追問的地方。手機抽卡後仍可展開指引。現實召喚、隱喻羅盤與銷售密令的紀錄放在結果下方，手機右上角的紀錄按鈕可直接跳到該區。點選最近或釘選紀錄會回到上方的結果。其他有獨立紀錄頁的活動，再按一次右上角按鈕可回到原本的設定或結果。

現實召喚分為任務書與召喚結果兩頁。任務書上方可複選異族、超能、特職，並設定 1 到 6 張。書本保留左右兩張任務，翻到新一組時預選左頁；按任一頁的「召喚」就直接召喚該任務需要的角色。大顆「隨機任務」會翻頁選定任務並直接召喚。系統開啟減少動態效果時會略過翻頁動畫。結果先顯示任務與角色，再顯示討論流程；「再召喚」沿用任務、數量、類型與符合類型的鎖定角色，「換挑戰」回任務書。紀錄位於結果下方，可釘選或回放輪次及鎖定。重新整理或使用瀏覽器前進、返回時，會恢復該頁的任務與輪次。同一瀏覽器的活動紀錄會在分頁間同步，舊的祭壇網址會開啟合併後的任務書。

兩人以上可以共用「本輪討論」。左側讀任務，展開進階條件可替全桌加一條限制。選用角色後，畫面會顯示它的能力，依序提示提案、追問、修正與收尾。「換下一位發言」沿用同一個任務與卡組，重新整理則可繼續目前的發言步驟。回任務書可看到所選類型的剩餘牌數。同一分頁重新整理會保留牌池，用完時可按「補回召喚牌」。減少召喚張數後，離桌的牌會解除鎖定。回放舊紀錄會從提案開始。

銷售密令從「開局設定」選供需、故事或目標版，抽卡後進入「本輪推銷」。手機可從發言區點「看商品卡」，挑好主推商品就會回到發言區。兩人分別扮演推銷者和顧客，照畫面完成推銷、提出拒買理由、回應和購買決定。顧客選擇後，本場收據會記下主推商品和「會買」「再考慮」或「不買」。從最近或釘選紀錄回放，可看到當時的卡組、鎖定與收據。尚未做決定的紀錄從推銷開始。「交換角色，再試一次」沿用原有商品與情境，直到顧客再次決定才更新收據。重新整理可以接續未完的發言。

異境冒險從選裝備、提案、追問與修正走到出發。組隊探險選好隊伍後，若原先的裝備屬於別隊，須從出發隊的裝備中重選一件。出發隊伍和裝備會存入該場的最近與釘選紀錄，也能匯出。同分頁重新整理會接續當場的步驟；換人接力可以沿用原牌組，前一次出發成果會保留到下一次出發。舊紀錄可回放牌組並重新進行討論。

隱喻羅盤可點命題上的詞讀牌義，再舉例、找反例、補成立條件。按「完成這一輪」即可留下完成紀錄，也可以選填最多 80 字的條件。從「活動紀錄」的最近或釘選紀錄可重看完整命題與條件。「再挑戰同一句」保留上次成果，直到再次完成才更新。匯出的活動紀錄也包含這份成果。誰更重要可以保留紅藍兩張牌，換比較標準後重新判定。

奇想島的最近場次和釘選紀錄可恢復當時的背包及道具鎖定。舊紀錄缺少鎖定資訊時，以解鎖狀態回放。推理解密可切到「排除候選」標記或恢復地點，確認要猜時再切回猜測模式。

辯論黑板點「顯示雙方計時器」開啟浮窗，手機也能用右上角的碼錶按鈕。抓住「拖移」可改變位置，也能聚焦後用方向鍵移動。收合時可看兩方時間，隱藏後時間照跑，再點碼錶即可叫回。

黑板點「開啟投影檢視」可隱藏設定，保留辯題、座位及計時器。點「返回本場設定」或按 Esc 可退出。按「結束本場」會停錶並記下辯題、雙方最終時間、隊名與席位。啟用「不顯示名稱」時只記席位及結辯標記。回到準備頁或重開網頁後，從「完場紀錄」可回顧最近 20 場。「同一題，再辯一場」會重新從零計時。儲存空間不足時請停留在收尾頁，騰出空間後按「重試儲存」。

「備份完場紀錄」可匯出最近20場的JSON，或從另一個瀏覽器合併匯入。先預覽新增、重複及容量不足筆數，再按「合併匯入」；不覆蓋現有場次，超過20場的新增筆數略過。只備份已儲存的完場資料，不包含目前的計時草稿或設定。匯入需支援Web Locks的新版瀏覽器，否則仍可匯出。失敗後若提示部分新增未能回復，保留原檔並重新選檔預覽，即可略過已加入筆數再補齊。

黑板仍讀取舊設定 `debatevision:debate-board`。新編輯會寫在 `debatevision:debate-board:field:<欄位>`，讓兩個分頁可同時修改不同欄位。完場快照另寫在 `debatevision:debate-board:match:<場次識別碼>`，保存在這個瀏覽器上。

同一分頁重新整理會接回雙方碼錶、計時模式與本場階段。正在發言的一方會計入重整經過的時間，暫停的一方維持原數字。另開分頁和結束後再開一場都從零開始。瀏覽器用 `sessionStorage` 的 `debatevision:debate-board:clock-v1` 記下操作當下的狀態，切到背景或離頁時再補存一次。裝置時間倒退或距離上次記錄超過 12 小時，會保留已記下的時間並暫停，讓主持人決定何時繼續。若瀏覽器提示無法保留進度，請在重新整理前先記下雙方時間。

卡片字典可以搜尋目前的牌組，清除搜尋後會回到整副牌，已選的牌可繼續組成自訂活動。牌桌顯示「已儲存本場」後可從活動紀錄回放。若顯示「紀錄暫留本頁」，關閉前可從活動紀錄匯出 JSON。若儲存具名收藏時遇到空間不足，選牌仍在畫面上，恢復空間後再按「儲存預設」即可。

八個活動的指引另提供人數分工、建議時間及完成一輪的方式，仍可依課堂調整。各活動完成度、測試範圍與後續改善見 [新版活動檢視報告](docs/Activity_Review_2026-11-29.md)。

新版活動提供插畫入口與逐步遊玩按鈕。七個活動本輪的完整流程及手機、平板試玩結果見 [插畫與操作流程試玩](docs/Illustrated_Playtest_2026-11-29.md)。

各活動的獨立模板、程式入口及後續分工見 [活動模板開發表](docs/Activity_Templates_2026-11-29.md)。

介紹、開場提問和分級指引集中在 `data/content/activity-room-intros.json`。更改這份資料或 `website/index.html` 的共用版面後，執行 `node scripts/build-seo.mjs` 重建遊戲頁，再用 `node scripts/check-browser-smoke.mjs` 驗證跳頁與主要操作。

單一活動可點「舊版操作」。需要比較整站舊版時，在工作目錄沒有未提交變更的情況下，用 `git switch --detach before-activity-rooms` 開啟基準版本，再用 `git switch codex/activity-rooms` 回到新版。

### macOS 更新與預覽

更新並開啟網站：

```text
網站更新.command
```

更新完成後按 Enter，系統會自動開啟：

```text
http://127.0.0.1:5178/website/
```

根目錄 `index.html` 會自動導向 `website/`。

老師手冊頁：

```text
website/pages/teacher-manual.html
```

本機預覽時可開啟：

```text
http://127.0.0.1:5178/website/pages/teacher-manual.html
```

## 專案結構

```text
DebateVision/
├── README.md
├── DebateVision_Project_Convention.md
├── index.html
├── data/
│   ├── cards/
│   ├── modes/
│   └── generated/
├── assets/
│   ├── icons/
│   ├── backgrounds/
│   ├── ui/
│   └── fonts/
├── website/
│   ├── index.html
│   ├── js/
│   ├── styles/
│   └── pages/
├── scripts/
└── docs/
```

## 三層原則

- `data/`：內容資料。平常新增卡牌、牌組、玩法時改這裡。
- `assets/`：素材。AI 產生的圖示、背景、UI 元件放這裡。
- `website/`：網站。Codex 寫互動與畫面時改這裡。

## 新增或修改卡牌

修改：

```text
data/cards/*.csv
```

CSV 只負責內容。每一個 CSV 是獨立牌組，例如 `物品卡.csv`、`異境卡.csv`、`職業卡.csv`、`名人卡.csv`、`概念卡.csv`。圖片欄位可以留空；圖示可以直接使用 Emoji，也可以填 icon id。

```csv
items,物品卡,□,鐵錘,可以敲擊。,🔨,🔨,item_hammer,A,工具
```

網站會自動對應：

```text
assets/icons/items/item_hammer.svg
```

## 修改網站文字

玩法名稱、遊戲選項格右上短句、選項格色系可以直接改：

```text
data/content/玩法設定.csv
```

玩法描述、教練提示、回合流程可以直接改：

```text
data/content/玩法文案.csv
```

通用介面文字可以直接改：

```text
data/content/介面文字.csv
```

手機首頁、模式卡、數量名稱、卡組標籤與流程教學可以直接改：

```text
data/content/手機介面文字.csv
```

改完後雙擊：

```text
網站更新.command
```

`網站更新.command` 也會嘗試將活動背景大圖轉成 WebP，網站會優先讀取較小的 `.webp` 圖片，讓手機首次載入更快；原始 PNG 會保留。

詳細說明見：

```text
docs/Website_Text_CSV_Guide.md
```

## 微調卡牌圖片

需要調整卡牌圖片的上下、左右、縮放或旋轉時，在網址後加：

```text
?edit=1
```

例如：

```text
http://127.0.0.1:5178/website/?edit=1
```

調整後按「匯出 JSON」，貼回對應檔案：

```text
data/image-layouts/items.json
```

詳細說明見：

```text
docs/Image_Layout_Editor_Guide.md
```

## 新增玩法

新增一個 JSON：

```text
data/modes/新玩法.json
```

並且同步新增同一個 `玩法ID` 的文案：

```text
data/content/玩法設定.csv
data/content/玩法文案.csv
```

如果只是更換抽哪些牌組，不需要改網站程式。若需要全新的抽選規則，放進 `website/js/modes/`；新的畫面放進 `website/js/components/` 與對應樣式，不把完整功能直接寫進 `app.js`。

## 更新資料

改完 CSV、JSON、圖片或網站文字後，執行：

```text
網站更新.command
```

它會更新：

```text
data/generated/decks.js
data/generated/modes.js
data/generated/image-layouts.js
data/generated/ui-texts.js
```

`data/generated/` 是自動產物，不手動修改。

## 上傳 GitHub

改完詞彙後，最容易忘記的是 `data/generated/`。線上版是靜態網站，所以除了 CSV 和圖片，也要上傳：

```text
data/generated/decks.js
data/generated/modes.js
data/generated/image-layouts.js
data/generated/ui-texts.js
```

上傳前可以雙擊：

```text
網站更新.command
```

更多說明見：

```text
docs/GitHub_Upload_Guide.md
```

## Google 搜尋收錄

正式網址（已於 2026-09-17 完成 DNS 接線、HTTPS 與上線驗證，詳見 docs/custom-domain.md）：

```text
https://debatevision.kerneldebate.com/website/
```

本專案已放入基本 SEO 資訊、`sitemap.xml` 與 `robots.txt`。但要讓 Google 更快知道這個網站，仍需要到 Google Search Console 驗證網站、提交 sitemap，並用網址檢查要求建立索引。

操作清單見：

```text
docs/Google_Search_Checklist.md
```

## 規格文件

不要預先讀完整個 `docs/`。先讀 `AI_START_HERE.md`；需要定位資料流與檢查入口時讀 `docs/AI_Project_Map.md`，再依任務打開單一相關規格。

## 卡片圖片載入最佳化

新增或更換卡圖時，先產生 WebP，再更新網站資料並一起上傳。原圖會保留；完整指令與測試記錄見 [卡圖效能文件](docs/Card_Image_Performance_2026-09-19.md)。
