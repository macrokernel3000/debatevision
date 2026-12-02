# Run on Windows with PowerShell 5.1+ and .NET Framework 4.8.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'desktop/windows'
$output = Join-Path $root ('local/outputs/windows/' + [DateTime]::Now.ToString('yyyyMMdd-HHmmss-fff'))
$stage = Join-Path $output 'DebateVision-Windows'
New-Item -ItemType Directory -Path $stage -ErrorAction Stop | Out-Null
$compiler = @('Framework64', 'Framework') | ForEach-Object {
    Join-Path $env:WINDIR "Microsoft.NET/$_/v4.0.30319/csc.exe"
} | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$compiler) { throw 'The Windows .NET Framework C# compiler was not found.' }

$launcher = Join-Path $stage 'DebateVision.exe'
& $compiler /nologo /target:winexe /platform:anycpu /optimize+ /warnaserror+ /codepage:65001 `
    /reference:System.Windows.Forms.dll /reference:System.Management.dll `
    /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll `
    "/out:$launcher" (Join-Path $source 'Launcher.cs') (Join-Path $source 'OfflineSite.cs')
if ($LASTEXITCODE -ne 0) { throw 'Launcher compilation failed.' }

Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$pack = Join-Path $stage 'game.pak'
$bundle = [IO.Compression.ZipFile]::Open($pack, 'Create')
try {
    $sources = @(
        @{ Folder = 'website'; Extensions = '.html', '.css', '.js', '.json', '.ico' }
        @{ Folder = 'assets'; Extensions = '.png', '.webp', '.svg', '.jpg', '.jpeg', '.woff2', '.ico' }
        @{ Folder = 'data/generated'; Extensions = @('.js') }
        @{ Folder = 'data/maps'; Extensions = @('.js') }
    )
    foreach ($group in $sources) {
        $files = Get-ChildItem -LiteralPath (Join-Path $root $group.Folder) -Recurse -File
        foreach ($file in $files) {
            if ($file.Extension -notin $group.Extensions) { continue }
            $name = $file.FullName.Substring($root.Length + 1).Replace('\', '/')
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($bundle, $file.FullName, $name, 'Optimal') | Out-Null
        }
    }
} finally { $bundle.Dispose() }
$bundle = [IO.Compression.ZipFile]::OpenRead($pack)
try {
    foreach ($required in 'website/index.html', 'data/generated/decks.js', 'data/generated/modes.js',
        'data/generated/image-layouts.js', 'data/generated/ui-texts.js', 'data/maps/wonder-island.js',
        'data/maps/wonder-island-tools.js', 'assets/ui/logo/debatevision-logo.png') {
        if ($null -eq $bundle.GetEntry($required)) { throw "Missing resource: $required" }
    }
} finally { $bundle.Dispose() }
Copy-Item -LiteralPath (Join-Path $source 'ReadMe.txt') -Destination $stage
$version = @(
    "DebateVision internal Windows playtest $([IO.Path]::GetFileName($output))"
    "Game resources SHA256: $((Get-FileHash -LiteralPath $pack).Hash)"
    "Launcher SHA256: $((Get-FileHash -LiteralPath $launcher).Hash)"
    "Source commit: $(& git -C $root rev-parse --short HEAD)"
    "Source working tree: $(if (@(& git -C $root status --porcelain).Count) { 'modified snapshot' } else { 'clean' })"
)
[IO.File]::WriteAllLines((Join-Path $stage 'Build.txt'), [string[]]$version)
$zip = Join-Path $output 'DebateVision-Windows.zip'
[IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip, 'NoCompression', $true)
Get-FileHash -Algorithm SHA256 -LiteralPath $zip
