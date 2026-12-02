# Run in an unused Windows test account. Adds one test round to its player profile.
param([Parameter(Mandatory = $true)][string]$CandidateDirectory)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$source = (Resolve-Path -LiteralPath $CandidateDirectory).Path
$id = [Guid]::NewGuid().ToString('N')
$stage = Join-Path ([IO.Path]::GetTempPath()) "DebateVision-save-check-$id"
New-Item -ItemType Directory -Path $stage | Out-Null
Copy-Item -LiteralPath (Join-Path $source 'DebateVision.exe'), (Join-Path $source 'game.pak') -Destination $stage

# Instrument a private copy of two HTML pages. Exercise the packaged launcher and
# ordinary game draw, with the browser's normal profile and no debugger enabled.
$bundle = [IO.Compression.ZipFile]::Open((Join-Path $stage 'game.pak'), 'Update')
function Add-PageScript([string]$name, [string]$script) {
    $entry = $bundle.GetEntry($name)
    $reader = New-Object IO.StreamReader ($entry.Open())
    try { $html = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $entry.Delete()
    $entry = $bundle.CreateEntry($name)
    $writer = New-Object IO.StreamWriter ($entry.Open())
    try { $writer.Write($html.Replace('</body>', "<script>$script</script></body>")) }
    finally { $writer.Dispose() }
}
try {
    Add-PageScript 'website/index.html' "location.replace('./play/importance-duel/');"
    Add-PageScript 'website/play/importance-duel/index.html' @"
addEventListener('load', async () => {
  const marker = 'DVQA-$id';
  const record = () => JSON.parse(localStorage.getItem('debatevision-draw-history') || '{}')['importance-duel']?.[0];
  const title = (text) => { document.title = marker + ' ' + text; };
  const expected = localStorage.getItem(marker);
  if (expected) {
    const restored = record()?.id === expected && document.querySelector('[data-history-index="0"]');
    if (restored) {
      const historyKey = 'debatevision-draw-history';
      const history = JSON.parse(localStorage.getItem(historyKey));
      history['importance-duel'] = history['importance-duel'].filter(entry => entry.id !== expected);
      localStorage.setItem(historyKey, JSON.stringify(history));
      localStorage.removeItem(marker);
    }
    title(restored ? 'restored ' + expected : 'FAILED restore');
    return;
  }
  if (record()) { title('FAILED use a fresh test account'); return; }
  const draw = document.querySelector('[data-scene-draw]');
  if (!draw) { title('FAILED no draw action'); return; }
  draw.click();
  for (let n = 0; n < 120 && !record()?.id; n++) await new Promise(r => setTimeout(r, 100));
  if (!record()?.id) { title('FAILED missing new record'); return; }
  localStorage.setItem(marker, record().id);
  title('saved ' + record().id);
});
"@
} finally { $bundle.Dispose() }

function Open-And-Close([string]$phase) {
    if (Get-NetTCPConnection -State Listen -LocalPort 46357 -ErrorAction SilentlyContinue) {
        throw 'Close the running game before this test.'
    }
    $launcher = Start-Process -FilePath (Join-Path $stage 'DebateVision.exe') -PassThru
    $window = $null
    try {
        $deadline = [DateTime]::Now.AddSeconds(35)
        while ([DateTime]::Now -lt $deadline) {
            $window = Get-Process -Name msedge,chrome -ErrorAction SilentlyContinue |
                Where-Object { $_.MainWindowTitle -like "DVQA-$id *" } | Select-Object -First 1
            if ($window) { break }
            Start-Sleep -Milliseconds 250
        }
        if (!$window) { throw 'Did not observe the instrumented game window.' }
        $title = $window.MainWindowTitle
        if ($title -notlike "DVQA-$id $phase *") { throw $title }
        return $title.Substring(("DVQA-$id $phase ").Length)
    } finally {
        if ($window) { $window.CloseMainWindow() | Out-Null }
        if (!$launcher.WaitForExit(10000)) { throw "Close the test game window manually. Test folder: $stage" }
        if ($launcher.ExitCode -ne 0) { throw "Launcher exited with code $($launcher.ExitCode)." }
        if (Get-NetTCPConnection -State Listen -LocalPort 46357 -ErrorAction SilentlyContinue) {
            throw 'The game port is still listening after closing the window.'
        }
    }
}
$saved = Open-And-Close 'saved'
$restored = Open-And-Close 'restored'
if ($saved -ne $restored) { throw 'Restored a different game round.' }
"Real draw and cold restart restored round $saved. Both window closes released port 46357."
$checked = (Resolve-Path -LiteralPath $stage).Path
$expected = [IO.Path]::GetFullPath((Join-Path ([IO.Path]::GetTempPath()) "DebateVision-save-check-$id"))
if ($checked -ne $expected) { throw 'Unexpected test folder; clean it manually.' }
Remove-Item -LiteralPath $checked -Recurse -Force
