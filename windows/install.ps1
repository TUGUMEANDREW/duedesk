# DueDesk installer for Windows.
# It copies the app into your own profile and adds shortcuts: DueDesk, and one that removes it again. It needs no administrator rights,
# changes no system settings and installs nothing else. Run it again to update: your data is kept.
# Earlier versions were called Cairn (2.1, 2.2) and Docket (2.0). Their data is brought across once.

$ErrorActionPreference = 'Stop'

$filesRoot  = Split-Path -Parent $PSScriptRoot          # the "files" folder of the zip
$source     = Join-Path $filesRoot 'app'
$installDir = Join-Path $env:LOCALAPPDATA 'DueDesk'
$appDir     = Join-Path $installDir 'app'
$dataDir    = Join-Path $installDir 'data'
$iconFile   = Join-Path $installDir 'duedesk.ico'

if (-not (Test-Path -LiteralPath (Join-Path $source 'index.html'))) {
    Write-Host '  The "files" folder is not next to this installer.'
    Write-Host '  Right-click the zip, choose "Extract All...", open the extracted DueDesk folder, then run the installer again.'
    exit 1
}

# 1. Bring data across from an earlier name, once. The old data folder is left in place as a spare copy;
#    the old app files and shortcuts are removed so only one app shows in the Start menu.
$broughtFrom = $null
foreach ($old in @('Cairn', 'Docket')) {
    $oldDir  = Join-Path $env:LOCALAPPDATA $old
    $oldData = Join-Path $oldDir 'data'
    # Another program can have one of these names too. Ours has the page in 'app', or a folder that Edge or Chrome made in 'data'.
    $hasTasks = (Test-Path -LiteralPath (Join-Path $oldData 'Local State')) -or (Test-Path -LiteralPath (Join-Path $oldData 'Default'))
    if (-not ($hasTasks -or (Test-Path -LiteralPath (Join-Path (Join-Path $oldDir 'app') 'index.html')))) { continue }
    if ((-not $broughtFrom) -and $hasTasks -and (-not (Test-Path -LiteralPath $dataDir))) {
        New-Item -ItemType Directory -Force -Path $installDir | Out-Null
        try {
            Copy-Item -Recurse -Force -LiteralPath $oldData -Destination $dataDir
            $broughtFrom = $old
        } catch {
            if (Test-Path -LiteralPath $dataDir) { Remove-Item -Recurse -Force -LiteralPath $dataDir }
            Write-Host ('  Your ' + $old + ' data could not be copied. Close the ' + $old + ' window, then run this installer again.')
            exit 1
        }
    }
    if (Test-Path -LiteralPath $oldDir) {
        foreach ($folder in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs')) | Where-Object { $_ }) {
            $oldLink = Join-Path $folder ($old + '.lnk')
            if (Test-Path -LiteralPath $oldLink) { Remove-Item -Force -LiteralPath $oldLink }
        }
        $oldApp = Join-Path $oldDir 'app'
        if (Test-Path -LiteralPath $oldApp) { Remove-Item -Recurse -Force -LiteralPath $oldApp }
        Get-ChildItem -LiteralPath $oldDir -Filter '*.ico' -ErrorAction SilentlyContinue | Remove-Item -Force
    }
}

# 2. Copy the app, and the uninstaller beside it. The data folder is never touched, so an update keeps every task.
New-Item -ItemType Directory -Force -Path $installDir | Out-Null
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
if (Test-Path -LiteralPath $appDir) { Remove-Item -Recurse -Force -LiteralPath $appDir }
Copy-Item -Recurse -Force -LiteralPath $source -Destination $appDir
Copy-Item -Force -LiteralPath (Join-Path $PSScriptRoot 'duedesk.ico') -Destination $iconFile
Copy-Item -Force -LiteralPath (Join-Path $PSScriptRoot 'uninstall.ps1') -Destination (Join-Path $installDir 'uninstall.ps1')

# 3. Find a browser that can show DueDesk in its own window. Edge is part of Windows 10 and 11.
$bases = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) | Where-Object { $_ }
$programs = @('Microsoft\Edge\Application\msedge.exe', 'Google\Chrome\Application\chrome.exe')
$browser = $null
foreach ($program in $programs) {
    foreach ($base in $bases) {
        $candidate = Join-Path $base $program
        if ((-not $browser) -and (Test-Path -LiteralPath $candidate)) { $browser = $candidate }
    }
}

# The part of Windows that makes shortcuts knows only the letters of this computer's own language. For a user name in other
# letters it gets the short name of the folder (C:\Users\JRGEN~1), which is the same folder.
function Get-PlainPath([string]$path) {
    $ansi = [System.Text.Encoding]::Default
    if ($ansi.GetString($ansi.GetBytes($path)) -ceq $path) { return $path }
    try { return (New-Object -ComObject Scripting.FileSystemObject).GetFolder($path).ShortPath } catch { return $path }
}

$indexFile = Join-Path $appDir 'index.html'
$indexUrl  = ([System.Uri]$indexFile).AbsoluteUri
$plainDir  = Get-PlainPath $installDir
if ($browser) { $browser = Join-Path (Get-PlainPath (Split-Path -Parent $browser)) (Split-Path -Leaf $browser) }
$browserArgs = '--app="' + $indexUrl + '" --user-data-dir="' + (Join-Path $plainDir 'data') + '" --no-first-run --no-default-browser-check'

# 4. Add the shortcuts: one on the desktop, one in the Start menu, and the uninstaller in the Start menu. A computer can lack
#    one of these folders, or refuse a shortcut there: the others are still made.
$shell     = New-Object -ComObject WScript.Shell
$desktop   = [Environment]::GetFolderPath('Desktop')
$startMenu = [Environment]::GetFolderPath('Programs')
$made      = @()
$wasInUsualBrowser = $false
foreach ($folder in @($desktop, $startMenu) | Where-Object { $_ }) {
    try {
        $shortcut = $shell.CreateShortcut((Join-Path (Get-PlainPath $folder) 'DueDesk.lnk'))
        if ($browser -and ($shortcut.TargetPath -like '*index.html')) { $wasInUsualBrowser = $true }
        if ($browser) {
            $shortcut.TargetPath = $browser
            $shortcut.Arguments  = $browserArgs
        } else {
            $shortcut.TargetPath = Join-Path $plainDir 'app\index.html'
            $shortcut.Arguments  = ''
        }
        $shortcut.WorkingDirectory = $plainDir
        $shortcut.IconLocation     = (Join-Path $plainDir 'duedesk.ico') + ',0'
        $shortcut.Description      = 'DueDesk: mail and tasks, everything due on one desk'
        $shortcut.Save()
        $made += $folder
    } catch {
        Write-Host ('  The shortcut in ' + $folder + ' could not be made.')
    }
}
if ($startMenu) {
    try {
        $shortcut = $shell.CreateShortcut((Join-Path (Get-PlainPath $startMenu) 'Uninstall DueDesk.lnk'))
        $shortcut.TargetPath       = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
        $shortcut.Arguments        = '-NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $plainDir 'uninstall.ps1') + '" -Wait'
        $shortcut.WorkingDirectory = $env:SystemRoot
        $shortcut.Description      = 'Removes DueDesk. Asks before it deletes your tasks'
        $shortcut.Save()
    } catch {
        Write-Host '  The entry "Uninstall DueDesk" in the Start menu could not be made. The uninstaller is also in the folder you extracted.'
    }
}

Write-Host ''
Write-Host '  DueDesk is installed.'
Write-Host ('  App files : ' + $appDir)
if ($browser) {
    Write-Host ('  Your data : ' + $dataDir)
} else {
    Write-Host '  Your data : in your usual browser. Edge or Chrome was not found, so DueDesk opens there and that browser keeps your tasks.'
    Write-Host '  Clearing the data of that browser also clears DueDesk. Save a backup now and then: Settings, Data and backup.'
}
if ($wasInUsualBrowser) {
    Write-Host ''
    Write-Host '  PLEASE READ: until now DueDesk opened in your usual browser, and your tasks are kept there. They are not lost.'
    Write-Host '  From now on DueDesk has its own window, and that window does not see them yet. To bring them across:'
    Write-Host ('  1. Open this file in your usual browser: ' + $indexFile)
    Write-Host '  2. There, open Settings, Data and backup, and press "Save a backup".'
    Write-Host '  3. Open DueDesk from its icon, go to the same place, press "Choose a file" and pick that backup.'
}
if (-not $made.Count) { Write-Host ('  No shortcut could be made. To open DueDesk, double-click ' + $indexFile) }
if ($broughtFrom) {
    Write-Host ('  Your tasks and settings from ' + $broughtFrom + ' were brought across. ' + $broughtFrom + ' was an earlier name of this app.')
    Write-Host ('  A spare copy of the old data is still in ' + (Join-Path (Join-Path $env:LOCALAPPDATA $broughtFrom) 'data') + '. You can delete that folder when you are happy.')
}
if ($env:DUEDESK_NO_LAUNCH) { exit 0 }                 # used by the automatic test
if ($made.Count) { Write-Host '  Open it any time from the DueDesk icon on your desktop or in the Start menu.' }
if ($browser) {
    Start-Process -FilePath $browser -ArgumentList $browserArgs
} else {
    Start-Process -FilePath $indexFile
}
exit 0
