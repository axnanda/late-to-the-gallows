# Installs the finished package on this Windows machine and starts it: Microsoft's own Direct3D 12 on a software chip, with its error checker. No console, but the same program and the same strict rules.
#   powershell -File tools/try.ps1 -Out <folder with LiveFreeNative.msix> -Log <folder for the logs> [-Seconds 200]
param([Parameter(Mandatory)][string]$Out, [Parameter(Mandatory)][string]$Log, [int]$Seconds = 110, [string]$Only = '')
$ErrorActionPreference = 'Continue'; New-Item -ItemType Directory -Force $Log | Out-Null; $sum = $env:GITHUB_STEP_SUMMARY
if (-not (Test-Path "$env:windir\System32\d3d12SDKLayers.dll")) { $t = Get-Date; Add-WindowsCapability -Online -Name 'Tools.Graphics.DirectX~~~~0.0.1.0' -ErrorAction SilentlyContinue | Out-Null; Write-Host "graphics tools: $([int]((Get-Date) - $t).TotalSeconds) s, there: $(Test-Path "$env:windir\System32\d3d12SDKLayers.dll")" }
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'; New-Item -Force $k | Out-Null; foreach ($n in 'AllowAllTrustedApps', 'AllowDevelopmentWithoutDevLicense') { New-ItemProperty -Force -Path $k -Name $n -Value 1 -PropertyType DWord | Out-Null }
Import-Certificate "$Out\LiveFreeNative.cer" -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
$dep = @(Get-ChildItem "$Out\dependencies" -Filter *.appx | ForEach-Object { $_.FullName }); Add-AppxPackage -Path "$Out\LiveFreeNative.msix" -DependencyPath $dep
$p = Get-AppxPackage LiveFree.Native; if (-not $p) { Write-Host '::warning::the package could not be installed here'; exit 0 }
$dumps = 'C:\dumps'; New-Item -ItemType Directory -Force $dumps | Out-Null; $k = 'HKLM:\SOFTWARE\Microsoft\Windows\Windows Error Reporting\LocalDumps\LiveFree.exe'; New-Item -Force $k | Out-Null; New-ItemProperty -Force -Path $k -Name DumpFolder -Value $dumps -PropertyType ExpandString | Out-Null; New-ItemProperty -Force -Path $k -Name DumpType -Value 1 -PropertyType DWord | Out-Null; icacls $dumps /grant '*S-1-15-2-1:(OI)(CI)F' | Out-Null
$cdb = @(Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\Debuggers\x64\cdb.exe" -ErrorAction SilentlyContinue)[0]; $pdb = @(Get-ChildItem "$PSScriptRoot\..\build-uwp" -Recurse -Filter LiveFree.pdb -ErrorAction SilentlyContinue)[0]; Write-Host "debugger: $($cdb.FullName); symbols: $($pdb.FullName)"
$state = "$env:LOCALAPPDATA\Packages\$($p.PackageFamilyName)\LocalState"; New-Item -ItemType Directory -Force $state | Out-Null
function Where-Is($at) {
  $exe = @(Get-ChildItem "$PSScriptRoot\..\build-uwp" -Recurse -Filter LiveFree.exe -ErrorAction SilentlyContinue)[0]; $at = @($at | Where-Object { $_ -match '^[0-9a-f]{1,8}$' }); if (-not ($cdb -and $exe -and $pdb -and $at.Count)) { Write-Host "WHERE: no debugger, program or address"; return }
  $ask = '.reload /f; .lines -e; ' + (($at | ForEach-Object { "ln LiveFree+0x$_" }) -join '; ') + "; .echo CODE; ub LiveFree+0x$($at[0]) L18; u LiveFree+0x$($at[0]) L4; q"; & $cdb.FullName -z $exe.FullName -y $pdb.DirectoryName -srcpath $PSScriptRoot -c $ask 2>&1 | Select-Object -Last 150 | ForEach-Object { "WHERE $_" } | Write-Host
}
if ($env:WHERE) { Where-Is ($env:WHERE.Trim() -split '\s+') }
function Run($name, $options) {
  for ($i = 0; $i -lt 40 -and (Get-Process LiveFree -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }; Start-Sleep 2   # the one before must be gone: else Windows only wakes it, and this run tells nothing
  Remove-Item "$state\status.txt", "$state\log.txt", "$state\indirect.txt" -ErrorAction SilentlyContinue; [IO.File]::WriteAllText("$state\options.txt", $options); Start-Process "shell:AppsFolder\$($p.PackageFamilyName)!App"
  $t = Get-Date; $pictures = 0; $gone = $false
  while (((Get-Date) - $t).TotalSeconds -lt $Seconds) { Start-Sleep 3; $s = Get-Content "$state\status.txt" -Raw -ErrorAction SilentlyContinue; if ($s -match 'pictures: (\d+)') { $pictures = [int]$Matches[1] }; if (-not (Get-Process LiveFree -ErrorAction SilentlyContinue)) { $gone = $true; break }; if ($s -match 'stage: playing' -and $pictures -gt 400) { break } }
  try { Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $r = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $b = New-Object Drawing.Bitmap $r.Width, $r.Height; ([Drawing.Graphics]::FromImage($b)).CopyFromScreen(0, 0, 0, 0, $b.Size); $b.Save("$Log\$name.png") } catch { Write-Host "no picture of the screen: $_" }
  Get-Process LiveFree -ErrorAction SilentlyContinue | Stop-Process -Force; Copy-Item "$state\log.txt" "$Log\$name.txt" -ErrorAction SilentlyContinue; Copy-Item "$state\status.txt" "$Log\$name-status.txt" -ErrorAction SilentlyContinue
  if ($gone) { # who ended it, and where
    Start-Sleep 4; Write-Host '---- what Windows wrote down'; Get-WinEvent -FilterHashtable @{ LogName = 'Application'; StartTime = $t } -ErrorAction SilentlyContinue | Where-Object { $_.Message -match 'LiveFree' } | Select-Object -First 4 | ForEach-Object { Write-Host (($_.ProviderName + ' ' + $_.Id + ': ' + $_.Message) -replace '\s+', ' ') }
    $d = @(Get-ChildItem $dumps -Filter *.dmp | Sort-Object LastWriteTime -Descending)[0]; if ($d -and $cdb) { Write-Host "---- $($d.Name), $([int]($d.Length / 1MB)) MB"; & $cdb.FullName -z $d.FullName -y "$($pdb.DirectoryName);srv*C:\sym*https://msdl.microsoft.com/download/symbols" -c '.lines -e; .exr -1; .ecxr; k 40; !uniqstack -v 14; q' 2>&1 | Select-Object -First 420 | ForEach-Object { "DBG $_" } | Write-Host; Remove-Item $d.FullName } else { Write-Host 'no dump' }
  }
  # The game's own report has addresses only (LiveFree+...): say which function and line they are.
  $told = Get-Content "$state\log.txt" -Raw -ErrorAction SilentlyContinue
  if ($told -match 'CRASH: \w+ at LiveFree\+([0-9a-f]+)') { $at = @($Matches[1]); if ($told -match 'calls \(LiveFree\+[^)]*\):([0-9a-f ]+)') { $at += @($Matches[1].Trim() -split ' ' | Where-Object { $_.Length -le 7 }) }; Where-Is $at }
  if (-not (Test-Path "$state\log.txt") -or -not ((Get-Content "$state\log.txt" -Raw -ErrorAction SilentlyContinue) -match 'Live Free Native')) { $gone = $null }
  $line = "TRY ${name}: $(if ($null -eq $gone) { 'DID NOT START, this says nothing:' } elseif ($gone) { 'STOPPED BY ITSELF' } else { 'was still running' }) after $([int]((Get-Date) - $t).TotalSeconds) s, $pictures pictures"; Write-Host $line; if ($sum) { $line >> $sum }
  Write-Host "---- status"; Get-Content "$state\status.txt" -ErrorAction SilentlyContinue | Write-Host; Write-Host "---- log"; Get-Content "$state\log.txt" -ErrorAction SilentlyContinue | Where-Object { $_ -notmatch ' pipeline | pack |not in the packs|sound: the way' } | Select-Object -Last 150 | Write-Host
}
# -Only 'soft=1;start=play;fine=1': one look with these options instead of all the others (ci/try.yml).
if ($Only) { Run 'only' (($Only -replace ';', "`r`n") + "`r`n"); exit 0 }
# A software chip needs up to ten seconds for a picture; so these are short looks, not games. 'fire' shoots, throws and changes guns at once; 'loud' plays a whole evening without a picture.
Run 'fire' "soft=1`r`nlayer=1`r`ncrumbs=1`r`nstart=play`r`nfire=1`r`nnowood=1`r`n"
$Seconds = 150; Run 'loud' "soft=1`r`nnogpu=1`r`nbot=loud`r`nseed=1`r`n"; Get-Content "$state\bot.txt" -ErrorAction SilentlyContinue | Select-Object -Last 60 | Write-Host
# A player that presses anything (src/game/monkey.h): many evenings without pictures, then a few scenes with them. The number of this run is the seed, so every run tries something else; the log names it.
$seed = if ($env:GITHUB_RUN_NUMBER) { $env:GITHUB_RUN_NUMBER } else { '1' }; Write-Host "monkey: seed $seed"
$Seconds = 80; Run 'monkey' "soft=1`r`nnogpu=1`r`nmonkey=$seed`r`n"
$Seconds = 100; Run 'monkeypictures' "soft=1`r`nlayer=1`r`ncrumbs=1`r`ncpucull=1`r`nstart=play`r`nnowood=1`r`nmonkey=$seed`r`n"
$Seconds = 50; Run 'monkey12' "soft=1`r`nlayer=1`r`ncrumbs=1`r`ncpucull=1`r`nstart=play`r`nnowood=1`r`nmonkey=12`r`n"   # fell in its second picture in version 1.12.1.0
# The checker looks into the shaders too: slow, so it is the last and gets few pictures.
$Seconds = 110; Run 'fireshaders' "soft=1`r`nlayer=2`r`ncrumbs=1`r`ncpucull=1`r`nstart=play`r`nfire=1`r`nnowood=1`r`n"
exit 0
