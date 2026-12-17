# 主从 Agent 协作规范 (AGENTS.md)

本项目采用 **Antigravity（主 Agent）+ DeepSeek API（Subagent）+ GitHub（多端同步）** 模式进行长程开发。

## 1. 会话启动（恢复现场）
每次开始新对话或切换设备后，主 Agent 必须先读取以下文件恢复上下文：
- `.dev_state/HANDOFF.md`
- `.dev_state/TASKS.md`
- `.dev_state/PLAN.md`（需要全局背景时）

## 2. 调度 DeepSeek Subagent
当遇到复杂模块编写、算法设计、疑难报错排查或代码审查时，主 Agent 通过终端调用本地零依赖脚本：
```powershell
python scripts/ds_agent.py --role coder --model chat --task "具体任务描述" --files src/相关文件.py
```
- 可用 `--role`: `coder` | `reviewer` | `architect` | `debugger`
- 可用 `--model`: `chat` (`deepseek-chat`) | `reasoner` (`deepseek-reasoner`)
- **主 Agent 职责**：裁剪最小必要上下文、审查 DeepSeek 输出、将代码写入本地文件、运行测试与构建验证。不要直接盲信输出。

## 3. 下线 / 换端交接
每次阶段性结束或用户准备换另一台电脑继续时，主 Agent 必须：
1. 更新 `.dev_state/TASKS.md`（勾选已完成项，记录新拆出的待办）。
2. 更新 `.dev_state/HANDOFF.md`（写明最后设备、最近测试结果、当前卡点、下一步指令）。
3. 提醒用户（或协助执行）`git add`、`git commit`、`git push` 到 GitHub，且**严禁提交 `.env` 或任何密钥**。
