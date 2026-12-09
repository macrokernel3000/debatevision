# Google 搜尋收錄檢查

正式入口統一為 https://debatevision.kerneldebate.com/ ，根網址直接顯示完整遊戲，不經白底跳轉。/website/ 保留相容，canonical 指向根網址。

## 2026-12-09 實績

- Search Console 的正式網址前置字元資源已新增並自動驗證（HTML 驗證檔）。
- 已提交 https://debatevision.kerneldebate.com/sitemap.xml ，狀態已由初始「無法擷取」變為「成功」，Google 探索到 9 個網址。
- Sites 已公開，第24版部署完成；正式網域 DNS、HTTPS 憑證與實際匿名 HTTP 200 已驗證通過。
- HTML 檔與首頁 HTML 標記兩種擁有權驗證均成功；Google 網址審查顯示根首頁「已編入索引」。2026-12-09 16:56（台灣時間）線上測試回覆「Google 可為網址建立索引」；已要求重新索引，Google 顯示「已將網址加入優先檢索佇列」。不需重複提交。
- 根首頁已有站名「辯論世界」、備選「DebateVision」、WebSite 結構化資料、分享資訊與自我 canonical。

## 正式網域 HTTPS 通過後

1. 匿名開啟正式根網址，應是 HTTP 200、完整首頁且無 meta refresh、沒有登入要求或 noindex。
2. 確認 robots.txt、sitemap.xml、Google 驗證檔與八個活動頁正常。
3. Search Console 選 https://debatevision.kerneldebate.com/ 資源，確認 sitemap 狀態成功且探索到9個網址。
4. 網址審查輸入 https://debatevision.kerneldebate.com/ ，測試實際網址，再要求建立索引。不要對 canonical 為根網址的 /website/ 重複要求。
5. 記錄 Google 實際讀取、建立索引的結果及日期；不能以提交成功或搜尋引擎一時沒有結果判斷全部完成。

## 維護

程式版本保存在 GitHub，正式託管依使用者指定改用 Sites。DNS 接線與尚未完成項目見 Sites_Production_Migration_2026-12-09.md。Google HTML 驗證檔必須持續留在 Sites 根目錄，匯出工具已涵蓋。不要使用舊 sitemap ping API，也不要保證特定收錄時間或排名。
