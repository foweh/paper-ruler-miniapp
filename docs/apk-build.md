# 多端 APK 构建说明

这份文档记录「论文尺」从微信小程序工程构建 Android APK 的可复现步骤，以及 2026-12-15 实际踩到的构建器问题。

## 1. 前置条件

- Windows 10/11
- 微信开发者工具 Stable `2.02.2612010` 或更新版本
- 已在小程序后台把项目升级为「多端应用」，`project.miniapp.json` 里有 `miniModuleId`
- JDK（生成证书、校验签名）
- Android SDK build-tools（可选，用于 `aapt2` / `apksigner` 校验）

当前工程已经包含：

- `project.miniapp.json`：应用名、版本、图标、Android SDK 版本
- `app.miniapp.json`：身份服务配置
- `build/icons/`：72 / 96 / 144 / 192 / 512 / 1024 图标
- `miniapp/android/i18nInfo.json`、`miniapp/ios/i18nInfo.json`

## 2. 生成签名证书

证书只放本机，不提交仓库。

```powershell
keytool -genkeypair `
  -alias paperruler `
  -keyalg RSA -keysize 2048 -validity 36500 `
  -keystore H:\paper-ruler-signing\paper-ruler.keystore
```

记下 alias、key password、store password。构建时通过环境变量传入，不写进脚本：

```powershell
$env:PAPER_RULER_KEYSTORE = "H:\paper-ruler-signing\paper-ruler.keystore"
$env:PAPER_RULER_KEY_ALIAS  = "paperruler"
$env:PAPER_RULER_KEY_PASS   = "<key password>"
$env:PAPER_RULER_STORE_PASS = "<store password>"
```

## 3. 一键构建

```powershell
pwsh -File .\scripts\build-apk.ps1
```

脚本会先 `cli open` 打开项目，再执行 `build-apk`，产物默认在 `output/`。

等价的原生命令：

```powershell
& "C:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat" build-apk `
  --project "H:\paper-ruler-final" `
  --keyPass "<key password>" `
  --storePass "<store password>" `
  --keyAlias "paperruler" `
  --keyStore "H:\paper-ruler-signing\paper-ruler.keystore" `
  --output "H:\paper-ruler-output-final" `
  --desc "PaperRuler 1.0.0"
```

## 4. `Builder destroyed` 的真实原因

2026-12-15 的构建日志里，`copy-packages` 阶段反复报：

```text
[miniapp] build project archive error: Builder destroyed
[MiniappArchive] build:failed { stage: 'copy-packages', ... }
```

同时在 DevTools 后端日志里能看到：

```text
[BuilderFactory] shouldCreate=true reason=project.setting.ignoreUploadUnusedFiles changed before=true after=undefined
[BuilderFactory] shouldCreate=true -> destoryBuilder
```

这不是业务代码语法错误，而是 `project.config.json` 的 `setting` 缺项：DevTools 用默认值补齐时，认为项目设置发生变化，在构建过程中销毁并重建 builder，正在跑的 `copy-packages` 于是拿到 `Builder destroyed`。

修复方式是把 `setting` 里构建器会读取的键显式写全，尤其是：

- `ignoreUploadUnusedFiles`
- `ignoreDevUnusedFiles`
- `swc`
- `compileHotReLoad`
- `minifyWXSS` / `minifyWXML`
- `uploadWithSourceMap`
- `packNpmManually` / `packNpmRelationList`

当前仓库的 `project.config.json` 已经补全。不要再把这些键删掉。

另外，项目路径和证书路径都使用纯英文绝对路径，避免中文路径在打包器里出现额外的编码问题。

## 5. 校验 APK

```powershell
& "C:\Android\Sdk\build-tools\35.0.0\aapt2.exe" dump badging .\output\*.apk |
  Select-String "package:|application-label:|launchable-activity:|native-code:"

keytool -printcert -jarfile .\output\*.apk
```

本次产物：

- 应用名：论文尺
- versionName：1.0.0
- versionCode：100
- minSdkVersion：21
- targetSdkVersion：29
- ABI：arm64-v8a
- 启动 Activity：`com.tencent.weauth.ui.MainActivity`

## 6. 包名限制（上架前必须处理）

当前构建出的包名是 `com.tencent.weauth`，这是微信多端应用在**未绑定移动应用**时分配的测试包名，不是论文尺自己的包名。

包名不能通过 `project.miniapp.json` 改，它来自微信开放平台「多端应用控制台 → 移动应用」的配置：

1. 在微信开放平台创建移动应用（Android）。
2. 填写应用包名，例如 `com.foweh.paperruler`。
3. 上传签名证书的 MD5 / SHA256。
4. 把该移动应用绑定到当前多端应用。
5. 重新构建，APK 才会使用自有包名。

在完成绑定之前：

- 这个 APK 可以用来安装自测、做软著材料的运行截图。
- 不建议直接投应用商店；部分商店会因测试包名或主体不一致驳回。

## 7. 运行验证说明

当前开发机没有连接 arm64 真机，Android x86_64 模拟器无法安装只含 `arm64-v8a` 的微信多端 APK。因此已完成的验证是：

- `aapt2 dump badging`：包名、版本、应用名、启动 Activity、ABI 正确。
- `keytool -printcert -jarfile`：APK 由自有证书签名，SHA256 指纹可读。
- 微信开发者工具模拟器：8 个页面、空态、断网、重复点击、调查/会员流程均已回归。
- `npm run verify`：14 个服务端测试全部通过。

真机安装需要在 arm64 Android 手机上执行：

```powershell
adb install -r .\output\com.tencent.weauth-1.0.0.apk
adb shell am start -n com.tencent.weauth/com.tencent.weauth.ui.MainActivity
```