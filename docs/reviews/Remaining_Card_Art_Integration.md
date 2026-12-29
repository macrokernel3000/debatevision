# 42 張新卡面整合驗收

在本機預覽站用獨立 Chromium 工作階段實測。以下為瀏覽器模擬尺寸，未以實體手機測試。截圖位於本機 `local/qa/gameplay-b/`。

## 圖集與載入

- `node scripts/build-card-illustrations.mjs --check` 核對 330 張圖集卡，包含原有 140 件商品。`node scripts/report-card-art.mjs` 回報缺圖 0 張，名人 30 張使用新圖集，異境 12 張使用新圖集、24 張保留原圖。關係符號另計。
- 以網站共用選牌元件做 42 張合覽。42 個圖示全部出現 `.is-art-ready`，沒有 `.is-art-missing`。瀏覽器記錄的五筆圖集請求分別為 `celebrities-01-v1.webp`、`celebrities-02-v1.webp` 與 `worlds-01-v1.webp` 至 `worlds-03-v1.webp`。見 `remaining-42-grid.png`。
- 字典在 390 和 1280 寬度實選愛迪生與珍古德，選牌縮圖 66 × 66，桌面卡圖 180 × 180，分屬不同圖集。見 `remaining-390-token.png`、`remaining-390-dictionary.png`。
- 冒險主圖等比鋪滿。390 寬度的月亮郵局以 388 × 388 圖格填入 388 × 238 畫框，768 寬度的蘑菇小鎮以 766 × 766 圖格填入 766 × 260 畫框。極地冰原仍以原本的 `img` 顯示。見 `remaining-390-月亮郵局.png`、`remaining-768-蘑菇小鎮.png`、`remaining-390-極地冰原.png`。1280 的浮空港口首次驗收後另有焦點調整，由美術複驗確認最終構圖。

## 手機對決鎖頭

原本 390 寬度的藍角鎖頭蓋住珍古德卡的黑猩猩。將 959 像素以下的鎖頭移到兩張卡各自上方，並讓窄螢幕長名字有更多左右空間。相同紅藍配置可比對 `remaining-390-duel.png`、`remaining-390-lock-after.png`、`remaining-390-lock-pressed.png`。

390、768 和 1280 寬度均實點紅藍雙方鎖定再解鎖，確認 `aria-pressed` 依次變為 true 和 false，兩個按鈕各 44 × 44。390 與 768 的鎖頭下緣距插圖約 3 像素。兩冊名人圖在 390 實際對決均回應 HTTP 200。1280 延用桌機位置。亞里斯多德與特蕾莎修女在 320、390、768 和 1280 均可完整單行顯示，未出現橫向捲動。見 `remaining-320-duel-long.png`、`remaining-768-duel-new.png`、`remaining-1280-duel-long.png`。

## 維護提醒

圖集產生器與覆蓋率報告共同讀取 `scripts/card-art-manifests.mjs`。架構檢查沒有自動掃描全部腳本，更新圖集時仍應分別執行上面兩項檢查。銷售顧客肖像沿用既有設定。
