# 关键技术决策记录 (DECISIONS)

> 记录重要选型原因，防止换电脑或长程开发后重复纠结。

## ADR-001：主从 Agent 协作与 GitHub 状态同步
- **决策**：由 Antigravity 作为主 Agent 负责文件读写、测试验收与 Git 同步；DeepSeek API 通过零依赖脚本 `scripts/ds_agent.py` 作为无状态 Subagent 提供编码、排错与代码审查支持。
- **原因**：不依赖第三方平台，仅用 Python 标准库 + GitHub 即可实现双端 Windows 无缝续跑。
