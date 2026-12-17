/**
 * src/ui/DeskEasterEggs.ts
 * ---------------------------------------------------------------------------
 * 《最后的会计师》—— 桌面隐藏小玩意（纯表现层彩蛋，不改动任何核心玩法）。
 *
 * 本模块只导出三个纯函数 + 若干常量，供 GameUI.ts 直接调用：
 *   1. getPlateSecretNote   机箱铭牌三连敲 → 7740 号前辈的秘密刻字
 *   2. getPlantPokeWhisper  戳像素绿植时的低语气泡
 *   3. pickGhostWhisper     低 SAN / 第 5 天后的幽灵余光闪现
 *
 * 约束：
 *   - 不读写任何游戏数值、不触碰存档、任何入参都不抛异常。
 *   - 所有入参统一归一化（NaN / 负数 / 越界天数均可安全处理）。
 *   - 零外部依赖，纯 TypeScript。
 * ---------------------------------------------------------------------------
 */

/** 铭牌敲击循环：第 3 下（及之后每 3 下）才露出刻字。 */
export const PLATE_TAPS_REQUIRED = 3;

/** 幽灵余光在屏幕边缘的闪现时长（ms），交由 UI 层使用。 */
export const GHOST_FLASH_DURATION_MS = 260;

/** SAN 不低于此值且未进入第 5 天时，不会出现幽灵余光。 */
export const GHOST_SAN_THRESHOLD = 58;

/** 第 5 天起进入“后期”，绿植与余光都会变得不安分。 */
const LATE_DAY_START = 5;

/** day >= 此值时，即使 SAN 健康也会偶发余光（后期压迫感）。 */
export const GHOST_SAFE_DAY_LIMIT = LATE_DAY_START;

/** 7740 号刻字覆盖的天数周期（Day 1~7）。 */
const PLATE_NOTE_CYCLE = 7;

/** SAN 低于此值时，绿植会对“人”以外的方向也有反应。 */
const PLANT_LOW_SAN_LIMIT = 35;

/** 铭牌响应的前两拍提示（第 1 拍轻响，第 2 拍松动）。 */
const PLATE_TAP_HINTS: readonly string[] = [
  '指节落下去，金属回了一声闷闷的轻响。',
  '铭牌边缘似乎有点松动……',
];

/** 7740 号刻在铭牌背面的每日怪诞刻字，索引 0 = Day 1。 */
const PLATE_NOTES: readonly string[] = [
  '7740 刻字：别数绿植的叶子，昨天是 6 片，今天是 7 片。',
  '7740 刻字：值班表上第 5 个名字，别去核对他的工号。',
  '7740 刻字：电台报时如果多响了一下，就把笔放下。',
  '7740 刻字：镜头说是用来拍文件的，可它一直跟着你的手。',
  '7740 刻字：镜子里的我比你慢半拍，别回头确认。',
  '7740 刻字：今晚的雪落得太整齐了，像按格子撒下来的。',
  '7740 刻字：读到这行就说明，我已经不在这把椅子上了。',
];

/** 极端异常时的兜底刻字（正常情况下不会用到）。 */
const PLATE_NOTE_FALLBACK = '7740 刻字：别把这行读出声。';

/** 低 SAN 绿植低语。 */
const PLANT_WHISPERS_LOW_SAN: readonly string[] = [
  '它的红瞳刚才顺着你的手指转了半圈。',
  '叶片贴上你的手背，像在数你还有几次心跳。',
  '土里有东西回敲了两下，节奏和你的脉搏一样。',
  '它突然朝门口偏了偏，过了一拍才转回来。',
];

/** 缺水状态绿植低语。 */
const PLANT_WHISPERS_THIRSTY: readonly string[] = [
  '土面干得发白，它悄悄朝你的水杯方向偏了偏。',
  '叶尖卷起来了一点，像攥紧的小号手指。',
  '干土浮起一层灰，落在你的袖口上，很清楚。',
];

/** 第 5 天起的健康绿植低语（比前期更安静、更黏人）。 */
const PLANT_WHISPERS_LATE: readonly string[] = [
  '走廊灯闪了一下，它的叶子跟着闪了两次才停。',
  '今天它没朝窗户偏，一直对着你的椅背。',
  '叶片上有一层薄灰，像从别的房间带回来的。',
];

/** 常规健康 + 已浇水绿植低语。 */
const PLANT_WHISPERS_HEALTHY: readonly string[] = [
  '叶片轻轻晃了晃，蹭过指尖时有一点真实的凉意。',
  '叶面还挂着水珠，它把最绿的那片朝你转过来。',
  '它记得你昨天也戳过这里，位置分毫不差。',
  '叶脉里有细小的嗡鸣，像远处有人在念编号。',
];

/** 幽灵余光短句：极短、只闪 260ms、不接管任何输入。 */
const GHOST_WHISPERS: readonly string[] = [
  '> 你已经 14 秒没眨眼了',
  '> 7740 号曾坐在这把椅子上',
  '> 1 + 1 = 3',
  '> 摄像头焦距正在微调',
  '> 墙后面有 640 个你',
  '> 打印机吐出了半张你没提交的纸',
  '> 通风口的风停了一拍，又继续',
  '> 别读这一行，读上面那行',
];

/** 铭牌三连敲的返回值。 */
export interface PlateSecretNote {
  readonly revealed: boolean;
  readonly text: string;
}

/** 把任意输入归一化成 >= 1 的整数天数。 */
function normalizeDay(day: number): number {
  if (!Number.isFinite(day)) return 1;
  const floored = Math.floor(day);
  return floored < 1 ? 1 : floored;
}

/** 把敲击 / 戳点数归一化成 >= 1 的整数（用于在语料池里轮换）。 */
function normalizeCount(count: number): number {
  if (!Number.isFinite(count)) return 1;
  const floored = Math.floor(count);
  return floored < 1 ? 1 : floored;
}

/** SAN 归一化到 0~100；非法输入回落到调用方指定的兜底值。 */
function clampSan(san: number, fallback: number): number {
  if (!Number.isFinite(san)) return fallback;
  if (san < 0) return 0;
  if (san > 100) return 100;
  return san;
}

/** 按次数在语料池里循环取一条，永不返回 undefined。 */
function pickCycled(pool: readonly string[], count: number): string {
  const size = pool.length;
  if (size === 0) return '';
  const index = ((count - 1) % size + size) % size;
  const picked = pool[index];
  return picked !== undefined ? picked : '';
}

/** 0 <= index < length 的安全随机下标；Math.random 异常时退化为 0。 */
function randomIndex(length: number): number {
  if (length <= 0) return 0;
  const roll = Math.random();
  const safeRoll = Number.isFinite(roll) && roll >= 0 ? roll : 0;
  const index = Math.floor(safeRoll * length);
  if (index < 0) return 0;
  return index >= length ? length - 1 : index;
}

/**
 * 1) 铭牌三连敲秘密刻字。
 * - tapCount = 1：revealed false，金属轻响提示。
 * - tapCount = 2：revealed false，提示铭牌边缘松动。
 * - tapCount = 3、6、9……：revealed true，露出 7740 号的刻字；
 *   后续每轮刻字会在 Day 1~7 的语料上顺延一格，制造“被翻看”的感觉。
 * - tapCount <= 0 或非法值：视为未敲，返回空文本。
 */
export function getPlateSecretNote(day: number, tapCount: number): PlateSecretNote {
  const safeDay = normalizeDay(day);
  const taps = Number.isFinite(tapCount) ? Math.floor(tapCount) : 0;
  if (taps <= 0) {
    return { revealed: false, text: '' };
  }
  const phase = ((taps - 1) % PLATE_TAPS_REQUIRED) + 1;
  if (phase < PLATE_TAPS_REQUIRED) {
    return { revealed: false, text: pickCycled(PLATE_TAP_HINTS, phase) };
  }
  const cycle = Math.floor((taps - 1) / PLATE_TAPS_REQUIRED);
  const shifted = (safeDay - 1 + cycle) % PLATE_NOTE_CYCLE;
  const noteIndex = (shifted + PLATE_NOTE_CYCLE) % PLATE_NOTE_CYCLE;
  const note = PLATE_NOTES[noteIndex];
  return { revealed: true, text: note !== undefined ? note : PLATE_NOTE_FALLBACK };
}

/**
 * 2) 绿植轻戳低语气泡。仅返回文本，不改动 SAN / 水分 / 任何数值。
 * 优先级：低 SAN（< 35）> 缺水 > 第 5 天起的后期低语 > 常规健康低语。
 * pokeCount 用于在同组语料里轮换，避免连续重复。
 */
export function getPlantPokeWhisper(day: number, san: number, watered: boolean, pokeCount: number): string {
  const safeDay = normalizeDay(day);
  const safeSan = clampSan(san, 60);
  const safePoke = normalizeCount(pokeCount);

  if (safeSan < PLANT_LOW_SAN_LIMIT) {
    return pickCycled(PLANT_WHISPERS_LOW_SAN, safePoke);
  }
  if (!watered) {
    return pickCycled(PLANT_WHISPERS_THIRSTY, safePoke);
  }
  if (safeDay >= LATE_DAY_START) {
    return pickCycled(PLANT_WHISPERS_LATE, safePoke);
  }
  return pickCycled(PLANT_WHISPERS_HEALTHY, safePoke);
}

/**
 * 3) 低 SAN 幽灵余光闪现。
 * san >= 58 且 day < 5 时返回 null（完全不打扰）；其余情况随机取一句余光短句。
 * 非法 san（NaN）按 0 处理，即按低 SAN 触发，与 `san >= 58` 的原始语义一致。
 */
export function pickGhostWhisper(day: number, san: number): string | null {
  const safeDay = normalizeDay(day);
  const safeSan = clampSan(san, 0);
  if (safeSan >= GHOST_SAN_THRESHOLD && safeDay < GHOST_SAFE_DAY_LIMIT) {
    return null;
  }
  const index = randomIndex(GHOST_WHISPERS.length);
  const picked = GHOST_WHISPERS[index];
  return picked !== undefined ? picked : null;
}