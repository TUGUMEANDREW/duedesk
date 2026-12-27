# Removes DueDesk from this Windows account. Your data is only removed if you say so.

$ErrorActionPreference = 'Stop'

$installDir = Join-Path $env:LOCALAPPDATA 'DueDesk'
$appDir     = Join-Path $installDir 'app'
$dataDir    = Join-Path $installDir 'data'

foreach ($folder in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
    $link = Join-Path $folder 'DueDesk.lnk'
    if (Test-Path $link) { Remove-Item -Force -Path $link }
}
if (Test-Path $appDir) { Remove-Item -Recurse -Force -Path $appDir }
$icon = Join-Path $installDir 'duedesk.ico'
if (Test-Path $icon) { Remove-Item -Force -Path $icon }

Write-Host ''
Write-Host '  The DueDesk app and its shortcuts are removed.'
if (Test-Path $dataDir) {
    Write-Host ''
    Write-Host '  Your tasks and settings are still on this computer, in:'
    Write-Host ('  ' + $dataDir)
    $answer = if ($env:DUEDESK_KEEP_DATA) { '' } else { Read-Host '  Type DELETE to remove them too, or press Enter to keep them' }
    if ($answer -ceq 'DELETE') {
        Remove-Item -Recurse -Force -Path $dataDir
        if (-not (Get-ChildItem -Force -Path $installDir)) { Remove-Item -Force -Path $installDir }
        Write-Host '  Your DueDesk data is removed.'
    } else {
        Write-Host '  Your data is kept. Installing DueDesk again will pick it up.'
    }
}
exit 0
