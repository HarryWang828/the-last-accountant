# 多端交接备忘录 (HANDOFF)

> 每次准备关机、换另一台 Windows 电脑、或新开对话前，请让主 Agent 更新此文件并提交到 GitHub。

- **最后更新设备**：当前 Windows 设备（本机收尾提交）
- **当前所处阶段**：V4.1 完成（完整 7 天线性微恐审单玩法 + 3D 像素化房间与第 7 天数据中心反转 + 物理蒸汽 CRT/晶体管可拖拽工作台 + 隐秘暗格敲管/拧螺丝解谜 + 咖啡 QTE/进食/纸质书/绿植浇水/眼皮动画 + SAN 平衡与提前崩溃结局）
- **最近一次测试/运行结果**：
  - `DeskWorkbench.ts` + `desk.css`（515 行）：27/27 核心选择器 100% 命中、0 外层污染。
  - `npm test`（Vitest）：7/7 自动化测试全部通过。
  - `npm run build`（`tsc --noEmit && vite build`）：零报错、零警告，单文件 `dist/index.html`（665.36 KB，gzip 177.96 KB）。
- **当前卡点 / 注意事项**：
  - 本地 `.env` 与 `dist/`、`node_modules/` 均未提交 GitHub。
  - 换到另一台电脑后执行：
    1. `git pull`
    2. `npm install`
    3. 在根目录新建 `.env` 写入 `DEEPSEEK_API_KEY=...`（不要提交到 GitHub）
    4. 运行 `npm test` 与 `npm run build` 即可重新生成离线单文件 `dist/index.html` 或运行 `npm run dev` 继续开发。
- **下一步明确指令**：
  1. 新设备恢复现场后先验收 V4.1 工作台手感与视觉，再根据试玩反馈打磨其余细节或发布最终单文件版本。
