export type TutorialStepKey =
  | 'intake'
  | 'manual'
  | 'decision'
  | 'archive'
  | 'warning';

export interface TutorialStepSpec {
  key: TutorialStepKey;
  index: number;
  total: number;
  selector: string | null;
  arrowSide: 'top' | 'bottom' | 'left' | 'right' | 'none';
  title: string;
  body: string;
  ctaLabel?: string;
}

export const TUTORIAL_STEPS: Record<TutorialStepKey, TutorialStepSpec> = {
  intake: {
    key: 'intake', index: 1, total: 5, selector: '.intake-slot', arrowSide: 'right',
    title: '引导 1/5 · 抽出待审单据',
    body: '点击左侧亮起的单据卡片（或按 [Space]），将其送入中央压印台。',
  },
  manual: {
    key: 'manual', index: 2, total: 5, selector: '.crt-monitor', arrowSide: 'left',
    title: '引导 2/5 · 阅读核算手册',
    body: '核对右侧 CRT 中的《核算手册》（条款 1.1 预审章、条款 1.2 算术平衡），确认中央单据是否合规。',
    ctaLabel: '我已看清规则 →',
  },
  decision: {
    key: 'decision', index: 3, total: 5, selector: '.control-panel', arrowSide: 'right',
    title: '引导 3/5 · 批准或退回单据',
    body: '合规点绿框【指纹识别 · 批准 [A]】；违规则拉红闸【机械退回闸 · 退回 [R]】。请根据手册作出判定。',
  },
  archive: {
    key: 'archive', index: 4, total: 5, selector: '.vacuum-slot-btn', arrowSide: 'left',
    title: '引导 4/5 · 真空归档吸入',
    body: '压印完成后，点击右侧【归档吸入】（或按 [Space]），将单据送入真空管道提交。',
  },
  warning: {
    key: 'warning', index: 5, total: 5, selector: null, arrowSide: 'none',
    title: '合规提示 5/5 · 切勿触碰无关部件',
    body: '基础流程已掌握。系统警告：工作时请专注单据与手册——严禁敲击管道壁、严禁抠弄铭牌、更不要碰工作台角落里任何无关的螺丝或缝隙。一切异常动作都将被记录。',
    ctaLabel: '我明白了，开始值勤',
  },
};

export const DESK_TUTORIAL_CSS = `
.dt-layer{position:fixed;inset:0;z-index:62;pointer-events:none;font-family:"Courier New",ui-monospace,Menlo,Consolas,monospace;color:#f1e6c8}
.dt-layer[hidden],.dt-highlight[hidden],.dt-arrow[hidden],.dt-card-foot[hidden],.dt-cta[hidden]{display:none!important}
.dt-highlight{position:fixed;pointer-events:none;box-sizing:border-box;border:2px solid #ffcc66;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.85),0 0 12px rgba(255,204,102,.6),inset 0 0 14px rgba(255,204,102,.18);animation:dt-pulse 1.7s ease-in-out infinite;background:linear-gradient(#ffcc66,#ffcc66) left top/14px 3px no-repeat,linear-gradient(#ffcc66,#ffcc66) left top/3px 14px no-repeat,linear-gradient(#ffcc66,#ffcc66) right top/14px 3px no-repeat,linear-gradient(#ffcc66,#ffcc66) right top/3px 14px no-repeat,linear-gradient(#ffcc66,#ffcc66) left bottom/14px 3px no-repeat,linear-gradient(#ffcc66,#ffcc66) left bottom/3px 14px no-repeat,linear-gradient(#ffcc66,#ffcc66) right bottom/14px 3px no-repeat,linear-gradient(#ffcc66,#ffcc66) right bottom/3px 14px no-repeat}
@keyframes dt-pulse{0%,100%{box-shadow:0 0 0 1px rgba(0,0,0,.85),0 0 8px rgba(255,204,102,.45),inset 0 0 10px rgba(255,204,102,.12)}50%{box-shadow:0 0 0 1px rgba(0,0,0,.85),0 0 18px rgba(255,204,102,.85),inset 0 0 18px rgba(255,204,102,.28)}}
.dt-arrow{position:fixed;pointer-events:none;font-size:24px;line-height:1;font-weight:700;color:#ffcc66;text-shadow:0 0 8px rgba(255,204,102,.9),0 2px 0 #3a2400;animation:dt-arrow-pop .75s steps(2,end) infinite}
.dt-arrow.is-right{transform:translate(0,-50%)}
.dt-arrow.is-left{transform:translate(-100%,-50%)}
.dt-arrow.is-top{transform:translate(-50%,-100%)}
.dt-arrow.is-bottom{transform:translate(-50%,0)}
@keyframes dt-arrow-pop{0%,100%{scale:1;opacity:1}50%{scale:1.18;opacity:.82}}
.dt-card{position:fixed;pointer-events:auto;box-sizing:border-box;width:320px;max-width:min(320px,calc(100vw - 16px));max-height:min(540px,calc(100vh - 16px));overflow:auto;padding:12px 14px;background:#15130d;border:2px solid #ffcc66;border-radius:2px;box-shadow:0 0 0 1px #000,0 8px 0 rgba(0,0,0,.35),0 0 20px rgba(0,0,0,.6);color:#f1e6c8;font-size:13px;line-height:1.55}
.dt-card.is-warning{width:min(420px,calc(100vw - 16px));border-color:#ff6b4a;box-shadow:0 0 0 1px #000,0 0 24px rgba(255,88,52,.5),inset 0 0 18px rgba(255,88,52,.14)}
.dt-card.is-warning .dt-card-title{color:#ff9a7a}
.dt-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding-bottom:6px;border-bottom:1px dashed rgba(255,204,102,.32)}
.dt-card-title{color:#ffcc66;font-size:13px;font-weight:700;letter-spacing:.03em}
.dt-skip{flex:none;padding:2px 7px;border:1px solid rgba(255,204,102,.42);border-radius:2px;background:transparent;color:#b8aa80;font:inherit;font-size:11px;line-height:1.3;cursor:pointer}
.dt-skip:hover{color:#ffcc66;border-color:#ffcc66}
.dt-card-body{margin:8px 0 0;white-space:pre-line}
.dt-card-foot{display:flex;justify-content:flex-end;margin-top:10px}
.dt-cta{padding:6px 12px;border:2px solid #ffe3a3;border-radius:2px;background:#ffcc66;color:#1b1608;box-shadow:0 3px 0 #7a5a18;font:inherit;font-size:12px;font-weight:700;cursor:pointer}
.dt-cta:active{transform:translateY(2px);box-shadow:0 1px 0 #7a5a18}
.dt-cta:focus-visible,.dt-skip:focus-visible{outline:2px solid #fff3c4;outline-offset:2px}
@media (max-height:540px){.dt-card{width:286px;padding:8px 10px;font-size:12px;line-height:1.4}.dt-card.is-warning{width:min(380px,calc(100vw - 16px))}.dt-card-title{font-size:12px}.dt-card-body{margin-top:6px}.dt-card-foot{margin-top:7px}.dt-cta{padding:5px 9px}.dt-arrow{font-size:20px}}
`;

export function renderDeskTutorialLayerHtml(): string {
  return '<div class="dt-layer" hidden><div class="dt-highlight" aria-hidden="true"></div><div class="dt-arrow" aria-hidden="true"></div><div class="dt-card" role="status" aria-live="polite"><div class="dt-card-head"><span class="dt-card-title"></span><button type="button" class="dt-skip" data-action="tutorial-skip">跳过</button></div><p class="dt-card-body"></p><div class="dt-card-foot"><button type="button" class="dt-cta" data-action="tutorial-next"></button></div></div></div>';
}

type ArrowSide = TutorialStepSpec['arrowSide'];
type BoxSide = Exclude<ArrowSide, 'none'>;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const ARROW_CONFIG: Record<ArrowSide, { char: string; className: string }> = {
  top: { char: '↓', className: 'is-top' },
  bottom: { char: '↑', className: 'is-bottom' },
  left: { char: '→', className: 'is-left' },
  right: { char: '←', className: 'is-right' },
  none: { char: '', className: '' },
};

const CARD_ORDER: Record<ArrowSide, readonly BoxSide[]> = {
  right: ['right', 'left', 'bottom', 'top'],
  left: ['left', 'right', 'bottom', 'top'],
  top: ['top', 'bottom', 'right', 'left'],
  bottom: ['bottom', 'top', 'right', 'left'],
  none: ['right', 'left', 'bottom', 'top'],
};

function clampViewport(value: number, size: number, viewport: number): number {
  return Math.max(8, Math.min(value, viewport - size - 8));
}

function overlaps(a: Box, b: Box): boolean {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  );
}

function overlapArea(a: Box, b: Box): number {
  const width = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const height = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

function cardCandidate(side: BoxSide, target: Box, cardW: number, cardH: number): { left: number; top: number } {
  const gap = 40;
  if (side === 'right') {
    return { left: target.left + target.width + gap, top: target.top + target.height / 2 - cardH / 2 };
  }
  if (side === 'left') {
    return { left: target.left - gap - cardW, top: target.top + target.height / 2 - cardH / 2 };
  }
  if (side === 'top') {
    return { left: target.left + target.width / 2 - cardW / 2, top: target.top - gap - cardH };
  }
  return { left: target.left + target.width / 2 - cardW / 2, top: target.top + target.height + gap };
}

function centerCard(card: HTMLElement): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  card.style.left = `${clampViewport((vw - cw) / 2, cw, vw)}px`;
  card.style.top = `${clampViewport((vh - ch) / 2, ch, vh)}px`;
}

function placeCard(card: HTMLElement, rect: DOMRect, side: ArrowSide): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  const safeTarget: Box = {
    left: rect.left - 4,
    top: rect.top - 4,
    width: rect.width + 8,
    height: rect.height + 8,
  };
  let bestLeft = clampViewport((vw - cw) / 2, cw, vw);
  let bestTop = clampViewport((vh - ch) / 2, ch, vh);
  let bestArea = Number.POSITIVE_INFINITY;
  for (const candidateSide of CARD_ORDER[side]) {
    const raw = cardCandidate(candidateSide, safeTarget, cw, ch);
    const left = clampViewport(raw.left, cw, vw);
    const top = clampViewport(raw.top, ch, vh);
    const box: Box = { left, top, width: cw, height: ch };
    if (!overlaps(box, safeTarget)) {
      bestLeft = left;
      bestTop = top;
      break;
    }
    const area = overlapArea(box, safeTarget);
    if (area < bestArea) {
      bestArea = area;
      bestLeft = left;
      bestTop = top;
    }
  }
  card.style.left = `${bestLeft}px`;
  card.style.top = `${bestTop}px`;
}

function placeHighlight(highlight: HTMLElement, rect: DOMRect): void {
  highlight.hidden = false;
  highlight.style.left = `${rect.left - 4}px`;
  highlight.style.top = `${rect.top - 4}px`;
  highlight.style.width = `${rect.width + 8}px`;
  highlight.style.height = `${rect.height + 8}px`;
}

function placeArrow(arrow: HTMLElement, side: ArrowSide, rect: DOMRect): void {
  const config = ARROW_CONFIG[side];
  if (side === 'none') {
    arrow.hidden = true;
    arrow.textContent = '';
    arrow.className = 'dt-arrow';
    return;
  }
  arrow.hidden = false;
  arrow.textContent = config.char;
  arrow.className = `dt-arrow ${config.className}`;
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  if (side === 'right') {
    arrow.style.left = `${rect.right + 10}px`;
    arrow.style.top = `${centerY}px`;
  } else if (side === 'left') {
    arrow.style.left = `${rect.left - 10}px`;
    arrow.style.top = `${centerY}px`;
  } else if (side === 'top') {
    arrow.style.left = `${centerX}px`;
    arrow.style.top = `${rect.top - 10}px`;
  } else {
    arrow.style.left = `${centerX}px`;
    arrow.style.top = `${rect.bottom + 10}px`;
  }
}

export function positionDeskTutorial(layer: HTMLElement, spec: TutorialStepSpec | null, scopeEl: HTMLElement | null): void {
  if (!spec) {
    layer.hidden = true;
    return;
  }
  layer.hidden = false;

  const card = layer.querySelector<HTMLElement>('.dt-card');
  const highlight = layer.querySelector<HTMLElement>('.dt-highlight');
  const arrow = layer.querySelector<HTMLElement>('.dt-arrow');
  const titleEl = layer.querySelector<HTMLElement>('.dt-card-title');
  const bodyEl = layer.querySelector<HTMLElement>('.dt-card-body');
  const footEl = layer.querySelector<HTMLElement>('.dt-card-foot');
  const ctaEl = layer.querySelector<HTMLButtonElement>('.dt-cta');
  if (!card || !highlight || !arrow || !titleEl || !bodyEl || !footEl || !ctaEl) return;

  titleEl.textContent = spec.title;
  bodyEl.textContent = spec.body;
  const hasCta = typeof spec.ctaLabel === 'string' && spec.ctaLabel.length > 0;
  footEl.hidden = !hasCta;
  ctaEl.hidden = !hasCta;
  ctaEl.textContent = hasCta ? (spec.ctaLabel ?? '') : '';

  const isWarning = spec.key === 'warning';
  card.classList.toggle('is-warning', isWarning);

  const target = spec.selector !== null && scopeEl !== null
    ? scopeEl.querySelector<HTMLElement>(spec.selector)
    : null;
  const rect = target ? target.getBoundingClientRect() : null;

  if (isWarning || rect === null || rect.width < 4 || rect.height < 4) {
    highlight.hidden = true;
    arrow.hidden = true;
    arrow.textContent = '';
    arrow.className = 'dt-arrow';
    centerCard(card);
    return;
  }

  placeHighlight(highlight, rect);
  placeArrow(arrow, spec.arrowSide, rect);
  placeCard(card, rect, spec.arrowSide);
}