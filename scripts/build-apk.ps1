param(
  [string]$ProjectPath = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path,
  [string]$OutputDir = (Join-Path (Resolve-Path (Join-Path $PSScriptRoot "..")).Path "output"),
  [string]$KeyStore = $env:PAPER_RULER_KEYSTORE,
  [string]$KeyAlias = $env:PAPER_RULER_KEY_ALIAS,
  [string]$KeyPass = $env:PAPER_RULER_KEY_PASS,
  [string]$StorePass = $env:PAPER_RULER_STORE_PASS,
  [string]$Cli = "C:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat",
  [string]$Desc = "PaperRuler build"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $Cli)) {
  throw "微信开发者工具 CLI 不存在：$Cli"
}
if (-not $KeyStore -or -not (Test-Path -LiteralPath $KeyStore)) {
  throw "请通过 PAPER_RULER_KEYSTORE 指定签名证书的绝对路径。"
}
if (-not $KeyAlias -or -not $KeyPass -or -not $StorePass) {
  throw "请设置 PAPER_RULER_KEY_ALIAS、PAPER_RULER_KEY_PASS、PAPER_RULER_STORE_PASS。"
}

$sourcePath = (Resolve-Path -LiteralPath $ProjectPath).Path
$buildPath = $sourcePath
$asciiRoot = Join-Path $env:TEMP "paper-ruler-apk-build"
$asciiOutput = Join-Path $asciiRoot "output"

# 多端云构建对中文路径兼容性差；中文源码目录先镜像到纯英文临时目录。
if ($sourcePath -match "[^\x00-\x7F]") {
  if (Test-Path -LiteralPath $asciiRoot) {
    Remove-Item -LiteralPath $asciiRoot -Recurse -Force
  }
  New-Item -ItemType Directory -Path $asciiRoot | Out-Null
  $excludeDirs = @(".git", "server", "node_modules", "docs", "output", ".github")
  $copyArgs = @($sourcePath, $asciiRoot, "/E", "/XD") + $excludeDirs + @("/XF", "*.log", "*.apk", "*.aab")
  & robocopy @copyArgs | Out-Null
  if ($LASTEXITCODE -ge 8) {
    throw "复制项目到英文临时目录失败，robocopy 退出码 $LASTEXITCODE"
  }
  $buildPath = $asciiRoot
}

New-Item -ItemType Directory -Force -Path $asciiOutput | Out-Null
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

Write-Host "打开项目：$buildPath"
& $Cli open --project $buildPath
Start-Sleep -Seconds 8

Write-Host "开始构建 APK..."
& $Cli build-apk `
  --project $buildPath `
  --keyPass $KeyPass `
  --storePass $StorePass `
  --keyAlias $KeyAlias `
  --keyStore $KeyStore `
  --output $asciiOutput `
  --desc $Desc

if ($LASTEXITCODE -ne 0) {
  throw "build-apk 失败，退出码 $LASTEXITCODE"
}

$apk = Get-ChildItem -LiteralPath $asciiOutput -Filter *.apk |
  Sort-Object LastWriteTime -Descending |
  Select-Object -First 1
if (-not $apk) {
  throw "构建成功但没有找到 APK 产物：$asciiOutput"
}

$target = Join-Path $OutputDir $apk.Name
Copy-Item -LiteralPath $apk.FullName -Destination $target -Force
Write-Host "APK 已生成：$target"
Get-Item -LiteralPath $target | Select-Object FullName, Length, LastWriteTime