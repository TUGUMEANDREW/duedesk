# Removes DueDesk from this Windows account. Your data is only removed if you say so.

$ErrorActionPreference = 'Stop'

$installDir = Join-Path $env:LOCALAPPDATA 'DueDesk'
$appDir     = Join-Path $installDir 'app'
$dataDir    = Join-Path $installDir 'data'

foreach ($folder in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
    $link = Join-Path $folder 'DueDesk.lnk'
    if (Test-Path -LiteralPath $link) { Remove-Item -Force -LiteralPath $link }
}
if (Test-Path -LiteralPath $appDir) { Remove-Item -Recurse -Force -LiteralPath $appDir }
$icon = Join-Path $installDir 'duedesk.ico'
if (Test-Path -LiteralPath $icon) { Remove-Item -Force -LiteralPath $icon }

Write-Host ''
Write-Host '  The DueDesk app and its shortcuts are removed.'
if (Test-Path -LiteralPath $dataDir) {
    Write-Host ''
    Write-Host '  Your tasks and settings are still on this computer, in:'
    Write-Host ('  ' + $dataDir)
    $answer = if ($env:DUEDESK_KEEP_DATA) { '' } else { Read-Host '  Type DELETE to remove them too, or press Enter to keep them' }
    if ($answer -ceq 'DELETE') {
        try {
            Remove-Item -Recurse -Force -LiteralPath $dataDir
        } catch {
            Write-Host '  Some of it is still in use. Close the DueDesk window, then run this again.'
            exit 1
        }
        if (-not (Get-ChildItem -Force -LiteralPath $installDir)) { Remove-Item -Force -LiteralPath $installDir }
        Write-Host '  Your DueDesk data is removed.'
    } else {
        Write-Host '  Your data is kept. Installing DueDesk again will pick it up.'
    }
}
exit 0
