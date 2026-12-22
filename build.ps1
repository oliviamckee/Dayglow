param([string]$Sdk = $env:ANDROID_HOME, [string]$Jdk = $env:JAVA_HOME, [ref]$TestClasspath)
$ErrorActionPreference = 'Stop'
if (!$Sdk) { $Sdk = 'C:\Program Files (x86)\Android\android-sdk' }
if (!$Jdk) { $Jdk = 'C:\Program Files (x86)\Android\openjdk\jdk-17.0.12' }
$bt = Join-Path $Sdk 'build-tools\35.0.0'
$api = Join-Path $Sdk 'platforms\android-35\android.jar'
function Invoke-BuildTool($Program, [string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Program failed with code $LASTEXITCODE" }
}
Push-Location $PSScriptRoot
try {
  $src = 'app\src\main'
  $out = 'outputs\Dayglow.apk'
  $temp = Join-Path 'build' ([guid]::NewGuid().ToString('N'))
  New-Item -Type Directory -Force -Path "$temp\classes","$temp\dex",'outputs','signing' | Out-Null
  $key = 'signing\local-debug.jks'
  $passFile = 'signing\local.pass'
  if (!(Test-Path -LiteralPath $passFile)) {
    if (Test-Path -LiteralPath $key) { throw 'Restore signing\local.pass for this existing keystore.' }
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    [IO.File]::WriteAllText((Join-Path $PSScriptRoot $passFile),[Convert]::ToBase64String($bytes))
  }
  if (!(Test-Path $key)) {
    Invoke-BuildTool "$Jdk\bin\keytool.exe" @('-genkeypair','-keystore',$key,'-storepass:file',$passFile,'-keypass:file',$passFile,'-alias','androiddebugkey','-dname','CN=Local Build,O=Dayglow','-keyalg','RSA','-keysize','2048','-validity','10000')
  }
  Invoke-BuildTool "$bt\aapt2.exe" @('compile','--dir',"$src\res",'-o',"$temp\res.zip")
  Invoke-BuildTool "$bt\aapt2.exe" @('link','-I',$api,'--manifest',"$src\AndroidManifest.xml",'-A',"$src\assets",'--java',"$temp\gen",'-o',"$temp\base.apk","$temp\res.zip")
  $sources = @(Get-ChildItem -Path "$src\java","$temp\gen" -Recurse -Filter '*.java' | ForEach-Object FullName)
  Invoke-BuildTool "$Jdk\bin\javac.exe" (@('-encoding','UTF-8','--release','8','-cp',$api,'-d',"$temp\classes") + $sources)
  if ($TestClasspath) { $TestClasspath.Value = "$temp\classes;$api" }
  Invoke-BuildTool "$Jdk\bin\jar.exe" @('cf',"$temp\app.jar",'-C',"$temp\classes",'.')
  Invoke-BuildTool "$Jdk\bin\java.exe" @('-cp',"$bt\lib\d8.jar",'com.android.tools.r8.D8','--min-api','26','--lib',$api,'--output',"$temp\dex","$temp\app.jar")
  Invoke-BuildTool "$Jdk\bin\jar.exe" @('uf',"$temp\base.apk",'-C',"$temp\dex",'classes.dex','LICENSE','NOTICE')
  Invoke-BuildTool "$bt\zipalign.exe" @('-f','4',"$temp\base.apk","$temp\aligned.apk")
  Invoke-BuildTool "$Jdk\bin\java.exe" @('-jar',"$bt\lib\apksigner.jar",'sign','--ks',$key,'--ks-pass',"file:$passFile",'--out',$out,"$temp\aligned.apk")
  Invoke-BuildTool "$Jdk\bin\java.exe" @('-jar',"$bt\lib\apksigner.jar",'verify','--verbose',$out)
  Invoke-BuildTool "$bt\zipalign.exe" @('-c','4',$out)
  Get-Item $out
} finally { Pop-Location }
