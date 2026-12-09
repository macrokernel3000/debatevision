# Sites 正式站與搜尋收錄移轉

使用者指定取消 GitHub Pages 正式託管，改用既有 Sites；統一對外網址為 `https://debatevision.kerneldebate.com/`。保留原始 Git 與全部活動路徑，避免玩家瀏覽器紀錄因網域改變而分散。

## 已完成與待完成

- 根 index.html 由真正的活動首頁產生，直接顯示完整遊戲，不再有 meta refresh 白底跳轉。`/website/` 保持相容；兩份首頁 canonical、分享與結構化資料統一根網址，sitemap 同步。
- Google Search Console 已登入使用者既有帳號，新增並自動驗證正式網域的 URL 前置字元資源；Google 回覆驗證方法為 HTML 檔。既有 `google695b5e4e2d1ddee5.html` 納入 Sites 匯出及部署，不得移除。
- 已提交正式站 `/sitemap.xml`，Google 顯示「已成功提交」，列表初始狀態為「未知／無法擷取」，尚不能視為 Google 已讀取或收錄；新站及 DNS 上線後應重新檢查。
- Sites 已依使用者對外發布要求由 custom 改為 public，權限版本 2，移除產品名稱的「試玩」字樣；保留原擁有者。第 23 版原生發布成功；平台根首頁已匿名 HTTP 200，並以真實 Chrome 在 390／561／768／1592px 驗證根網址不跳轉、八活動入口、Logo、鍵盤返回與預覽圖。新版來源 `dd31d4f7457d636c5f7f940f0669165f0d3ca547`，封裝含設定 652 檔。
- Sites 自訂網域已新增，ID `appgdom_6b1910c973308191917c8e5c8e5dcf0d`，DNS provider 已 active，HTTPS 仍為 pending_validation；實測 TLS 握手尚未通過，不能視為正式站驗收完成。
- Squarespace 中 `_openai-site-verification.debatevision` 與 `_cf-custom-hostname.debatevision` 兩筆 TXT 均已儲存，並已由權威 DNS 查到；使用者完成逐筆二次驗證，不保存或重用驗證碼。
- **DNS 已切換、憑證尚待完成**：`debatevision` CNAME 已改為 Sites 回傳的 `custom-domains.chatgpt.site.`，權威 DNS 確認一致（TTL 4 小時）。其他官網、子網域、電子郵件與 nameserver 未修改。GitHub Pages 暫時保留，承接尚未更新的 DNS 快取。
- 已按 Google 站名指南加入 `WebSite` 結構化資料：首選名「辯論世界」，備選名「DebateVision」與完整中英文名；`WebApplication` 保留為 mainEntity。網站名稱、首頁 canonical 與 sitemap 指向同一正式入口。

## 交接與回復

Sites 是既有同一站，沿用現有 Git 匯出、封裝及原生發布流程。DNS 接線前用平台網址驗證匿名 HTTP 200、根首頁沒有跳轉與索引限制、Logo／活動資源／Google 驗證檔正常；接線後確認正式網域 DNS、有效憑證、根首頁與八個活動可用。Google 網址審查與要求索引，應對準根網址。不要使用不支援的 sitemap ping 或假稱能立即保證搜尋排名。

正式網域取得有效 HTTPS 憑證、匿名 HTTP 200 與活動實測全部通過後，才能停用或縮減 GitHub Pages；僅 DNS 切換完成不算驗收完成。需要回復網域時只將 `debatevision` CNAME 還原 `macrokernel3000.github.io`；根目錄新版仍可在 GitHub 直接顯示。程式回復用正常 Git 回復提交，Sites 可重部署先前版本。驗證檔與原始資料保留。
