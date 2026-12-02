# Start the Windows candidate, then run this script from the same source revision.
param([string]$SourceRoot = (Join-Path $PSScriptRoot '../..'))
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $SourceRoot).Path
$origin = 'http://127.0.0.1:46357'
Add-Type -AssemblyName System.Net.Http
$client = New-Object System.Net.Http.HttpClient
$sha = [Security.Cryptography.SHA256]::Create()
try {
    $count = 0
    $folders = 'website', 'assets', 'data/generated', 'data/maps'
    $extensions = '.html', '.css', '.js', '.json', '.ico', '.png', '.webp', '.svg', '.jpg', '.jpeg', '.woff2'
    foreach ($folder in $folders) {
        foreach ($file in Get-ChildItem -File -Recurse -LiteralPath (Join-Path $root $folder)) {
            if ($file.Extension -notin $extensions) { continue }
            $path = $file.FullName.Substring($root.Length + 1).Replace('\', '/')
            $bytes = $client.GetByteArrayAsync("$origin/$path").GetAwaiter().GetResult()
            $actual = [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-', '')
            if ($actual -ne (Get-FileHash -LiteralPath $file.FullName).Hash) { throw "Content mismatch: $path" }
            $count++
        }
    }
    $rooms = 'item-survival', 'where-am-i', 'importance-duel', 'metaphor-compass',
        'sales-command', 'reality-summon', 'debate-board', 'card-dictionary'
    foreach ($room in $rooms) {
        $response = $client.GetAsync("$origin/website/play/$room/").GetAwaiter().GetResult()
        try {
            if (!$response.IsSuccessStatusCode -or $response.Content.Headers.ContentType.MediaType -ne 'text/html') {
                throw "Invalid room: $room"
            }
        } finally { $response.Dispose() }
    }
    foreach ($case in @(@('HEAD', '/website/', 200), @('GET', '/missing-file.txt', 404), @('POST', '/website/', 405))) {
        $method = New-Object System.Net.Http.HttpMethod $case[0]
        $request = New-Object System.Net.Http.HttpRequestMessage $method, ($origin + $case[1])
        $response = $client.SendAsync($request).GetAwaiter().GetResult()
        try {
            if ([int]$response.StatusCode -ne $case[2]) { throw "Unexpected HTTP status: $($case[0]) $($case[1])" }
        } finally { $response.Dispose(); $request.Dispose() }
    }
    Write-Output "$count resource hashes match; 8 room routes, HEAD, missing file and read-only methods passed."
} finally { $sha.Dispose(); $client.Dispose() }
