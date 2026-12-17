import type {
  AuditDecision,
  AuditVoucher,
  BookExcerpt,
  DayConfig,
  GameState,
  ManualRule,
} from '../game/types';

export type DeskStep =
  | 'await_intake'
  | 'under_stamper'
  | 'scanning'
  | 'stamping'
  | 'await_archive'
  | 'vacuuming';

export type DeskTab = 'manual' | 'book';

export interface DeskRenderInput {
  state: GameState;
  dayConfig: DayConfig;
  voucher: AuditVoucher | null;
  deskStep: DeskStep;
  pendingDecision: AuditDecision | null;
  activeTab: DeskTab;
  auditFeedback: { text: string; tone: 'good' | 'bad' | 'rebel' } | null;
  pipeFlash: { text: string; tone: 'idle' | 'warn' | 'rebel' | 'bad' } | null;
  isMuted: boolean;
  /** 仅当刚盖章落印的一帧为 true，防止阅读暗格/重绘时反复重播盖章动画 */
  playStampAnim?: boolean;
  /** 仅当刚掀开暗格的一帧为 true，防止重绘时暗格闪烁重播打开动画 */
  playHatchAnim?: boolean;
  /** 暗格开启后的 10 秒监控扫描倒计时（秒），null 表示未计时 */
  hatchRemainSec?: number | null;
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value: string): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const [intPart = '0', decPart = '00'] = Math.abs(value).toFixed(2).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${value < 0 ? '-' : ''}${grouped}.${decPart}`;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function renderLamp(label: string, value: number, forcedTone?: 'is-good' | 'is-warn' | 'is-bad'): string {
  const pct = clampPercent(value);
  const tone = forcedTone ?? (pct >= 60 ? 'is-good' : pct >= 30 ? 'is-warn' : 'is-bad');
  return `<span class="lamp ${tone}" data-value="${pct}"><i class="lamp-dot"></i><span class="lamp-label">${escapeHtml(label)}</span><span class="lamp-val">${pct}</span></span>`;
}

function renderManualRule(rule: ManualRule, isCorrupted: boolean): string {
  const bodyText = isCorrupted && rule.corruptedBody ? rule.corruptedBody : rule.body;
  return `<article class="manual-rule${rule.isNew ? ' is-new' : ''}${isCorrupted && rule.corruptedBody ? ' is-corrupt' : ''}">
    <h4 class="rule-head"><span class="rule-code">${escapeHtml(rule.code)}</span>${escapeHtml(rule.title)}</h4>
    <p class="rule-body">${escapeHtml(bodyText)}</p>
  </article>`;
}

function renderBookItem(book: BookExcerpt): string {
  return `<button type="button" class="book-item" data-action="open-book-by-id" data-book-id="${escapeHtml(book.id)}">
    <span class="book-title">${escapeHtml(book.title)}</span>
    <span class="book-author">${escapeHtml(book.author)}</span>
  </button>`;
}

interface VoucherViewOptions {
  stamped: boolean;
  playStampAnim: boolean;
  sucking: boolean;
  decision: AuditDecision | null;
}

function renderVoucher(v: AuditVoucher, opts: VoucherViewOptions): string {
  const stampLabel = opts.decision === 'reject' ? '退回重算' : opts.decision === 'approve' ? '已签字担责' : '已核';
  const stampTone = opts.decision === 'reject' ? 'is-reject' : 'is-approve';
  const finalStamp = opts.stamped
    ? `<div class="final-stamp ${stampTone}${opts.playStampAnim ? ' is-animating' : ''}"><span>${stampLabel}</span></div>`
    : '';
  const preStamp = v.stampPresent
    ? `<span class="voucher-prestamp is-ok">AI 已核</span>`
    : `<span class="voucher-prestamp is-blank" aria-hidden="true"></span>`;
  const faintWhisper = v.faintWhisper
    ? `<p class="voucher-faint-whisper">${escapeHtml(v.faintWhisper)}</p>`
    : '';
  return `<article class="voucher-paper${opts.stamped ? ' is-stamped' : ''}${opts.sucking ? ' is-sucking' : ''}">
    <div class="voucher-perf" aria-hidden="true"></div>
    <div class="voucher-sheet">
      <div class="voucher-banner">
        <span class="voucher-org">中央清算署 · 人工担责审批凭证</span>
        ${preStamp}
      </div>
      <header class="voucher-head">
        <span class="voucher-id">NO.${escapeHtml(v.id)}</span>
        <span class="voucher-date">记账日 ${escapeHtml(v.date)}</span>
      </header>
      <p class="voucher-meta">
        <span><em class="meta-k">发起部门</em>${escapeHtml(v.department)}</span>
        <span><em class="meta-k">核算科目</em>${escapeHtml(v.accountCode)}</span>
      </p>
      <dl class="voucher-figures">
        <div><dt>申报金额</dt><dd>¥${formatMoney(v.amount)}</dd></div>
        <div><dt>附加税额</dt><dd>¥${formatMoney(v.tax)}</dd></div>
        <div class="is-total"><dt>核定合计</dt><dd>¥${formatMoney(v.total)}</dd></div>
      </dl>
      <p class="voucher-memo"><span class="memo-label">经办附言</span>${escapeHtml(v.memo)}</p>
      <p class="voucher-ai"><span class="ai-tag">AI 置信 ${escapeHtml(v.aiConfidence)}</span>${escapeHtml(v.aiNote)}</p>
      ${faintWhisper}
      <footer class="voucher-sign-row">
        <span>担责签字人：SIGNER-7741</span>
        <span class="sign-line">${opts.stamped ? (opts.decision === 'reject' ? '状态：退回重算' : '状态：已签字生效') : '等待生物核验压章…'}</span>
      </footer>
    </div>
    ${finalStamp}
  </article>`;
}

export function renderDeskWorkbench(input: DeskRenderInput): string {
  const {
    state,
    dayConfig,
    voucher,
    deskStep,
    pendingDecision,
    activeTab,
    auditFeedback,
    pipeFlash,
    isMuted,
  } = input;

  const secret = state.secret;
  const rules = dayConfig.rules ?? [];
  const books = state.unlockedBooks ?? [];
  const vouchers = dayConfig.vouchers ?? [];
  const records = state.todayRecords ?? [];

  const isEmptyIntake = deskStep === 'await_intake';
  const isScanning = deskStep === 'scanning';
  const isStamping = deskStep === 'stamping';
  const isArchiveStep = deskStep === 'await_archive';
  const isDrawing = deskStep === 'vacuuming';
  const canDecide = deskStep === 'under_stamper' || isScanning;
  const finalStamped = isArchiveStep || isDrawing;
  const intakeHasTicket = isEmptyIntake && voucher !== null;

  const screwDeg = Math.round((Number.isFinite(secret.screwTurns) ? secret.screwTurns : 0) * 90);
  const hasUnreadSecret =
    (secret.pipeReplied && !secret.compartmentUnlocked) ||
    (secret.compartmentUnlocked && !secret.compartmentOpen && Boolean(dayConfig.rebelMessage) && !state.rebelMessageReadToday);

  const voucherTotal = vouchers.length;
  const processedCount = records.length;
  const progressPct = clampPercent(voucherTotal > 0 ? (processedCount / voucherTotal) * 100 : 0);
  const progressTone = progressPct >= 100 ? 'is-good' : 'is-warn';

  // ── 顶栏：可拖动抓握条、日期、晶体管数码灯、系统反馈、静音/离席 ──
  const statusBannerText = pipeFlash
    ? pipeFlash.text
    : auditFeedback
      ? auditFeedback.text
      : isEmptyIntake
        ? 'SYS: STANDBY · 等待从左侧进件槽抽出单据'
        : isArchiveStep
          ? 'SYS: STAMPED · 请将单据投入右侧真空归档口'
          : 'SYS: AUDIT · 核对右侧 CRT 手册后执行生物核验';
  const statusBannerTone = pipeFlash
    ? `is-${pipeFlash.tone}`
    : auditFeedback
      ? `is-${auditFeedback.tone}`
      : 'is-idle';

  const topbarHtml = `<header class="desk-topbar" title="按住此处可拖动工作台 · 双击回中">
    <div class="topbar-left">
      <span class="drag-grip" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>
      <span class="desk-day">DAY 0${state.day} // ${escapeHtml(dayConfig.dateLabel)}</span>
      <span class="lamp-row">${renderLamp('SAN', state.san)}${renderLamp('饱食', state.hunger)}${renderLamp('合规', state.compliance)}${renderLamp('进度', progressPct, progressTone)}</span>
    </div>
    <div class="topbar-center">
      <span class="audit-feedback ${statusBannerTone}" aria-live="polite">${escapeHtml(statusBannerText)}</span>
    </div>
    <div class="topbar-right">
      <button type="button" class="desk-btn mute-btn${isMuted ? ' is-muted' : ''}" data-action="toggle-mute" aria-pressed="${isMuted}" aria-label="${isMuted ? '取消静音' : '静音'}">${isMuted ? '静音' : '声响'}</button>
      <button type="button" class="desk-btn leave-btn" data-action="leave-desk">离席</button>
    </div>
  </header>`;

  // ── 第 7 天过载警报条（动态递减加时） ──
  const overloadDone = Number.isFinite(state.overloadProcessed) ? state.overloadProcessed : processedCount;
  const overloadSec = Number.isFinite(state.overloadTimerSec) ? Math.max(0, state.overloadTimerSec) : 0;
  const lastBonus = Number.isFinite(state.overloadLastBonusSec) ? state.overloadLastBonusSec : 0;
  const bonusTag =
    overloadDone > 0
      ? lastBonus > 0
        ? ` · 刚延长 +${lastBonus.toFixed(1)}s（递减中）`
        : ' · 延长已耗尽！'
      : ' · 取单→审批→归档以争取加时';
  const overloadHtml = dayConfig.isOverloadDay === true
    ? `<div class="overload-strip" role="status">
        <i class="overload-dot" aria-hidden="true"></i>
        <span class="overload-label">过载倒计时 · 剩余 ${overloadSec.toFixed(1)}s${bonusTag}</span>
        <span class="overload-count">已处理 ${overloadDone} 份（队列积压 99,412+）</span>
      </div>`
    : '';

  // ── 左栏：进件槽 + 晶体管判定台 ──
  const decisionDisabled = canDecide ? '' : 'disabled';
  const intakeColHtml = `<section class="desk-col desk-col-intake" aria-label="进件与判定">
    <div class="intake-slot${intakeHasTicket ? ' has-ticket' : ''}">
      ${intakeHasTicket && voucher
        ? `<button type="button" class="intake-ticket" data-action="desk-intake">
            <span class="ticket-id">${escapeHtml(voucher.id)}</span>
            <span class="ticket-prompt">抽出单据 [Space]</span>
          </button>`
        : `<span class="slot-idle">槽口空置</span>`}
    </div>
    <div class="control-panel">
      <button type="button" class="biometric-pad${isScanning ? ' is-scanning' : ''}" data-action="desk-approve" ${decisionDisabled}>
        <span class="pad-status">${isScanning ? 'SCANNING...' : canDecide ? 'BIOMETRIC READY' : 'LOCKED'}</span>
        <svg class="fingerprint" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
          <path d="M5.5 18.5a10.5 10.5 0 0 1 21 0"/>
          <path d="M9 20.5a7 7 0 0 1 14 0"/>
          <path d="M12.5 22.5a3.5 3.5 0 0 1 7 0"/>
          <path d="M16 25.5V20"/>
        </svg>
        <span class="scan-beam" aria-hidden="true"></span>
        <span class="pad-label">指纹识别 · 批准 [A]</span>
      </button>
      <button type="button" class="reject-lever" data-action="desk-reject" ${decisionDisabled}>
        <span class="lever-knob" aria-hidden="true"></span>
        <span class="lever-label">机械退回闸 · 退回 [R]</span>
      </button>
    </div>
    <button type="button" class="chassis-plate" data-action="tap-plate" aria-label="机箱铭牌">
      <div class="plate-head">
        <span class="plate-model">AUDIT-7741 // MK-IV</span>
        <span class="tube-leds"><i class="t-led is-on"></i><i class="t-led is-amber"></i><i class="t-led"></i></span>
      </div>
      <div class="plate-vents"><i></i><i></i><i></i><i></i><i></i></div>
    </button>
  </section>`;

  // ── 中栏：自动印章机 + 单据压印台（未取票绝不出现单据） ──
  const trayHtml = !isEmptyIntake && voucher
    ? renderVoucher(voucher, {
        stamped: finalStamped,
        playStampAnim: Boolean(input.playStampAnim),
        sucking: isDrawing,
        decision: pendingDecision,
      })
    : `<div class="tray-empty">
        <span class="tray-reticle" aria-hidden="true"></span>
        <span class="tray-hint">${isEmptyIntake ? '压印台空置 · 请先从左侧进件槽抽出单据' : '压印台空置 · 等待进件'}</span>
      </div>`;

  const paperColHtml = `<section class="desk-col desk-col-paper" aria-label="印章机与压印台">
    <div class="stamper-head${isStamping ? ' is-pressing' : ''}" aria-hidden="true">
      <span class="stamper-rail left"></span>
      <span class="stamper-rail right"></span>
      <span class="steam-vent left"><i class="steam-puff"></i></span>
      <div class="stamper-body">
        <span class="pressure-gauge"><i class="gauge-needle"></i></span>
        <div class="stamper-core">
          <span class="stamper-title">HYD-STAMPER // 4.2 BAR</span>
          <span class="stamper-leds">
            <i class="stamper-led is-${deskStep}"></i>
            <i class="stamper-subled"></i>
          </span>
        </div>
        <span class="stamper-block"></span>
      </div>
      <span class="steam-vent right"><i class="steam-puff"></i></span>
    </div>
    <div class="paper-tray">
      <div class="tray-ruler" aria-hidden="true"><span>00</span><span>05</span><span>10</span><span>15</span><span>20</span></div>
      ${trayHtml}
    </div>
  </section>`;

  // ── 右栏：绿屏 CRT 监视器 + 真空管道装置 ──
  const isSanCorrupt = state.san < 45;
  const manualHtml = rules.length > 0
    ? rules.map((r) => renderManualRule(r, isSanCorrupt)).join('')
    : `<p class="crt-empty">本日无条款</p>`;
  const booksHtml = books.length > 0
    ? books.map(renderBookItem).join('')
    : `<p class="crt-empty">书架空置 · 尚未拾得纸质书</p>`;
  const screenHtml = activeTab === 'book' ? booksHtml : manualHtml;

  const rackColHtml = `<section class="desk-col desk-col-rack" aria-label="监视器与真空管道">
    <div class="crt-monitor">
      <div class="crt-bezel">
        <div class="crt-tabs" role="tablist">
          <button type="button" class="crt-tab${activeTab === 'manual' ? ' is-active' : ''}" data-tab="manual" role="tab" aria-selected="${activeTab === 'manual'}">核算手册</button>
          <button type="button" class="crt-tab${activeTab === 'book' ? ' is-active' : ''}" data-tab="book" role="tab" aria-selected="${activeTab === 'book'}">纸质书</button>
        </div>
        <div class="crt-screen" role="tabpanel">
          <div class="crt-sysline"><span>${activeTab === 'book' ? 'ARCHIVE.LIB' : 'MANUAL.SYS'} // DAY 0${state.day}</span><span>CRT-7741</span></div>
          ${screenHtml}
          <div class="crt-cursor" aria-hidden="true">&gt; _</div>
        </div>
      </div>
    </div>
    <div class="vacuum-unit">
      <button type="button" class="vacuum-pipe-body${isDrawing ? ' is-drawing' : ''}" data-action="knock-pipe" aria-label="真空管道壁">
        <span class="pipe-clamp" aria-hidden="true"></span>
        <span class="pipe-flow" aria-hidden="true">${'<i></i>'.repeat(4)}</span>
        <span class="pipe-clamp" aria-hidden="true"></span>
      </button>
      <button type="button" class="vacuum-slot-btn${isArchiveStep ? ' is-ready' : ''}" data-action="desk-vacuum" ${isArchiveStep ? '' : 'disabled'}>
        <span class="slot-grill" aria-hidden="true"></span>
        <span class="slot-label">归档吸入</span>
      </button>
    </div>
  </section>`;

  // ── 隐藏检修暗格（仅在盖板掀开时出现） ──
  const rebelMessage = dayConfig.rebelMessage;
  const rebelLines = rebelMessage?.lines ?? [];
  const hatchBodyHtml = rebelMessage
    ? `<p class="hatch-meta">${escapeHtml(rebelMessage.sender)} · ${escapeHtml(rebelMessage.timestamp)}</p>
       ${rebelLines.map((line) => `<p class="hatch-line">${escapeHtml(line)}</p>`).join('')}
       <p class="hatch-directive">${escapeHtml(rebelMessage.directive)}</p>`
    : `<p class="hatch-line">载波里只剩噪声。</p>
       <p class="hatch-line">管道另一头，有人用同样的频率呼吸。</p>`;
  const hatchSec = typeof input.hatchRemainSec === 'number' ? Math.max(0, input.hatchRemainSec) : null;
  const hatchTimerBadge =
    hatchSec !== null
      ? `<span class="hatch-timer${hatchSec <= 3.5 ? ' is-urgent' : ''}">监控扫描 ${hatchSec.toFixed(1)}s</span>`
      : '';
  const hatchAlarmBar =
    secret.compartmentOpen === true && hatchSec !== null
      ? `<div class="hatch-alarm-bar${hatchSec <= 3.5 ? ' is-urgent' : ''}" role="alert">⚠ 暗格暴露倒计时 <strong class="hatch-timer-val">${hatchSec.toFixed(1)}s</strong> — 超时未合盖将受重罚并降级！</div>`
      : '';
  const hatchHtml = secret.compartmentOpen === true
    ? `<aside class="secret-hatch${input.playHatchAnim ? ' is-animating' : ''}" aria-label="检修暗格">
        <header class="hatch-head">
          <span class="hatch-code">CRACK_07</span>
          ${hatchTimerBadge}
          <button type="button" class="hatch-close" data-action="close-hatch" aria-label="合上检修暗格">合盖</button>
        </header>
        <div class="hatch-body">${hatchBodyHtml}</div>
      </aside>`
    : '';

  return `<div class="desk-shell${dayConfig.isOverloadDay === true ? ' is-overload' : ''}">
    <span class="chassis-screw tl"></span>
    <span class="chassis-screw tr"></span>
    <span class="chassis-screw br"></span>
    <button type="button" class="chassis-screw bl${hasUnreadSecret ? ' has-glow' : ''}${secret.compartmentUnlocked ? ' is-unlocked' : ''}" data-action="turn-screw" style="--screw-deg:${screwDeg}deg" aria-label="机箱角螺丝"></button>
    ${topbarHtml}
    ${overloadHtml}
    ${hatchAlarmBar}
    <div class="desk-main">
      ${intakeColHtml}
      ${paperColHtml}
      ${rackColHtml}
    </div>
    ${hatchHtml}
  </div>`;
}
