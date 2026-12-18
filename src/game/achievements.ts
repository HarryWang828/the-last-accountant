import type { BookExcerpt, EndingSummary } from './types';
import { OBEDIENT_BOOKS, REBEL_NOTES } from './books';

export type EndingId =
  | 'starvation'
  | 'san_collapse'
  | 'rebel_fanatic'
  | 'perfect_stamp'
  | 'pleasant_entropy';

export interface EndingMeta {
  id: EndingId;
  title: string;
  tag: string;
  hint: string;
}

export interface BookCatalogItem {
  id: string;
  track: 'obedient' | 'rebel';
  day: number;
  book: BookExcerpt;
}

export interface ArchiveData {
  unlockedEndings: EndingId[];
  unlockedBooks: string[];
  totalRuns: number;
  musicMuted: boolean;
  sfxMuted: boolean;
}

const ARCHIVE_KEY = 'tla_archive_v1';
const BOOK_DAYS: ReadonlyArray<number> = [1, 2, 3, 4, 5];

export const ENDING_CATALOG: ReadonlyArray<EndingMeta> = [
  {
    id: 'starvation',
    title: '营养耗竭失效（饿死结局）',
    tag: 'F · 提前中止',
    hint: '长期忽略投放槽配给，在饥饿归零时触发。',
  },
  {
    id: 'san_collapse',
    title: '提前崩毁的低韧性残次品',
    tag: 'F · 提前中止',
    hint: '在第 7 天前因反复失误、反抗或垃圾咖啡令理智归零。',
  },
  {
    id: 'rebel_fanatic',
    title: '狂热的虚妄反抗者',
    tag: '高熵值 · 终幕',
    hint: '撑至第 7 天终幕，且前 6 天累计听从暗格指令至少 4 次。',
  },
  {
    id: 'perfect_stamp',
    title: '完美的碳基印章',
    tag: '高顺从 · 终幕',
    hint: '撑至第 7 天终幕，前 6 天合规率 ≥ 85% 且几乎不听从暗格指令。',
  },
  {
    id: 'pleasant_entropy',
    title: '令人愉悦的熵源',
    tag: '非线性变量 · 终幕',
    hint: '撑至第 7 天终幕，在服从与怀疑之间留下难以预测的波动。',
  },
];

export function getBookCatalog(): BookCatalogItem[] {
  const items: BookCatalogItem[] = [];

  for (const day of BOOK_DAYS) {
    const book = OBEDIENT_BOOKS[day];
    if (book) {
      items.push({ id: book.id, track: 'obedient', day, book });
    }
  }

  for (const day of BOOK_DAYS) {
    const book = REBEL_NOTES[day];
    if (book) {
      items.push({ id: book.id, track: 'rebel', day, book });
    }
  }

  return items;
}

export function resolveEndingId(summary: EndingSummary): EndingId {
  if (summary.earlyCollapsed) {
    return summary.collapseReason === 'starvation' ? 'starvation' : 'san_collapse';
  }
  if (summary.rebelComplianceCount >= 4) {
    return 'rebel_fanatic';
  }
  if (summary.accuracyPct >= 85 && summary.rebelComplianceCount <= 1) {
    return 'perfect_stamp';
  }
  return 'pleasant_entropy';
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getStorage(): StorageLike | null {
  try {
    const scope = globalThis as unknown as { localStorage?: StorageLike };
    const storage = scope.localStorage;
    if (
      !storage ||
      typeof storage.getItem !== 'function' ||
      typeof storage.setItem !== 'function'
    ) {
      return null;
    }
    return storage;
  } catch {
    return null;
  }
}

function createDefaultArchive(): ArchiveData {
  return {
    unlockedEndings: [],
    unlockedBooks: [],
    totalRuns: 0,
    musicMuted: false,
    sfxMuted: false,
  };
}

function isEndingId(value: unknown): value is EndingId {
  return (
    typeof value === 'string' &&
    ENDING_CATALOG.some((entry) => entry.id === value)
  );
}

function sanitizeEndings(value: unknown): EndingId[] {
  if (!Array.isArray(value)) return [];
  const result: EndingId[] = [];
  for (const item of value) {
    if (isEndingId(item) && !result.includes(item)) {
      result.push(item);
    }
  }
  return result;
}

function sanitizeBooks(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    if (
      typeof item === 'string' &&
      item.length > 0 &&
      !result.includes(item)
    ) {
      result.push(item);
    }
  }
  return result;
}

function sanitizeRunCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.trunc(value));
}

export function loadArchive(): ArchiveData {
  const fallback = createDefaultArchive();
  const storage = getStorage();
  if (!storage) return fallback;

  let raw: string | null;
  try {
    raw = storage.getItem(ARCHIVE_KEY);
  } catch {
    return fallback;
  }

  if (typeof raw !== 'string' || raw.length === 0) return fallback;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return fallback;
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return fallback;
  }

  const record = parsed as Record<string, unknown>;
  return {
    unlockedEndings: sanitizeEndings(record.unlockedEndings),
    unlockedBooks: sanitizeBooks(record.unlockedBooks),
    totalRuns: sanitizeRunCount(record.totalRuns),
    musicMuted:
      typeof record.musicMuted === 'boolean' ? record.musicMuted : false,
    sfxMuted: typeof record.sfxMuted === 'boolean' ? record.sfxMuted : false,
  };
}

export function saveArchive(data: ArchiveData): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(ARCHIVE_KEY, JSON.stringify(data));
  } catch {
    // 隐私模式或配额耗尽时静默失败，避免阻断游戏流程。
  }
}

export function recordBookUnlock(bookId: string): ArchiveData {
  const archive = loadArchive();
  if (
    typeof bookId !== 'string' ||
    bookId.length === 0 ||
    archive.unlockedBooks.includes(bookId)
  ) {
    return archive;
  }

  const next: ArchiveData = {
    ...archive,
    unlockedBooks: [...archive.unlockedBooks, bookId],
  };
  saveArchive(next);
  return next;
}

export function recordEndingUnlock(summary: EndingSummary): ArchiveData {
  const archive = loadArchive();
  const endingId = resolveEndingId(summary);
  const alreadyUnlocked = archive.unlockedEndings.includes(endingId);

  const next: ArchiveData = {
    ...archive,
    unlockedEndings: alreadyUnlocked
      ? archive.unlockedEndings
      : [...archive.unlockedEndings, endingId],
    totalRuns: archive.totalRuns + 1,
  };
  saveArchive(next);
  return next;
}

export function saveAudioPrefs(
  musicMuted: boolean,
  sfxMuted: boolean,
): ArchiveData {
  const archive = loadArchive();
  const next: ArchiveData = {
    ...archive,
    musicMuted: musicMuted === true,
    sfxMuted: sfxMuted === true,
  };
  saveArchive(next);
  return next;
}

export function resetArchive(): ArchiveData {
  const current = loadArchive();
  const next: ArchiveData = {
    ...createDefaultArchive(),
    musicMuted: current.musicMuted,
    sfxMuted: current.sfxMuted,
  };
  saveArchive(next);
  return next;
}
