# Builds LiveFree.exe for the console and makes the signed package. Runs on a Windows machine with Visual Studio (C++ and "Universal Windows Platform tools"), PowerShell 7:
#   pwsh tools/package.ps1 -Data <folder with *.pack> -Ext <folder of tools/fetch.sh, with jolt> -Out <folder> [-Version 1.2.3.0]
# One script on purpose, not many steps: it tries everything it can before it gives up and tells all errors at the end, because each run costs minutes.
param([Parameter(Mandatory)][string]$Data, [Parameter(Mandatory)][string]$Ext, [Parameter(Mandatory)][string]$Out, [string]$Version = '1.0.0.0', [string]$Build = 'build-uwp')
$ErrorActionPreference = 'Stop'; $PSNativeCommandUseErrorActionPreference = $false
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path; New-Item -ItemType Directory -Force $Out | Out-Null; $Out = (Resolve-Path $Out).Path; $Data = (Resolve-Path $Data).Path; $Ext = (Resolve-Path $Ext).Path
$sum = $env:GITHUB_STEP_SUMMARY; function Say($t) { Write-Host $t; if ($sum) { $t >> $sum } }
function Fail($t) { Write-Host "::error::$t"; if ($sum) { "**Stopped:** $t" >> $sum }; exit 1 }

# ---- the tools
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"; if (-not (Test-Path $vswhere)) { Fail 'no Visual Studio here (vswhere is missing)' }
$all = & $vswhere -all -prerelease -products * -format json | ConvertFrom-Json; foreach ($v in $all) { Write-Host "Visual Studio: $($v.displayName) $($v.installationVersion) at $($v.installationPath)" }
$vs = $null; foreach ($v in ($all | Sort-Object { [version]$_.installationVersion } -Descending)) { # one that can link for the store: its libraries lie in lib\x64\store
  $store = @(Get-ChildItem "$($v.installationPath)\VC\Tools\MSVC\*\lib\x64\store\msvcprt.lib" -ErrorAction SilentlyContinue); if ($store.Count) { $vs = $v; break } else { Write-Host "  $($v.displayName) has no UWP libraries for C++" } }
if (-not $vs) { $vs = $all | Sort-Object { [version]$_.installationVersion } -Descending | Select-Object -First 1; if (-not $vs) { Fail 'no Visual Studio here' }; Write-Host '::warning::no UWP libraries for C++ found where they usually lie; trying all the same. If linking fails, take the other Windows machine in "Run workflow".' }
$major = [int]($vs.installationVersion.Split('.')[0]); $gen = $null; $cmake = $null   # the CMake inside Visual Studio first: it always knows its own version
foreach ($c in @("$($vs.installationPath)\Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin\cmake.exe") + @(Get-Command cmake -All -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })) { if (-not $gen -and (Test-Path $c)) { $m = [regex]::Match(((& $c --help) -join "`n"), "Visual Studio $major \d{4}"); if ($m.Success) { $gen = $m.Value; $cmake = $c } } }
if (-not $gen) { Fail "no CMake here knows Visual Studio $major" }
$kits = "${env:ProgramFiles(x86)}\Windows Kits\10\bin"; $sdk = Get-ChildItem $kits -Directory -Filter '10.0.*' | Where-Object { (Test-Path "$($_.FullName)\x64\makeappx.exe") -and (Test-Path "$($_.FullName)\x64\signtool.exe") } | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1; if (-not $sdk) { Fail 'no Windows SDK with makeappx and signtool' }
$makeappx = "$($sdk.FullName)\x64\makeappx.exe"; $signtool = "$($sdk.FullName)\x64\signtool.exe"; $dumpbin = (Get-ChildItem "$($vs.installationPath)\VC\Tools\MSVC\*\bin\Hostx64\x64\dumpbin.exe" | Sort-Object FullName -Descending | Select-Object -First 1).FullName
Write-Host "taken: $gen, $cmake, SDK $($sdk.Name)"
$packs = @(Get-ChildItem $Data -Filter *.pack); if (-not ($packs.Name -contains 'z-shaders.pack')) { Fail "z-shaders.pack is not in $Data : $($packs.Name -join ', ')" }

# ---- the program
$b = Join-Path $root $Build; New-Item -ItemType Directory -Force $b | Out-Null
$conf = @('-S', $root, '-B', $b, '-G', $gen, '-A', 'x64', '-DCMAKE_SYSTEM_NAME=WindowsStore', '-DCMAKE_SYSTEM_VERSION=10.0', "-DLF_EXT=$($Ext.Replace('\', '/'))"); & $cmake @conf 2>&1 | Tee-Object "$Out/cmake.log" | Select-String -Pattern 'Error|not found|Selecting|compiler identification|Configuring|Generating' | ForEach-Object { Write-Host $_ }
if ($LASTEXITCODE -ne 0) { Get-Content "$Out/cmake.log" -Tail 40 | Write-Host; Fail 'CMake could not prepare the build (see above)' }
$t = Get-Date; & $cmake --build $b --config Release --target LiveFree --parallel -- /v:minimal /nologo /nodeReuse:false "/flp:logfile=$Out\build.log;verbosity=normal" 2>&1 | Out-File "$Out/build-short.log" -Encoding utf8; $code = $LASTEXITCODE
$bad = @(Get-Content "$Out/build-short.log" | Where-Object { $_ -match ':\s*(fatal )?error\s' } | ForEach-Object { ($_ -replace '\s*\[[^\]]*\.vcxproj\]\s*$', '').Trim().Replace("$root\", '') } | Sort-Object -Unique)
if ($code -ne 0) { Write-Host "---- $($bad.Count) different errors"; $bad | Select-Object -First 120 | Write-Host; if (-not $bad.Count) { Get-Content "$Out/build-short.log" -Tail 60 | Write-Host }; if ($sum) { '```', ($bad | Select-Object -First 60), '```' >> $sum }; Fail "the build failed with $($bad.Count) errors" }
$warn = @(Get-Content "$Out/build-short.log" | Where-Object { $_ -match ':\s*warning\s+(C4700|C4701|C4703|C4715|C4717|C4789|C4806|LNK\d+)' } | Sort-Object -Unique); if ($warn.Count) { Write-Host "---- worth a look"; $warn | Select-Object -First 30 | Write-Host }
$exe = Get-ChildItem $b -Recurse -Filter LiveFree.exe | Where-Object { $_.FullName -match 'Release' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if (-not $exe) { Fail 'LiveFree.exe was not made' }
Say "Program: $([math]::Round($exe.Length / 1MB, 1)) MB, built in $([int]((Get-Date) - $t).TotalSeconds) s with $gen, SDK $($sdk.Name)"

# ---- what it takes from outside
$dlls = @(& $dumpbin /nologo /dependents $exe.FullName | Where-Object { $_ -match '^\s+\S+\.dll\s*$' } | ForEach-Object { $_.Trim().ToLower() } | Sort-Object -Unique); if (-not $dlls.Count) { Fail 'dumpbin shows no DLLs: cannot check them' }
$may = @(Get-Content "$root/tools/dlls_allowed.txt" | Where-Object { $_ -and -not $_.StartsWith('#') } | ForEach-Object { $_.Trim().ToLower() }); $foreign = @($dlls | Where-Object { $d = $_; -not ($may | Where-Object { $d -like $_ }) })
"Imports: $($dlls -join ', ')" | Tee-Object "$Out/imports.txt" | Write-Host
if ($foreign.Count) { foreach ($d in $foreign) { Write-Host "---- $d"; & $dumpbin /nologo /imports:$d $exe.FullName | Select-Object -First 40 | Write-Host }; Fail "LiveFree.exe wants DLLs that the console may not have: $($foreign -join ', '). Take away the call, or, if it is documented for UWP, add the name to tools/dlls_allowed.txt" }
$head = (& $dumpbin /nologo /headers $exe.FullName) -join "`n"; if ($head -notmatch 'App Container') { Fail 'LiveFree.exe is not made for the app container (/APPCONTAINER is missing)' }

# ---- the runtime beside it
$lib = @(Get-ChildItem "${env:ProgramFiles(x86)}\Microsoft SDKs\Windows Kits\10\ExtensionSDKs\Microsoft.VCLibs\*\Appx\Retail\x64\Microsoft.VCLibs.x64.14.00.appx", "$($vs.installationPath)\Common7\IDE\CommonExtensions\Microsoft\*\Microsoft.VCLibs.x64.14.00.appx" -ErrorAction SilentlyContinue) + @(if ($vs) { Get-ChildItem $vs.installationPath -Recurse -Filter 'Microsoft.VCLibs.x64.14.00.appx' -ErrorAction SilentlyContinue })
if (-not $lib.Count) { Fail 'Microsoft.VCLibs.x64.14.00.appx is not on this machine: without it the game does not start on the console' }
Add-Type -AssemblyName System.IO.Compression.FileSystem; function Inside($zip, $name) { $z = [IO.Compression.ZipFile]::OpenRead($zip); try { $e = $z.GetEntry($name); if (-not $e) { return '' }; $r = New-Object IO.StreamReader ($e.Open()); $x = $r.ReadToEnd(); $r.Close(); return $x } finally { $z.Dispose() } }
$libVersion = [regex]::Match((Inside $lib[0].FullName 'AppxManifest.xml'), '<Identity[^>]*Version="([\d.]+)"').Groups[1].Value; if (-not $libVersion) { Fail 'cannot read the version of VCLibs' }
New-Item -ItemType Directory -Force "$Out/dependencies" | Out-Null; Copy-Item $lib[0].FullName "$Out/dependencies/"

# ---- the package
$lay = Join-Path $b 'layout'; if (Test-Path $lay) { Remove-Item $lay -Recurse -Force }; New-Item -ItemType Directory -Force "$lay/data", "$lay/Assets" | Out-Null
Copy-Item $exe.FullName $lay; Copy-Item "$root/xbox/Assets/*" "$lay/Assets"; Copy-Item $packs.FullName "$lay/data"; if (Test-Path "$root/xbox/options.txt") { Copy-Item "$root/xbox/options.txt" "$lay/data" }
if (-not (Test-Path "$root/data/CREDITS.md")) { Fail 'data/CREDITS.md is missing: the licences of the pictures, models and sounds ask for it' }; Copy-Item "$root/data/CREDITS.md" "$lay/CREDITS.md"; Copy-Item "$root/data/CREDITS.md" "$Out/CREDITS.md"
$m = (Get-Content "$root/xbox/AppxManifest.xml" -Raw).Replace('Version="1.0.0.0"', "Version=`"$Version`"") -replace '(Name="Microsoft\.VCLibs\.140\.00" MinVersion=")[^"]*', "`${1}$libVersion"; [IO.File]::WriteAllText("$lay/AppxManifest.xml", $m, (New-Object Text.UTF8Encoding $false))
$msix = "$Out/LiveFreeNative.msix"; & $makeappx pack /o /d $lay /p $msix 2>&1 | Out-File "$Out/makeappx.log" -Encoding utf8; if ($LASTEXITCODE -ne 0) { Get-Content "$Out/makeappx.log" -Tail 40 | Write-Host; Fail 'makeappx refused the package (see above)' }
$cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=Live Free Test' -FriendlyName 'Live Free Test' -KeyUsage DigitalSignature -CertStoreLocation 'Cert:\CurrentUser\My' -NotAfter (Get-Date).AddYears(3) -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
Export-Certificate -Cert $cert -FilePath "$Out/LiveFreeNative.cer" | Out-Null; & $signtool sign /fd SHA256 /sha1 $cert.Thumbprint $msix 2>&1 | Write-Host; if ($LASTEXITCODE -ne 0) { Fail 'signtool failed' }

# ---- look at what came out, as the console will
$z = [IO.Compression.ZipFile]::OpenRead($msix); $names = @($z.Entries | ForEach-Object { [Uri]::UnescapeDataString($_.FullName) }); $z.Dispose(); $x = Inside $msix 'AppxManifest.xml'
foreach ($n in @('LiveFree.exe', 'AppxSignature.p7x', 'AppxBlockMap.xml', 'data/z-shaders.pack', 'Assets/StoreLogo.png', 'CREDITS.md') + @($packs | ForEach-Object { "data/$($_.Name)" })) { if ($names -notcontains $n) { Fail "the package does not hold $n" } }
foreach ($n in 'Name="LiveFree.Native"', "Version=`"$Version`"", 'Publisher="CN=Live Free Test"', 'Name="expandedResources"', "MinVersion=`"$libVersion`"") { if (-not $x.Contains($n)) { Fail "the manifest does not say $n" } }
$sig = Get-AuthenticodeSignature $msix; if ($sig.SignerCertificate.Subject -ne 'CN=Live Free Test') { Fail "signed by $($sig.SignerCertificate.Subject)" }
Copy-Item "$b/LiveFree.map" $Out -ErrorAction SilentlyContinue; $pdb = Get-ChildItem $b -Recurse -Filter LiveFree.pdb | Select-Object -First 1; if ($pdb) { Compress-Archive $pdb.FullName "$Out/LiveFree-pdb.zip" -Force }
@('Live Free Native, test package for an Xbox Series X in Developer Mode.', '',
  '1. Device Portal in the browser (https://<the console>:11443), Home, Add: choose LiveFreeNative.msix, Next, add the file of the folder "dependencies", Start.',
  '2. On the console, in Dev Home, start "Live Free Native". It installs beside the earlier version and does not touch it.',
  '3. Hold the View button while it starts to measure the console instead of playing (two minutes). Then please send probe.json.',
  '4. If it stops: Device Portal, File explorer, LocalAppData, LiveFree.Native..., LocalState: log.txt, log-1.txt and status.txt tell why.',
  '5. If it says that it got no graphics chip or little memory: Dev Home, highlight the game, View button, App details, App type: Game.',
  '', "Version $Version, built from $env:GITHUB_SHA") | Set-Content "$Out/READ-ME-FIRST.txt" -Encoding utf8
Say "### Live Free Native $Version"; Say "Package: $([math]::Round((Get-Item $msix).Length / 1MB)) MB; VCLibs $libVersion"; Say '```'; foreach ($p in $packs | Sort-Object Length -Descending) { Say ('{0,8:n1} MB  {1}' -f ($p.Length / 1MB), $p.Name) }; Say "imports: $($dlls -join ' ')"; Say '```'
Write-Host 'fine'
