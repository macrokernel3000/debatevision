# Windows 離線試玩包

玩家先解壓縮 ZIP，再雙擊 `DebateVision.exe`。首次啟動使用電腦已安裝的 Edge，沒有 Edge 時尋找 Chrome，之後固定沿用最初的瀏覽器。玩家說明在 [ReadMe.txt](ReadMe.txt)。目前是內部驗收候選包；既有素材的 AI 來源已由使用者確認，見 [素材來源紀錄](../../docs/Asset_Provenance.md)。執行檔未簽章，其他電腦的 Windows 提示與相容性仍待實測。

## 產生新的候選版本

在 Windows 的專案根目錄開啟 PowerShell，執行以下指令。建置端需要 Windows PowerShell 5.1 以上與 .NET Framework 4.8 內附的 C# 編譯器。

```powershell
.\scripts\build-windows-candidate.ps1
```

每次建置都會在 `local/outputs/windows/<建置時間>/` 新增 ZIP 與展開的遊戲資料夾。ZIP 含啟動器、資源檔、玩家說明與記錄內容雜湊的 `Build.txt`。這些輸出由 Git 忽略，舊包可用於回復。要回復程式版本，先關閉遊戲，再解壓縮並啟動留存的舊 ZIP。回復程式與還原個人紀錄是兩個獨立操作。

資源來自目前工作目錄的 `website/`、`assets/`、`data/generated/` 與 `data/maps/`。內容作者改過 CSV 或玩法 JSON 時，先依專案 README 重建生成檔。建置腳本只複製對應類型的執行時檔案。新增字型或音訊格式時，須同步擴充腳本的檔案類型、啟動器的 MIME 對照與資源檢查。

## 儲存與連線

`Launcher.cs` 負責啟動遊戲視窗、重複開啟時切回既有視窗，以及關閉後停止本機服務。`OfflineSite.cs` 從 `game.pak` 建立唯讀資源表，只在 `127.0.0.1:46357` 接受本機讀取請求；URL 直接查表，無法指定玩家電腦上的其他檔案。

固定網址與獨立瀏覽器設定檔讓更新遊戲或移動程式資料夾後仍能讀取活動紀錄。設定檔位於 `%LOCALAPPDATA%\DebateVision\Player`，一般瀏覽器的網站紀錄與遊戲各自儲存。關閉遊戲後備份整個 Player 資料夾，可在同一 Windows 帳戶還原。連接埠被占用時，程式會提示衝突，不會悄悄切換到看似沒有存檔的新網址。

## 驗證方式

1. 從實際 ZIP 解壓縮，在包含空格及中文的路徑雙擊。確認看見遊戲、第二次雙擊沿用同一個視窗、正常關閉後可以再開啟。
2. 開著遊戲，在同一版原始碼根目錄執行 `.\desktop\windows\check-resources.ps1`。這會逐一比對本機 HTTP 回傳資源的 SHA-256，並檢查八個活動入口、唯讀方法與缺檔回應。多人正在改工作目錄時，可將同包的 `game.pak` 當作 ZIP 展開，以 `-SourceRoot` 指定該次快照；此時比對的是封包內容。
3. 在裝有 Chrome 與 Node 的開發機，可保持遊戲開啟，執行 `node desktop/windows/check-offline-pages.mjs`。獨立測試瀏覽器只放行本機服務，並實際檢查八個活動頁都完成 JavaScript 初始化。Chrome 不在標準位置時可指定 `CHROME_PATH`。
4. 在尚無「誰更重要」紀錄的測試用 Windows 帳戶，先關閉遊戲，再執行 `.\desktop\windows\check-saves.ps1 -CandidateDirectory '解壓縮後的遊戲資料夾'`。檢查會建立暫存副本，以原始啟動器開啟兩次，從遊戲的抽卡按鈕產生一筆紀錄、關閉、再開啟並核對同一筆紀錄與回放入口。兩次關閉後都檢查固定埠已釋放。成功後移除本次的試玩紀錄與測試副本。
5. 斷網的實機或乾淨虛擬機應另外檢查首次開啟、八活動遊玩、SmartScreen 與單位瀏覽器政策。開發機上對本機 HTTP 及瀏覽器的測試無法涵蓋其他電腦的政策。
