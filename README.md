# 长程开发多端同步项目模板

这是一个零第三方依赖的 **Antigravity（主 Agent）+ DeepSeek（Subagent）+ GitHub（双端 Windows 同步）** 起步模板。

## 目录说明
- `.dev_state/`：项目的“云端记忆”（规划、任务看板、交接备忘录、决策记录）
- `scripts/ds_agent.py`：调用 DeepSeek API 的脚本（仅使用 Python 标准库）
- `AGENTS.md`：给主 Agent 看的协作工作手册

## 首次使用前（两台 Windows 都要做一次）
1. **安装 Git**（如果还没装）：从 https://git-scm.com/download/win 下载安装。
2. **设置 DeepSeek API Key**（二选一，推荐方式 A）：
   - **方式 A（系统环境变量，最安全）**：在 PowerShell 运行：
     ```powershell
     [Environment]::SetEnvironmentVariable("DEEPSEEK_API_KEY", "你的sk-密钥", "User")
     ```
     设置后重启终端生效。
   - **方式 B（本地 `.env` 文件）**：在项目根目录新建 `.env` 文件，写入：
     ```env
     DEEPSEEK_API_KEY=你的sk-密钥
     ```
     （`.gitignore` 已屏蔽 `.env`，不会上传到 GitHub）

## 日常双端切换流程
1. **到新电脑开始工作**：
   - 执行 `git pull` 拉取最新进度
   - 在 Antigravity 中打开本项目文件夹，说一句：**“读一下 `.dev_state/HANDOFF.md` 和 `TASKS.md`，继续开发。”**
2. **结束工作 / 准备换电脑**：
   - 对 Antigravity 说：**“更新一下 `.dev_state/HANDOFF.md`，准备提交同步。”**
   - 执行 `git add .` -> `git commit -m "wip: 同步进度"` -> `git push`。
