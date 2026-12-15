# 自动提交 GitHub

每 5 分钟检查一次工作区内容。内容哈希没变就退出；变了就本地 `git commit`，再通过 GitHub API 同步到 `main`。

## 为什么不直接 `git push`

本机 `github.com:443` 会被连接重置，但 `api.github.com` 可用。脚本用 Git Data API 创建 blob / tree / commit / ref，效果等同于推送，不依赖 git 协议。

> 本地 `git commit` 和远程 commit 是两条独立历史，但两边文件树一致。以后不要手工 `git push`，否则会因历史分叉被拒；统一让脚本同步。

## 手动运行

```powershell
# 试跑，只报告会提交什么
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\auto-github.ps1 -DryRun

# 真正提交并同步
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\auto-github.ps1
```

## 安装成每 5 分钟一次

```powershell
schtasks /create /tn "PaperRuler-AutoGitHub" /tr "H:\小程序设计\paper-ruler-miniapp\scripts\auto-github.cmd" /sc minute /mo 5 /f
schtasks /query /tn "PaperRuler-AutoGitHub"
```

删除：

```powershell
schtasks /delete /tn "PaperRuler-AutoGitHub" /f
```

## 状态与日志

- 状态：`%LOCALAPPDATA%\PaperRulerAutoGit\state-foweh-paper-ruler-miniapp.json`
- 日志：`%LOCALAPPDATA%\PaperRulerAutoGit\auto-github.log`
- 计划任务日志：`%LOCALAPPDATA%\PaperRulerAutoGit\scheduler.log`

## 安全边界

- Token 只从 Windows 凭据管理器或 `GITHUB_TOKEN` / `GH_TOKEN` 环境变量读取，不写进仓库。
- 提交前扫描 `sk-`、`ghp_`、`github_pat_`、私钥、明文 `api_key/password`，命中就停止。
- 单文件超过 50MB 停止，避免 GitHub API 失败。
- 远程 `main` 被别处改动时停止，不覆盖别人的提交。
- 不会提交 `node_modules`、`.env`、`project.private.config.json` 等 `.gitignore` 内容。