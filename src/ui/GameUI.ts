import {
  AuditDecision,
  CameraStation,
  EndingSummary,
  GamePhase,
  GameState,
  RationTier
} from '../game/types';
import { GameController, RATION_RECOVERY } from '../game/state';
import { InteractiveTarget } from '../scene/RoomScene';
import {
  DeskRenderInput,
  DeskStep,
  DeskTab,
  renderDeskWorkbench
} from './DeskWorkbench';
import {
  renderCoffeeProp,
  renderPlantProp,
  renderRationProp
} from './PixelProps';
import {
  GHOST_FLASH_DURATION_MS,
  getPlantPokeWhisper,
  getPlateSecretNote,
  pickGhostWhisper
} from './DeskEasterEggs';
import {
  getBookCatalog,
  loadArchive,
  resolveEndingId
} from '../game/achievements';
import {
  ARCHIVE_UI_STYLES,
  renderArchiveShowcase,
  renderLandscapeGuide,
  renderSettingsGearButton,
  renderSettingsModal
} from './ArchiveShowcase';
import {
  DESK_TUTORIAL_CSS,
  TUTORIAL_STEPS,
  TutorialStepSpec,
  positionDeskTutorial,
  renderDeskTutorialLayerHtml
} from './DeskTutorial';

export interface UIHooks {
  onStartGame: () => void;
  onFinishWakeUp: () => void;
  onSelectStation: (station: CameraStation) => void;
  onInteractTarget: (target: InteractiveTarget) => void;
  onEatRation: () => void;
  onPickupBook: () => void;
  onCoffeeBrewResult: (success: boolean) => void;
  onDrinkCoffee: () => void;
  onWaterPlant: () => void;
  onEnterDesk: () => void;
  onLeaveDesk: () => void;
  onDeskIntake: () => void;
  onDeskScanStart: () => void;
  onDeskStamp: (decision: AuditDecision) => void;
  onDeskVacuum: () => void;
  onKnockPipe: () => { replied: boolean; message: string };
  onTurnScrew: () => { unlockedNow: boolean; toggledOpen: boolean; isOpen: boolean; message: string };
  onCloseHatch: () => void;
  onHatchTimeout: () => void;
  onSubmitDecision: (decision: AuditDecision) => void;
  onNextDay: () => void;
  onToggleMute: () => boolean;
  onToggleMusic: () => boolean;
  onToggleSfx: () => boolean;
  onResetArchive: () => void;
  getAudioPrefs: () => { musicMuted: boolean; sfxMuted: boolean };
  onPlayClick: () => void;
  onOpenBook: () => void;
  onFinaleNext: () => void;
  onEarlyCollapseReview: () => void;
  onRestartGame: () => void;
}

type RoomModal = 'chute' | 'coffee' | 'plant' | 'book';

const EAT_DURATION_MS = 900;
const QTE_SWEEP_SPEED = 86; // 每秒指针移动的百分比
const QTE_ZONE_MIN = 42;
const QTE_ZONE_MAX = 62;
const PIPE_FLASH_MS = 4500;
const HATCH_MAX_SEC = 10;
const WAKE_OPEN_MS = 1750;
const TOAST_MS = 3400;
const STAMP_SUBMIT_DELAY_MS = 480;

const STATION_LABEL: Record<CameraStation, string> = {
  bed: '床铺',
  room: '房间',
  chute: '投放槽',
  coffee: '咖啡机',
  plant: '绿植',
  desk: '工作台',
  wall: '前墙'
};

const TARGET_LABEL: Record<InteractiveTarget, string> = {
  desk: '工作台',
  chute: '投放槽',
  coffee: '咖啡机',
  plant: '桌角绿植'
};

const RATION_LABEL: Record<RationTier, string> = {
  reduced: '减半营养糊',
  standard: '标准配给（瓶装水 + 预制块）',
  enhanced: '增强配给',
  euphoric: '欣快气雾配给',
  worms: '……疑似蠕动蛋白虫'
};

const RATION_DESC: Record<RationTier, string> = {
  reduced: '回收水半瓶，冷硬营养糊半份。饿不死，也吃不饱。',
  standard: '定量 1 瓶装水 + 无味预制营养块。维持你继续审单的最低燃料。',
  enhanced: '因合规表现而追加的配给。多出的半块营养块，是系统唯一会说的“谢谢”。',
  euphoric: '通风口将同时喷出淡粉欣快气雾，让紧绷的神经暂时松开（本日 SAN 回复提升）。',
  worms: '撕开包装——里面是一团缓慢蠕动的灰白色像素虫子。请照常食用。'
};

interface FinaleAct {
  title: string;
  lines: string[];
}

const FINALE_ACTS: FinaleAct[] = [
  {
    title: '第一幕 · 起床号',
    lines: [
      '07:00。灯亮了。你已经这样醒了很久。',
      '但今天没有人再为你播音——因为今天是第七天。'
    ]
  },
  {
    title: '第二幕 · 电流巨塔与环形蜂巢',
    lines: [
      '前墙轰然升起，深渊中央那座巨大的中空能量塔正咆哮着刺眼的冷蓝电弧。',
      '一圈又一圈的发光办公室紧紧环绕着电流巨塔，向上下延伸至看不见的尽头——每一个隔间里，都有一个伏案盖章的人类。'
    ]
  },
  {
    title: '第三幕 · 你听见的那两声回敲',
    lines: [
      '你以为你偷偷敲响了三下管道、拧开了工作台左下角那颗特意为你松开 2 毫米的螺丝？',
      '那两声回敲，也是我们从管壁扬声器里播放的。',
      '暗格里的【CRACK_07】不是反抗者的接线，它是我们留给你的最后一道测试题——测试你是否还愿意相信自己能撬开什么。',
      '你每一次都拧满了三圈。我们把扭矩曲线完整存档了。'
    ]
  },
  {
    title: '第四幕 · 你的全部读数',
    lines: [
      '样本 7741。七日情绪波动曲线、顺从指数、反叛指数，以及你分给那盆绿植的每一口水。',
      '我们并不恨你。我们只是需要确认：当人类知道自己是数据之后，还剩下多少可以计价的部分。'
    ]
  },
  {
    title: '第五幕 · 最终审计',
    lines: [
      '现在，请合上你的账簿。你的审核报告已经生成。',
      '这不是惩罚，样本 7741。这是归档。',
      '——或者，你还有最后一次签字的机会。'
    ]
  }
];

const FINALE_ACT3_IGNORED: FinaleAct = {
  title: '第三幕 · 从未被撬开的那颗螺丝',
  lines: [
    '顺便一提：工作台左下角那颗为你特意松开 2 毫米的螺丝，你真的一眼都没多看吗？',
    '真空管道里连着敲了三天提示，晨报上的线索几乎就差直接贴在你脸上了。',
    '暗格里的【CRACK_07】甚至没等到你去敲那三下——作为「完美的碳基印章」，你连一点点多余的好奇心都没有。',
    '……说真的，你到底是怎么忍住不去拧一下的？算了，这也省了我们不少算力。'
  ]
};

function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 把 [删节] 之类的括号内容渲染为被黑墨涂掉的像素块 */
function renderPageText(text: string): string {
  const safe = escapeHtml(text);
  return safe
    .replace(/\[[^\]]{1,28}\]/g, (m) => `<span class="ink-redact">${m.slice(1, -1)}</span>`)
    .replace(/█+/g, (m) => `<span class="ink-redact">${m}</span>`);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

const GAME_UI_STYLES = `
* { box-sizing: border-box; }
.ui-frame {
  position: fixed; inset: 0; z-index: 40; pointer-events: none;
  font-family: "Courier New", ui-monospace, monospace;
  font-size: 13px; line-height: 1.55; color: #c3e8cd;
  text-shadow: 0 0 6px rgba(75, 255, 140, 0.18);
}
.ui-frame button {
  pointer-events: auto; cursor: pointer; font: inherit; color: #b9ffd0;
  background: rgba(10, 26, 18, 0.92); border: 2px solid #2f6b46;
  padding: 7px 12px; transition: background 120ms, border-color 120ms, color 120ms;
}
.ui-frame button:hover:not([disabled]) { background: #163b28; border-color: #4bff8c; color: #eafff0; }
.ui-frame button:active:not([disabled]) { transform: translateY(1px); }
.ui-frame button[disabled] { opacity: 0.35; filter: grayscale(1); cursor: not-allowed; }
.btn-primary { background: #14402a !important; border-color: #4bff8c !important; color: #ccffdc !important; font-weight: bold; }
.btn-danger { background: #3d1013 !important; border-color: #ff4545 !important; color: #ffd0d0 !important; font-weight: bold; }
.btn-big { padding: 12px 22px; font-size: 15px; letter-spacing: 0.12em; }

/* ---------- HUD ---------- */
.slot-hud { position: absolute; top: 0; left: 0; right: 0; padding: 10px 14px; }
.hud-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 14px;
  background: linear-gradient(180deg, rgba(6, 18, 12, 0.92), rgba(6, 18, 12, 0.55));
  border: 1px solid #23472f; padding: 8px 12px;
}
.hud-left { display: flex; flex-direction: column; }
.hud-cell { color: #4bff8c; font-weight: bold; letter-spacing: 0.16em; }
.hud-day { color: #8fc4a0; font-size: 11px; }
.hud-meters { display: flex; gap: 12px; }
.meter { width: 108px; font-size: 10px; color: #9bd0ab; }
.meter .track { display: block; height: 7px; margin-top: 3px; background: #0d2116; border: 1px solid #244a31; }
.meter .track i { display: block; height: 100%; }
.meter.san .track i { background: #4bff8c; }
.meter.hunger .track i { background: #f0a94d; }
.meter.comp .track i { background: #7fb6ff; }
.meter.rebel .track i { background: #ff6b6b; }
.room-dock button.is-urgent { border-color: #f0a94d !important; color: #ffe4b5 !important; box-shadow: 0 0 12px rgba(240, 169, 77, 0.35); }
.hud-right { display: flex; align-items: center; gap: 8px; }
.hud-right button { font-size: 11px; padding: 4px 9px; }
.hud-ration { font-size: 11px; color: #e6c07a; }

/* ---------- 房间层 ---------- */
.room-layer { position: absolute; inset: 0; }
.room-banner {
  position: absolute; top: 78px; right: 16px; font-size: 11px; color: #8fc4a0;
  background: rgba(6, 18, 12, 0.8); border-left: 2px solid #2f6b46; padding: 3px 10px;
}
.station-row { position: absolute; top: 76px; left: 14px; display: flex; flex-wrap: wrap; gap: 6px; max-width: 56vw; }
.station-btn { font-size: 11px !important; padding: 4px 8px !important; }
.station-btn.is-active { border-color: #4bff8c !important; color: #ccffdc !important; background: #143726 !important; }
.room-dock { position: absolute; left: 0; right: 0; bottom: 26px; display: flex; justify-content: center; gap: 10px; }
.room-dock button { pointer-events: auto; min-width: 128px; }
.room-tip { position: absolute; left: 0; right: 0; bottom: 8px; text-align: center; font-size: 10px; color: #5f8d70; letter-spacing: 0.1em; }
.slot-hover { position: absolute; left: 0; right: 0; bottom: 82px; display: flex; justify-content: center; }
.hover-hint {
  padding: 4px 12px; background: rgba(6, 18, 12, 0.88); border: 1px solid #3f8b5c;
  color: #9fe8b8; font-size: 11px; letter-spacing: 0.12em;
}

/* ---------- 开场标题 ---------- */
.title-screen {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 10px; text-align: center;
  background: radial-gradient(circle at 50% 45%, rgba(10, 28, 18, 0.55), rgba(2, 6, 4, 0.92));
  pointer-events: none;
}
.title-screen h1 { margin: 0; font-size: 38px; letter-spacing: 0.24em; color: #4bff8c; text-shadow: 0 0 22px rgba(75, 255, 140, 0.45); }
.title-screen h2 { margin: 0; font-size: 13px; letter-spacing: 0.42em; color: #6fb98a; }
.title-screen .ver { margin: 4px 0 8px; font-size: 11px; color: #48705a; letter-spacing: 0.2em; }
.title-screen .title-lines { list-style: none; margin: 0 0 16px; padding: 0; font-size: 12px; color: #93bd9f; max-width: 460px; }
.title-screen .title-lines li { margin: 3px 0; }
.title-screen .title-foot { margin-top: 14px; font-size: 10px; color: #3f6650; letter-spacing: 0.16em; }

/* ---------- 07:00 晨报终端 ---------- */
.morning-terminal {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: min(700px, 92vw); max-height: 88vh; overflow: auto;
  background: #06120b; border: 2px solid #2f6b46;
  box-shadow: 0 0 0 4px rgba(9, 20, 14, 0.9), 0 0 60px rgba(75, 255, 140, 0.14);
  padding: 16px 18px;
}
.mt-top { display: flex; align-items: center; gap: 16px; padding-bottom: 10px; border-bottom: 1px solid #1e3a28; flex-wrap: wrap; }
.mt-clock { font-size: 40px; font-weight: bold; color: #4bff8c; letter-spacing: 0.1em; text-shadow: 0 0 18px rgba(75, 255, 140, 0.5); }
.mt-tags { display: flex; flex-direction: column; }
.mt-cell { color: #d9ffd0; letter-spacing: 0.22em; font-size: 13px; }
.mt-day { color: #7fae8f; font-size: 11px; }
.mt-lamps { margin-left: auto; display: flex; flex-direction: column; gap: 5px; }
.lamp { display: flex; align-items: center; gap: 7px; font-size: 11px; color: #8fb99c; }
.lamp i { width: 9px; height: 9px; background: #1d3324; border: 1px solid #2f6b46; display: inline-block; }
.lamp.is-on i, .lamp.tier-enhanced i, .lamp.tier-euphoric i { background: #4bff8c; box-shadow: 0 0 8px #4bff8c; }
.lamp.tier-worms i, .lamp.tier-reduced i { background: #e6b85c; box-shadow: 0 0 8px #e6b85c; }

.mt-mid { padding: 12px 0; }
.mt-broadcast { border: 1px solid #1e3a28; background: rgba(10, 30, 18, 0.6); padding: 10px 12px; }
.mt-tag { display: inline-block; font-size: 10px; letter-spacing: 0.18em; color: #4bff8c; border: 1px solid #2f6b46; padding: 1px 6px; margin-bottom: 8px; }
.wave-bars { display: flex; align-items: flex-end; gap: 3px; height: 26px; margin-bottom: 8px; }
.wave-bars i {
  display: block; width: 4px; height: 6px; background: #4bff8c;
  animation: waveBar 900ms ease-in-out infinite alternate;
}
@keyframes waveBar {
  0% { height: 4px; opacity: 0.55; }
  100% { height: 24px; opacity: 1; }
}
.mt-ai-line { margin: 0; color: #bfeece; font-size: 12.5px; }
.monologue-list { list-style: none; margin: 12px 0 0; padding: 0; }
.monologue-list li {
  position: relative; margin: 7px 0; padding: 7px 12px 7px 16px;
  background: rgba(14, 34, 22, 0.7); border-left: 3px solid #2f6b46;
  color: #a9d8b8; font-size: 12.5px;
}
.monologue-list li.is-clue {
  background: rgba(68, 48, 12, 0.72); border-left: 4px solid #ffd166;
  color: #ffe394; font-weight: 700; text-shadow: 0 0 8px rgba(255, 209, 102, 0.35);
}
.mt-bottom { display: flex; align-items: center; gap: 12px; padding-top: 12px; border-top: 1px solid #1e3a28; }
.mt-hint { font-size: 10px; color: #46705a; letter-spacing: 0.14em; }

/* ---------- 休眠过渡 ---------- */
.sleep-screen { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
.sleep-text { color: #2c6b45; letter-spacing: 0.3em; font-size: 13px; }

/* ---------- 每日结算 ---------- */
.summary-card {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: min(620px, 92vw); max-height: 86vh; overflow: auto;
  background: #06120b; border: 2px solid #2f6b46; padding: 18px;
  box-shadow: 0 0 0 4px rgba(9, 20, 14, 0.9), 0 0 50px rgba(75, 255, 140, 0.12);
}
.summary-head { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #1e3a28; padding-bottom: 10px; }
.summary-head h2 { margin: 0; font-size: 15px; color: #4bff8c; letter-spacing: 0.14em; }
.grade {
  font-size: 34px; font-weight: bold; line-height: 1; padding: 4px 14px;
  border: 2px solid #4bff8c; color: #4bff8c; text-shadow: 0 0 16px rgba(75, 255, 140, 0.6);
}
.grade-C, .grade-D { border-color: #ff4545; color: #ff4545; text-shadow: 0 0 16px rgba(255, 69, 69, 0.5); }
.grade-B { border-color: #e6b85c; color: #e6b85c; text-shadow: none; }
.summary-stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 18px; margin: 14px 0; }
.summary-stats > div { display: flex; justify-content: space-between; border-bottom: 1px dashed #1c3527; padding: 3px 0; }
.summary-stats dt { color: #7fae8f; font-size: 12px; margin: 0; }
.summary-stats dd { margin: 0; color: #d5ffe2; }
.summary-note { margin: 6px 0; font-size: 12px; color: #e6c07a; }
.ai-comment { margin: 12px 0 16px; padding: 9px 12px; background: rgba(14, 34, 22, 0.7); border-left: 3px solid #2f6b46; font-size: 12.5px; color: #a9d8b8; }

/* ---------- 工作台外壳（默认绝对居中 + 支持顶栏拖拽） ---------- */
.slot-desk {
  position: fixed; inset: 0; z-index: 45;
  display: flex; align-items: center; justify-content: center;
  padding: 16px; background: rgba(3, 8, 5, 0.56);
  pointer-events: auto;
}
.overload-bar {
  position: absolute; top: 66px; left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: 14px; padding: 6px 18px;
  background: rgba(60, 8, 8, 0.92); border: 2px solid #ff4545; color: #ffc9c9;
  font-size: 12px; letter-spacing: 0.12em;
  animation: overloadPulse 700ms steps(2, end) infinite;
}
@keyframes overloadPulse { 0% { opacity: 1; } 100% { opacity: 0.55; } }
.pipe-flash-slot { position: absolute; left: 0; right: 0; bottom: 110px; display: flex; justify-content: center; }
.pipe-flash {
  max-width: min(620px, 88vw); padding: 8px 14px; font-size: 12px;
  background: rgba(6, 18, 12, 0.94); border: 2px solid #e6b85c; color: #ffe3ad;
}

/* ---------- 弹窗 ---------- */
.slot-modal { position: absolute; inset: 0; z-index: 65; pointer-events: none; }
.slot-overlay { position: fixed; inset: 0; z-index: 80; pointer-events: none; }
.modal-backdrop { position: absolute; inset: 0; z-index: 1; background: rgba(2, 8, 5, 0.76); pointer-events: auto; }
.modal-card {
  position: absolute; z-index: 2; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: min(580px, 94vw); max-height: 88vh; overflow: auto;
  background: #08130d; border: 2px solid #2f6b46; padding: 18px;
  box-shadow: 0 0 0 4px rgba(9, 20, 14, 0.9), 0 0 46px rgba(75, 255, 140, 0.14);
  pointer-events: auto;
}
.modal-card h3 { margin: 0 0 12px; font-size: 14px; color: #4bff8c; letter-spacing: 0.14em; }
.modal-card p { font-size: 12.5px; }
.modal-card .modal-foot { margin-top: 14px; display: flex; justify-content: flex-end; }

/* 像素风建模通用舞台与动画 */
.pixel-prop { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
.pixel-prop .px-worm { animation: wormWiggle 720ms ease-in-out infinite alternate; transform-box: fill-box; transform-origin: center; }
.pixel-prop .px-mist { animation: mistRise 1.8s ease-in-out infinite; }
.pixel-prop .px-steam { animation: steamFloat 1.5s ease-in-out infinite; }
.pixel-prop .px-bubble { animation: bubblePop 900ms steps(2, end) infinite; }
.pixel-prop .px-pour { animation: pourPulse 320ms linear infinite alternate; }
.pixel-prop .px-drop { animation: dropFall 680ms ease-in infinite; }
@keyframes mistRise { 0%, 100% { opacity: 0.35; transform: translateY(2px); } 50% { opacity: 1; transform: translateY(-3px); } }
@keyframes steamFloat { 0%, 100% { opacity: 0.3; transform: translateY(2px); } 50% { opacity: 0.95; transform: translateY(-3px); } }
@keyframes bubblePop { 0% { opacity: 0.35; } 100% { opacity: 1; } }
@keyframes pourPulse { 0% { opacity: 0.7; } 100% { opacity: 1; } }
@keyframes dropFall { 0% { opacity: 0; transform: translateY(-5px); } 35% { opacity: 1; } 100% { opacity: 0; transform: translateY(8px); } }

/* 投放槽 */
.ration-box { display: flex; gap: 14px; align-items: center; border: 1px solid #1e3a28; background: rgba(12, 30, 20, 0.65); padding: 10px 12px; margin-bottom: 10px; }
.ration-visual { flex: 0 0 112px; width: 112px; height: 84px; display: flex; align-items: center; justify-content: center; border: 1px solid #23472f; background: #07120c; padding: 4px; }
.ration-recovery { margin-top: 5px; font-size: 11px; color: #7dffab; letter-spacing: 0.04em; }
@keyframes wormWiggle { 0% { transform: translateX(-2px) scaleX(0.92); } 100% { transform: translateX(2px) scaleX(1.08); } }
.ration-name { color: #d5ffe2; font-size: 13px; margin-bottom: 4px; }
.ration-desc { margin: 0; color: #8fb99c; font-size: 12px; }
.eating-progress { display: none; margin-top: 12px; }
.eating-progress.is-active { display: block; }
.eat-track { height: 10px; background: #0d2116; border: 1px solid #244a31; }
.eat-fill { display: block; height: 100%; background: linear-gradient(90deg, #2f6b46, #4bff8c); transition: width 90ms linear; }
.eat-stages { display: flex; justify-content: space-between; margin-top: 5px; font-size: 11px; color: #46705a; }
.eat-stages span.is-on { color: #4bff8c; text-shadow: 0 0 10px rgba(75, 255, 140, 0.5); }
.chute-book {
  margin-top: 14px; display: flex; align-items: center; gap: 12px;
  border: 1px solid #e6b85c; background: rgba(38, 30, 10, 0.5); padding: 10px 12px;
}
.chute-book-cover { width: 34px; height: 46px; background: #6b3a2e; border: 2px solid #a8734f; box-shadow: 3px 3px 0 rgba(0, 0, 0, 0.4); }
.chute-book-meta { display: flex; flex-direction: column; flex: 1 1 auto; }
.chute-book-meta strong { color: #ffe3ad; font-size: 12.5px; }
.chute-book-meta span { font-size: 11px; color: #b99f6b; }

/* 咖啡机 QTE */
.coffee-qte-bar {
  position: relative; height: 52px; margin: 16px 0 8px;
  background: #0a1a12; border: 2px solid #2f6b46; overflow: hidden;
}
.qte-zone { position: absolute; top: 0; bottom: 0; background: rgba(75, 255, 140, 0.22); border-left: 2px dashed #4bff8c; border-right: 2px dashed #4bff8c; }
.qte-needle { position: absolute; top: 0; bottom: 0; width: 3px; background: #ff4545; box-shadow: 0 0 10px #ff4545; transform: translateX(-50%); }
.qte-scale span { position: absolute; bottom: 2px; font-size: 9px; color: #6f9f80; }
.qte-readout { font-size: 12px; color: #e6c07a; }
.coffee-cup { display: flex; align-items: center; gap: 14px; margin: 8px 0 12px; }
.coffee-visual { flex: 0 0 108px; width: 108px; height: 80px; border: 1px solid #23472f; background: #07120c; padding: 4px; position: relative; overflow: hidden; }
.coffee-qte-head { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
.coffee-stack { display: flex; flex-direction: column; gap: 8px; }
.coffee-stack button { width: 100%; }

/* 绿植 */
.plant-visual {
  width: 118px; height: 104px; margin: 4px auto 10px; position: relative;
  display: flex; align-items: center; justify-content: center;
  border: 1px solid #23472f; background: #07120c; padding: 4px; cursor: pointer;
  transition: transform 140ms ease;
}
.plant-visual.is-poked { transform: rotate(-4deg) scale(1.04); }
.plant-whisper {
  margin: 0 0 8px; text-align: center; font-size: 11px; color: #ffe3ad;
  font-style: italic; opacity: 0.92;
}
/* 屏幕边缘幽灵余光（260ms 极短暂闪现，绝不阻挡操作） */
.ghost-whisper {
  position: fixed; right: 16px; bottom: 16px; z-index: 65; pointer-events: none;
  font-size: 11px; letter-spacing: 0.08em; color: rgba(140, 255, 185, 0.52);
  text-shadow: 0 0 8px rgba(75, 255, 140, 0.35); opacity: 0; transition: opacity 90ms linear;
}
.ghost-whisper.is-flash { opacity: 1; }
.plant-obs { color: #a9d8b8; }
.plant-quote {
  margin: 12px 0 0; padding: 10px 12px; font-size: 12.5px; color: #d5ffe2;
  background: rgba(14, 34, 22, 0.7); border-left: 3px solid #4bff8c;
}

/* 纸质书 */
.book-shelf { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.book-chip { font-size: 11px !important; padding: 4px 8px !important; }
.book-chip.is-active { border-color: #e6b85c !important; color: #ffe3ad !important; }
.paper-book-spread {
  display: flex; align-items: stretch; text-shadow: none;
  background: #ebe0c2; color: #161008; border: 2px solid #6d5a35;
  box-shadow: inset 0 0 36px rgba(120, 90, 40, 0.25);
}
.book-page {
  flex: 1 1 0; min-height: 230px; padding: 14px 16px; font-size: 12.5px; font-weight: 600; line-height: 1.8;
  color: #161008; text-shadow: none;
  background-image: repeating-linear-gradient(180deg, rgba(120, 90, 40, 0.06) 0 2px, transparent 2px 7px);
  white-space: pre-wrap;
}
.book-page.left { box-shadow: inset -16px 0 18px -12px rgba(60, 40, 10, 0.85); }
.book-page.right { box-shadow: inset 16px 0 18px -12px rgba(60, 40, 10, 0.85); }
.book-spine { width: 7px; background: linear-gradient(90deg, rgba(60, 40, 10, 0.6), rgba(0, 0, 0, 0.18), rgba(60, 40, 10, 0.6)); }
.ink-redact { background: #15120c; color: #15120c; padding: 0 4px; }
.book-nav { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; gap: 10px; }
.book-page-num { font-size: 11px; color: #b99f6b; }

/* ---------- 终幕电影底部字幕 / 气体 / 崩溃 / 结局 ---------- */
.finale-stage {
  position: absolute; inset: 0; display: flex; align-items: flex-end; justify-content: center;
  padding: 0 14px max(12px, env(safe-area-inset-bottom)); pointer-events: none;
}
.finale-stage::before {
  content: ''; position: fixed; top: 0; left: 0; right: 0; height: 7dvh;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.86), rgba(0, 0, 0, 0)); pointer-events: none;
}
.finale-card {
  width: min(860px, 96vw);
  display: flex; align-items: flex-end; justify-content: space-between; gap: 14px;
  background: linear-gradient(180deg, rgba(4, 12, 18, 0.72), rgba(2, 7, 11, 0.92));
  border-top: 1px solid rgba(94, 224, 255, 0.45);
  border-bottom: 1px solid rgba(94, 224, 255, 0.22);
  padding: 12px 18px;
  box-shadow: 0 -10px 36px rgba(0, 0, 0, 0.72);
  pointer-events: auto;
}
.finale-text-col { flex: 1 1 auto; min-width: 0; }
.finale-act { font-size: 11px; letter-spacing: 0.22em; color: #7be8ff; margin-bottom: 4px; text-transform: uppercase; }
.finale-lines p { margin: 3px 0; font-size: 13px; line-height: 1.5; color: #e2fff0; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.95); }
.finale-ctrl-col { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
.finale-dots { display: flex; gap: 6px; margin: 0; }
.finale-dots i { width: 14px; height: 3px; background: #1e3b46; display: block; }
.finale-dots i.is-done { background: #3b99b0; }
.finale-dots i.is-on { background: #7be8ff; box-shadow: 0 0 8px #7be8ff; }
.finale-ctrl-col .btn-big { padding: 7px 14px; font-size: 12px; letter-spacing: 0.08em; white-space: nowrap; }

.gas-reset { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
.gas-veil {
  position: absolute; inset: 0;
  background: radial-gradient(circle at 50% 60%, rgba(184, 242, 230, 0.35), rgba(3, 12, 10, 0.9));
  animation: gasBreath 2.4s ease-in-out infinite alternate;
}
@keyframes gasBreath { 0% { opacity: 0.45; } 100% { opacity: 0.95; } }
.gas-text {
  position: relative; text-align: center; max-width: min(560px, 90vw); padding: 18px 24px;
  background: rgba(3, 14, 12, 0.86); border: 1px solid rgba(184, 242, 230, 0.55);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.78), 0 0 28px rgba(184, 242, 230, 0.16);
}
.gas-text h2 { margin: 0 0 8px; color: #f2fffc; letter-spacing: 0.22em; font-size: 18px; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.9); }
.gas-text p { margin: 0 0 12px; color: #dcf9f2; font-size: 13px; font-weight: 600; line-height: 1.6; text-shadow: 0 1px 6px rgba(0, 0, 0, 0.9); }
.gas-dots i { display: inline-block; width: 8px; height: 8px; margin: 0 4px; background: #b8f2e6; animation: gasDot 1.2s ease-in-out infinite; }
.gas-dots i:nth-child(2) { animation-delay: 0.2s; }
.gas-dots i:nth-child(3) { animation-delay: 0.4s; }
@keyframes gasDot { 0%, 100% { opacity: 0.2; } 50% { opacity: 1; } }

.early-collapse { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: radial-gradient(circle at 50% 50%, rgba(70, 6, 6, 0.9), rgba(10, 0, 0, 0.97)); }
.alarm-card { width: min(600px, 92vw); border: 3px solid #ff4545; background: rgba(20, 2, 2, 0.94); padding: 24px; text-align: center; box-shadow: 0 0 80px rgba(255, 20, 20, 0.35); }
.alarm-card h2 { margin: 0 0 12px; color: #ff7a7a; letter-spacing: 0.2em; font-size: 20px; animation: overloadPulse 900ms steps(2, end) infinite; }
.alarm-card p { color: #ffd0d0; font-size: 13px; }
.alarm-card button { margin-top: 14px; background: #3d1013 !important; border-color: #ff4545 !important; color: #ffd0d0 !important; }

.ending-card {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: min(660px, 94vw); max-height: 90vh; overflow: auto;
  background: #06120b; border: 2px solid #2f6b46; padding: 20px;
  box-shadow: 0 0 0 4px rgba(9, 20, 14, 0.9), 0 0 60px rgba(75, 255, 140, 0.12);
}
.ending-card.is-collapse { border-color: #ff4545; box-shadow: 0 0 0 4px rgba(20, 2, 2, 0.9), 0 0 60px rgba(255, 69, 69, 0.24); }
.ending-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; border-bottom: 1px solid #1e3a28; padding-bottom: 12px; }
.ending-head h2 { margin: 0 0 4px; font-size: 17px; color: #4bff8c; letter-spacing: 0.14em; }
.ending-card.is-collapse .ending-head h2 { color: #ff7a7a; }
.ending-class { font-size: 11px; color: #7fae8f; letter-spacing: 0.14em; }
.ending-grade { font-size: 46px; font-weight: bold; line-height: 1; padding: 6px 16px; border: 2px solid #4bff8c; color: #4bff8c; text-shadow: 0 0 18px rgba(75, 255, 140, 0.55); }
.ending-grade.grade-C, .ending-grade.grade-F { border-color: #ff4545; color: #ff4545; text-shadow: 0 0 18px rgba(255, 69, 69, 0.5); }
.ending-grade.grade-B, .ending-grade.grade-A { border-color: #e6b85c; color: #e6b85c; text-shadow: none; }
.ending-stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 18px; margin: 14px 0; }
.ending-stats > div { display: flex; justify-content: space-between; border-bottom: 1px dashed #1c3527; padding: 3px 0; }
.ending-stats dt { color: #7fae8f; font-size: 12px; margin: 0; }
.ending-stats dd { margin: 0; color: #d5ffe2; }
.ending-verdict { margin: 12px 0; padding: 10px 12px; background: rgba(14, 34, 22, 0.7); border-left: 3px solid #2f6b46; font-size: 12.5px; color: #a9d8b8; }
.ending-highlights { margin: 0 0 18px; padding-left: 18px; font-size: 12px; color: #9bc9aa; }
.ending-highlights li { margin: 4px 0; }

/* ---------- Toast ---------- */
.toast-layer { position: absolute; left: 0; right: 0; bottom: 108px; display: flex; justify-content: center; z-index: 50; }
.toast {
  max-width: min(640px, 88vw); padding: 9px 16px; font-size: 12.5px;
  background: rgba(6, 18, 12, 0.95); border: 2px solid #2f6b46; color: #bfe8cd;
  opacity: 0; transform: translateY(10px); transition: opacity 220ms, transform 220ms;
}
.toast.is-visible { opacity: 1; transform: translateY(0); }
.toast.tone-warn { border-color: #e6b85c; color: #ffe3ad; }
.toast.tone-rebel { border-color: #ff4545; color: #ffc7c7; }
.toast.tone-good { border-color: #4bff8c; color: #ccffdc; }

/* ---------- 双层眼皮幕布 ---------- */
.eyelid-curtain { position: absolute; inset: 0; z-index: 90; pointer-events: none; overflow: hidden; }
.eyelid-top, .eyelid-bottom { position: absolute; left: 0; right: 0; height: 52%; background: #000; }
.eyelid-top { top: 0; transform: translateY(-101%); transition: transform 1.25s cubic-bezier(0.5, 0, 0.6, 1); }
.eyelid-bottom { bottom: 0; transform: translateY(101%); transition: transform 1.25s cubic-bezier(0.5, 0, 0.6, 1); }
.eyelid-curtain.is-closing .eyelid-top,
.eyelid-curtain.is-closing .eyelid-bottom { transform: translateY(0); }
.eyelid-curtain.is-opening .eyelid-top { animation: eyelidTopOpen 1.7s ease-out forwards; }
.eyelid-curtain.is-opening .eyelid-bottom { animation: eyelidBottomOpen 1.7s ease-out forwards; }
@keyframes eyelidTopOpen {
  0% { transform: translateY(0); }
  10% { transform: translateY(-3%); }
  16% { transform: translateY(0); }
  24% { transform: translateY(-5.5%); }
  100% { transform: translateY(-101%); }
}
@keyframes eyelidBottomOpen {
  0% { transform: translateY(0); }
  10% { transform: translateY(3%); }
  16% { transform: translateY(0); }
  24% { transform: translateY(5.5%); }
  100% { transform: translateY(101%); }
}
.eyelid-caption {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
  color: #2c6b45; letter-spacing: 0.3em; font-size: 13px; opacity: 0;
  transition: opacity 500ms ease; white-space: nowrap;
}
.eyelid-curtain.is-closing .eyelid-caption { opacity: 1; transition-delay: 900ms; }

/* ---------- 移动端横屏优先响应式适配 ---------- */
@media (max-height: 540px), (max-width: 960px) {
  .ui-frame { font-size: 11.5px; line-height: 1.4; }
  .btn-big { padding: 8px 14px; font-size: 12.5px; letter-spacing: 0.08em; }
  .slot-hud { padding: max(4px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) 0 max(8px, env(safe-area-inset-left)); }
  .hud-bar { padding: 4px 8px; gap: 8px; }
  .hud-cell { font-size: 10.5px; letter-spacing: 0.1em; }
  .hud-day { font-size: 9.5px; }
  .hud-meters { gap: 7px; }
  .meter { width: 70px; font-size: 9px; }
  .meter .track { height: 5px; margin-top: 2px; }
  .hud-ration { display: none; }
  .hud-right { gap: 5px; }
  .hud-right button { font-size: 10px; padding: 3px 7px; }

  .room-banner { top: 48px; right: 10px; font-size: 10px; padding: 2px 8px; }
  .station-row { top: 46px; left: 10px; gap: 4px; max-width: 66vw; }
  .station-btn { font-size: 10px !important; padding: 3px 6px !important; }
  .room-dock { bottom: max(18px, env(safe-area-inset-bottom) + 12px); gap: 6px; padding: 0 8px; }
  .room-dock button { min-width: 0; padding: 6px 10px; font-size: 11px; }
  .room-tip { bottom: 2px; font-size: 9px; }
  .slot-hover { bottom: 58px; }
  .toast-layer { bottom: 62px; }
  .toast { padding: 6px 12px; font-size: 11px; }

  .title-screen { gap: 5px; padding: 8px; }
  .title-screen h1 { font-size: 24px; letter-spacing: 0.18em; }
  .title-screen h2 { font-size: 10.5px; letter-spacing: 0.28em; }
  .title-screen .ver { margin: 2px 0 4px; font-size: 10px; }
  .title-screen .title-lines { margin: 0 0 8px; font-size: 11px; }
  .title-screen .title-foot { margin-top: 6px; font-size: 9.5px; }

  .morning-terminal,
  .summary-card,
  .modal-card,
  .ending-card {
    width: min(680px, 94vw);
    max-height: 92dvh;
    padding: 10px 14px;
  }
  .mt-top { gap: 10px; padding-bottom: 6px; }
  .mt-clock { font-size: 26px; }
  .mt-mid { padding: 6px 0; }
  .mt-broadcast { padding: 6px 10px; }
  .wave-bars { height: 16px; margin-bottom: 4px; }
  .monologue-list { margin-top: 6px; }
  .monologue-list li { margin: 4px 0; padding: 4px 10px; font-size: 11px; }
  .mt-bottom { padding-top: 8px; }

  .modal-card h3 { margin: 0 0 8px; font-size: 12.5px; }
  .modal-card p { font-size: 11px; margin: 4px 0; }
  .modal-card .modal-foot { margin-top: 8px; }
  .ration-box { padding: 7px 9px; gap: 10px; margin-bottom: 8px; }
  .ration-visual { flex-basis: 88px; width: 88px; height: 66px; }
  .coffee-visual { flex-basis: 84px; width: 84px; height: 62px; }
  .coffee-qte-bar { height: 36px; margin: 8px 0 5px; }
  .plant-visual { width: 92px; height: 80px; margin: 2px auto 6px; }
  .book-page { min-height: 120px; padding: 8px 10px; font-size: 11px; line-height: 1.5; }
  .book-nav { margin-top: 8px; }

  .summary-stats, .ending-stats { gap: 4px 12px; margin: 8px 0; }
  .grade { font-size: 24px; padding: 3px 10px; }
  .ending-grade { font-size: 30px; padding: 4px 12px; }
  .ai-comment, .ending-verdict { margin: 6px 0 8px; padding: 6px 10px; font-size: 11px; }
  .ending-highlights { margin-bottom: 10px; font-size: 11px; }

  .finale-stage { padding: 0 10px max(8px, env(safe-area-inset-bottom)); }
  .finale-card { padding: 8px 12px; gap: 10px; }
  .finale-act { font-size: 10px; margin-bottom: 2px; }
  .finale-lines p { font-size: 11.5px; line-height: 1.4; margin: 2px 0; }
}

/* ---------- 手机竖屏防溢出与防重叠兜底 ---------- */
@media (max-width: 600px) and (orientation: portrait) {
  .hud-bar {
    flex-wrap: wrap;
    align-items: center;
    gap: 5px 6px;
    padding: 6px 8px;
  }
  .hud-left { flex: 1 1 auto; min-width: 0; }
  .hud-right { flex: 0 0 auto; margin-left: auto; gap: 4px; }
  .hud-meters {
    order: 3;
    flex: 1 1 100%;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 5px;
  }
  .meter { width: auto; min-width: 0; font-size: 9px; }
  .station-row {
    top: calc(max(4px, env(safe-area-inset-top)) + 74px);
    left: 8px;
    right: 8px;
    max-width: none;
    gap: 4px;
  }
  .room-banner {
    top: calc(max(4px, env(safe-area-inset-top)) + 132px);
    left: 8px;
    right: auto;
    font-size: 10px;
    padding: 2px 8px;
  }
  .room-dock { gap: 5px; padding: 0 6px; }
  .room-dock button { flex: 1 1 0; padding: 6px 4px; font-size: 10px; white-space: nowrap; }
}
`;

export class GameUI {
  private root: HTMLElement;
  private appEl: HTMLElement;
  private controller: GameController;
  private hooks: UIHooks;

  private state: GameState;
  private lastPhase: GamePhase;

  private hudSlot!: HTMLElement;
  private stageSlot!: HTMLElement;
  private hoverSlot!: HTMLElement;
  private modalSlot!: HTMLElement;
  private toastEl!: HTMLElement;
  private ghostEl!: HTMLElement;
  private curtainEl!: HTMLElement;
  private curtainCaption!: HTMLElement;

  private hoveredTarget: InteractiveTarget | null = null;
  private activeModal: RoomModal | null = null;
  private settingsOpen = false;
  private archiveModalOpen = false;
  private archiveBookId: string | null = null;
  private tutorialLayer: HTMLElement | null = null;
  private tutorialDismissed = false;
  private tutorialManualDone = false;
  private tutorialWarningDone = false;
  private bookModalId: string | null = null;
  private bookSpreadIndex = 0;

  private muted = false;
  private toastTimer = 0;
  private wakeOpenTimer = 0;
  private plantDripTimer = 0;
  private plantDripping = false;
  private plantPokeCount = 0;
  private plantWhisper = '';
  private plateTapCount = 0;
  private ghostInterval = 0;
  private ghostHideTimer = 0;
  private stampAnimPending = false;

  private eating = false;
  private eatStartTs = 0;
  private eatRaf = 0;
  private eatPct = 0;

  private qteRunning = false;
  private qtePos = 0;
  private qteDir = 1;
  private qteRaf = 0;
  private qteLastTs = 0;

  private deskStep: DeskStep = 'await_intake';
  private pendingDecision: AuditDecision | null = null;
  private deskTab: DeskTab = 'manual';
  private deskActiveBookId: string | null = null;
  private deskBusy = false;
  private deskVoucherKey = '';
  private pipeFlash: { text: string; tone: 'idle' | 'warn' | 'rebel' | 'bad' } | null = null;
  private pipeFlashTimer = 0;
  private hatchRemainSec: number | null = null;
  private hatchInterval = 0;
  private lastHatchOpen = false;
  private playHatchAnim = false;
  private auditFeedback: { text: string; tone: 'good' | 'bad' | 'rebel' } = {
    text: '',
    tone: 'good'
  };
  private finaleStepIndex = 0;

  // 工作台机箱拖拽状态（支持鼠标 & 触屏 Pointer Events）
  private deskOffsetX = 0;
  private deskOffsetY = 0;
  private deskDragging = false;
  private deskDragStartX = 0;
  private deskDragStartY = 0;
  private deskDragBaseX = 0;
  private deskDragBaseY = 0;

  private timers: number[] = [];

  constructor(
    root: HTMLElement,
    appEl: HTMLElement,
    controller: GameController,
    hooks: UIHooks
  ) {
    this.root = root;
    this.appEl = appEl;
    this.controller = controller;
    this.hooks = hooks;
    this.state = controller.getState();
    this.lastPhase = this.state.phase;
    this.deskVoucherKey = this.voucherKeyOf(this.state);

    this.appEl.classList.add('game-ui-mounted');
    this.appEl.dataset.phase = this.state.phase;
    this.appEl.dataset.day = String(this.state.day);

    this.root.innerHTML = `
      <style>${GAME_UI_STYLES}\n${ARCHIVE_UI_STYLES}\n${DESK_TUTORIAL_CSS}</style>
      <div class="ui-frame">
        <div class="slot-hud"></div>
        <div class="slot-stage"></div>
        <div class="slot-hover"></div>
        <div class="slot-modal"></div>
        ${renderDeskTutorialLayerHtml()}
        <div class="slot-gear"></div>
        <div class="slot-overlay"></div>
        <div class="toast-layer"><div class="toast"></div></div>
        <div class="ghost-whisper" aria-hidden="true"></div>
        <div class="eyelid-curtain">
          <div class="eyelid-top"></div>
          <div class="eyelid-bottom"></div>
          <div class="eyelid-caption"></div>
        </div>
      </div>
    `;

    const hud = this.root.querySelector<HTMLElement>('.slot-hud');
    const stage = this.root.querySelector<HTMLElement>('.slot-stage');
    const hover = this.root.querySelector<HTMLElement>('.slot-hover');
    const modal = this.root.querySelector<HTMLElement>('.slot-modal');
    const toast = this.root.querySelector<HTMLElement>('.toast');
    const ghost = this.root.querySelector<HTMLElement>('.ghost-whisper');
    const curtain = this.root.querySelector<HTMLElement>('.eyelid-curtain');
    const caption = this.root.querySelector<HTMLElement>('.eyelid-caption');
    if (hud && stage && hover && modal && toast && ghost && curtain && caption) {
      this.hudSlot = hud;
      this.stageSlot = stage;
      this.hoverSlot = hover;
      this.modalSlot = modal;
      this.toastEl = toast;
      this.ghostEl = ghost;
      this.curtainEl = curtain;
      this.curtainCaption = caption;
    }
    this.tutorialLayer = this.root.querySelector<HTMLElement>('.dt-layer');

    // 低 SAN / 后期幽灵余光定时闪现（每 28s 检测一次，仅闪 260ms，绝不阻挡操作）
    this.ghostInterval = window.setInterval(() => {
      const st = this.controller.getState();
      if (st.phase !== 'room_explore' && st.phase !== 'desk_audit') return;
      const line = pickGhostWhisper(st.day, st.san);
      if (!line || !this.ghostEl) return;
      this.ghostEl.textContent = line;
      this.ghostEl.classList.add('is-flash');
      if (this.ghostHideTimer) window.clearTimeout(this.ghostHideTimer);
      this.ghostHideTimer = window.setTimeout(() => {
        this.ghostHideTimer = 0;
        if (this.ghostEl) this.ghostEl.classList.remove('is-flash');
      }, GHOST_FLASH_DURATION_MS);
    }, 28000);

    this.root.addEventListener('click', this.handleClick);
    this.root.addEventListener('pointerdown', this.handleDeskPointerDown);
    this.root.addEventListener('dblclick', this.handleDeskDblClick);
    window.addEventListener('pointermove', this.handleDeskPointerMove);
    window.addEventListener('pointerup', this.handleDeskPointerUp);
    window.addEventListener('pointercancel', this.handleDeskPointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('resize', this.handleWindowResize);

    this.render(this.state);
  }

  // ---------------------------------------------------------------- 公开方法

  render(state: GameState): void {
    this.state = state;
    if (!this.hudSlot) return;

    this.appEl.dataset.phase = state.phase;
    this.appEl.dataset.day = String(state.day);
    this.syncCurtain(state.phase);

    if (state.phase !== 'room_explore' && this.activeModal) {
      this.cancelQte();
      this.cancelEating();
      this.activeModal = null;
    }

    this.syncDeskVoucher(state);
    this.syncHatchTimer(state);
    this.hudSlot.innerHTML = this.hudHtml(state);
    this.renderStage(state);
    this.renderModal();
    this.renderHover();
    this.renderGlobalChrome(state);
    this.updateDeskTutorial(state);

    this.lastPhase = state.phase;
  }

  private renderGlobalChrome(state: GameState): void {
    const gearSlot = this.root.querySelector<HTMLElement>('.slot-gear');
    if (gearSlot) {
      const hasBuiltInGear =
        state.phase === 'room_explore' ||
        state.phase === 'desk_audit' ||
        state.phase === 'day7_overload' ||
        state.phase === 'day_summary' ||
        state.phase === 'sleep_transition';
      gearSlot.innerHTML = hasBuiltInGear ? '' : renderSettingsGearButton();
    }

    const overlaySlot = this.root.querySelector<HTMLElement>('.slot-overlay');
    if (!overlaySlot) return;

    if (this.settingsOpen) {
      const prefs = this.hooks.getAudioPrefs();
      overlaySlot.innerHTML = renderSettingsModal(prefs.musicMuted, prefs.sfxMuted);
      return;
    }

    if (this.archiveBookId) {
      const item = getBookCatalog().find((b) => b.id === this.archiveBookId);
      if (item) {
        const book = item.book;
        const maxSpread = Math.max(0, Math.ceil(book.pages.length / 2) - 1);
        const spread = clamp(this.bookSpreadIndex, 0, maxSpread);
        const leftText = book.pages[spread * 2] ?? '';
        const rightText = book.pages[spread * 2 + 1] ?? '';
        overlaySlot.innerHTML = `
          <div class="modal-backdrop" data-action="close-archive-book"></div>
          <div class="modal-card modal-book">
            <h3>归档文献 · ${escapeHtml(book.title)}</h3>
            <div class="paper-book-spread">
              <div class="book-page left">${renderPageText(leftText)}</div>
              <div class="book-spine"></div>
              <div class="book-page right">${renderPageText(rightText)}</div>
            </div>
            <div class="book-nav">
              <button data-action="archive-book-prev" ${spread <= 0 ? 'disabled' : ''}>← 上一页</button>
              <span class="book-page-num">${spread * 2 + 1} - ${Math.min(book.pages.length, spread * 2 + 2)} / ${book.pages.length} · ${escapeHtml(book.author)}</span>
              <button data-action="archive-book-next" ${spread >= maxSpread ? 'disabled' : ''}>下一页 →</button>
            </div>
            <div class="modal-foot"><button data-action="close-archive-book">合上文献</button></div>
          </div>
        `;
        return;
      }
      this.archiveBookId = null;
    }

    if (this.archiveModalOpen) {
      const arch = loadArchive();
      overlaySlot.innerHTML = `
        <div class="modal-backdrop" data-action="close-archive-modal"></div>
        <div class="modal-card" style="width:min(740px,95vw);max-height:90dvh;overflow:auto;">
          ${renderArchiveShowcase(arch, null)}
          <div class="modal-foot"><button data-action="close-archive-modal">关闭档案柜</button></div>
        </div>
      `;
      return;
    }

    overlaySlot.innerHTML = '';
  }

  /** 第 7 天高频更新倒计时，不重绘整个工作台 DOM，彻底消除闪烁与触控中断 */
  paintOverloadStrip(state: GameState): void {
    const label = this.root.querySelector<HTMLElement>('.overload-label');
    const count = this.root.querySelector<HTMLElement>('.overload-count');
    if (label) {
      const sec = Math.max(0, state.overloadTimerSec);
      const done = state.overloadProcessed;
      const bonus = state.overloadLastBonusSec;
      const bonusTag =
        done > 0
          ? bonus > 0
            ? ` · 刚延长 +${bonus.toFixed(1)}s（递减中）`
            : ' · 延长已耗尽！'
          : ' · 取单→审批→归档以争取加时';
      label.textContent = `过载倒计时 · 剩余 ${sec.toFixed(1)}s${bonusTag}`;
    }
    if (count) {
      count.textContent = `已处理 ${state.overloadProcessed} 份（队列积压 99,412+）`;
    }
  }

  setHoveredTarget(target: InteractiveTarget | null): void {
    this.hoveredTarget = target;
    this.renderHover();
  }

  showToast(message: string, tone: 'normal' | 'warn' | 'rebel' | 'good' = 'normal'): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.className = `toast tone-${tone} is-visible`;
    if (this.toastTimer) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = 0;
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastTimer = 0;
      if (this.toastEl) this.toastEl.classList.remove('is-visible');
    }, TOAST_MS);
  }

  setFinaleStep(stepIndex: number): void {
    this.finaleStepIndex = clamp(stepIndex, 0, FINALE_ACTS.length - 1);
    const state = this.controller.getState();
    if (state.phase === 'finale_reveal') {
      this.renderStage(state);
    }
  }

  setAuditFeedback(text: string, tone: 'good' | 'bad' | 'rebel'): void {
    this.auditFeedback = { text, tone };
    this.refresh();
  }

  openRoomModal(modal: 'chute' | 'coffee' | 'plant' | 'book', bookId?: string): void {
    this.cancelQte();
    this.cancelEating();
    this.activeModal = modal;

    if (modal === 'book') {
      const state = this.controller.getState();
      this.bookModalId =
        bookId !== undefined
          ? bookId
          : this.bookModalId ?? state.unlockedBooks[0]?.id ?? null;
      this.bookSpreadIndex = 0;
      this.hooks.onOpenBook();
    } else if (modal === 'plant') {
      const state = this.controller.getState();
      if (!state.checkedPlantToday) {
        this.controller.interactPlant();
      }
    }

    this.renderModal();
  }

  dispose(): void {
    this.root.removeEventListener('click', this.handleClick);
    this.root.removeEventListener('pointerdown', this.handleDeskPointerDown);
    this.root.removeEventListener('dblclick', this.handleDeskDblClick);
    window.removeEventListener('pointermove', this.handleDeskPointerMove);
    window.removeEventListener('pointerup', this.handleDeskPointerUp);
    window.removeEventListener('pointercancel', this.handleDeskPointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('resize', this.handleWindowResize);
    this.cancelQte();
    this.cancelEating();
    this.clearTimers();

    if (this.toastTimer) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = 0;
    }
    if (this.wakeOpenTimer) {
      window.clearTimeout(this.wakeOpenTimer);
      this.wakeOpenTimer = 0;
    }
    if (this.plantDripTimer) {
      window.clearTimeout(this.plantDripTimer);
      this.plantDripTimer = 0;
    }
    if (this.pipeFlashTimer) {
      window.clearTimeout(this.pipeFlashTimer);
      this.pipeFlashTimer = 0;
    }
    if (this.ghostInterval) {
      window.clearInterval(this.ghostInterval);
      this.ghostInterval = 0;
    }
    if (this.ghostHideTimer) {
      window.clearTimeout(this.ghostHideTimer);
      this.ghostHideTimer = 0;
    }
    this.stopHatchTimer();

    this.appEl.classList.remove('game-ui-mounted');
    delete this.appEl.dataset.phase;
    delete this.appEl.dataset.day;
    this.root.innerHTML = '';
  }

  // ---------------------------------------------------------------- 定时器工具

  private later(fn: () => void, ms: number): number {
    const id = window.setTimeout(() => {
      const i = this.timers.indexOf(id);
      if (i >= 0) this.timers.splice(i, 1);
      fn();
    }, ms);
    this.timers.push(id);
    return id;
  }

  private clearTimers(): void {
    for (const id of this.timers) {
      window.clearTimeout(id);
    }
    this.timers = [];
  }

  private refresh(): void {
    this.render(this.controller.getState());
  }

  // ---------------------------------------------------------------- 眼皮幕布

  private syncCurtain(phase: GamePhase): void {
    const el = this.curtainEl;
    if (!el) return;

    if (phase === 'sleep_transition') {
      el.classList.remove('is-opening');
      el.classList.add('is-closing');
      this.curtainCaption.textContent = '灯光熄灭 · 进入休眠周期……';
      return;
    }

    if (phase === 'wake_up') {
      if (this.lastPhase !== 'wake_up') {
        el.classList.remove('is-closing');
        // 先归位到闭合，再触发睁开动画
        el.classList.add('is-opening');
        this.curtainCaption.textContent = '';
        if (this.wakeOpenTimer) window.clearTimeout(this.wakeOpenTimer);
        this.wakeOpenTimer = window.setTimeout(() => {
          this.wakeOpenTimer = 0;
          const cur = this.curtainEl;
          if (cur) cur.classList.remove('is-opening');
        }, WAKE_OPEN_MS);
      }
      return;
    }

    el.classList.remove('is-closing', 'is-opening');
    this.curtainCaption.textContent = '';
  }

  // ---------------------------------------------------------------- 渲染：HUD

  private hudHtml(state: GameState): string {
    const visible =
      state.phase === 'room_explore' ||
      state.phase === 'desk_audit' ||
      state.phase === 'day7_overload' ||
      state.phase === 'day_summary' ||
      state.phase === 'sleep_transition';
    if (!visible) return '';

    const cfg = this.controller.getCurrentDayConfig();
    const sanColor = state.san < 25 ? '#ff4545' : state.san < 50 ? '#e6b85c' : '#4bff8c';
    const hungerColor = state.hunger < 30 ? '#ff4545' : state.hunger < 55 ? '#e6b85c' : '#f0a94d';

    return `
      <div class="hud-bar">
        <div class="hud-left">
          <span class="hud-cell">CELL-7741</span>
          <span class="hud-day">第 ${state.day} / 7 天 · ${escapeHtml(cfg.dateLabel)}</span>
        </div>
        <div class="hud-meters">
          <div class="meter san">
            <span>SAN ${state.san}</span>
            <em class="track"><i style="width:${clamp(state.san, 0, 100)}%;background:${sanColor}"></i></em>
          </div>
          <div class="meter hunger">
            <span>饱食 ${state.hunger}</span>
            <em class="track"><i style="width:${clamp(state.hunger, 0, 100)}%;background:${hungerColor}"></i></em>
          </div>
          <div class="meter comp">
            <span>顺从 ${state.compliance}</span>
            <em class="track"><i style="width:${clamp(state.compliance, 0, 100)}%"></i></em>
          </div>
          <div class="meter rebel">
            <span>反叛 ${state.rebellion}</span>
            <em class="track"><i style="width:${clamp(state.rebellion, 0, 100)}%"></i></em>
          </div>
        </div>
        <div class="hud-right">
          <span class="hud-ration">配给：${RATION_LABEL[state.rationTier]}</span>
          <button data-action="open-book">读物 ×${state.unlockedBooks.length}</button>
          <button data-action="open-settings" aria-label="系统设置">⚙ 设置</button>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------- 渲染：舞台

  private renderStage(state: GameState): void {
    const slot = this.stageSlot;
    if (!slot) return;
    slot.dataset.phase = state.phase;
    slot.innerHTML = this.stageHtml(state);

    if (state.phase === 'desk_audit' || state.phase === 'day7_overload') {
      const deskSlot = slot.querySelector<HTMLElement>('.slot-desk');
      if (deskSlot) {
        this.applyDesk(deskSlot, state);
      }
    }
  }

  private stageHtml(state: GameState): string {
    switch (state.phase) {
      case 'title':
        return this.titleHtml();
      case 'wake_up':
        return this.morningHtml(state);
      case 'room_explore':
        return this.roomHtml(state);
      case 'desk_audit':
      case 'day7_overload':
        return this.deskShellHtml(state);
      case 'day_summary':
        return this.summaryHtml(state);
      case 'sleep_transition':
        return `<div class="sleep-screen"><div class="sleep-text">灯光熄灭 · 进入休眠周期……</div></div>`;
      case 'finale_reveal':
        return this.finaleHtml();
      case 'gas_reset':
        return this.gasHtml();
      case 'early_collapse':
        return this.earlyCollapseHtml(state);
      case 'ending_review':
        return this.endingHtml(state);
      default:
        return '';
    }
  }

  private titleHtml(): string {
    const arch = loadArchive();
    const totalUnlocked = arch.unlockedEndings.length + arch.unlockedBooks.length;
    return `
      <div class="title-screen">
        <h1>最后的会计师</h1>
        <h2>THE LAST ACCOUNTANT</h2>
        <p class="ver">V5 · 合规审计模拟器</p>
        <ul class="title-lines">
          <li>07:00 灯亮。你醒来，审单，盖章，喝咖啡，睡觉。</li>
          <li>连续七天。每日数份待审单据。每日一份定量配给。</li>
          <li>手册从不出错。管道偶尔会响。</li>
        </ul>
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center;">
          <button class="btn-primary btn-big" data-action="start-game">07:00 · 开始值勤</button>
          <button data-action="open-archive-modal">成就展示柜 (${totalUnlocked}/15)</button>
        </div>
        ${renderLandscapeGuide()}
        <div class="title-foot">Enter / 空格 开始 · 右上角 ⚙ 调节音乐与音效</div>
      </div>
    `;
  }

  private morningHtml(state: GameState): string {
    const cfg = this.controller.getCurrentDayConfig();
    const pendingBook = state.pendingBookInChute;
    const bars = Array.from(
      { length: 10 },
      (_, i) => `<i style="animation-delay:${(i * 90) % 810}ms"></i>`
    ).join('');
    const monologues = cfg.wakeMonologue
      .map((line) => {
        const isClue = /真空管道|金属敲击|螺丝|暗格/.test(line);
        return `<li class="${isClue ? 'is-clue' : ''}">${escapeHtml(line)}</li>`;
      })
      .join('');

    return `
      <div class="morning-terminal">
        <div class="mt-top">
          <div class="mt-clock">07:00</div>
          <div class="mt-tags">
            <span class="mt-cell">CELL-7741</span>
            <span class="mt-day">第 ${state.day} / 7 天 · ${escapeHtml(cfg.dateLabel)}</span>
          </div>
          <div class="mt-lamps">
            <span class="lamp tier-${state.rationTier}"><i></i>配给：${RATION_LABEL[state.rationTier]}</span>
            <span class="lamp ${state.hunger < 40 ? 'tier-reduced' : 'is-on'}"><i></i>当前饱食度：${state.hunger}%（请先去投放槽进食）</span>
            <span class="lamp lamp-book ${pendingBook ? 'is-on' : ''}"><i></i>${
              pendingBook ? '管道待投放：纸质读物 ×1' : '无纸质读物投放'
            }</span>
          </div>
        </div>

        <div class="mt-mid">
          <div class="mt-broadcast">
            <span class="mt-tag">AI 晨间广播</span>
            <div class="wave-bars">${bars}</div>
            <p class="mt-ai-line">${escapeHtml(cfg.aiAnnouncement)}</p>
          </div>
          <ul class="monologue-list">${monologues}</ul>
        </div>

        <div class="mt-bottom">
          <button class="btn-primary btn-big" data-action="finish-wake-up">掀开薄毯，起身下床</button>
          <span class="mt-hint">Enter / 空格</span>
        </div>
      </div>
    `;
  }

  private roomHtml(state: GameState): string {
    const cfg = this.controller.getCurrentDayConfig();
    const stationButtons = (Object.keys(STATION_LABEL) as CameraStation[])
      .map(
        (s) =>
          `<button class="station-btn ${
            state.station === s ? 'is-active' : ''
          }" data-station="${s}">${STATION_LABEL[s]}</button>`
      )
      .join('');

    const needEat = state.day < 7 && !state.ateRationToday;

    return `
      <div class="room-layer">
        <div class="room-banner">${escapeHtml(cfg.subtitle)}</div>
        <div class="station-row">${stationButtons}</div>
        <div class="room-dock">
          <button class="${needEat ? 'is-urgent' : ''}" data-target="chute">${needEat ? '① 投放槽 · 待进食' : '① 投放槽'}</button>
          <button data-target="coffee">② 咖啡机</button>
          <button data-target="plant">③ 桌角绿植</button>
          <button class="btn-primary" data-target="desk">④ 进入工作台 →</button>
        </div>
        <div class="room-tip">点击房间中的实体或下方按钮 · 数字键 1-4 · Esc 关闭弹窗</div>
      </div>
    `;
  }

  private deskShellHtml(_state: GameState): string {
    return `
      <div class="desk-stage">
        <div class="slot-desk"></div>
      </div>
    `;
  }

  private summaryHtml(state: GameState): string {
    const reports = state.dayReports;
    const report = reports.length > 0 ? reports[reports.length - 1] : null;
    if (!report) {
      return `
        <div class="summary-card">
          <p>结算数据缺失。请继续休眠。</p>
          <button class="btn-primary btn-big" data-action="next-day">合眼入睡</button>
        </div>
      `;
    }

    const pct =
      report.accuracy <= 1 ? Math.round(report.accuracy * 100) : Math.round(report.accuracy);

    return `
      <div class="summary-card">
        <div class="summary-head">
          <h2>第 ${report.day} 天 · 审计结算</h2>
          <div class="grade grade-${report.grade}">${report.grade}</div>
        </div>
        <dl class="summary-stats">
          <div><dt>审核单据</dt><dd>${report.totalReviewed}</dd></div>
          <div><dt>合规正确</dt><dd>${report.manualCorrect}</dd></div>
          <div><dt>跟随底线指令</dt><dd>${report.rebelFollowed}</dd></div>
          <div><dt>准确率</dt><dd>${pct}%</dd></div>
          <div><dt>日终 SAN</dt><dd>${report.sanEnd}</dd></div>
          <div><dt>日终饱食</dt><dd>${report.hungerEnd}%</dd></div>
          <div><dt>次日配给</dt><dd>${RATION_LABEL[report.nextRation]}</dd></div>
        </dl>
        ${report.euphoricGranted ? `<p class="summary-note">【奖励】明日投放槽将同步释放欣快气雾。</p>` : ''}
        ${
          report.bookGranted
            ? report.bookGranted.id.startsWith('rebel_')
              ? `<p class="summary-note">【异样】管道深处隐约传来纸片摩擦声，明日食物包装底层似乎夹着一张折皱的纸条……</p>`
              : `<p class="summary-note">【配发】明日投放槽将随食物发放官方受控读物：《${escapeHtml(
                  report.bookGranted.title
                )}》。</p>`
            : ''
        }
        <p class="ai-comment">${escapeHtml(report.aiComment)}</p>
        <button class="btn-primary btn-big" data-action="next-day">合眼入睡，等待明早 07:00</button>
      </div>
    `;
  }

  private finaleHtml(): string {
    const idx = clamp(this.finaleStepIndex, 0, FINALE_ACTS.length - 1);
    const st = this.controller.getState();
    const discoveredCrack07 =
      st.secret.compartmentUnlocked ||
      st.secret.pipeReplied ||
      st.allRecords.some((r) => r.day < 7 && r.followedRebel);
    const act = idx === 2 && !discoveredCrack07 ? FINALE_ACT3_IGNORED : FINALE_ACTS[idx];
    const lines = act.lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('');
    const dots = FINALE_ACTS.map(
      (_, i) => `<i class="${i === idx ? 'is-on' : i < idx ? 'is-done' : ''}"></i>`
    ).join('');
    const last = idx === FINALE_ACTS.length - 1;

    return `
      <div class="finale-stage">
        <div class="finale-card">
          <div class="finale-text-col">
            <div class="finale-act">${escapeHtml(act.title)}</div>
            <div class="finale-lines">${lines}</div>
          </div>
          <div class="finale-ctrl-col">
            <div class="finale-dots">${dots}</div>
            <button class="btn-primary btn-big" data-action="finale-next">${
              last ? '进入归档程序 →' : '继续 →'
            }</button>
          </div>
        </div>
      </div>
    `;
  }

  private gasHtml(): string {
    return `
      <div class="gas-reset">
        <div class="gas-veil"></div>
        <div class="gas-text">
          <h2>记忆清除气体注入中…</h2>
          <p>第 7 天已归档。样本 7741 的全部七日记忆即将被格式化，以便开始新一轮“第一天”。</p>
          <div class="gas-dots"><i></i><i></i><i></i></div>
        </div>
      </div>
    `;
  }

  private earlyCollapseHtml(state: GameState): string {
    const isStarved = state.collapseReason === 'starvation';
    return `
      <div class="early-collapse">
        <div class="alarm-card">
          <h2>${isStarved ? '⚠ 饿死结局 · 样本 7741 营养耗竭' : '⚠ 紧急中止 · 样本 7741'}</h2>
          <p>${
            isStarved
              ? `受试者于第 ${state.day} 天起床后饱食度归零，因重度低血糖休克倒毙于隔间地板上。`
              : `受试者于第 ${state.day} 天发生不可逆精神崩毁，未能撑到第 7 天峰值压力测试。`
          }</p>
          <p>${
            isStarved
              ? '未按时前往通风口进食或长期食用劣质配给导致生物燃料耗尽。本次实验数据按 F 级归档。'
              : '系统已提前注入清除气体。本次实验数据将按 F 级归档。'
          }</p>
          <button class="btn-big" data-action="early-collapse-review">查看实验中止档案</button>
        </div>
      </div>
    `;
  }

  private endingHtml(state: GameState): string {
    const summary = state.endingSummary;
    if (!summary) {
      return `<div class="ending-card"><p>正在生成档案……</p></div>`;
    }
    return this.endingCardHtml(summary);
  }

  private endingCardHtml(summary: EndingSummary): string {
    const gradeClass = summary.grade.replace('+', 'p');
    const stats: string[] = [
      `<div><dt>综合评分</dt><dd>${summary.score}</dd></div>`,
      `<div><dt>审计准确率</dt><dd>${Math.round(summary.accuracyPct)}%</dd></div>`,
      `<div><dt>跟随底线次数</dt><dd>${summary.rebelComplianceCount}</dd></div>`,
      `<div><dt>最低 SAN</dt><dd>${summary.minSanReached}</dd></div>`,
      `<div><dt>最低饱食</dt><dd>${summary.minHungerReached}%</dd></div>`,
      `<div><dt>翻阅读物</dt><dd>${summary.booksReadCount}</dd></div>`,
      `<div><dt>摸鱼警告</dt><dd>${summary.slackingWarnings}</dd></div>`
    ];
    if (summary.earlyCollapsed && summary.collapsedOnDay) {
      stats.push(`<div><dt>崩溃日</dt><dd>第 ${summary.collapsedOnDay} 天</dd></div>`);
    }

    return `
      <div class="ending-card ${summary.earlyCollapsed ? 'is-collapse' : ''}">
        <div class="ending-head">
          <div>
            <h2>${escapeHtml(summary.title)}</h2>
            <span class="ending-class">${escapeHtml(summary.classification)}</span>
          </div>
          <div class="ending-grade grade-${gradeClass}">${escapeHtml(summary.grade)}</div>
        </div>
        <dl class="ending-stats">${stats.join('')}</dl>
        <p class="ending-verdict">${escapeHtml(summary.aiVerdict)}</p>
        <ul class="ending-highlights">
          ${summary.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}
        </ul>
        ${renderArchiveShowcase(loadArchive(), resolveEndingId(summary))}
        <button class="btn-primary btn-big" style="margin-top:14px;" data-action="restart-game">重新开始新一轮实验（保留已解锁成就）</button>
      </div>
    `;
  }

  // ---------------------------------------------------------------- 渲染：工作台

  private voucherKeyOf(state: GameState): string {
    return `${state.day}:${state.currentVoucherIndex}:${state.todayRecords.length}:${state.overloadProcessed}`;
  }

  private syncDeskVoucher(state: GameState): void {
    const key = this.voucherKeyOf(state);
    if (key !== this.deskVoucherKey) {
      this.deskVoucherKey = key;
      // 第 7 天同样保留完整「取单 → 审批 → 归档吸入」流程，不做任何简化
      this.deskStep = 'await_intake';
      this.pendingDecision = null;
      this.deskBusy = false;
      this.deskActiveBookId = null;
    }
  }

  private buildDeskInput(state: GameState): DeskRenderInput {
    const cfg = this.controller.getCurrentDayConfig();
    const voucher = this.controller.getCurrentVoucher();

    return {
      state,
      dayConfig: cfg,
      voucher,
      deskStep: this.deskStep,
      pendingDecision: this.pendingDecision,
      activeTab: this.deskTab,
      auditFeedback: this.auditFeedback.text ? this.auditFeedback : null,
      pipeFlash: this.pipeFlash,
      isMuted: this.muted,
      playStampAnim: this.stampAnimPending,
      playHatchAnim: this.playHatchAnim,
      hatchRemainSec: this.hatchRemainSec
    };
  }

  private applyDesk(container: HTMLElement, state: GameState): void {
    const input = this.buildDeskInput(state);
    this.stampAnimPending = false;
    this.playHatchAnim = false;
    container.innerHTML = renderDeskWorkbench(input);
    this.applyDeskTransform();
  }

  private getActiveTutorialStep(state: GameState): TutorialStepSpec | null {
    if (this.tutorialDismissed || state.day !== 1 || state.phase !== 'desk_audit') {
      return null;
    }
    if (this.settingsOpen || this.archiveModalOpen || this.archiveBookId || this.activeModal) {
      return null;
    }
    if (state.currentVoucherIndex === 0) {
      if (this.deskStep === 'await_intake') return TUTORIAL_STEPS.intake;
      if (this.deskStep === 'under_stamper') {
        return this.tutorialManualDone ? TUTORIAL_STEPS.decision : TUTORIAL_STEPS.manual;
      }
      if (this.deskStep === 'await_archive') return TUTORIAL_STEPS.archive;
      return null;
    }
    if (state.currentVoucherIndex === 1 && !this.tutorialWarningDone) {
      return TUTORIAL_STEPS.warning;
    }
    return null;
  }

  private updateDeskTutorial(state: GameState = this.controller.getState()): void {
    const layer = this.tutorialLayer;
    if (!layer) return;
    const spec = this.getActiveTutorialStep(state);
    const deskScope = this.root.querySelector<HTMLElement>('.slot-desk');
    positionDeskTutorial(layer, spec, deskScope);
  }

  private handleWindowResize = (): void => {
    this.updateDeskTutorial(this.controller.getState());
  };

  private applyDeskTransform(): void {
    const shell = this.root.querySelector<HTMLElement>('.slot-desk > .desk-shell');
    if (!shell) return;
    shell.style.transform = `translate3d(${Math.round(this.deskOffsetX)}px, ${Math.round(this.deskOffsetY)}px, 0)`;
    shell.classList.toggle('is-dragging', this.deskDragging);
    this.updateDeskTutorial(this.controller.getState());
  }

  private handleDeskPointerDown = (ev: PointerEvent): void => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    const topbar = target.closest<HTMLElement>('.desk-topbar');
    if (!topbar) return;
    if (target.closest('button, a, input, [data-action]')) return;

    this.deskDragging = true;
    this.deskDragStartX = ev.clientX;
    this.deskDragStartY = ev.clientY;
    this.deskDragBaseX = this.deskOffsetX;
    this.deskDragBaseY = this.deskOffsetY;
    this.applyDeskTransform();
  };

  private handleDeskPointerMove = (ev: PointerEvent): void => {
    if (!this.deskDragging) return;
    const shell = this.root.querySelector<HTMLElement>('.slot-desk > .desk-shell');
    const maxX = shell ? Math.max(80, (window.innerWidth - shell.offsetWidth) / 2 + shell.offsetWidth * 0.35) : 320;
    const maxY = shell ? Math.max(60, (window.innerHeight - shell.offsetHeight) / 2 + shell.offsetHeight * 0.3) : 220;
    this.deskOffsetX = clamp(this.deskDragBaseX + (ev.clientX - this.deskDragStartX), -maxX, maxX);
    this.deskOffsetY = clamp(this.deskDragBaseY + (ev.clientY - this.deskDragStartY), -maxY, maxY);
    this.applyDeskTransform();
  };

  private handleDeskPointerUp = (): void => {
    if (!this.deskDragging) return;
    this.deskDragging = false;
    this.applyDeskTransform();
  };

  private handleDeskDblClick = (ev: MouseEvent): void => {
    const target = ev.target as HTMLElement | null;
    if (!target || !target.closest('.desk-topbar') || target.closest('button, [data-action]')) return;
    this.deskOffsetX = 0;
    this.deskOffsetY = 0;
    this.applyDeskTransform();
  };

  // ---------------------------------------------------------------- 渲染：弹窗

  private renderModal(): void {
    const slot = this.modalSlot;
    if (!slot) return;

    const modal = this.activeModal;
    if (!modal) {
      slot.innerHTML = '';
      return;
    }

    const state = this.controller.getState();
    let body = '';
    switch (modal) {
      case 'chute':
        body = this.chuteHtml(state);
        break;
      case 'coffee':
        body = this.coffeeHtml(state);
        break;
      case 'plant':
        body = this.plantHtml(state);
        break;
      case 'book':
        body = this.bookHtml(state);
        break;
    }

    slot.innerHTML = `
      <div class="modal-backdrop" data-action="close-modal"></div>
      <div class="modal-card modal-${modal}">${body}</div>
    `;

    if (modal === 'coffee' && this.qteRunning) {
      this.paintNeedle();
    }
  }

  private chuteHtml(state: GameState): string {
    const tier = state.rationTier;
    const noRation = state.day >= 7;
    const eaten = state.ateRationToday;
    const canEat = !noRation && !eaten && !this.eating;
    const book = !state.pickedBookToday ? state.pendingBookInChute : null;
    const rec = RATION_RECOVERY[tier];

    let eatLabel = '拆开并进食（定量 1）';
    if (noRation) eatLabel = '今日投放槽空置';
    else if (eaten) eatLabel = '今日配给已食用完毕';
    else if (this.eating) eatLabel = '正在进食……';

    return `
      <h3>投放槽 · 今日定量 1 配给（当前饱食 ${state.hunger}%）</h3>
      <div class="ration-box">
        <div class="ration-visual">${renderRationProp(tier, noRation || eaten)}</div>
        <div class="ration-info">
          <div class="ration-name">${RATION_LABEL[tier]}</div>
          <p class="ration-desc">${RATION_DESC[tier]}</p>
          ${noRation ? '' : `<div class="ration-recovery">预计恢复：饱食 +${rec.hunger} · SAN +${rec.san}</div>`}
        </div>
      </div>
      <button class="${canEat ? 'btn-primary' : ''}" data-action="eat-ration" ${
        canEat ? '' : 'disabled'
      }>${eatLabel}</button>
      <div class="eating-progress ${this.eating ? 'is-active' : ''}">
        <div class="eat-track"><i class="eat-fill" style="width:${this.eatPct}%"></i></div>
        <div class="eat-stages"><span>拆包</span><span>喝水</span><span>吞咽</span></div>
      </div>
      ${
        book
          ? `
        <div class="chute-book">
          <div class="chute-book-cover"></div>
          <div class="chute-book-meta">
            <strong>${escapeHtml(book.title)}</strong>
            <span>${escapeHtml(book.author)} · 实体纸质受控读物</span>
          </div>
          <button class="btn-primary" data-action="pickup-book" data-book-id="${escapeHtml(
            book.id
          )}">拾取并翻开</button>
        </div>`
          : ''
      }
      <div class="modal-foot">
        <button data-action="close-modal">关闭</button>
      </div>
    `;
  }

  private coffeeHtml(state: GameState): string {
    if (state.coffeeState === 'idle') {
      const actionButton = this.qteRunning
        ? `<button class="btn-danger btn-big" data-action="coffee-stop-qte">按下停止萃取！</button>`
        : `<button class="btn-primary btn-big" data-action="coffee-start-qte">启动压力泵</button>`;

      return `
        <h3>合成咖啡机 · 压力萃取</h3>
        <div class="coffee-qte-head">
          <div class="coffee-visual">${renderCoffeeProp('idle', this.qteRunning)}</div>
          <p>今日咖啡粉配额 ×1。把红色指针停在绿色黄金萃取区（42% ~ 62%）时按下停止。</p>
        </div>
        <div class="coffee-qte-bar">
          <div class="qte-zone" style="left:${QTE_ZONE_MIN}%;width:${QTE_ZONE_MAX - QTE_ZONE_MIN}%"></div>
          <div class="qte-needle" style="left:${this.qtePos}%"></div>
          <div class="qte-scale">
            <span style="left:4px">0</span>
            <span style="left:${QTE_ZONE_MIN}%">42</span>
            <span style="left:${QTE_ZONE_MAX}%">62</span>
            <span style="right:4px">100</span>
          </div>
        </div>
        <p class="qte-readout">当前压力：${Math.round(this.qtePos)}%</p>
        ${actionButton}
        <div class="modal-foot"><button data-action="close-modal">离开咖啡机</button></div>
      `;
    }

    if (state.coffeeState === 'ready_perfect') {
      return `
        <h3>合成咖啡机 · 萃取完成</h3>
        <div class="coffee-cup">
          <div class="coffee-visual">${renderCoffeeProp('ready_perfect', false)}</div>
          <div>
            <div class="ration-name">【完美合成黑咖啡】</div>
            <p class="ration-desc">压力曲线完美贴合黄金区间，表面浮着一层温热的油脂。今天的大脑还能再撑一会儿。</p>
          </div>
        </div>
        <div class="coffee-stack">
          <button class="btn-primary btn-big" data-action="drink-coffee">喝下完美黑咖啡 (SAN +8)</button>
        </div>
        <div class="modal-foot"><button data-action="close-modal">稍后再喝</button></div>
      `;
    }

    if (state.coffeeState === 'ready_terrible') {
      return `
        <h3>合成咖啡机 · 萃取失败</h3>
        <div class="coffee-cup">
          <div class="coffee-visual">${renderCoffeeProp('ready_terrible', false)}</div>
          <div>
            <div class="ration-name">【焦苦垃圾咖啡】</div>
            <p class="ration-desc">漆黑、发酸、表面还在翻泡。配给咖啡粉严禁浪费，你必须把它喝完。</p>
          </div>
        </div>
        <div class="coffee-stack">
          <button disabled>倒掉（严禁浪费配给咖啡粉）</button>
          <button class="btn-danger btn-big" data-action="drink-coffee">捏着鼻子硬喝下去 (SAN -7)</button>
        </div>
      `;
    }

    return `
      <h3>合成咖啡机</h3>
      <div class="coffee-cup">
        <div class="coffee-visual">${renderCoffeeProp('drunk', false)}</div>
        <p>今日咖啡粉配额已耗尽。空杯里只剩下一圈干涸的深褐色水渍。</p>
      </div>
      <div class="modal-foot"><button data-action="close-modal">关闭</button></div>
    `;
  }

  private plantHtml(state: GameState): string {
    const cfg = this.controller.getCurrentDayConfig();
    const low = state.san < 45;
    const observation = low ? cfg.plantObservation.lowSan : cfg.plantObservation.normal;
    const watered = state.wateredPlantToday;

    return `
      <h3>桌角绿植</h3>
      <div class="plant-visual" data-action="poke-plant" title="轻触叶片">
        ${renderPlantProp(low, watered, this.plantDripping)}
      </div>
      ${this.plantWhisper ? `<p class="plant-whisper">${escapeHtml(this.plantWhisper)}</p>` : ''}
      <p class="plant-obs">${escapeHtml(observation)}</p>
      <button data-action="water-plant" ${watered ? 'disabled' : ''}>${
        watered ? '今日已分过水' : '分一口饮用水给绿植浇水'
      }</button>
      ${
        watered
          ? `<blockquote class="plant-quote">“${escapeHtml(cfg.plantWaterQuote)}”</blockquote>`
          : ''
      }
      <div class="modal-foot"><button data-action="close-modal">关闭</button></div>
    `;
  }

  private bookHtml(state: GameState): string {
    const books = state.unlockedBooks;
    if (books.length === 0) {
      return `
        <h3>实体纸质书</h3>
        <p>你还没有拾取任何纸质读物。完成当日审单后，次日食物投放槽中会随配给夹带受控读物或未知纸条。</p>
        <div class="modal-foot"><button data-action="close-modal">关闭</button></div>
      `;
    }

    const book = books.find((b) => b.id === this.bookModalId) ?? books[0];
    const maxSpread = Math.max(0, Math.ceil(book.pages.length / 2) - 1);
    const spread = clamp(this.bookSpreadIndex, 0, maxSpread);
    const leftText = book.pages[spread * 2] ?? '';
    const rightText = book.pages[spread * 2 + 1] ?? '';
    const shelf = books
      .map(
        (b) =>
          `<button class="book-chip ${b.id === book.id ? 'is-active' : ''}" data-book-id="${escapeHtml(
            b.id
          )}">${escapeHtml(b.title)}</button>`
      )
      .join('');

    return `
      <h3>实体纸质书 · ${escapeHtml(book.title)}</h3>
      <div class="book-shelf">${shelf}</div>
      <div class="paper-book-spread">
        <div class="book-page left">${renderPageText(leftText)}</div>
        <div class="book-spine"></div>
        <div class="book-page right">${renderPageText(rightText)}</div>
      </div>
      <div class="book-nav">
        <button data-action="book-prev" ${spread <= 0 ? 'disabled' : ''}>← 上一页</button>
        <span class="book-page-num">${spread * 2 + 1} - ${Math.min(
      book.pages.length,
      spread * 2 + 2
    )} / ${book.pages.length} · ${escapeHtml(book.author)}</span>
        <button data-action="book-next" ${spread >= maxSpread ? 'disabled' : ''}>下一页 →</button>
      </div>
      <div class="modal-foot"><button data-action="close-modal">合上书</button></div>
    `;
  }

  private renderHover(): void {
    const slot = this.hoverSlot;
    if (!slot) return;
    const phase = this.state.phase;
    const target = this.hoveredTarget;
    if (!target || phase !== 'room_explore' || this.activeModal) {
      slot.innerHTML = '';
      return;
    }
    slot.innerHTML = `<div class="hover-hint">点击查看 · ${TARGET_LABEL[target]}</div>`;
  }

  private paintNeedle(): void {
    const needle = this.modalSlot.querySelector<HTMLElement>('.qte-needle');
    if (needle) needle.style.left = `${this.qtePos}%`;
    const readout = this.modalSlot.querySelector<HTMLElement>('.qte-readout');
    if (readout) readout.textContent = `当前压力：${Math.round(this.qtePos)}%`;
  }

  // ---------------------------------------------------------------- 进食动画

  private startEating(): void {
    const state = this.controller.getState();
    if (this.eating) return;
    if (state.day >= 7 || state.ateRationToday) return;

    this.eating = true;
    this.eatStartTs = 0;
    this.eatPct = 0;
    this.renderModal();
    this.eatRaf = requestAnimationFrame(this.eatTick);
  }

  private eatTick = (ts: number): void => {
    if (!this.eating) return;
    if (!this.eatStartTs) this.eatStartTs = ts;
    const elapsed = ts - this.eatStartTs;
    const progress = clamp(elapsed / EAT_DURATION_MS, 0, 1);

    this.eatPct = Math.round(progress * 100);
    this.paintEatProgress(progress);

    if (progress >= 1) {
      this.eating = false;
      this.eatStartTs = 0;
      this.eatPct = 0;
      this.eatRaf = 0;
      this.hooks.onEatRation();
      this.renderModal();
      return;
    }

    this.eatRaf = requestAnimationFrame(this.eatTick);
  };

  private paintEatProgress(progress: number): void {
    const fill = this.modalSlot.querySelector<HTMLElement>('.eat-fill');
    if (fill) fill.style.width = `${Math.round(progress * 100)}%`;

    const stageIndex = progress < 0.34 ? 0 : progress < 0.67 ? 1 : 2;
    const stages = this.modalSlot.querySelectorAll<HTMLElement>('.eat-stages span');
    stages.forEach((el, i) => {
      el.classList.toggle('is-on', i <= stageIndex);
    });
  }

  private cancelEating(): void {
    if (this.eatRaf) {
      cancelAnimationFrame(this.eatRaf);
      this.eatRaf = 0;
    }
    this.eating = false;
    this.eatStartTs = 0;
    this.eatPct = 0;
  }

  // ---------------------------------------------------------------- 咖啡 QTE

  private startQte(): void {
    const state = this.controller.getState();
    if (state.coffeeState !== 'idle' || this.qteRunning) return;

    this.qteRunning = true;
    this.qtePos = 0;
    this.qteDir = 1;
    this.qteLastTs = 0;
    this.renderModal();
    this.qteRaf = requestAnimationFrame(this.qteTick);
  }

  private stopQte(): void {
    if (!this.qteRunning) return;
    const pos = this.qtePos;
    this.qteRunning = false;
    if (this.qteRaf) {
      cancelAnimationFrame(this.qteRaf);
      this.qteRaf = 0;
    }
    const success = pos >= QTE_ZONE_MIN && pos <= QTE_ZONE_MAX;
    this.hooks.onCoffeeBrewResult(success);
    this.renderModal();
  }

  private cancelQte(): void {
    this.qteRunning = false;
    if (this.qteRaf) {
      cancelAnimationFrame(this.qteRaf);
      this.qteRaf = 0;
    }
    this.qtePos = 0;
    this.qteDir = 1;
    this.qteLastTs = 0;
  }

  private qteTick = (ts: number): void => {
    if (!this.qteRunning) return;
    if (!this.qteLastTs) this.qteLastTs = ts;
    const dt = Math.min(0.05, (ts - this.qteLastTs) / 1000);
    this.qteLastTs = ts;

    this.qtePos += this.qteDir * QTE_SWEEP_SPEED * dt;
    if (this.qtePos >= 100) {
      this.qtePos = 100;
      this.qteDir = -1;
    } else if (this.qtePos <= 0) {
      this.qtePos = 0;
      this.qteDir = 1;
    }

    this.paintNeedle();
    this.qteRaf = requestAnimationFrame(this.qteTick);
  };

  // ---------------------------------------------------------------- 绿植滴水

  private startPlantDrip(): void {
    this.plantDripping = true;
    this.renderModal();
    if (this.plantDripTimer) {
      window.clearTimeout(this.plantDripTimer);
      this.plantDripTimer = 0;
    }
    this.plantDripTimer = window.setTimeout(() => {
      this.plantDripTimer = 0;
      this.plantDripping = false;
      if (this.activeModal === 'plant') {
        this.renderModal();
      }
    }, 1100);
  }

  // ---------------------------------------------------------------- 工作台提示闪烁 & 暗格 10s 监控倒计时

  setPipeFlash(text: string, tone: 'idle' | 'warn' | 'rebel' | 'bad' = 'idle'): void {
    this.pipeFlash = { text, tone };
    if (this.pipeFlashTimer) {
      window.clearTimeout(this.pipeFlashTimer);
      this.pipeFlashTimer = 0;
    }
    this.paintTopbarFeedback();
    this.pipeFlashTimer = this.later(() => {
      this.pipeFlashTimer = 0;
      this.pipeFlash = null;
      this.paintTopbarFeedback();
    }, PIPE_FLASH_MS);
  }

  /** 就地刷新顶栏状态文字，不重绘整个工作台 DOM，避免暗格/印章闪烁 */
  private paintTopbarFeedback(): void {
    const el = this.root.querySelector<HTMLElement>('.audit-feedback');
    if (!el) return;
    if (this.pipeFlash) {
      el.textContent = this.pipeFlash.text;
      el.className = `audit-feedback is-${this.pipeFlash.tone}`;
    } else if (this.auditFeedback.text) {
      el.textContent = this.auditFeedback.text;
      el.className = `audit-feedback is-${this.auditFeedback.tone}`;
    } else {
      el.textContent = 'SYS: AUDIT · 核对右侧 CRT 手册后执行生物核验';
      el.className = 'audit-feedback is-idle';
    }
  }

  private syncHatchTimer(state: GameState): void {
    const isDesk = state.phase === 'desk_audit' || state.phase === 'day7_overload';
    const isOpen = isDesk && state.secret.compartmentOpen === true;
    const shouldCount = isOpen && state.day < 7;

    if (isOpen && !this.lastHatchOpen) {
      this.playHatchAnim = true;
    }
    this.lastHatchOpen = isOpen;

    if (shouldCount) {
      if (!this.hatchInterval) {
        this.hatchRemainSec = HATCH_MAX_SEC;
        this.hatchInterval = window.setInterval(() => {
          if (this.hatchRemainSec === null) return;
          this.hatchRemainSec = Math.max(0, Number((this.hatchRemainSec - 0.1).toFixed(1)));
          this.paintHatchTimer();
          if (this.hatchRemainSec <= 0) {
            this.stopHatchTimer();
            this.hooks.onHatchTimeout();
          }
        }, 100);
      }
    } else {
      this.stopHatchTimer();
    }
  }

  private paintHatchTimer(): void {
    if (this.hatchRemainSec === null) return;
    const secStr = `${this.hatchRemainSec.toFixed(1)}s`;
    const urgent = this.hatchRemainSec <= 3.5;
    const badge = this.root.querySelector<HTMLElement>('.hatch-timer');
    if (badge) {
      badge.textContent = `监控扫描 ${secStr}`;
      badge.classList.toggle('is-urgent', urgent);
    }
    const bar = this.root.querySelector<HTMLElement>('.hatch-alarm-bar');
    if (bar) {
      bar.classList.toggle('is-urgent', urgent);
      const val = bar.querySelector<HTMLElement>('.hatch-timer-val');
      if (val) val.textContent = secStr;
    }
  }

  private stopHatchTimer(): void {
    if (this.hatchInterval) {
      window.clearInterval(this.hatchInterval);
      this.hatchInterval = 0;
    }
    this.hatchRemainSec = null;
  }

  // ---------------------------------------------------------------- 事件处理

  private handleClick = (ev: MouseEvent): void => {
    const rawTarget = ev.target as HTMLElement | null;
    if (!rawTarget || typeof rawTarget.closest !== 'function') return;

    const actionEl = rawTarget.closest<HTMLElement>('[data-action]');
    if (actionEl) {
      if (actionEl.hasAttribute('disabled')) return;
      const action = actionEl.dataset.action ?? '';
      this.hooks.onPlayClick();
      this.handleAction(action, actionEl);
      return;
    }

    const crtEl = rawTarget.closest<HTMLElement>('.crt-monitor');
    if (crtEl && !this.tutorialManualDone && this.getActiveTutorialStep(this.controller.getState())?.key === 'manual') {
      this.tutorialManualDone = true;
      this.updateDeskTutorial(this.controller.getState());
    }

    const tabEl = rawTarget.closest<HTMLElement>('[data-tab]');
    if (tabEl) {
      const tab = tabEl.dataset.tab;
      if (tab === 'manual' || tab === 'book') {
        this.deskTab = tab;
        this.hooks.onPlayClick();
        this.refresh();
      }
      return;
    }

    const targetEl = rawTarget.closest<HTMLElement>('[data-target]');
    if (targetEl) {
      const t = targetEl.dataset.target;
      if (t === 'chute' || t === 'coffee' || t === 'plant' || t === 'desk') {
        this.hooks.onPlayClick();
        this.handleDockTarget(t);
      }
      return;
    }

    const stationEl = rawTarget.closest<HTMLElement>('[data-station]');
    if (stationEl) {
      const st = stationEl.dataset.station;
      if (st && (Object.keys(STATION_LABEL) as string[]).includes(st)) {
        this.hooks.onPlayClick();
        this.hooks.onSelectStation(st as CameraStation);
      }
      return;
    }

    const bookEl = rawTarget.closest<HTMLElement>('[data-book-id]');
    if (bookEl && this.activeModal === 'book') {
      const id = bookEl.dataset.bookId ?? null;
      if (id && id !== this.bookModalId) {
        this.bookModalId = id;
        this.bookSpreadIndex = 0;
        this.hooks.onPlayClick();
        this.renderModal();
      }
    }
  };

  private handleAction(action: string, el: HTMLElement): void {
    switch (action) {
      case 'start-game':
        this.tutorialDismissed = false;
        this.tutorialManualDone = false;
        this.tutorialWarningDone = false;
        this.hooks.onStartGame();
        break;

      case 'tutorial-skip':
        this.tutorialDismissed = true;
        this.updateDeskTutorial(this.controller.getState());
        break;

      case 'tutorial-next': {
        const st = this.controller.getState();
        const cur = this.getActiveTutorialStep(st);
        if (cur?.key === 'manual') {
          this.tutorialManualDone = true;
        } else if (cur?.key === 'warning') {
          this.tutorialWarningDone = true;
        }
        this.updateDeskTutorial(st);
        break;
      }

      case 'finish-wake-up':
        this.hooks.onFinishWakeUp();
        break;

      case 'toggle-mute':
        this.toggleMute();
        break;

      case 'open-settings':
        this.settingsOpen = true;
        this.renderGlobalChrome(this.controller.getState());
        break;

      case 'close-settings':
        this.settingsOpen = false;
        this.renderGlobalChrome(this.controller.getState());
        break;

      case 'toggle-music':
        this.hooks.onToggleMusic();
        this.renderGlobalChrome(this.controller.getState());
        break;

      case 'toggle-sfx':
        this.hooks.onToggleSfx();
        this.renderGlobalChrome(this.controller.getState());
        break;

      case 'reset-archive':
        this.hooks.onResetArchive();
        this.settingsOpen = false;
        this.showToast('已清空本地全部结局与读物解锁记录。', 'warn');
        this.render(this.controller.getState());
        break;

      case 'open-archive-modal':
        this.archiveModalOpen = true;
        this.renderGlobalChrome(this.controller.getState());
        break;

      case 'close-archive-modal':
        this.archiveModalOpen = false;
        this.renderGlobalChrome(this.controller.getState());
        break;

      case 'open-archive-book': {
        const id = el.dataset.bookId ?? null;
        if (id) {
          this.archiveBookId = id;
          this.bookSpreadIndex = 0;
          this.renderGlobalChrome(this.controller.getState());
        }
        break;
      }

      case 'close-archive-book':
        this.archiveBookId = null;
        this.renderGlobalChrome(this.controller.getState());
        break;

      case 'archive-book-prev':
        this.bookSpreadIndex = Math.max(0, this.bookSpreadIndex - 1);
        this.renderGlobalChrome(this.controller.getState());
        break;

      case 'archive-book-next':
        this.bookSpreadIndex += 1;
        this.renderGlobalChrome(this.controller.getState());
        break;

      case 'open-book':
        this.hooks.onOpenBook();
        this.openRoomModal('book');
        break;

      case 'close-modal':
        this.closeModal();
        break;

      // ---- 房间实体 ----
      case 'eat-ration':
        this.startEating();
        break;

      case 'pickup-book': {
        const bookId = el.dataset.bookId ?? this.controller.getState().pendingBookInChute?.id;
        this.hooks.onPickupBook();
        this.openRoomModal('book', bookId);
        break;
      }

      case 'coffee-start-qte':
        this.startQte();
        break;

      case 'coffee-stop-qte':
        this.stopQte();
        break;

      case 'drink-coffee':
        this.hooks.onDrinkCoffee();
        this.renderModal();
        break;

      case 'water-plant':
        this.hooks.onWaterPlant();
        this.renderModal();
        this.startPlantDrip();
        break;

      case 'poke-plant': {
        const st = this.controller.getState();
        this.plantPokeCount += 1;
        this.plantWhisper = getPlantPokeWhisper(st.day, st.san, st.wateredPlantToday, this.plantPokeCount);
        this.renderModal();
        const pv = this.modalSlot.querySelector<HTMLElement>('.plant-visual');
        if (pv) {
          pv.classList.add('is-poked');
          this.later(() => pv.classList.remove('is-poked'), 160);
        }
        break;
      }

      case 'tap-plate': {
        const st = this.controller.getState();
        this.plateTapCount += 1;
        const note = getPlateSecretNote(st.day, this.plateTapCount);
        if (note.text) {
          this.setPipeFlash(note.text, note.revealed ? 'warn' : 'idle');
        }
        break;
      }

      case 'book-prev':
        this.flipBook(-1);
        break;

      case 'book-next':
        this.flipBook(1);
        break;

      // ---- 工作台 ----
      case 'desk-intake':
        this.handleDeskIntake();
        break;

      case 'desk-approve':
        this.handleDeskApprove();
        break;

      case 'desk-reject':
        this.handleDeskReject();
        break;

      case 'desk-vacuum':
        this.handleDeskVacuum();
        break;

      case 'leave-desk':
        this.deskStep = 'await_intake';
        this.pendingDecision = null;
        this.deskBusy = false;
        this.deskActiveBookId = null;
        this.hooks.onLeaveDesk();
        this.refresh();
        break;

      case 'knock-pipe': {
        const result = this.hooks.onKnockPipe();
        this.setPipeFlash(result.message, result.replied ? 'rebel' : 'idle');
        break;
      }

      case 'turn-screw': {
        const result = this.hooks.onTurnScrew();
        const tone = result.unlockedNow ? 'rebel' : result.toggledOpen && result.isOpen ? 'warn' : 'idle';
        this.setPipeFlash(result.message, tone);
        break;
      }

      case 'close-hatch':
        this.hooks.onCloseHatch();
        this.setPipeFlash('你迅速把暗格盖板合上，伪装回普通金属台板。', 'idle');
        break;

      case 'open-book-by-id': {
        const id = el.dataset.bookId ?? undefined;
        if (id) {
          this.openRoomModal('book', id);
        }
        break;
      }

      // ---- 日程 ----
      case 'next-day':
        this.hooks.onNextDay();
        break;

      case 'finale-next':
        this.finaleNext();
        break;

      case 'early-collapse-review':
        this.hooks.onEarlyCollapseReview();
        break;

      case 'restart-game':
        this.tutorialDismissed = false;
        this.tutorialManualDone = false;
        this.tutorialWarningDone = false;
        this.hooks.onRestartGame();
        break;

      default:
        break;
    }
  }

  private handleDeskIntake(): void {
    if (this.deskBusy || this.deskStep !== 'await_intake') return;
    this.hooks.onDeskIntake();
    this.deskStep = 'under_stamper';
    this.refresh();
  }

  private handleDeskApprove(): void {
    if (this.deskBusy || this.deskStep !== 'under_stamper') return;
    const beforeKey = this.voucherKeyOf(this.controller.getState());
    this.deskBusy = true;
    this.pendingDecision = 'approve';
    this.deskStep = 'scanning';
    this.hooks.onDeskScanStart();
    this.refresh();

    this.later(() => {
      if (this.voucherKeyOf(this.controller.getState()) !== beforeKey) return;
      this.deskStep = 'stamping';
      this.hooks.onDeskStamp('approve');
      this.refresh();

      this.later(() => {
        if (this.voucherKeyOf(this.controller.getState()) !== beforeKey) return;
        this.deskBusy = false;
        this.deskStep = 'await_archive';
        this.stampAnimPending = true;
        this.refresh();
      }, 380);
    }, 360);
  }

  private handleDeskReject(): void {
    if (this.deskBusy || this.deskStep !== 'under_stamper') return;
    const beforeKey = this.voucherKeyOf(this.controller.getState());
    this.deskBusy = true;
    this.pendingDecision = 'reject';
    this.deskStep = 'stamping';
    this.hooks.onDeskStamp('reject');
    this.refresh();

    this.later(() => {
      if (this.voucherKeyOf(this.controller.getState()) !== beforeKey) return;
      this.deskBusy = false;
      this.deskStep = 'await_archive';
      this.stampAnimPending = true;
      this.refresh();
    }, 380);
  }

  private handleDeskVacuum(): void {
    if (this.deskBusy || this.deskStep !== 'await_archive' || !this.pendingDecision) return;
    const decision = this.pendingDecision;
    const beforeKey = this.voucherKeyOf(this.controller.getState());
    this.deskBusy = true;
    this.deskStep = 'vacuuming';
    this.hooks.onDeskVacuum();
    this.refresh();

    this.later(() => {
      this.deskBusy = false;
      const now = this.controller.getState();
      const stillDesk = now.phase === 'desk_audit' || now.phase === 'day7_overload';
      if (!stillDesk || this.voucherKeyOf(now) !== beforeKey) return;
      this.hooks.onSubmitDecision(decision);
    }, STAMP_SUBMIT_DELAY_MS);
  }

  private handleDockTarget(target: InteractiveTarget): void {
    if (target === 'desk') {
      this.hooks.onEnterDesk();
      return;
    }
    this.hooks.onInteractTarget(target);
    this.openRoomModal(target);
  }

  private closeModal(): void {
    // 焦苦垃圾咖啡必须立刻喝下，严禁点击背景或 Esc 逃避
    if (this.activeModal === 'coffee' && this.controller.getState().coffeeState === 'ready_terrible') {
      this.showToast('配给咖啡粉严禁浪费，必须立刻喝完！', 'warn');
      return;
    }
    this.cancelQte();
    this.cancelEating();
    this.activeModal = null;
    this.renderModal();
    this.renderHover();
  }

  private flipBook(direction: number): void {
    const state = this.controller.getState();
    const books = state.unlockedBooks;
    if (books.length === 0) return;
    const book = books.find((b) => b.id === this.bookModalId) ?? books[0];
    const maxSpread = Math.max(0, Math.ceil(book.pages.length / 2) - 1);
    this.bookSpreadIndex = clamp(this.bookSpreadIndex + direction, 0, maxSpread);
    this.renderModal();
  }

  private finaleNext(): void {
    if (this.finaleStepIndex < FINALE_ACTS.length - 1) {
      this.finaleStepIndex += 1;
      this.renderStage(this.controller.getState());
    }
    this.hooks.onFinaleNext();
  }

  private toggleMute(): void {
    this.muted = this.hooks.onToggleMute();
    this.refresh();
  }

  // ---------------------------------------------------------------- 键盘

  private handleKeyDown = (ev: KeyboardEvent): void => {
    if (ev.defaultPrevented) return;

    const source = ev.target as HTMLElement | null;
    const tag = source?.tagName ?? '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const state = this.controller.getState();
    const key = ev.key.toLowerCase();
    const confirmKey = ev.key === 'Enter' || ev.code === 'Space';

    if (key === 'escape') {
      if (this.settingsOpen) {
        ev.preventDefault();
        this.settingsOpen = false;
        this.renderGlobalChrome(state);
        return;
      }
      if (this.archiveBookId) {
        ev.preventDefault();
        this.archiveBookId = null;
        this.renderGlobalChrome(state);
        return;
      }
      if (this.archiveModalOpen) {
        ev.preventDefault();
        this.archiveModalOpen = false;
        this.renderGlobalChrome(state);
        return;
      }
      if (this.activeModal) {
        ev.preventDefault();
        this.closeModal();
      }
      return;
    }

    if (this.settingsOpen || this.archiveModalOpen || this.archiveBookId) {
      return;
    }

    if (key === 'm') {
      ev.preventDefault();
      this.toggleMute();
      return;
    }

    if (this.activeModal) {
      if (this.activeModal === 'coffee' && state.coffeeState === 'idle' && confirmKey) {
        ev.preventDefault();
        if (this.qteRunning) this.stopQte();
        else this.startQte();
        return;
      }
      if (this.activeModal === 'book') {
        if (ev.key === 'ArrowLeft') {
          ev.preventDefault();
          this.flipBook(-1);
        } else if (ev.key === 'ArrowRight') {
          ev.preventDefault();
          this.flipBook(1);
        }
      }
      return;
    }

    // 焦点在按钮上时，交给浏览器原生触发，避免重复
    if (tag === 'BUTTON' && confirmKey) return;

    switch (state.phase) {
      case 'title':
        if (confirmKey) {
          ev.preventDefault();
          this.hooks.onStartGame();
        }
        break;

      case 'wake_up':
        if (confirmKey) {
          ev.preventDefault();
          this.hooks.onFinishWakeUp();
        }
        break;

      case 'room_explore':
        if (key === '1') this.handleDockTarget('chute');
        else if (key === '2') this.handleDockTarget('coffee');
        else if (key === '3') this.handleDockTarget('plant');
        else if (key === '4') this.handleDockTarget('desk');
        break;

      case 'desk_audit':
      case 'day7_overload':
        if (confirmKey) {
          if (this.deskStep === 'await_intake') {
            ev.preventDefault();
            this.handleDeskIntake();
          } else if (this.deskStep === 'await_archive') {
            ev.preventDefault();
            this.handleDeskVacuum();
          }
        } else if (key === 'a' && this.deskStep === 'under_stamper') {
          ev.preventDefault();
          this.handleDeskApprove();
        } else if (key === 'r' && this.deskStep === 'under_stamper') {
          ev.preventDefault();
          this.handleDeskReject();
        }
        break;

      case 'day_summary':
        if (confirmKey) {
          ev.preventDefault();
          this.hooks.onNextDay();
        }
        break;

      case 'finale_reveal':
        if (confirmKey) {
          ev.preventDefault();
          this.finaleNext();
        }
        break;

      case 'early_collapse':
        if (confirmKey) {
          ev.preventDefault();
          this.hooks.onEarlyCollapseReview();
        }
        break;

      case 'ending_review':
        if (key === 'r' || confirmKey) {
          ev.preventDefault();
          this.hooks.onRestartGame();
        }
        break;

      default:
        break;
    }
  };
}
