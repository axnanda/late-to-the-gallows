# Installs the finished package on this Windows machine and starts it: Microsoft's own Direct3D 12 on a software chip, with its error checker. No console, but the same program and the same strict rules.
#   powershell -File tools/try.ps1 -Out <folder with LiveFreeNative.msix> -Log <folder for the logs> [-Seconds 200]
param([Parameter(Mandatory)][string]$Out, [Parameter(Mandatory)][string]$Log, [int]$Seconds = 110)
$ErrorActionPreference = 'Continue'; New-Item -ItemType Directory -Force $Log | Out-Null; $sum = $env:GITHUB_STEP_SUMMARY
if (-not (Test-Path "$env:windir\System32\d3d12SDKLayers.dll")) { $t = Get-Date; Add-WindowsCapability -Online -Name 'Tools.Graphics.DirectX~~~~0.0.1.0' -ErrorAction SilentlyContinue | Out-Null; Write-Host "graphics tools: $([int]((Get-Date) - $t).TotalSeconds) s, there: $(Test-Path "$env:windir\System32\d3d12SDKLayers.dll")" }
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'; New-Item -Force $k | Out-Null; foreach ($n in 'AllowAllTrustedApps', 'AllowDevelopmentWithoutDevLicense') { New-ItemProperty -Force -Path $k -Name $n -Value 1 -PropertyType DWord | Out-Null }
Import-Certificate "$Out\LiveFreeNative.cer" -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
$dep = @(Get-ChildItem "$Out\dependencies" -Filter *.appx | ForEach-Object { $_.FullName }); Add-AppxPackage -Path "$Out\LiveFreeNative.msix" -DependencyPath $dep
$p = Get-AppxPackage LiveFree.Native; if (-not $p) { Write-Host '::warning::the package could not be installed here'; exit 0 }
$state = "$env:LOCALAPPDATA\Packages\$($p.PackageFamilyName)\LocalState"; New-Item -ItemType Directory -Force $state | Out-Null
function Run($name, $options) {
  Remove-Item "$state\status.txt", "$state\log.txt", "$state\indirect.txt" -ErrorAction SilentlyContinue; [IO.File]::WriteAllText("$state\options.txt", $options); Start-Process "shell:AppsFolder\$($p.PackageFamilyName)!App"
  $t = Get-Date; $pictures = 0; $gone = $false
  while (((Get-Date) - $t).TotalSeconds -lt $Seconds) { Start-Sleep 3; $s = Get-Content "$state\status.txt" -Raw -ErrorAction SilentlyContinue; if ($s -match 'pictures: (\d+)') { $pictures = [int]$Matches[1] }; if (-not (Get-Process LiveFree -ErrorAction SilentlyContinue)) { $gone = $true; break }; if ($s -match 'stage: playing' -and $pictures -gt 400) { break } }
  try { Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $r = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $b = New-Object Drawing.Bitmap $r.Width, $r.Height; ([Drawing.Graphics]::FromImage($b)).CopyFromScreen(0, 0, 0, 0, $b.Size); $b.Save("$Log\$name.png") } catch { Write-Host "no picture of the screen: $_" }
  Get-Process LiveFree -ErrorAction SilentlyContinue | Stop-Process -Force; Copy-Item "$state\log.txt" "$Log\$name.txt" -ErrorAction SilentlyContinue; Copy-Item "$state\status.txt" "$Log\$name-status.txt" -ErrorAction SilentlyContinue
  $line = "TRY ${name}: $(if ($gone) { 'STOPPED BY ITSELF' } else { 'was still running' }) after $([int]((Get-Date) - $t).TotalSeconds) s, $pictures pictures"; Write-Host $line; if ($sum) { $line >> $sum }
  Write-Host "---- status"; Get-Content "$state\status.txt" -ErrorAction SilentlyContinue | Write-Host; Write-Host "---- log"; Get-Content "$state\log.txt" -ErrorAction SilentlyContinue | Where-Object { $_ -notmatch ' pipeline | pack |not in the packs|sound: the way' } | Select-Object -Last 150 | Write-Host
}
# A software chip needs up to a second for a picture; so these are short looks, not games.
Run 'title' "soft=1`r`nlayer=1`r`ncrumbs=1`r`n"
Run 'play' "soft=1`r`nlayer=1`r`ncrumbs=1`r`nstart=play`r`n"
Run 'bot' "soft=1`r`ncrumbs=1`r`nbot=loud`r`nseed=1`r`n"
exit 0
