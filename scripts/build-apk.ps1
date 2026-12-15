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

# DevTools 的云构建要求项目根目录为纯 ASCII 路径；中文路径会在 copy-packages 阶段失败。
if ($ProjectPath -match "[^\x00-\x7F]") {
  throw "项目路径含非 ASCII 字符，请先复制到纯英文路径再构建：$ProjectPath"
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

Write-Host "打开项目：$ProjectPath"
& $Cli open --project $ProjectPath
Start-Sleep -Seconds 8

Write-Host "开始构建 APK..."
& $Cli build-apk `
  --project $ProjectPath `
  --keyPass $KeyPass `
  --storePass $StorePass `
  --keyAlias $KeyAlias `
  --keyStore $KeyStore `
  --output $OutputDir `
  --desc $Desc

if ($LASTEXITCODE -ne 0) {
  throw "build-apk 失败，退出码 $LASTEXITCODE"
}

Get-ChildItem -LiteralPath $OutputDir -Filter *.apk |
  Sort-Object LastWriteTime -Descending |
  Select-Object -First 1 FullName, Length, LastWriteTime