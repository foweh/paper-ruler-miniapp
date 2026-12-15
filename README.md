# 论文尺 · Paper Ruler

[![CI](https://github.com/foweh/paper-ruler-miniapp/actions/workflows/ci.yml/badge.svg)](https://github.com/foweh/paper-ruler-miniapp/actions/workflows/ci.yml)

一个只做「论文格式体检」的微信小程序，同时已打通 Android 多端 APK 构建：选学校 → 传 `.docx` → 拿到逐项偏差、修复建议和可下载的修复版。

不做 AI 代写，不做降重，不做深度合成。只使用学校公开规范里的页边距、字号、行距、标题层级等事实性参数。

## 现在能做什么

- 138 所高校的论文排版规则库，带置信度、覆盖率、来源和缺口提示。
- 上传 `.docx` 后解析页面设置、正文样式、分级标题，逐项比对并评分。
- 报告按「通过 / 注意 / 偏差 / 未收录」四类展示，偏差项给出当前值与目标值。
- 一键生成修复版 `.docx`：修复页面边距、纸张 A4、正文字体/字号/行距；标题、页眉页码、目录明确提示人工确认。
- 额度体系：免费 3 次/日；使用调查 +3；问题反馈 +3；19.9 永久买断 100 次/日；9.9 单月 200 次/日。
- 体检记录保存在本机，服务端只暂存修复版 30 分钟，不保存原文件。
- 已打通微信开发者工具「多端应用」云构建，可产出签名 APK；构建说明见 `docs/apk-build.md`。

## 快速开始

```bash
cd paper-ruler-miniapp
npm install
npm start          # 后端 http://127.0.0.1:8090
npm test           # 14 个服务端单元/接口测试
npm run lint       # 语法、JSON、页面文件、密钥扫描
npm run verify     # lint + test
```

微信开发者工具：

1. 导入 `H:\小程序设计\paper-ruler-miniapp`。
2. `project.config.json` 的 `miniprogramRoot` 已指向 `miniprogram/`，`urlCheck` 已关闭。
3. 模拟器里打开 `pages/home/index`。本机调试后端用 `http://127.0.0.1:8090`。
4. 真机预览时，在「我的 → 接口设置」把地址改成电脑局域网 IP，例如 `http://192.168.1.10:8090`，并确保手机和电脑同一网络、防火墙放行 8090。

构建 Android APK：

```powershell
$env:PAPER_RULER_KEYSTORE = "H:\paper-ruler-signing\paper-ruler.keystore"
$env:PAPER_RULER_KEY_ALIAS  = "paperruler"
$env:PAPER_RULER_KEY_PASS   = "<key password>"
$env:PAPER_RULER_STORE_PASS = "<store password>"
pwsh -File .\scripts\build-apk.ps1
```

`project.config.json` 的 `setting` 必须保留完整键位，否则开发者工具会在 `copy-packages` 阶段报 `Builder destroyed`。完整原因和包名限制见 `docs/apk-build.md`。

> 当前 `appid` 使用用户已有小程序 AppID 做模拟器调试。正式发布前要换成论文尺自己的 AppID；`touristappid` 不能被 `open_project_window` 识别。

## 文件地图

```text
paper-ruler-miniapp/
├─ .github/workflows/ci.yml       # GitHub Actions：npm ci + verify
├─ package.json                  # 依赖、start/test/lint/verify
├─ project.config.json           # 微信开发者工具项目配置（含多端构建必需 setting）
├─ project.miniapp.json          # 多端应用名称、版本、Android 图标
├─ app.miniapp.json              # 多端身份服务配置
├─ build/icons/                  # Android 72/96/144/192/512/1024 图标
├─ miniapp/                      # 多端构建生成的 i18nInfo.json
├─ output/                       # 本地 APK 产物，不提交
├─ README.md
├─ LICENSE                       # MIT
├─ docs/
│  ├─ PRD.md                     # 产品需求、边界、验收口径
│  ├─ architecture.md            # 架构、数据流、API、错误码
│  ├─ apk-build.md               # 多端 APK 构建、Builder destroyed 原因、包名限制
│  └─ test.md                    # 自动化与手工测试记录
├─ scripts/
│  ├─ lint.js                    # 轻量门禁：语法/JSON/页面文件/密钥扫描
│  ├─ build-apk.ps1              # 多端 APK 一键构建（证书走环境变量）
│  └─ auto-github.ps1            # 本地哈希变化后自动提交 GitHub（可选）
├─ server/
│  ├─ data/schools.json          # 138 校规则（唯一数据源）
│  ├─ src/
│  │  ├─ index.js                # 监听 0.0.0.0:8090
│  │  ├─ app.js                  # Express 路由、限流、上传、下载
│  │  ├─ catalog.js              # 规则加载与查询
│  │  └─ lib/
│  │     ├─ docx.js              # docx 解包/解析/修复
│  │     └─ rules.js             # 逐项比对、评分、报告
│  └─ test/
│     ├─ docx.test.js
│     ├─ rules.test.js
│     ├─ api.test.js
│     └─ fixtures/               # 中南大学合规样例、故意排错样例
└─ miniprogram/
   ├─ app.js / app.json / app.wxss
   ├─ data/schools.js            # 由 server/data/schools.json 生成
   ├─ data/demo-report.js        # 示例报告
   ├─ core/
   │  ├─ config.js               # API 地址、额度常量
   │  ├─ entitlement.js          # 免费/会员/奖励额度
   │  ├─ history.js              # 本机报告缓存
   │  ├─ api.js                  # wx.uploadFile / wx.downloadFile
   │  ├─ feedback.js             # 调查与异常记录
   │  └─ format.js               # 展示格式化
   ├─ components/tabbar/         # 玻璃胶囊底栏
   └─ pages/
      ├─ home/                   # 首页
      ├─ schools/                # 学校库
      ├─ school/                 # 学校规则详情
      ├─ check/                  # 选学校、选文件、体检
      ├─ report/                 # 报告
      ├─ mine/                   # 我的
      ├─ member/                 # 会员
      └─ survey/                 # 使用调查
```

## 事件图

```mermaid
sequenceDiagram
    participant U as 用户
    participant MP as 小程序
    participant API as Node 服务
    participant FS as 临时目录

    U->>MP: 选学校 / 选 .docx
    MP->>MP: 校验扩展名、15MB、额度
    MP->>API: POST /api/check (file, school, action)
    API->>API: 解包 document.xml / styles.xml
    API->>API: 解析页面、正文、标题
    API->>API: 按学校规则逐项比对、评分
    alt action=fix
        API->>API: 修复页边距/纸张/正文样式
        API->>FS: 写入修复版，30 分钟 TTL
        API-->>MP: report + downloadUrl
    else action=check
        API-->>MP: report
    end
    MP->>MP: 保存本机记录、展示报告
    U->>MP: 下载修复版
    MP->>API: GET /api/download/:id
    API-->>MP: docx 二进制
```

## 核心口径

- 评分只统计已收录的检查项；`skip` 不计分，避免拿缺失规则误伤用户。
- 页面边距容差：≤0.05cm 通过，≤0.15cm 注意；字号：≤0.25pt 通过，≤0.5pt 注意；固定行距：≤1pt 通过，≤2pt 注意。
- 规则缺口会写进 `dataNotice`，报告里显示「未收录」，不猜近似值。
- 修复范围只覆盖服务端能确定修改的样式；标题、页眉页码、目录、参考文献格式需要人工确认。
- 学校模板 `.dot/.docx` 不打包、不分发；只保留事实性参数和来源说明。

## 本次变更（2026-12-15）

- 打通微信开发者工具多端应用构建：已产出 `论文尺 1.0.0` 签名 APK，包名 `com.tencent.weauth`（平台测试包名），ABI `arm64-v8a`。
- 定位并修复 `copy-packages` 阶段的 `Builder destroyed`：根因是 `project.config.json` 的 `setting` 缺项，DevTools 在构建中重建 builder；已补全 `ignoreUploadUnusedFiles`、`swc`、`compileHotReLoad` 等键。
- 新增 `scripts/build-apk.ps1` 和 `docs/apk-build.md`，证书密码只走环境变量，不写入仓库。
- 补充多端配置：`project.miniapp.json`、`app.miniapp.json`、Android 图标、`miniapp/*/i18nInfo.json`。
- 报告页、学校详情页补完整空态：记录过期或学校不存在时不再白屏，直接给「重新体检 / 回学校库 / 回首页」。
- 修复上传中文文件名乱码：兼容 multipart 里被按 latin1 解码的 UTF-8 文件名，报告与修复版下载名都正常显示。
- 体检失败统一成用户能看懂的文案；原始 `wx.uploadFile` 错误写入本机异常记录，方便复现。
- 断网/超时/重复点击回归：失败自动退回次数；`startCheck` 用实例锁保证连点只发一次请求。
- 异常记录入口可查看最近 3 条、复制最近一条；用户补充操作后更新同一条记录，不再重复插入。
- 全局 `onError` / `onUnhandledRejection` 自动落本机异常记录，页面、错误码、操作步骤都可回看。
- 会员按钮改为「内测开通会员」，明确 0 元、不扣款、权益只存本机；套餐选择和额度计算已实测。
- 本机历史保留最近 30 份完整报告，历史列表里的记录都能重新打开。
- 补 MIT LICENSE；`npm run verify` 仍为 14 passed / 0 failed。

## 上一轮变更（2026-12-14）

- 新增 `pages/survey/index` 四件套：4 题、每日一次、提交后 +3 次，和 `core/feedback.js` 对齐。
- 补 `pages/school/index.json`，修复「页面 json 文件缺失」导致学校详情页空白。
- 学校详情首屏加 `wx:if="{{school}}"`，避免初始 `null` 数据导致 WXML 渲染中断。
- 补 `.dot--green`，修复学校库/详情绿色置信度圆点缺样式。
- 清理 `mine` 页重复导入，日期统一用 `formatDate`。
- 首页检测项从 13 改为 17，和示例报告「17 项统计」一致。
- 新增「我的 → 接口设置」，真机调试可改后端地址。
- 新增 `scripts/lint.js`、`server/test/*.test.js`、`.gitignore`、README 与三份文档。

## 测试

最近一次结果：

```text
npm run verify → lint ok（83 files / 8 pages）+ 14 passed / 0 failed
```

覆盖：

- 解析中南大学合规样例（页面、正文、标题）。
- 修复故意排错样例（边距、纸张、正文样式）。
- 非 docx / 空文件错误码。
- 合规样例 100 分、排错样例低分与偏差项。
- 字体别名归一。
- 规则缺口写入 `dataNotice`，不猜值。
- API：health、学校搜索、学校详情、上传体检、下载修复版、坏文件 422、未知学校 400。

手工 UI 回归：首页、学校库、学校详情、体检页、示例报告、我的、会员、使用调查均已在微信开发者工具模拟器打开并截图；无 console error。

## 已知限制

- 微信支付未接入：会员按钮是「内测开通会员」，0 元、不扣款；正式收款需要商户号和后端订单。
- APK 当前使用 `com.tencent.weauth` 测试包名。要上架应用商店，必须在微信开放平台创建 Android 移动应用并绑定到多端应用，才能换成自有包名；具体步骤见 `docs/apk-build.md`。
- APK 只含 `arm64-v8a`，x86_64 模拟器无法安装；真机验证需要 arm64 Android 手机。
- 服务端是本机 Node 服务，未做多实例部署、对象存储、任务队列；修复版只存 30 分钟，服务端重启后旧下载链接会失效。
- 学校规则里有少量噪声（如个别学校正文字号疑似混入标题字号），当前只标记 warning，不直接剔除。
- 页面级回归用微信开发者工具自动化覆盖了 8 个页面、空态、断网、重复点击和调查/会员流程；尚未接入 CI 跑真机 E2E。
- 代码按作品集/面试可讲解标准整理，不伪装成已上线的生产级 SaaS。

## 安全与隐私

- 服务端不落盘原文件；上传文件只在内存中解析。
- 修复版以 UUID 命名，30 分钟 TTL，5 分钟清理定时器。
- 限流：`/api/check` 每 10 分钟 30 次；上传 15MB、单文件。
- 仓库不含密钥；`lint.js` 会扫描 `sk-`、`ghp_`、硬编码 `api_key` 等模式。
- 测试样例已匿名化，不含真实姓名、学号或论文正文。
- 不收集用户身份信息；调查答案、异常记录只存本机 storage。

## License

MIT，见 `LICENSE`。