# 论文尺架构

## 1. 总览

```text
微信小程序（原生 WXML/WXSS/JS）
  │  wx.uploadFile / wx.request / wx.downloadFile
  ▼
Node.js + Express（server/src/app.js）
  ├─ catalog.js        规则库加载与查询
  ├─ lib/docx.js       docx 解包、解析、修复
  └─ lib/rules.js      逐项比对、评分、报告
  ▼
server/data/schools.json（138 校）
```

- 前端不做 docx 解析，避免不同基础库/机型兼容问题。
- 后端按请求解析，不保存原文件；修复版只写临时目录。
- 规则数据是唯一数据源，小程序端 `data/schools.js` 由服务端 JSON 生成。

## 2. 服务端

### 2.1 入口

- `server/src/index.js`：`app.listen(8090, '0.0.0.0')`。
- `server/src/app.js`：`createApp(options)` 便于测试注入 `tmpDir` / `logErrors`。

### 2.2 API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | `{ok, service, version, schools}` |
| GET | `/api/schools` | `q`、`confidence`、`limit`；返回 `items/total` |
| GET | `/api/schools/:name` | 学校详情；不存在 404 |
| POST | `/api/check` | multipart：`file`、`school`、`action=check|fix` |
| GET | `/api/download/:id` | UUID 校验、30 分钟 TTL |

`POST /api/check` 返回：

```json
{
  "ok": true,
  "report": {
    "reportId": "uuid",
    "school": "中南大学",
    "score": 39,
    "grade": "needsWork",
    "summary": { "pass": 2, "warn": 0, "fail": 12, "skip": 3 },
    "checks": [],
    "issues": [],
    "canFix": true,
    "dataNotice": [],
    "parsed": {},
    "downloadUrl": "http://host/api/download/uuid",
    "fixSummary": { "changed": ["页面边距", "纸张大小", "正文样式"], "note": "..." }
  }
}
```

### 2.3 错误码

| HTTP | code | 场景 |
| --- | --- | --- |
| 400 | `FILE_REQUIRED` | 没有文件 |
| 400 | `BAD_EXTENSION` | 扩展名不是 .docx |
| 400 | `SCHOOL_REQUIRED` | 学校为空或不在库 |
| 404 | `SCHOOL_NOT_FOUND` | 学校详情不存在 |
| 404 | `DOWNLOAD_NOT_FOUND` | 下载 ID 不存在/过期 |
| 422 | `EMPTY_FILE` | 空文件 |
| 422 | `NOT_DOCX` | 不是 zip/docx |
| 422 | `BROKEN_DOCX` | 缺 `word/document.xml` |
| 422 | `BROKEN_XML` | XML 解析失败 |
| 429 | `RATE_LIMITED` | 10 分钟超过 30 次 |
| 500 | `INTERNAL` | 未预期错误 |

### 2.4 docx 解析

`lib/docx.js`：

- `adm-zip` 读取 `word/document.xml`、`word/styles.xml`。
- `fast-xml-parser`：`removeNSPrefix: true`、`ignoreAttributes: false`、`attributeNamePrefix: '@_'`、`isArray: ['p','r','t','style','sectPr']`。
- 页面：`w:pgMar` twips / 567 → cm；`w:pgSz` 判断 A4。
- 正文：非标题、长度 ≥8、非目录点；按 run 的 font/size 取众数。
- 标题：样式名 `Heading1/标题1` 或文本编号正则。
- 字体归一：宋体/SimSun、黑体/SimHei、楷体/KaiTi、仿宋/FangSong、微软雅黑、Times New Roman。

### 2.5 修复

`fixDocx(buffer, school)` 用正则修改：

- `w:pgMar`：上/下/左/右/页眉/页脚/装订线。
- `w:pgSz`：A4 11906×16838 twips。
- Normal 样式：`w:sz`、`w:rFonts`、`w:spacing`。

返回 `{buffer, changed}`。标题、页眉页码、目录不自动改，报告里提示人工确认。

### 2.6 规则比对

`lib/rules.js`：

- 页面 7 项 + 纸张。
- 正文：字号、字体、行距、首行缩进。
- 标题：h1/h2/h3 字号/字体。
- 结构：分节数、内容识别。
- 容差：边距 0.05/0.15cm；字号 0.25/0.5pt；行距 1/2pt（固定）或 0.08/0.2（倍数）。
- 评分：fail 扣 10×weight、warn 扣 4×weight，归一化后最低 35；`excellent>=90`、`good>=75`、`needsWork<75`。
- `skip` 不计分；`dataNotice` 汇总规则缺口/单一来源/正文字号异常。

## 3. 小程序

### 3.1 页面

| 页面 | 作用 | 关键点 |
| --- | --- | --- |
| home | 首页 | 搜索建议、额度、统计、最近体检 |
| schools | 学校库 | 搜索/筛选、`mode=select` 回传 |
| school | 规则详情 | 页面示意、正文、标题、缺口、来源 |
| check | 体检 | 选学校/文件、修复开关、扣次数/退款 |
| report | 报告 | 评分环、摘要、逐项、修复版下载 |
| mine | 我的 | 会员条、工具箱、记录、接口设置 |
| member | 会员 | 19.9/9.9、额度规则、内测开通 |
| survey | 使用调查 | 4 题、每日一次、+3 |

### 3.2 核心模块

- `core/config.js`：`DEFAULT_API_BASE`、`apiBase()`、额度常量。
- `core/entitlement.js`：`PLANS`、storage key、`snapshot/consume/refund/activate/grantBonus`。
- `core/history.js`：`paper_ruler_history_v1` + `paper_ruler_report_<id>`；最多 30 条索引、10 份完整报告。
- `core/api.js`：`checkDocx` 封装 `wx.uploadFile`；`downloadAndOpen` 封装 `wx.downloadFile` + `wx.openDocument`。
- `core/feedback.js`：`paper_ruler_survey_v1`、`paper_ruler_errors_v1`。
- `components/tabbar`：玻璃胶囊底栏，`wx.reLaunch` 切换。

### 3.3 状态与额度

- 免费：每日 3 次；调查 +3、反馈 +3，上限 9。
- 会员：100/200 次/日，固定不叠加。
- 消耗在请求前，失败 `refund(1)`。
- 日期 key 用本地日期 `YYYY-MM-DD`，跨天自动重置。

### 3.4 数据与隐私

- 报告/额度/调查/异常都在本机 storage。
- 原文件只上传到服务端内存，不落盘。
- 修复版下载后由系统打开，不经过小程序文件系统长期保存。

## 4. 部署

### 本机

```bash
npm install
npm start
```

### 生产建议

- Node 服务部署到 HTTPS 域名，配置反向代理、进程守护、日志。
- 上传限流换成 Redis/网关级；临时文件换对象存储 + 签名 URL。
- 小程序 `request` 合法域名配置该 HTTPS 域名。
- 支付：微信商户号 + 订单表 + 回调验签；额度以服务端为准，不能只信本机 storage。
- 规则库版本化：`schools.json` 带版本号，报告记录规则版本，便于复现。

## 5. 设计取舍

- 不把 docx 解析放前端：`adm-zip` 在小程序环境不可用，服务端更可控。
- 不自动修标题/页眉：不同学校标题样式差异大，误改风险高于收益。
- 不打包学校模板：版权与合规风险；只保留事实性参数和来源。
- 报告不隐藏 skip：规则缺口透明展示，避免“看起来 100 分但其实没检查”。