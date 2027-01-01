# Removes DueDesk from this Windows account. Your data is only removed if you say so.
param([switch]$Wait)                                    # set by the Start menu entry, so that the window stays open to be read

$ErrorActionPreference = 'Stop'

$installDir = Join-Path $env:LOCALAPPDATA 'DueDesk'
$appDir     = Join-Path $installDir 'app'
$places     = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs')) | Where-Object { $_ }

function Stop-Here([int]$code) {
    if ($Wait) { Read-Host '  Press Enter to close this window' | Out-Null }
    exit $code
}

# Without Edge or Chrome, DueDesk opened in the usual browser, and that browser keeps the tasks. The shortcut tells.
$inUsualBrowser = $false
foreach ($folder in $places) {
    $link = Join-Path $folder 'DueDesk.lnk'
    if (Test-Path -LiteralPath $link) {
        try { if ((New-Object -ComObject WScript.Shell).CreateShortcut($link).TargetPath -like '*index.html') { $inUsualBrowser = $true } } catch { }
        Remove-Item -Force -LiteralPath $link
    }
}
if (Test-Path -LiteralPath $appDir) { Remove-Item -Recurse -Force -LiteralPath $appDir }
$icon = Join-Path $installDir 'duedesk.ico'
if (Test-Path -LiteralPath $icon) { Remove-Item -Force -LiteralPath $icon }

Write-Host ''
Write-Host '  The DueDesk app and its shortcuts are removed.'
if ($inUsualBrowser) {
    Write-Host ''
    Write-Host '  DueDesk opened in your usual browser on this computer, so that browser keeps your tasks. They are still there, and'
    Write-Host '  this uninstaller cannot remove them. Installing DueDesk again shows them again. To delete them, clear the site data'
    Write-Host '  ("cookies and other site data") in the settings of that browser.'
}

# Where tasks are: DueDesk's own folder, and the spare copies that stayed behind under its earlier names. They are deleted
# together, because a later install would bring a spare copy back.
$kept = @()
foreach ($name in @('DueDesk', 'Cairn', 'Docket')) {
    $data = Join-Path (Join-Path $env:LOCALAPPDATA $name) 'data'
    # Another program can have one of the earlier names. Only a folder that Edge or Chrome made for this app counts.
    $ours = ($name -eq 'DueDesk') -or (Test-Path -LiteralPath (Join-Path $data 'Local State')) -or (Test-Path -LiteralPath (Join-Path $data 'Default'))
    if ($ours -and (Test-Path -LiteralPath $data)) {
        if (Get-ChildItem -Force -LiteralPath $data) { $kept += $data } else { Remove-Item -Force -LiteralPath $data }
    }
}
if ($kept.Count) {
    Write-Host ''
    Write-Host '  Your tasks and settings are still on this computer, in:'
    foreach ($data in $kept) {
        $note = if ($data -eq (Join-Path $installDir 'data')) { '' } else { '   (an older copy, from when this app had another name)' }
        Write-Host ('  ' + $data + $note)
    }
    $answer = if ($env:DUEDESK_KEEP_DATA) { '' } else { Read-Host '  Type DELETE to remove all of this too, or press Enter to keep it' }
    if ($answer -ceq 'DELETE') {
        $left = @()
        foreach ($data in $kept) {
            try { Remove-Item -Recurse -Force -LiteralPath $data } catch { $left += $data }
        }
        if ($left.Count) {
            Write-Host '  Not everything could be removed, because some of it is still in use. What is left is in:'
            foreach ($data in $left) { Write-Host ('  ' + $data) }
            Write-Host '  Close the DueDesk window, then run this again.'
            Stop-Here 1
        }
        Write-Host '  Your DueDesk data is removed from these folders.'
    } else {
        Write-Host '  Your data is kept. Installing DueDesk again will pick it up.'
    }
}

# Last, the uninstaller itself and its entry in the Start menu, and the folders if nothing is left in them
foreach ($folder in $places) {
    $link = Join-Path $folder 'Uninstall DueDesk.lnk'
    if (Test-Path -LiteralPath $link) { Remove-Item -Force -LiteralPath $link }
}
$self = Join-Path $installDir 'uninstall.ps1'
if (Test-Path -LiteralPath $self) { Remove-Item -Force -LiteralPath $self }
foreach ($name in @('DueDesk', 'Cairn', 'Docket')) {
    $dir = Join-Path $env:LOCALAPPDATA $name
    if ((Test-Path -LiteralPath $dir) -and (-not (Get-ChildItem -Force -LiteralPath $dir))) { Remove-Item -Force -LiteralPath $dir }
}
Stop-Here 0
