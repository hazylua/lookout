$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-Location (Split-Path $PSScriptRoot -Parent)

# BtbN keeps only the last 14 daily builds, and each month's last build for two years, so pin a month-end build:
# https://github.com/BtbN/FFmpeg-Builds#release-retention-policy
$release = 'autobuild-2026-11-30-12-45'
$name = 'ffmpeg-n8.1.3-1018-g945159fc5b-win64-gpl-shared-8.1'
$sha256 = 'c857d67074b27ebbe31f22aaffea840dbf471d199c141b7fa89f1f18c28c4022'

$target = 'target\ffmpeg'
$stamp = "$target\PINNED_BUILD"
if ((Test-Path $stamp) -and ((Get-Content $stamp -Raw).Trim() -eq $sha256)) { return }

New-Item -ItemType Directory -Force 'target' | Out-Null
$zip = "target\$name.zip"
Invoke-WebRequest "https://github.com/BtbN/FFmpeg-Builds/releases/download/$release/$name.zip" -OutFile $zip
$actual = (Get-FileHash $zip -Algorithm SHA256).Hash
if ($actual -ne $sha256) {
    Remove-Item $zip
    throw "SHA-256 mismatch for $name.zip: expected $sha256, got $actual. The download was deleted."
}
foreach ($old in $target, "target\$name") { if (Test-Path $old) { Remove-Item $old -Recurse -Force } }
Expand-Archive $zip -DestinationPath 'target'
Rename-Item "target\$name" 'ffmpeg'
Remove-Item $zip
Set-Content $stamp $sha256
