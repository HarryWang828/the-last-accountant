# 任务看板 (TASKS)

## 进行中 (IN PROGRESS)
- [ ] 用户验收最终收口版（V5.5）并确认推送 GitHub / 发布 Release

## 待办 (TODO)
- [ ] 提交推送 V5.4 + V5.5 至 GitHub

## 已完成 (DONE)
- [x] M1~M6 & V2~V5.3：完整 7 天玩法、3D 像素房间、饥饿与 SAN 平衡、5 大结局、8-bit 动态配乐、双轨读物库、3 个冷战彩蛋、居中可拖拽 CRT+晶体管工作台
- [x] V5.4 手机端横竖屏全面 QA 修复 + 第 7 天黑客帝国式终幕重塑（`FinaleCells.ts` + `FinaleTower.ts` + 288p 清晰度与电弧闪白联动）
- [x] V5.5 最终收口 3 项需求全部落地：
  - 右上角统一 ⚙ 齿轮设置入口与像素 CRT 设置面板，拆分为独立 `musicGain` / `sfxGain` 总线（[SoundEngine.ts](file:///d:/the-last-accountant/src/audio/SoundEngine.ts)），分别控制 8-bit 音乐（BGM）与音效（SFX）开关并持久化
  - 标题页新增带像素旋转手机 SVG 图标的「开启重力感应横屏体验」指引条
  - 新建跨周目持久化成就模块 [achievements.ts](file:///d:/the-last-accountant/src/game/achievements.ts) 与展示柜组件 [ArchiveShowcase.ts](file:///d:/the-last-accountant/src/ui/ArchiveShowcase.ts)：结算页与标题页均可查看已解锁与 `???` 未解锁的 5 大结局 + 10 份双轨读物（已解锁读物支持点击重温），进入下一轮循环完整保留前期解锁进度
- [x] 通过 17/17 Vitest、`tsc --noEmit` 与 `vite build` 零警告单文件打包（`dist/index.html`，762.82 KB）
