$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if (-not $env:CI) { throw 'This would replace the lookout on this PC, so it only runs on GitHub' }
Set-Location (Split-Path $PSScriptRoot -Parent)

$setup = (Get-Item 'target\package\lookout-*-installer.exe').FullName
$packed = (Get-Item 'target\package\lookout-*-portable').FullName
$app = "$env:LOCALAPPDATA\Programs\lookout"
$program = "$app\lookout.exe"
$data = "$env:LOCALAPPDATA\lookout"
$startMenu = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\lookout.lnk"
$desktop = "$([Environment]::GetFolderPath('Desktop'))\lookout.lnk"
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'

function Assert-That($name, $condition) {
    if (-not $condition) {
        foreach ($log in "$data\logs\lookout.log", "$packed\data\logs\lookout.log") {
            if (Test-Path $log) { Get-Content $log -Tail 20 | Out-Host }
        }
        throw "Wrong: $name"
    }
    Write-Output "ok: $name"
}

function Invoke-Silently($file, [string[]]$options = @()) {
    $process = Start-Process $file (@('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART') + $options) -PassThru
    if (-not $process.WaitForExit(180000)) { throw "$file is still running after three minutes" }
    $process.ExitCode
}

function Wait-Until([scriptblock]$condition) {
    foreach ($try in 1..60) {
        if (& $condition) { return $true }
        Start-Sleep -Milliseconds 500
    }
    $false
}

function Get-Health {
    try { Invoke-RestMethod 'http://127.0.0.1:7878/health' -TimeoutSec 5 } catch { $null }
}

Add-Type -Namespace Native -Name Windows -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string kind, string title);
[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr first, IntPtr second);
'@
$wmClose = 0x0010
function Get-Window { [Native.Windows]::FindWindow([NullString]::Value, 'lookout') }
function Test-Window { [Native.Windows]::IsWindowVisible((Get-Window)) }
function Close-Window { [Native.Windows]::PostMessage((Get-Window), $wmClose, 0, 0) | Out-Null }

function Get-Page { & bun package\test-window.ts 9222 | ConvertFrom-Json }

Assert-That 'installs' ((Invoke-Silently $setup '/TASKS=desktop') -eq 0)
foreach ($file in Get-ChildItem $packed -Recurse -File -Exclude portable.txt) {
    $installed = $file.FullName.Replace($packed, $app)
    if ((Get-FileHash $file.FullName).Hash -ne (Get-FileHash $installed).Hash) { throw "$installed differs" }
}
Assert-That 'has every file of the portable version' $true
Assert-That 'isn''t portable' (-not (Test-Path "$app\portable.txt"))
Assert-That 'is in the Start menu and on the desktop' ((Test-Path $startMenu) -and (Test-Path $desktop))

$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9222'
Start-Process $program '--background'
Assert-That 'starts its server' (Wait-Until { Get-Health })
$health = Get-Health | ConvertTo-Json -Compress -Depth 5
Write-Output $health
Assert-That 'finds its own ffmpeg' ($health -match 'n8\.1\.3')
$page = Get-Page
Write-Output $page
Assert-That 'opens its page in the hidden window' ($page.heading -eq 'Streams' -and $page.session.isDesktop)
Assert-That 'may play sounds before anyone clicks' ($page.audio -eq 'running')
Assert-That 'stays hidden when it starts with Windows' (-not (Test-Window) -and $page.visibility -eq 'hidden')
Start-Process $program
Assert-That 'shows its window when it''s started again' (Wait-Until { (Test-Window) -and (Get-Page).visibility -eq 'visible' })
Close-Window
Assert-That 'hides its window when it''s closed' (Wait-Until { -not (Test-Window) -and (Get-Page).visibility -eq 'hidden' })
Assert-That 'goes on without its window' (Get-Health)
Start-Process $program
Assert-That 'shows its window again' (Wait-Until { (Test-Window) -and (Get-Page).visibility -eq 'visible' })
Assert-That 'keeps its data in AppData' (Test-Path "$data\lookout.sqlite")

Stop-Process -Name lookout-server -Force
Assert-That 'starts its server again after a crash' (Wait-Until { Get-Health })
Stop-Process -Name lookout -Force
Assert-That 'leaves no server behind after a crash' (Wait-Until { -not (Get-Process lookout-server -ErrorAction SilentlyContinue) })

Start-Process $program '--background'
Assert-That 'starts after a crash' (Wait-Until { Get-Health })
Assert-That 'updates while it runs' ((Invoke-Silently $setup) -eq 0)
Assert-That 'quit to update' (-not (Get-Process lookout, lookout-server -ErrorAction SilentlyContinue))

Start-Process "$packed\lookout.exe" '--background'
Assert-That 'the portable version runs' (Wait-Until { Get-Health })
Start-Process "$packed\lookout.exe" '--quit' -Wait
Assert-That 'quits' (Wait-Until { -not (Get-Process lookout, lookout-server -ErrorAction SilentlyContinue) })
Assert-That 'keeps its data beside itself' (Test-Path "$packed\data\lookout.sqlite")
Assert-That 'lets go of its folder' (Wait-Until {
    Remove-Item "$packed\data" -Recurse -Force -ErrorAction SilentlyContinue
    -not (Test-Path "$packed\data")
})

Set-ItemProperty $runKey 'lookout' "`"$program`" --background"
Assert-That 'uninstalls' ((Invoke-Silently "$app\unins000.exe") -eq 0)
Assert-That 'removed the program' (Wait-Until { -not (Test-Path $app) })
Assert-That 'removed the shortcuts' (-not (Test-Path $startMenu) -and -not (Test-Path $desktop))
Assert-That 'no longer starts with Windows' (-not (Get-ItemProperty $runKey).'lookout')
Assert-That 'keeps the cameras and alerts' (Test-Path "$data\lookout.sqlite")
Assert-That 'installs again' ((Invoke-Silently $setup) -eq 0)
Assert-That 'uninstalls with the data' ((Invoke-Silently "$app\unins000.exe" '/DELETEDATA=yes') -eq 0)
Assert-That 'removed the data' (Wait-Until { -not (Test-Path $data) })
