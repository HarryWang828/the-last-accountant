/**
 * 《最后的会计师 / The Last Accountant》
 * CRT 像素工业风 UI 片段：右上角设置齿轮 / 系统设置弹窗 / 横屏指引条 / 成就展示柜。
 * 所有可交互节点均暴露 data-action，交由 GameUI.ts 统一事件委托。
 */
import { ENDING_CATALOG, getBookCatalog } from '../game/achievements';
import type {
  ArchiveData,
  BookCatalogItem,
  EndingMeta,
} from '../game/achievements';

function escapeHtml(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BOOK_TITLE_KEYS = ['title', 'name', 'heading', 'label', 'caption'] as const;

/** 兼容 BookExcerpt 字段命名差异，取不到标题时回退到日期占位。 */
function resolveBookTitle(book: unknown, fallback: string): string {
  if (typeof book !== 'object' || book === null) return fallback;
  const record = book as Record<string, unknown>;
  for (const key of BOOK_TITLE_KEYS) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return fallback;
}

const GEAR_SVG = `<svg class="gear-icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><path fill="currentColor" d="M8 0h4v3H8zM8 17h4v3H8zM0 8h3v4H0zM17 8h3v4h-3zM3 3h14v14H3zM7 13h6V7H7zM8 8h4v4H8z"/></svg>`;

const LANDSCAPE_SVG = `<svg viewBox="0 0 28 22" width="26" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"><rect x="6.5" y="6.5" width="15" height="10"/><path d="M10.5 14.5h7"/><path d="M3.5 12A10 10 0 0 1 13.5 2"/><path d="M13.5 0.5 16.7 2l-3.2 1.5z" fill="currentColor" stroke="none"/></svg>`;

/** 1. 右上角常驻齿轮图标按钮（fixed，不遮挡正文，横竖屏均可点击）。 */
export function renderSettingsGearButton(): string {
  return `<button type="button" class="gear-fab" data-action="open-settings" aria-label="系统设置" title="系统设置">${GEAR_SVG}</button>`;
}

/** 2. 系统设置弹窗：BGM / SFX / 档案清空。 */
export function renderSettingsModal(musicMuted: boolean, sfxMuted: boolean): string {
  const musicOn = musicMuted !== true;
  const sfxOn = sfxMuted !== true;

  return `<div class="settings-backdrop">
      <div class="settings-modal" role="dialog" aria-modal="true" aria-label="系统设置">
        <header class="settings-head">
          <h2 class="settings-title">系统设置 // AUDIO &amp; ARCHIVE</h2>
        </header>
        <div class="settings-rows">
          <div class="settings-row">
            <span class="settings-label">8-bit 背景音乐 (BGM)</span>
            <button type="button" class="settings-toggle ${musicOn ? 'is-on' : 'is-off'}" data-action="toggle-music" aria-pressed="${musicMuted === true ? 'true' : 'false'}" title="切换背景音乐">${musicOn ? '已开启' : '已静音'}</button>
          </div>
          <div class="settings-row">
            <span class="settings-label">环境与交互音效 (SFX)</span>
            <button type="button" class="settings-toggle ${sfxOn ? 'is-on' : 'is-off'}" data-action="toggle-sfx" aria-pressed="${sfxMuted === true ? 'true' : 'false'}" title="切换音效">${sfxOn ? '已开启' : '已静音'}</button>
          </div>
          <div class="settings-row settings-row-danger">
            <span class="settings-label">档案柜持久化进度</span>
            <button type="button" class="settings-danger" data-action="reset-archive" title="清空全部成就记录">清空全部成就记录</button>
          </div>
        </div>
        <footer class="settings-foot">
          <button type="button" class="settings-close" data-action="close-settings">关闭设置</button>
        </footer>
      </div>
    </div>`;
}

/** 3. 标题页首次开始时的「重力感应横屏体验」像素图标指引条。 */
export function renderLandscapeGuide(): string {
  return `<div class="landscape-guide" role="note">
      <span class="landscape-guide-icon" aria-hidden="true">${LANDSCAPE_SVG}</span>
      <p class="landscape-guide-text">推荐开启重力感应（自动旋转）并横屏游玩，以获得最佳 3D 房间与物理审计台体验</p>
    </div>`;
}

function renderEndingSlot(meta: EndingMeta, unlocked: boolean, isCurrent: boolean): string {
  const cls = [
    'ach-slot',
    unlocked ? 'is-unlocked' : 'is-locked',
    isCurrent ? 'is-current' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (unlocked) {
    return `<article class="${cls}" data-ending-id="${escapeHtml(meta.id)}">
          <span class="ach-slot-tag">${escapeHtml(meta.tag)}</span>
          <h4 class="ach-slot-title">${escapeHtml(meta.title)}</h4>${isCurrent ? '\n          <span class="ach-slot-flag">本次达成</span>' : ''}
        </article>`;
  }

  return `<article class="${cls}" data-ending-id="${escapeHtml(meta.id)}" aria-label="尚未观测的结局">
          <span class="ach-slot-tag">尚未观测的分支</span>
          <h4 class="ach-slot-title">???</h4>
          <p class="ach-slot-hint">${escapeHtml(meta.hint)}</p>
        </article>`;
}

function renderBookSlot(item: BookCatalogItem, unlocked: boolean): string {
  const isRebel = item.track === 'rebel';
  const trackLabel = isRebel ? '7740密条' : '宣传册';
  const trackClass = isRebel ? 'is-rebel' : 'is-obedient';

  if (unlocked) {
    const fallback = isRebel
      ? `第 ${item.day} 日 · 7740 密条`
      : `第 ${item.day} 日 · 顺从读物`;
    const title = resolveBookTitle(item.book, fallback);
    return `<button type="button" class="ach-book is-unlocked ${trackClass}" data-action="open-archive-book" data-book-id="${escapeHtml(item.id)}" data-book-track="${escapeHtml(item.track)}" data-book-day="${escapeHtml(item.day)}">
            <span class="ach-book-track">${trackLabel}</span>
            <span class="ach-book-title">${escapeHtml(title)}</span>
            <span class="ach-book-cta">点击重温</span>
          </button>`;
  }

  return `<div class="ach-book is-locked ${trackClass}" aria-disabled="true">
            <span class="ach-book-track">${trackLabel}</span>
            <span class="ach-book-title">???</span>
            <span class="ach-book-meta">未归档文献 · Day ${escapeHtml(item.day)}</span>
          </div>`;
}

function renderBookGroup(items: BookCatalogItem[], unlockedBookIds: Set<string>): string {
  return items.map((item) => renderBookSlot(item, unlockedBookIds.has(item.id))).join('');
}

/** 4. 成就展示柜：5 大结局 + 10 份双轨读物（未解锁以 ??? 展示）。 */
export function renderArchiveShowcase(
  archive: ArchiveData,
  highlightEndingId?: string | null,
): string {
  const safe = (archive ?? {}) as Partial<ArchiveData>;
  const rawEndings = safe.unlockedEndings;
  const rawBooks = safe.unlockedBooks;
  const endingIds = Array.isArray(rawEndings) ? rawEndings.map(String) : [];
  const bookIds = Array.isArray(rawBooks) ? rawBooks.map(String) : [];
  const endingSet = new Set<string>(endingIds);
  const bookSet = new Set<string>(bookIds);
  const rawRuns = safe.totalRuns;
  const totalRuns =
    typeof rawRuns === 'number' && Number.isFinite(rawRuns)
      ? Math.max(0, Math.trunc(rawRuns))
      : 0;

  const bookCatalog = getBookCatalog();
  const unlockedEndingCount = ENDING_CATALOG.filter((e) => endingSet.has(e.id)).length;
  const unlockedBookCount = bookCatalog.filter((b) => bookSet.has(b.id)).length;

  const endingSlots = ENDING_CATALOG.map((meta) => {
    const unlocked = endingSet.has(meta.id);
    const isCurrent =
      unlocked &&
      typeof highlightEndingId === 'string' &&
      highlightEndingId.length > 0 &&
      highlightEndingId === meta.id;
    return renderEndingSlot(meta, unlocked, isCurrent);
  }).join('');

  const obedientBooks = bookCatalog.filter((item) => item.track === 'obedient');
  const rebelBooks = bookCatalog.filter((item) => item.track === 'rebel');

  const statsText =
    `结局 ${unlockedEndingCount}/${ENDING_CATALOG.length} · 读物 ${unlockedBookCount}/${bookCatalog.length} · 累计循环 ${totalRuns} 次`;

  return `<section class="archive-showcase" aria-label="样本观测成就展示柜">
      <header class="archive-head">
        <h3 class="archive-title">样本观测成就展示柜 // ARCHIVE</h3>
        <span class="archive-stats">${escapeHtml(statsText)}</span>
      </header>
      <h4 class="archive-section-title">结局陈列架 // ENDINGS</h4>
      <div class="ach-grid">${endingSlots}</div>
      <h4 class="archive-section-title">双轨读物陈列架 // DOCUMENTS</h4>
      <div class="ach-books-grid">
        <div class="ach-books-group" data-track="obedient">${renderBookGroup(obedientBooks, bookSet)}</div>
        <div class="ach-books-group" data-track="rebel">${renderBookGroup(rebelBooks, bookSet)}</div>
      </div>
    </section>`;
}

export const ARCHIVE_UI_STYLES: string = `
/* ===== 右上角齿轮按钮 ===== */
.gear-fab{position:fixed;top:8px;right:8px;z-index:75;display:flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border:2px solid #2f6b4a;background:rgba(7,16,12,.94);color:#9ff2b0;cursor:pointer;-webkit-tap-highlight-color:transparent;box-shadow:0 0 0 1px #04100a,0 0 10px rgba(47,214,143,.22);transition:transform .14s steps(2),color .14s steps(2),border-color .14s steps(2)}
.gear-fab:hover,.gear-fab:active{color:#ffcc66;border-color:#ffcc66;transform:rotate(45deg)}
.gear-fab:focus-visible{outline:2px solid #ffcc66;outline-offset:2px}
.gear-fab svg{display:block;width:20px;height:20px;image-rendering:pixelated}

/* ===== 设置弹窗（CRT 硬边） ===== */
.settings-backdrop{position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:12px;background:rgba(2,6,4,.84);pointer-events:auto}
.settings-modal{box-sizing:border-box;width:100%;max-width:420px;max-height:calc(100dvh - 24px);overflow-y:auto;border:2px solid #2f6b4a;background:#08110c;color:#9ff2b0;font-family:"Courier New",ui-monospace,monospace;box-shadow:0 0 0 1px #030705,0 0 22px rgba(47,214,143,.18);display:flex;flex-direction:column;gap:10px;padding:12px;pointer-events:auto}
.settings-head{padding-bottom:8px;border-bottom:1px dashed #24483a}
.settings-title{margin:0;font-size:13px;line-height:1.4;letter-spacing:.08em;color:#ffcc66}
.settings-rows{display:flex;flex-direction:column;gap:8px}
.settings-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px;border:1px solid #1d3a2b;background:#0c1712}
.settings-row-danger{border-color:#5a2a26;background:#120b0a}
.settings-label{min-width:0;font-size:12px;line-height:1.4;color:#bfe9cd;word-break:break-word}
.settings-toggle{flex:0 0 auto;min-width:78px;padding:7px 10px;font:inherit;font-size:12px;font-weight:700;border:2px solid #2f6b4a;background:#0a1a12;color:#6dff9e;cursor:pointer;-webkit-tap-highlight-color:transparent}
.settings-toggle.is-on{box-shadow:0 0 8px rgba(109,255,158,.22)}
.settings-toggle.is-off{color:#6b7a71;border-color:#33453a;background:#0a0f0c;box-shadow:none}
.settings-danger{flex:0 0 auto;padding:7px 10px;font:inherit;font-size:11px;font-weight:700;border:2px solid #8a2b22;background:#1a0b09;color:#ff9a8c;cursor:pointer;-webkit-tap-highlight-color:transparent}
.settings-danger:hover,.settings-danger:active{border-color:#ff5c4d;color:#ff5c4d}
.settings-toggle:focus-visible,.settings-danger:focus-visible,.settings-close:focus-visible{outline:2px solid #ffcc66;outline-offset:2px}
.settings-foot{display:flex;justify-content:flex-end;padding-top:8px;border-top:1px dashed #24483a}
.settings-close{padding:8px 14px;font:inherit;font-size:12px;border:2px solid #2f6b4a;background:#0c1712;color:#9ff2b0;cursor:pointer}

/* ===== 横屏指引条 ===== */
.landscape-guide{box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;max-width:540px;margin:8px auto;padding:7px 10px;border:1px solid #2f6b4a;border-left:3px solid #ffcc66;background:rgba(8,17,12,.88);color:#a8e6bf;font-family:"Courier New",ui-monospace,monospace;font-size:11px;line-height:1.45}
.landscape-guide-icon{flex:0 0 auto;display:flex;align-items:center;color:#ffcc66;transform-origin:50% 50%;animation:tla-landscape-rock 2.8s steps(7,end) infinite}
.landscape-guide-text{margin:0;min-width:0;word-break:break-word}
@keyframes tla-landscape-rock{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(10deg)}}
@media (prefers-reduced-motion:reduce){.landscape-guide-icon{animation:none}.gear-fab{transition:none}}

/* ===== 成就展示柜 ===== */
.archive-showcase{box-sizing:border-box;display:flex;flex-direction:column;gap:10px;width:100%;max-width:760px;margin:0 auto;padding:10px;max-height:min(78dvh,560px);overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;border:2px solid #2f6b4a;background:#08110c;color:#9ff2b0;font-family:"Courier New",ui-monospace,monospace}
.archive-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding-bottom:8px;border-bottom:1px dashed #24483a}
.archive-title{margin:0;font-size:12px;line-height:1.4;letter-spacing:.08em;color:#ffcc66}
.archive-stats{padding:3px 6px;font-size:10px;line-height:1.4;color:#7fd8a4;border:1px solid #1d3a2b;background:#0c1712}
.archive-section-title{margin:0;font-size:10px;letter-spacing:.16em;color:#5fa87e}
.ach-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:stretch}
.ach-slot{box-sizing:border-box;display:flex;flex-direction:column;gap:5px;min-width:0;padding:8px;border:1px solid #1d3a2b;background:#0b1510}
.ach-slot.is-unlocked{border-color:#3f9d6b;background:#0c1a13;box-shadow:inset 0 0 0 1px rgba(63,157,107,.3)}
.ach-slot.is-current{border-color:#ffcc66;box-shadow:0 0 10px rgba(255,204,102,.28)}
.ach-slot.is-locked{border-style:dashed;border-color:#2a3a31;background:#080d0a}
.ach-slot-tag{font-size:9px;line-height:1.4;letter-spacing:.08em;color:#ffcc66}
.ach-slot-title{margin:0;font-size:12px;line-height:1.32;color:#c6ffd9;word-break:break-word}
.ach-slot-flag{align-self:flex-start;padding:2px 5px;font-size:9px;border:1px solid #ffcc66;color:#ffcc66}
.ach-slot-hint{margin:0;font-size:9px;line-height:1.4;color:#3f5748;word-break:break-word}
.ach-slot.is-locked .ach-slot-tag{color:#4d6a58}
.ach-slot.is-locked .ach-slot-title{color:#5c7a68;letter-spacing:.22em}
.ach-books-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start}
.ach-books-group{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;min-width:0}
.ach-book{box-sizing:border-box;display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0;padding:8px;font:inherit;text-align:left;border:1px solid #3f9d6b;background:#0c1a13;color:#c6ffd9;cursor:pointer;-webkit-tap-highlight-color:transparent}
.ach-book.is-unlocked:hover,.ach-book.is-unlocked:focus-visible{border-color:#ffcc66;color:#ffcc66;outline:none}
.ach-book.is-unlocked:active{background:#12251b}
.ach-book.is-locked{border-style:dashed;border-color:#2a3a31;background:#080d0a;color:#4d6a58;cursor:not-allowed}
.ach-book-track{padding:1px 4px;font-size:9px;letter-spacing:.06em;color:#7fd8a4;border:1px solid #1d3a2b;background:#08120d}
.ach-book.is-unlocked.is-rebel .ach-book-track{color:#ffcc66;border-color:#5a4a1e}
.ach-book.is-locked .ach-book-track{color:#41584a;border-color:#243028}
.ach-book-title{font-size:12px;line-height:1.3;word-break:break-word}
.ach-book.is-locked .ach-book-title{letter-spacing:.22em}
.ach-book-cta{font-size:9px;letter-spacing:.06em;color:#ffcc66}
.ach-book-meta{font-size:9px;line-height:1.4;color:#3f5748}

@media (min-width:620px){.ach-grid{grid-template-columns:repeat(5,minmax(0,1fr))}.ach-books-grid{grid-template-columns:minmax(0,1fr)}.ach-books-group{grid-template-columns:repeat(5,minmax(0,1fr))}}
@media (max-height:460px){.archive-showcase{max-height:calc(100dvh - 16px);padding:8px;gap:8px}.settings-backdrop{padding:6px}.settings-modal{max-height:calc(100dvh - 12px);padding:10px;gap:8px}.settings-row{padding:7px}}
@media (max-width:360px){.ach-grid{grid-template-columns:minmax(0,1fr)}.ach-books-grid{grid-template-columns:minmax(0,1fr)}}
`;
