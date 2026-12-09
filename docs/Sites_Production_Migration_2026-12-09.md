# Sites 正式站與搜尋收錄移轉

使用者指定取消 GitHub Pages 正式託管，改用既有 Sites；統一對外網址為 `https://debatevision.kerneldebate.com/`。保留原始 Git 與全部活動路徑，避免玩家瀏覽器紀錄因網域改變而分散。

## 已完成與待完成

- 根 index.html 由真正的活動首頁產生，直接顯示完整遊戲，不再有 meta refresh 白底跳轉。`/website/` 保持相容；兩份首頁 canonical、分享與結構化資料統一根網址，sitemap 同步。
- Google Search Console 已登入使用者既有帳號，新增並自動驗證正式網域的 URL 前置字元資源；Google 回覆驗證方法為 HTML 檔。既有 `google695b5e4e2d1ddee5.html` 納入 Sites 匯出及部署，不得移除。
- 已提交正式站 `/sitemap.xml`，Google 初始狀態為「無法擷取」；正式站上線後已轉為「成功」，讀取日期 2026-12-09、探索到 9 個網址。Google 網址審查顯示根首頁「網址在 Google 服務中／網頁已編入索引」。
- Sites 已依使用者對外發布要求由 custom 改為 public，權限版本 2，移除產品名稱的「試玩」字樣；保留原擁有者。第 24 版原生發布成功，來源 `5ddcd3a924c35666a0bce1e4abddb00fd8f29396`，程式提交 `7f3d439acc7560c196edf36185ac4e2df7a7f223`，封裝含設定 652 檔、SHA-256 `e8eed2d8a9d590e3e3e7b192c41760b7325eac991ab4e04d42e42cd1b77c60e0`。
- 原綁定憑證長時間待驗證，依 Sites 官方建議只重建該網域綁定一次；現行 ID `appgdom_6b1915daace08191b1a44b4c28096ca7`，domain/provider/SSL 均為 active。重新產生的 OpenAI TXT 已在 Squarespace 更新；CNAME 自動完成 Cloudflare 網域所有權驗證，舊 `_cf-custom-hostname` TXT 不再列為必要驗證項目。
- Squarespace 中 `_openai-site-verification.debatevision` 與 `_cf-custom-hostname.debatevision` 兩筆 TXT 均已儲存，並已由權威 DNS 查到；使用者完成逐筆二次驗證，不保存或重用驗證碼。
- **正式切換完成**：`debatevision` CNAME 為 `custom-domains.chatgpt.site.`，權威 DNS、1.1.1.1、8.8.8.8 確認一致（TTL 4 小時）。其他官網、子網域、電子郵件與 nameserver 未修改。GitHub 舊網址回應 301，直接導向正式根網址；Pages 保留舊網址導流與 DNS 快取過渡支援。
- 已按 Google 站名指南加入 `WebSite` 結構化資料：首選名「辯論世界」，備選名「DebateVision」與完整中英文名；`WebApplication` 保留為 mainEntity。網站名稱、首頁 canonical 與 sitemap 指向同一正式入口。
- Sites 會將 HTML 驗證檔導向同網域無副檔名網址，因此另從 Search Console 取得首頁中繼標記並發布；Google 已明確回覆 HTML 標記驗證成功，原 HTML 檔也保留。
- 正式網址、robots、sitemap、Google 驗證檔及八個活動入口 HTTP 200；根首頁無 meta refresh、登入要求或 noindex。正式站 Chrome 390／561／768／1592px 通過根網址、八活動入口、Logo、鍵盤返回與預覽圖檢查。
- Google 於 2026-12-09 16:56（台灣時間）測試線上首頁，回覆「Google 可為網址建立索引／網頁可編入索引」。接著要求索引成功，回覆「已要求建立索引／已將網址加入優先檢索佇列」。這代表新版可被讀取且更新要求已受理，不保證站名查詢立即排名第一，亦不等同九個網址都已重新索引。

## 驗收結果

正式站移轉、對外入口統一、消除根首頁跳轉，以及 Google 所有權驗證／sitemap 讀取／線上測試／重新索引提交均完成。等待 Google 更新搜尋摘要與排序屬搜尋引擎處理時間，不再是網站未上線或無法讀取的問題。Git 原始碼維持可搬移與可回復；沒有刪除玩家資料、其他網域或使用者帳號。

## 交接與回復

Sites 是既有同一站，沿用現有 Git 匯出、封裝及原生發布流程。DNS 接線前用平台網址驗證匿名 HTTP 200、根首頁沒有跳轉與索引限制、Logo／活動資源／Google 驗證檔正常；接線後確認正式網域 DNS、有效憑證、根首頁與八個活動可用。Google 網址審查與要求索引，應對準根網址。不要使用不支援的 sitemap ping 或假稱能立即保證搜尋排名。

正式網域取得有效 HTTPS 憑證、匿名 HTTP 200 與活動實測全部通過後，才能停用或縮減 GitHub Pages；僅 DNS 切換完成不算驗收完成。需要回復網域時只將 `debatevision` CNAME 還原 `macrokernel3000.github.io`；根目錄新版仍可在 GitHub 直接顯示。程式回復用正常 Git 回復提交，Sites 可重部署先前版本。驗證檔與原始資料保留。
