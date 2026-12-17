export type GamePhase =
  | 'title'
  | 'wake_up'
  | 'room_explore'
  | 'desk_audit'
  | 'day_summary'
  | 'sleep_transition'
  | 'day7_overload'
  | 'finale_reveal'
  | 'gas_reset'
  | 'early_collapse'
  | 'ending_review';

export type CameraStation =
  | 'bed'
  | 'room'
  | 'chute'
  | 'coffee'
  | 'plant'
  | 'desk'
  | 'wall';

export type AuditDecision = 'approve' | 'reject';

export type RationTier =
  | 'reduced'
  | 'standard'
  | 'enhanced'
  | 'euphoric'
  | 'worms';

export type CoffeeState =
  | 'idle'
  | 'ready_perfect'
  | 'ready_terrible'
  | 'drunk';

export interface SecretChannelState {
  /** 当日/累计对真空管道的连续敲击次数 */
  pipeKnocks: number;
  /** 是否已在 Day 3+ 收到管道深处回敲，获知翘起螺丝的秘密 */
  pipeReplied: boolean;
  /** 工作台左下角翘起螺丝拧动次数（0..3，满 3 次弹开暗格） */
  screwTurns: number;
  /** 暗格是否已永久解锁 */
  compartmentUnlocked: boolean;
  /** 当前暗格盖板是否处于掀开偷看状态 */
  compartmentOpen: boolean;
  /** 玩家是否曾因未合盖被监控滴声警告 */
  cameraWarnings: number;
}

export interface ManualRule {
  id: string;
  code: string;
  title: string;
  body: string;
  isNew?: boolean;
  corruptedBody?: string;
}

export interface AuditVoucher {
  id: string;
  date: string;
  department: string;
  accountCode: string;
  amount: number;
  tax: number;
  total: number;
  aiConfidence: string;
  aiNote: string;
  stampPresent: boolean;
  memo: string;
  /** 极淡铅笔隐藏小字（用于 Day 3 引导敲击真空管等隐秘线索） */
  faintWhisper?: string;
  expectedDecision: AuditDecision;
  violationReason?: string;
  rebelHint?: string;
  rebelDesiredDecision?: AuditDecision;
  isHallucination?: boolean;
}

export interface RebelMessage {
  sender: string;
  timestamp: string;
  lines: string[];
  directive: string;
}

export interface BookExcerpt {
  id: string;
  title: string;
  author: string;
  pages: string[];
}

export interface DayConfig {
  day: number;
  dateLabel: string;
  subtitle: string;
  wakeMonologue: string[];
  aiAnnouncement: string;
  plantObservation: {
    normal: string;
    lowSan: string;
  };
  /** 每天给绿植浇水时主角的哲理自白（数值上毫无用处，纯活人感） */
  plantWaterQuote: string;
  rules: ManualRule[];
  vouchers: AuditVoucher[];
  rebelMessage?: RebelMessage;
  rewardBook?: BookExcerpt;
  isOverloadDay?: boolean;
}

export interface AuditRecord {
  day: number;
  voucherId: string;
  decision: AuditDecision;
  expectedDecision: AuditDecision;
  followedManual: boolean;
  followedRebel: boolean;
  violationReason?: string;
  sanDelta: number;
  complianceDelta: number;
  rebellionDelta: number;
}

export type CollapseReason = 'san' | 'starvation';

export interface DayReport {
  day: number;
  totalReviewed: number;
  manualCorrect: number;
  rebelFollowed: number;
  accuracy: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  nextRation: RationTier;
  euphoricGranted: boolean;
  bookGranted?: BookExcerpt;
  aiComment: string;
  sanEnd: number;
  hungerEnd: number;
}

export interface EndingSummary {
  title: string;
  classification: string;
  score: number;
  grade: 'S+' | 'S' | 'A' | 'B' | 'C' | 'F';
  accuracyPct: number;
  rebelComplianceCount: number;
  minSanReached: number;
  minHungerReached: number;
  booksReadCount: number;
  earlyCollapsed: boolean;
  collapseReason?: CollapseReason;
  collapsedOnDay?: number;
  slackingWarnings: number;
  aiVerdict: string;
  highlights: string[];
}

export interface GameState {
  day: number; // 1..7
  phase: GamePhase;
  station: CameraStation;
  san: number; // 0..100
  minSan: number;
  hunger: number; // 0..100，每日起床下降，归零触发饿死结局
  minHunger: number;
  compliance: number; // 0..100
  rebellion: number; // 0..100
  rationTier: RationTier;
  euphoricActive: boolean;
  caffeineBoost: boolean;
  ateRationToday: boolean;
  /** 当日是否已有受控纸质书随食物掉落在投放槽里等待拾取 */
  pendingBookInChute: BookExcerpt | null;
  pickedBookToday: boolean;
  coffeeState: CoffeeState;
  checkedPlantToday: boolean;
  wateredPlantToday: boolean;
  readBookToday: boolean;
  rebelMessageReadToday: boolean;
  /** 玩家今天是否已经开始审单（用于判定中途离桌摸鱼警告） */
  startedDeskToday: boolean;
  slackingWarnings: number;
  secret: SecretChannelState;
  unlockedBooks: BookExcerpt[];
  currentVoucherIndex: number;
  todayRecords: AuditRecord[];
  allRecords: AuditRecord[];
  dayReports: DayReport[];
  overloadProcessed: number;
  overloadTimerSec: number;
  /** 第 7 天最近一次审单获得的递减加时（秒），用于 UI 提示压迫感 */
  overloadLastBonusSec: number;
  /** 当日暗格超时未合盖触发的监控抓拍次数（降低当日评级） */
  todayHatchPenalties: number;
  earlyCollapsed: boolean;
  collapseReason?: CollapseReason;
  logFeed: string[];
  endingSummary: EndingSummary | null;
}
