$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-Location (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent)
$bunVersion = (Get-Content 'package.json' -Raw | ConvertFrom-Json).packageManager -replace '^bun@'

function Invoke-Program($program) {
    $output = & $program @args
    if ($LASTEXITCODE -ne 0) { throw "$program $($args[0]) failed" }
    $output
}

function Get-CrateLicenses($metadata) {
    'Rust standard library'
    'License: MIT OR Apache-2.0, used under Apache-2.0, see Apache-2.0.txt'
    'Source: https://github.com/rust-lang/rust'
    ''
    $crates = @{}
    foreach ($package in $metadata.packages) { $crates["$($package.name) v$($package.version)"] = $package }
    $names = Invoke-Program cargo tree --locked --edges normal --target x86_64-pc-windows-msvc --prefix none --format '{p}' |
        ForEach-Object { ($_ -split ' ')[0..1] -join ' ' } | Sort-Object -Unique
    foreach ($name in $names) {
        $package = $crates[$name]
        if (-not $package) { throw "cargo metadata doesn't know $name" }
        if (-not $package.source) { continue }
        '=' * 80
        $name
        "License: $($package.license)"
        if ($package.repository) { "Source: $($package.repository)" }
        $texts = Get-ChildItem (Split-Path $package.manifest_path -Parent) -Recurse -Depth 2 -File |
            Where-Object { $_.Name -match '^(LICEN[SC]E|COPYING|NOTICE|UNLICENSE)' -and $_.Extension -notin '.rs', '.html' }
        if (-not $texts) {
            if ($package.license -match 'Apache-2\.0') { 'Used under Apache-2.0, see Apache-2.0.txt' }
            elseif ($package.license -eq 'MPL-2.0') { 'See MPL-2.0.txt' }
            elseif ($package.repository -eq 'https://github.com/wravery/webview2-rs') { 'See webview2-rs.txt' }
            else { throw "$name comes without its license text" }
        }
        foreach ($text in $texts) {
            ''
            [IO.File]::ReadAllText($text.FullName).Trim()
        }
        ''
    }
}

& 'desktop\package\fetch-ffmpeg.ps1'
Set-Location 'desktop'
$metadata = Invoke-Program cargo metadata --locked --format-version 1 --filter-platform x86_64-pc-windows-msvc | ConvertFrom-Json
$version = ($metadata.packages | Where-Object { $_.name -eq 'lookout' -and -not $_.source }).version
$crateLicenses = Get-CrateLicenses $metadata
Invoke-Program cargo build --locked --release
Set-Location '..'

$output = 'desktop\target\package'
$name = "lookout-$version-portable"
$folder = "$output\$name"
if (Test-Path $output) { Remove-Item $output -Recurse -Force }
New-Item -ItemType Directory "$folder\ffmpeg", "$folder\licenses" | Out-Null

Invoke-Program bun build --compile --minify --target=bun-windows-x64-baseline `
    --no-compile-autoload-dotenv --no-compile-autoload-bunfig --define 'process.env.NODE_ENV="production"' `
    --windows-icon=desktop/icons/icon.ico --windows-title=lookout --windows-description=lookout `
    --windows-publisher=hazylua "--windows-version=$version.0" `
    server/app/main.ts --outfile "$folder\lookout-server.exe"
Copy-Item 'desktop\target\release\lookout.exe' $folder
Copy-Item 'desktop\target\ffmpeg\bin\*' "$folder\ffmpeg" -Exclude 'ffplay.exe'
Copy-Item 'desktop\package\README.txt' $folder
Copy-Item 'LICENSE' "$folder\LICENSE.txt"

$licenses = "$folder\licenses"
Copy-Item 'desktop\package\licenses\*' $licenses
Copy-Item 'desktop\target\ffmpeg\LICENSE.txt' "$licenses\ffmpeg-GPL-3.0.txt"
Copy-Item 'vendor\self-web\LICENSE' "$licenses\SELF-code.txt"
Copy-Item 'vendor\self-web\LICENSE-CONTENT' "$licenses\SELF-content.txt"
Copy-Item 'vendor\self-web\wordmark-LICENSE.txt' $licenses
Copy-Item 'vendor\self-web\fonts\*-LICENSE.txt' $licenses
foreach ($package in 'react', 'react-dom', 'scheduler') {
    Copy-Item "node_modules\$package\LICENSE" "$licenses\$package.txt"
}
Invoke-WebRequest "https://raw.githubusercontent.com/oven-sh/bun/bun-v$bunVersion/LICENSE.md" -OutFile "$licenses\Bun.md"
[IO.File]::WriteAllLines("$PWD\$licenses\Rust-crates.txt", [string[]]$crateLicenses)

$compiler = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
if (-not (Test-Path $compiler)) { throw 'The installer needs Inno Setup 6, from https://jrsoftware.org/isinfo.php' }
Invoke-Program $compiler /Qp "/DVersion=$version" "/DSource=$PWD\$folder" 'desktop\package\lookout.iss'
Copy-Item 'desktop\package\portable.txt' $folder
Compress-Archive $folder "$output\$name.zip"
Get-ChildItem $output -File | ForEach-Object { "Packed $($_.Name), $([math]::Round($_.Length / 1MB, 1)) MB" }
