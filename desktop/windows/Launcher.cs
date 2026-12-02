using System;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

internal static class Launcher
{
    private const string Address = "http://127.0.0.1:46357/website/";
    private static readonly string Player = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DebateVision", "Player");

    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool ShowWindowAsync(IntPtr window, int command);

    [STAThread]
    private static int Main()
    {
        try
        {
            bool first;
            using (var instance = new Mutex(true, @"Local\DebateVision.OfflinePlayer.v1", out first))
            {
                Directory.CreateDirectory(Player);
                string preference = Path.Combine(Player, "browser.txt");
                string browser = FindBrowser(File.Exists(preference) ? File.ReadAllText(preference).Trim() : "");
                string profile = Path.Combine(Player, Path.GetFileNameWithoutExtension(browser));
                if (!first)
                {
                    using (var running = FindProfileBrowser(browser, profile))
                    {
                        var window = WindowOf(running);
                        if (window != IntPtr.Zero)
                        {
                            if (IsIconic(window)) ShowWindowAsync(window, 9);
                            SetForegroundWindow(window);
                        }
                    }
                    return 0;
                }
                string pack = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "game.pak");
                if (!File.Exists(pack))
                    throw new IOException("找不到 game.pak。請在 ZIP 上按右鍵，選「全部解壓縮」，再從解壓縮後的資料夾開啟遊戲。");
                using (var site = new OfflineSite(pack))
                {
                    site.Start();
                    Directory.CreateDirectory(profile);
                    if (!File.Exists(preference)) File.WriteAllText(preference, Path.GetFileName(browser));
                    RunWindow(browser, profile);
                }
            }
            return 0;
        }
        catch (SocketException ex)
        {
            string message = ex.SocketErrorCode == SocketError.AddressAlreadyInUse ||
                ex.SocketErrorCode == SocketError.AccessDenied
                ? "Windows 無法使用遊戲的固定連接埠 46357。請關閉佔用此埠的程式後重開遊戲，原有紀錄會保留。"
                : "Windows 無法開啟本機遊戲連線。\n" + ex.Message;
            return Error(message);
        }
        catch (Exception ex) { return Error(ex.Message); }
    }

    private static int Error(string text)
    {
        MessageBox.Show(text, "辯論世界｜離線試玩", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        return 1;
    }

    private static string FindBrowser(string preferred)
    {
        string[] roots = {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
        };
        foreach (string relative in new[] { @"Microsoft\Edge\Application\msedge.exe", @"Google\Chrome\Application\chrome.exe" })
        {
            if (preferred != "" && preferred != Path.GetFileName(relative)) continue;
            foreach (string root in roots)
            {
                if (root.Length == 0) continue;
                string path = Path.Combine(root, relative);
                if (File.Exists(path)) return path;
            }
        }
        throw new FileNotFoundException(preferred == "" ? "需要已安裝 Microsoft Edge 或 Google Chrome 的 Windows 電腦。"
            : "找不到上次試玩使用的瀏覽器（" + preferred + "）。請恢復該瀏覽器後再開啟，原有紀錄會保留。");
    }

    private static Process FindProfileBrowser(string browser, string profile)
    {
        // Chromium can hand a new window to a process left running by browser policy.
        string argument = "--user-data-dir=\"" + profile + "\"";
        string query = "SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name='" + Path.GetFileName(browser) + "'";
        using (var search = new ManagementObjectSearcher(query))
        using (var rows = search.Get())
        {
            foreach (ManagementObject row in rows)
            using (row)
            {
                string command = row["CommandLine"] as string;
                if (command == null || command.IndexOf(argument, StringComparison.OrdinalIgnoreCase) < 0 ||
                    command.Contains("--type=")) continue;
                try { return Process.GetProcessById(Convert.ToInt32(row["ProcessId"])); }
                catch (ArgumentException) { }
            }
        }
        return null;
    }

    private static void RunWindow(string browser, string profile)
    {
        var start = new ProcessStartInfo(browser, "--user-data-dir=\"" + profile + "\" --app=" + Address +
            " --no-first-run --no-default-browser-check --disable-background-mode --disable-sync" +
            " --disable-features=msEdgeFirstRunExperience");
        start.UseShellExecute = false;
        Process owner = Process.Start(start);
        try
        {
            var timer = Stopwatch.StartNew();
            while (timer.ElapsedMilliseconds < 30000)
            {
                if (owner == null || owner.HasExited)
                {
                    if (owner != null) owner.Dispose();
                    owner = FindProfileBrowser(browser, profile);
                    if (owner == null) { Thread.Sleep(400); continue; }
                }
                if (WindowOf(owner) != IntPtr.Zero)
                {
                    // Edge can keep background processes alive after the last game window closes.
                    int missing = 0;
                    while (!owner.WaitForExit(250))
                    {
                        missing = WindowOf(owner) == IntPtr.Zero ? missing + 1 : 0;
                        if (missing >= 4) break;
                    }
                    return;
                }
                Thread.Sleep(100);
            }
            throw new IOException("未能開啟遊戲視窗。請確認瀏覽器能正常開啟，再執行遊戲。");
        }
        finally { if (owner != null) owner.Dispose(); }
    }

    private static IntPtr WindowOf(Process process)
    {
        if (process == null) return IntPtr.Zero;
        // Chromium may exit between Refresh and MainWindowHandle on startup or close.
        try { process.Refresh(); return process.MainWindowHandle; }
        catch (InvalidOperationException) { return IntPtr.Zero; }
    }
}
