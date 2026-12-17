# 主从 Agent 协作规范 (AGENTS.md)

本项目采用 **Antigravity（主 Agent）+ DeepSeek API（Subagent）+ GitHub（多端同步）** 模式进行长程开发。

## 1. 会话启动（恢复现场）
每次开始新对话或切换设备后，主 Agent 必须先读取以下文件恢复上下文：
- `.dev_state/HANDOFF.md`
- `.dev_state/TASKS.md`
- `.dev_state/PLAN.md`（需要全局背景时）

## 2. 调度 DeepSeek Subagent（主从工程铁律）
当遇到模块编写、算法设计、疑难报错排查或代码审查时，主 Agent 通过终端调用本地零依赖脚本：
```powershell
python scripts/ds_agent.py --role coder --model flash --effort high --timeout 600 --task-file task.txt --files src/相关文件.ts --out src/目标文件.ts
```
- 默认模型：`deepseek-flash`，默认思考强度：`--effort high`（开启 `thinking`），默认超时：`600s`。
- 可用 `--role`: `coder` | `reviewer` | `architect` | `debugger`

### 主 Agent 必须严格遵守的 5 条防坑铁律
1. **纵向拆小模块，严禁单文件臃肿截断**：每个子任务产出严格控制在 **250~450 行**以内，杜绝触发 `finish_reason=length` 截断后再用补丁文件拼尾巴。
2. **主 Agent 锁死全局布局骨架与 TypeScript 契约**：全屏根插槽定位、主网格骨架、共享 `interface` 由主 Agent 亲自把关并落盘；严禁 Subagent 使用 `as unknown as` 绕过类型检查，严禁私自内联 `<style>` 与外部 CSS 双轨冲突。
3. **有依赖不并行，真实源码作上下文**：凡是有接口或 DOM/CSS 依赖的模块，必须先落盘上游模块并审查通过，再将**完整真实文件**（而非丢失嵌套关系的扁平类名表）作为 `--files` 喂给下游 Subagent。
4. **风格克制精炼，拒绝冗余堆砌**：明确限定 CSS/代码体量预算，要求贴合项目既定视觉风格（CRT + 晶体管 + 像素风），避免过度堆砌几千行冗余样式掩盖核心排版。
5. **交付前必做静态校验与构建验证**：主 Agent 必须执行 `tsc --noEmit`、HTML/CSS 关键容器类名 100% 交叉核对、`vitest run` 与 `vite build` 零警告验证，确认无误后再交付。

## 3. 下线 / 换端交接
每次阶段性结束或用户准备换另一台电脑继续时，主 Agent 必须：
1. 更新 `.dev_state/TASKS.md`（勾选已完成项，记录新拆出的待办）。
2. 更新 `.dev_state/HANDOFF.md`（写明最后设备、最近测试结果、当前卡点、下一步指令）。
3. 提醒用户（或协助执行）`git add`、`git commit`、`git push` 到 GitHub，且**严禁提交 `.env` 或任何密钥**。
