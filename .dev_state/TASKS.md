# 任务看板 (TASKS)

## 进行中 (IN PROGRESS)
- [ ] 移动端横屏与 PC 端联合复测 V5.5+ 并准备发布 Release

## 待办 (TODO)
- [ ] 如有实机反馈再做微调，否则上传 `dist/index.html` 至 GitHub Releases

## 已完成 (DONE)
- [x] M1~M6 & V2~V5.3：完整 7 天玩法、3D 像素房间、饥饿与 SAN 平衡、5 大结局、8-bit 动态配乐、双轨读物库、3 个冷战彩蛋、居中可拖拽 CRT+晶体管工作台
- [x] V5.4 手机端横竖屏全面 QA 修复 + 第 7 天黑客帝国式终幕重塑（`FinaleCells.ts` + `FinaleTower.ts` + 288p 清晰度与电弧闪白联动）
- [x] V5.5 最终收口 3 项需求全部落地（`SoundEngine.ts` 双总线静音、横屏指引、`achievements.ts` + `ArchiveShowcase.ts` 跨周目成就展示柜）
- [x] V5.5+ 无损合并与新增打磨（基于远端 `63ea2bd` / `v0.5.5`）：
  - 紧密共面 5×3 混凝土蜂巢墙（`FinaleCells.ts`）与第二幕镜头对齐（`FinaleTower.ts`）
  - 终幕玩家错愕剪影 + 第 7 天一醒来全房间红光脉冲警报（`RoomScene.ts` / `base.css` / `main.ts`）
  - 最顺从路线未发现 `CRACK_07` 时的第三幕动态嘲讽分支（`GameUI.ts`）
  - 还原第 3–6 天核算手册完整未缩减条款（`days.ts`，第 7 天过载未改）
  - 第 1 天首次进入工作台 5 步非阻塞引导 + “切勿触碰无关部件”警告（`DeskTutorial.ts` / `GameUI.ts`）
  - URL 调试入口 `?day=1..7(&phase=wake|room|desk&crack=1)`（保留原版 `?preview=finale&act=0..4`）
  - 通过 17/17 Vitest、`tsc --noEmit`、`vite build`（`dist/index.html` 782.75 kB）与 22/22 产物功能交叉核验
