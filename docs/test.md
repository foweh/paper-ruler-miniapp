# 测试记录

日期：2026-12-15（在 2026-12-14 首轮记录上追加收尾回归）

## 1. 自动化

```bash
npm test
```

结果：14 passed / 0 failed，耗时约 1.7s。

### 覆盖清单

| 文件 | 用例 | 结果 |
| --- | --- | --- |
| `server/test/docx.test.js` | 解析中南大学样例页面/正文/标题 | pass |
| `server/test/docx.test.js` | 修复故意排错样例边距/纸张/正文 | pass |
| `server/test/docx.test.js` | 非 docx 抛 `NOT_DOCX` | pass |
| `server/test/docx.test.js` | 空文件抛 `EMPTY_FILE` | pass |
| `server/test/rules.test.js` | 合规样例 100 分、0 偏差 | pass |
| `server/test/rules.test.js` | 排错样例低分、偏差项齐全 | pass |
| `server/test/rules.test.js` | 字体别名归一 | pass |
| `server/test/rules.test.js` | 规则缺口写 `dataNotice`、skip 不计分 | pass |
| `server/test/api.test.js` | `/api/health` 返回 138 校 | pass |
| `server/test/api.test.js` | 学校搜索/置信度筛选 | pass |
| `server/test/api.test.js` | 学校详情/404 | pass |
| `server/test/api.test.js` | 上传体检 + 下载修复版（PK 头） | pass |
| `server/test/api.test.js` | 中文文件名不乱码（`我的论文.docx`） | pass |
| `server/test/api.test.js` | 非 docx / 未知学校 400 | pass |
| `server/test/api.test.js` | 损坏 docx 422 | pass |

### lint

```bash
npm run lint
```

检查项：

- 全部 JS 语法 `node --check`。
- 全部 JSON 可解析。
- `app.json` 每个页面四件套齐全。
- 代码中无 `TODO/FIXME/待开发`。
- 扫描 `sk-`、`ghp_`、硬编码 `api_key`。
- README/PRD/architecture/test 文档存在。

## 2. 手工 UI 回归

在微信开发者工具模拟器（WeChatLib 3.18.2）打开并截图：

| 页面 | 路由 | 结果 | 备注 |
| --- | --- | --- | --- |
| 首页 | `pages/home/index` | pass | 搜索、额度、统计、入口卡、最近体检空态 |
| 学校库 | `pages/schools/index` | pass | 138 校、筛选、置信度点 |
| 学校详情 | `pages/school/index?name=中南大学` | pass | 页面示意、正文、来源、底部 CTA |
| 体检 | `pages/check/index?school=中南大学` | pass | 选学校、上传区、修复开关、按钮禁用态 |
| 示例报告 | `pages/report/index?demo=1` | pass | 39 分、2/0/12/3、修复版卡、逐项结果 |
| 我的 | `pages/mine/index` | pass | 会员条、工具箱、记录空态 |
| 会员 | `pages/member/index` | pass | 19.9/9.9、已选、额度规则 |
| 使用调查 | `pages/survey/index` | pass | 4 题、进度、提交按钮 |
| 调查提交交互 | 坐标点选 4 题 → `.survey-submit` | pass | 弹窗「谢谢，+3 次」，今日剩余 3 → 6，后台状态变「今天的调查已提交」 |

console：无 error；仅有 `Lazy code loading is enabled` 信息。

已修复：

- `pages/school/index` 缺 `json` 导致页面注册失败、白屏。
- 学校详情首屏 `school=null` 导致 WXML 渲染中断。
- 学校库/详情 `dot--green` 缺样式。
- `mine` 页重复导入。
- 首页检测项数量与报告不一致（13 → 17）。

## 3. 接口手测

服务端 `http://127.0.0.1:8090`：

```text
GET /api/health → {"ok":true,"service":"paper-ruler","version":"0.1.0","schools":138}
POST /api/check (故意排错.docx, 中南大学, fix) → score 39, canFix true, downloadUrl
GET /api/download/:id → 41,949 bytes docx
```

小程序运行时 `wx.request` 调用 `/api/health` 返回 200，`schools:138`，说明模拟器可直连本机后端。

## 4. 收尾回归（2026-12-15）

### 4.1 真实报告链路

```text
POST /api/check（故意排错.docx，中南大学，action=fix）
→ 200，score 39，17 项检查，2 通过 / 0 注意 / 12 偏差 / 3 未判定
→ 报告文件名为「我的论文.docx」，不再乱码
→ 下载修复版 41,949 bytes，PK 头正常
→ 修复版复检 94 分，剩余 2 项均为 H1 标题字体/字号（报告已明确列为人工确认项）
```

### 4.2 页面与异常回归

| 场景 | 操作 | 结果 |
| --- | --- | --- |
| 报告空态 | 直接打开 `pages/report/index` | 显示「这份报告打不开了」+ 重新体检/回首页，无白屏 |
| 学校不存在 | `pages/school/index?name=不存在大学` | 显示「没有找到这所学校」+ 回学校库/回首页，无白屏 |
| 中文文件名 | 上传 `我的论文.docx` | 报告与下载名都正常 |
| 断网体检 | 停止 8090 后上传 | 提示「网络连接失败，请检查网络或后端地址」，次数从 1 退回 0 |
| 异常记录 | 断网失败后读 storage | 记录 `NETWORK`、页面 `check`、学校/文件/修复版开关和原始 `ECONNREFUSED` 错误 |
| 重复点击 | 连续调用两次 `startCheck` | 只发出 1 次 `wx.uploadFile`，只扣 1 次 |
| 调查提交 | 4 题选完后提交 | 今日剩余 3 → 6，`survey=true`，提交态显示「今天的调查已提交」 |
| 会员开通 | 永久买断/单月分别激活 | 100 次/日、200 次/日，`isMember=true`；按钮与文案一致 |
| 修复版下载 | 新报告点击下载 | `wx.downloadFile` 200，`wx.openDocument` 无 console error |

### 4.3 APK 构建与静态校验

| 检查 | 命令/方式 | 结果 |
| --- | --- | --- |
| 构建 | `cli build-apk --project H:\paper-ruler-final ...` | success，产物 49.3 MB |
| 包信息 | `aapt2 dump badging` | `com.tencent.weauth` / 1.0.0 / 100 / minSdk 21 / targetSdk 29 |
| 应用名 | `aapt2 dump badging` | `application-label:论文尺` |
| 启动入口 | `aapt2 dump badging` | `com.tencent.weauth.ui.MainActivity` |
| ABI | APK `lib/` | `arm64-v8a` |
| 签名 | `keytool -printcert -jarfile` | 自有证书，SHA256 `51:47:77:96:...:48` |

`Builder destroyed` 的复现与修复见 `docs/apk-build.md`；根因是 `project.config.json` 的 `setting` 缺项导致构建器在 `copy-packages` 阶段被重建。

### 4.4 仍有限制

- 真实文件选择弹窗仍需人工在模拟器点选；自动化用 `wx.getFileSystemManager()` 写入临时文件替代，接口与页面逻辑一致。
- 真机弱网、系统权限拒绝未做多机型矩阵；当前只覆盖本机模拟器断网。
- APK 只含 `arm64-v8a`，当前 x86_64 模拟器无法安装；需要在 arm64 真机上补安装/启动验证。
- APK 包名是平台测试包 `com.tencent.weauth`；上架前必须在微信开放平台绑定自有 Android 移动应用，换成自有包名。
- 微信支付未接商户号，会员为内测 0 元开通，不构成真实支付关系。
- 服务端单实例、临时目录存储；服务重启后旧修复版链接失效，报告页已给「重新体检」恢复入口。

## 5. 复现

```bash
cd paper-ruler-miniapp
npm install
npm test
npm run lint
npm start
```

开发者工具导入项目，打开 `pages/home/index`；本机后端地址 `http://127.0.0.1:8090`。真机调试在「我的 → 接口设置」改成电脑局域网 IP。