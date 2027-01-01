#!/bin/bash
# The Windows installer and uninstaller, run on Linux with stand-ins for shortcuts, the two folders and the question: PWSH=<path of pwsh> tests/t43-windows.sh
# PowerShell for Linux is at github.com/PowerShell/PowerShell/releases (unpack it anywhere). It cannot show what only Windows can: real shortcuts and a real browser.
P=${PWSH:-pwsh}; command -v "$P" >/dev/null || { echo "There is no PowerShell here. Set PWSH to the path of pwsh."; exit 1; }
S="$(cd "$(dirname "$0")/../windows" && pwd)"; R="$(mktemp -d /tmp/ddwin-XXXX)"; trap 'rm -rf "$R"' EXIT; export DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1; ok=0; bad=0
mkdir -p "$R/files/app" "$R/files/windows"; echo new > "$R/files/app/index.html"; cp "$S/duedesk.ico" "$R/files/windows/"
for f in install uninstall; do sed "s/\[Environment\]::GetFolderPath('Desktop')/\$env:T_DESK/g; s/\[Environment\]::GetFolderPath('Programs')/\$env:T_PROG/g; s/\[System.Text.Encoding\]::Default/[System.Text.Encoding]::GetEncoding(28591)/" "$S/$f.ps1" > "$R/files/windows/$f.ps1"; done
# a shortcut is a small JSON file, and its maker knows Western letters only, as on a Western Windows
cat > "$R/stand.ps1" <<'PS'
param($script)
function New-Object { param($ComObject) $o = [pscustomobject]@{}
  if ($ComObject -eq 'WScript.Shell') { $o | Add-Member ScriptMethod CreateShortcut { param($p) if ($p -match '[^\x00-\xff]') { throw 'letters' }; $s = [pscustomobject]@{ TargetPath = ''; Arguments = ''; WorkingDirectory = ''; IconLocation = ''; Description = ''; P = $p }; if (Test-Path -LiteralPath $p) { $s.TargetPath = (Get-Content -Raw -LiteralPath $p | ConvertFrom-Json).TargetPath }; $s | Add-Member ScriptMethod Save { $this | Select-Object TargetPath, Arguments | ConvertTo-Json | Set-Content -LiteralPath $this.P }; $s } }
  else { $o | Add-Member ScriptMethod GetFolder { param($p) [pscustomobject]@{ ShortPath = ($p -creplace 'Имя', 'IMJA~1') } } }; $o }
function Start-Process { param($FilePath, $ArgumentList) Write-Host "starts $FilePath" }
function Read-Host { param($q) Write-Host "$q"; $env:T_ANSWER }
& $script @args; exit $LASTEXITCODE
PS
pc() { H="$R/$1"; mkdir -p "$H/desk" "$H/prog" "$H/local" "$H/win"; export T_DESK="$H/desk" T_PROG="$H/prog" LOCALAPPDATA="$H/local" SystemRoot="$H/win" ProgramFiles="$H/pf" T_ANSWER=; }
edge() { mkdir -p "$H/pf/Microsoft/Edge/Application"; echo x > "$H/pf/Microsoft/Edge/Application/msedge.exe"; }
go() { O="$("$P" -NoProfile -File "$R/stand.ps1" "$R/files/windows/$1.ps1" "${@:2}" 2>&1)"; C=$?; }
is() { if eval "$2"; then ok=$((ok + 1)); else bad=$((bad + 1)); echo "FAIL $1"; echo "$O" | head -20; (cd "$H" && find . | sort | head -30); fi; }
says() { grep -qF -- "$1" <<< "$O"; }

pc a; edge; mkdir -p "$H/local/Cairn/data" "$H/local/Other/data"; mkdir -p "$H/local/Cairn/data/Default"; echo old > "$H/local/Cairn/data/tasks"; echo mine > "$H/local/Other/data/x"
go install; is "tasks of Cairn come across" '[ $C = 0 ] && says "from Cairn were brought across" && [ -f "$H/local/DueDesk/data/tasks" ]'; is "the uninstaller is in the Start menu" '[ -f "$H/prog/Uninstall DueDesk.lnk" ] && [ -f "$H/local/DueDesk/uninstall.ps1" ]'
T_ANSWER=delete; go uninstall; is "small letters delete nothing" '[ -f "$H/local/DueDesk/data/tasks" ] && [ -f "$H/local/Cairn/data/tasks" ] && says "Your data is kept"'; is "the app and its shortcuts are gone" '[ ! -e "$H/local/DueDesk/app" ] && [ -z "$(ls "$H/desk" "$H/prog" | grep lnk)" ] && [ ! -e "$H/local/DueDesk/uninstall.ps1" ]'
go install; is "an install after that has the tasks" '[ -f "$H/local/DueDesk/data/tasks" ]'; T_ANSWER=DELETE; go uninstall -Wait
is "both places are named before the question" 'says "$H/local/DueDesk/data" && says "$H/local/Cairn/data" && says "Press Enter to close"'; is "DELETE removes the tasks and the spare copy, and nothing else" '[ ! -e "$H/local/DueDesk" ] && [ ! -e "$H/local/Cairn" ] && [ -f "$H/local/Other/data/x" ]'
go install; is "an install after DELETE starts empty" '[ -z "$(ls "$H/local/DueDesk/data")" ] && ! says "brought across"'

pc b; go install; is "without Edge and Chrome it says where the tasks are" '[ $C = 0 ] && says "in your usual browser" && ! says "Your data : /"'
go uninstall; is "and the uninstaller says that they stay there" 'says "that browser keeps your tasks" && ! says "Type DELETE"'; go install; edge; go install; is "a browser that came later: how to bring the tasks across" 'says "PLEASE READ" && says "Save a backup"'; go install; is "said once" '! says "PLEASE READ"'

pc c; edge; export T_DESK=; go install; is "no Desktop folder: the Start menu still gets DueDesk" '[ $C = 0 ] && [ -f "$H/prog/DueDesk.lnk" ]'; go uninstall; is "and it can be removed" '[ $C = 0 ] && [ ! -e "$H/prog/DueDesk.lnk" ]'
pc "d/Имя"; ln -s Имя "$R/d/IMJA~1"; edge; go install; is "a user name in other letters" '[ $C = 0 ] && grep -q "IMJA~1/local/DueDesk/data" "$H/desk/DueDesk.lnk" && ! says "could not be made"'
pc e; edge; mkdir "$H/no"; export T_DESK="$H/no/such"; go install; is "a shortcut that cannot be made stops nothing" '[ $C = 0 ] && says "could not be made" && [ -f "$H/prog/DueDesk.lnk" ]'
export T_DESK=; pc f; edge; mkdir -p "$H/local/Docket/data" "$H/local/Docket/app"; echo theirs > "$H/local/Docket/data/cases.db"; echo x > "$H/local/Docket/app/docket.exe"; echo i > "$H/local/Docket/docket.ico"; go install; is "another program called Docket: nothing of it is copied or removed" '[ $C = 0 ] && ! says "brought across" && [ -z "$(ls "$H/local/DueDesk/data")" ] && [ -f "$H/local/Docket/app/docket.exe" ] && [ -f "$H/local/Docket/docket.ico" ]'
echo mine > "$H/local/DueDesk/data/tasks"; T_ANSWER=DELETE; go uninstall; is "nor does DELETE touch it" '! says "$H/local/Docket" && [ ! -e "$H/local/DueDesk" ] && [ -f "$H/local/Docket/data/cases.db" ]'
echo "$ok passed, $bad failed"; [ $bad = 0 ]
