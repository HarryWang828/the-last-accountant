import { DAYS, generateOverloadVoucher } from './days';
import {
  buildDayReport,
  buildEndingSummary,
  clamp,
  evaluateVoucherDecision
} from './auditEngine';
import {
  AuditDecision,
  AuditVoucher,
  CameraStation,
  CollapseReason,
  DayConfig,
  GamePhase,
  GameState,
  RationTier
} from './types';

export interface RationRecovery {
  hunger: number;
  san: number;
}

export const RATION_RECOVERY: Record<RationTier, RationRecovery> = {
  worms: { hunger: 15, san: 2 },
  reduced: { hunger: 26, san: 4 },
  standard: { hunger: 42, san: 6 },
  enhanced: { hunger: 52, san: 10 },
  euphoric: { hunger: 65, san: 15 }
};

export const DAILY_HUNGER_DECAY = 38;

type Listener = (state: GameState) => void;

export function createInitialState(): GameState {
  return {
    day: 1,
    phase: 'title',
    station: 'bed',
    san: 90,
    minSan: 90,
    hunger: 68,
    minHunger: 68,
    compliance: 50,
    rebellion: 0,
    rationTier: 'standard',
    euphoricActive: false,
    caffeineBoost: false,
    ateRationToday: false,
    pendingBookInChute: null,
    pickedBookToday: false,
    coffeeState: 'idle',
    checkedPlantToday: false,
    wateredPlantToday: false,
    readBookToday: false,
    rebelMessageReadToday: false,
    startedDeskToday: false,
    slackingWarnings: 0,
    secret: {
      pipeKnocks: 0,
      pipeReplied: false,
      screwTurns: 0,
      compartmentUnlocked: false,
      compartmentOpen: false,
      cameraWarnings: 0
    },
    unlockedBooks: [],
    currentVoucherIndex: 0,
    todayRecords: [],
    allRecords: [],
    dayReports: [],
    overloadProcessed: 0,
    overloadTimerSec: 24,
    overloadLastBonusSec: 0,
    todayHatchPenalties: 0,
    earlyCollapsed: false,
    logFeed: [],
    endingSummary: null
  };
}

export interface PipeKnockResult {
  replied: boolean;
  message: string;
}

export interface ScrewTurnResult {
  unlockedNow: boolean;
  toggledOpen: boolean;
  isOpen: boolean;
  message: string;
}

export class GameController {
  private state: GameState = createInitialState();
  private listeners = new Set<Listener>();

  getState(): GameState {
    return this.state;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  private addLog(msg: string): void {
    this.state.logFeed = [...this.state.logFeed.slice(-5), msg];
  }

  getCurrentDayConfig(): DayConfig {
    return DAYS[clamp(this.state.day - 1, 0, DAYS.length - 1)];
  }

  getCurrentVoucher(): AuditVoucher | null {
    const cfg = this.getCurrentDayConfig();
    if (cfg.isOverloadDay) {
      return generateOverloadVoucher(this.state.overloadProcessed);
    }
    return cfg.vouchers[this.state.currentVoucherIndex] ?? null;
  }

  startNewGame(): void {
    this.state = createInitialState();
    this.state.phase = 'wake_up';
    this.state.station = 'bed';
    this.addLog('07:00 // 第 1 天开始。');
    this.emit();
  }

  setStation(station: CameraStation): void {
    this.state.station = station;
    this.emit();
  }

  finishWakeUp(): void {
    this.state.phase = 'room_explore';
    this.state.station = 'room';
    this.emit();
  }

  /** 饮食：取出定量 1 瓶装水与预制食品并吃掉，按配给等级恢复饥饿值与 SAN */
  interactRation(): { message: string; sanDelta: number; hungerDelta: number; collapsed: boolean } {
    if (this.state.day === 7) {
      const msg = '投放槽空空如也。今天没有水，也没有食物。';
      this.addLog(msg);
      this.emit();
      return { message: msg, sanDelta: 0, hungerDelta: 0, collapsed: false };
    }
    if (this.state.ateRationToday) {
      return { message: '今天的配给已经吃完了。', sanDelta: 0, hungerDelta: 0, collapsed: false };
    }
    this.state.ateRationToday = true;

    const rec = RATION_RECOVERY[this.state.rationTier];
    let msg = '';
    switch (this.state.rationTier) {
      case 'worms':
        msg = `你强忍恶心吞下蠕动的灰白蛋白虫，胃部抽搐但勉强垫了底（饱食 +${rec.hunger}，SAN +${rec.san}）。`;
        break;
      case 'reduced':
        msg = `减半的冷硬营养糊与微温回收水。依旧半饥半饱，只能勉强撑住（饱食 +${rec.hunger}，SAN +${rec.san}）。`;
        break;
      case 'euphoric':
        this.state.euphoricActive = true;
        msg = `满额欣快配给与淡粉气雾同步入喉，饥饿感与紧绷神经一扫而空（饱食 +${rec.hunger}，SAN +${rec.san}）。`;
        break;
      case 'enhanced':
        msg = `满额增强营养餐盒与净水下肚，体力与理智显著回升（饱食 +${rec.hunger}，SAN +${rec.san}）。`;
        break;
      default:
        msg = `喝完定量 1 瓶装水，嚼完标准预制营养块。胃里踏实了许多（饱食 +${rec.hunger}，SAN +${rec.san}）。`;
        break;
    }

    this.adjustHunger(rec.hunger, true);
    const collapsed = this.adjustSan(rec.san);
    this.addLog(msg);
    this.emit();
    return { message: msg, sanDelta: rec.san, hungerDelta: rec.hunger, collapsed };
  }

  /** 从投放槽拾取随食物一起掉下来的实体受控纸质书 */
  pickupBookFromChute(): { picked: boolean; bookId?: string; title?: string; message: string } {
    const book = this.state.pendingBookInChute;
    if (!book || this.state.pickedBookToday) {
      return { picked: false, message: '托盘里没有新的纸质读物。' };
    }
    this.state.pickedBookToday = true;
    this.state.pendingBookInChute = null;
    if (!this.state.unlockedBooks.some((b) => b.id === book.id)) {
      this.state.unlockedBooks = [...this.state.unlockedBooks, book];
    }
    const msg = `从投放槽拾取了实体纸质书：${book.title}。`;
    this.addLog(msg);
    this.emit();
    return { picked: true, bookId: book.id, title: book.title, message: msg };
  }

  /** 咖啡机 QTE 萃取结果结算：成功得完美黑咖啡，失败得必须喝完的垃圾咖啡 */
  resolveCoffeeBrew(success: boolean): { perfect: boolean; message: string } {
    if (this.state.coffeeState !== 'idle') {
      return {
        perfect: this.state.coffeeState === 'ready_perfect',
        message: '今天的咖啡粉配额已经用完了。'
      };
    }
    if (success) {
      this.state.coffeeState = 'ready_perfect';
      const msg = '压力恰到好处！一杯香气浓郁的【完美合成黑咖啡】萃取完成。';
      this.addLog(msg);
      this.emit();
      return { perfect: true, message: msg };
    }
    this.state.coffeeState = 'ready_terrible';
    const msg = '萃取失误！溢出了一杯焦黑酸涩的【垃圾咖啡】——配给咖啡粉严禁浪费，必须喝完。';
    this.addLog(msg);
    this.emit();
    return { perfect: false, message: msg };
  }

  /** 喝下已经冲泡好的咖啡（无论好坏都必须喝） */
  drinkBrewedCoffee(): { sanDelta: number; message: string; collapsed: boolean } {
    if (this.state.coffeeState === 'ready_perfect') {
      this.state.coffeeState = 'drunk';
      this.state.caffeineBoost = true;
      const collapsed = this.adjustSan(8);
      const msg = '温热醇厚的黑咖啡滑入喉咙，大脑瞬间清明（SAN +8）。';
      this.addLog(msg);
      this.emit();
      return { sanDelta: 8, message: msg, collapsed };
    }
    if (this.state.coffeeState === 'ready_terrible') {
      this.state.coffeeState = 'drunk';
      const collapsed = this.adjustSan(-7);
      const msg = '你捏着鼻子咽下那杯焦苦发酸的残渣液体，胃里一阵翻江倒海（SAN -7）。';
      this.addLog(msg);
      this.emit();
      return { sanDelta: -7, message: msg, collapsed };
    }
    return { sanDelta: 0, message: '杯子是空的。', collapsed: false };
  }

  /** 观察绿植 */
  interactPlant(): string {
    const cfg = this.getCurrentDayConfig();
    this.state.checkedPlantToday = true;
    const isLowSan = this.state.san < 45;
    const msg = isLowSan ? cfg.plantObservation.lowSan : cfg.plantObservation.normal;
    this.addLog(msg);
    this.emit();
    return msg;
  }

  /** 给绿植浇水：数值上完全没有任何作用，但主角会说一句哲理自白安慰自己 */
  waterPlant(): { alreadyWatered: boolean; quote: string } {
    const cfg = this.getCurrentDayConfig();
    if (this.state.wateredPlantToday) {
      return {
        alreadyWatered: true,
        quote: '今天已经分过水给它了，再多会把根泡烂的。'
      };
    }
    this.state.wateredPlantToday = true;
    this.addLog(`【给绿植浇水】${cfg.plantWaterQuote}`);
    this.emit();
    return { alreadyWatered: false, quote: cfg.plantWaterQuote };
  }

  /** 物理隐秘链路步骤 1：敲击右侧真空归档管道金属壁（严格保留 Day 3+ 连敲 3 次设定） */
  knockVacuumPipe(): PipeKnockResult {
    const s = this.state.secret;

    if (this.state.day < 3) {
      s.pipeKnocks += 1;
      const msg =
        s.pipeKnocks === 1
          ? '咚——空心的金属回响，听起来像连通着十几层深的地底。'
          : '咚——除了回声，管道里什么也没有。';
      this.emit();
      return { replied: false, message: msg };
    }

    s.pipeKnocks += 1;

    if (!s.pipeReplied && s.pipeKnocks >= 3) {
      s.pipeReplied = true;
      const msg =
        '……咚、咚！管道深处传来两下清晰的回敲！CRT 闪过一行暗红残影：“你听见了。找工作台左下角那颗翘起的螺丝——连拧 3 圈。”';
      this.addLog(msg);
      this.emit();
      return { replied: true, message: msg };
    }

    if (s.pipeReplied && !s.compartmentUnlocked) {
      const msg = '管道深处传来焦急的一声轻敲：“快去拧左下角那颗翘起的螺丝（3 圈）！”';
      this.emit();
      return { replied: true, message: msg };
    }

    if (s.compartmentUnlocked) {
      const msg = '咚——管道轻轻震动了一下，似乎在催促你掀开左下角暗格查看密信。';
      this.emit();
      return { replied: false, message: msg };
    }

    const left = Math.max(0, 3 - s.pipeKnocks);
    const msg = `咚——管壁在微微震动（再敲 ${left} 下试试……）。`;
    this.emit();
    return { replied: false, message: msg };
  }

  /** 物理隐秘链路步骤 2：拧动左下角翘起的六角螺丝 / 掀开或合上隐藏暗格 */
  interactDeskScrew(): ScrewTurnResult {
    const s = this.state.secret;

    if (!s.pipeReplied) {
      const msg = '一枚边缘微微翘起的六角螺丝。别乱碰，被头顶摄像头拍到破坏公物会扣配给。';
      this.emit();
      return { unlockedNow: false, toggledOpen: false, isOpen: false, message: msg };
    }

    if (!s.compartmentUnlocked) {
      s.screwTurns += 1;
      if (s.screwTurns >= 3) {
        s.compartmentUnlocked = true;
        s.compartmentOpen = true;
        this.state.rebelMessageReadToday = true;
        const msg = '咔哒！检修金属盖板弹开——里面藏着一条裸露跳线与微型暗红终端【CRACK_07】！';
        this.addLog(msg);
        this.emit();
        return { unlockedNow: true, toggledOpen: true, isOpen: true, message: msg };
      }
      const msg = `咯吱……螺丝松动了 90°（已拧 ${s.screwTurns}/3 圈）。`;
      this.emit();
      return { unlockedNow: false, toggledOpen: false, isOpen: false, message: msg };
    }

    // 已解锁：切换暗格盖板掀开 / 合上
    s.compartmentOpen = !s.compartmentOpen;
    if (s.compartmentOpen) {
      this.state.rebelMessageReadToday = true;
    }
    const msg = s.compartmentOpen
      ? '你小心翼翼地掀开左下角暗格盖板，窥视微型暗红终端……'
      : '你迅速把暗格盖板合上，伪装回普通金属台板。';
    this.emit();
    return { unlockedNow: false, toggledOpen: true, isOpen: s.compartmentOpen, message: msg };
  }

  closeSecretCompartment(): void {
    if (this.state.secret.compartmentOpen) {
      this.state.secret.compartmentOpen = false;
      this.emit();
    }
  }

  /** 隐秘暗格开启超过 10 秒未合盖：监控抓拍、强制合盖、严重合规惩罚并降低当日评级 */
  penalizeHatchTimeout(): { message: string; collapsed: boolean } {
    this.state.secret.compartmentOpen = false;
    this.state.secret.cameraWarnings += 1;
    this.state.todayHatchPenalties += 1;
    this.state.compliance = clamp(this.state.compliance - 18, 0, 100);
    const collapsed = this.adjustSan(-10);
    const message = '【监控抓拍！】暗格超时未合盖！合规 -18 · SAN -10 · 当日评级降级！';
    this.addLog(message);
    this.emit();
    return { message, collapsed };
  }

  markBookRead(): void {
    if (!this.state.readBookToday) {
      this.state.readBookToday = true;
      this.adjustSan(3);
      this.addLog('你翻完了受控纸质书，心底升起一丝挥之不去的寒意（SAN +3）。');
      this.emit();
    }
  }

  enterDesk(): void {
    const cfg = this.getCurrentDayConfig();
    this.state.station = 'desk';
    this.state.startedDeskToday = true;
    if (cfg.isOverloadDay) {
      this.state.phase = 'day7_overload';
      this.state.overloadProcessed = 0;
      this.state.overloadTimerSec = 24;
      this.state.overloadLastBonusSec = 0;
      this.addLog('警报：单据队列过载！每审完一张仅延长递减的微弱时间！');
    } else {
      this.state.phase = 'desk_audit';
    }
    this.emit();
  }

  /** 审单中途离开工作台（如去冲咖啡）：触发摸鱼警告 */
  leaveDesk(): { slackingWarning: boolean; warningText?: string } {
    if (this.state.phase !== 'desk_audit') {
      return { slackingWarning: false };
    }
    const cfg = this.getCurrentDayConfig();
    const hasRemaining = this.state.currentVoucherIndex < cfg.vouchers.length;
    this.state.phase = 'room_explore';
    this.state.station = 'room';
    this.state.secret.compartmentOpen = false;

    if (hasRemaining) {
      this.state.slackingWarnings += 1;
      this.state.compliance = clamp(this.state.compliance - 3, 0, 100);
      const warningText = '【AI 监控警告】你的每一分钟摸鱼都在降低你的价值。请尽快返回工作台！';
      this.addLog(warningText);
      this.emit();
      return { slackingWarning: true, warningText };
    }

    this.emit();
    return { slackingWarning: false };
  }

  submitVoucherDecision(decision: AuditDecision): {
    record: ReturnType<typeof evaluateVoucherDecision>;
    dayCompleted: boolean;
    triggerFinale: boolean;
    earlyCollapsed: boolean;
  } {
    const cfg = this.getCurrentDayConfig();
    const voucher = this.getCurrentVoucher();
    if (!voucher) {
      return {
        record: {
          day: this.state.day,
          voucherId: 'NONE',
          decision,
          expectedDecision: decision,
          followedManual: true,
          followedRebel: false,
          sanDelta: 0,
          complianceDelta: 0,
          rebellionDelta: 0
        },
        dayCompleted: true,
        triggerFinale: false,
        earlyCollapsed: false
      };
    }

    const record = evaluateVoucherDecision(
      this.state.day,
      voucher,
      decision,
      this.state.san
    );

    this.state.todayRecords = [...this.state.todayRecords, record];
    this.state.allRecords = [...this.state.allRecords, record];
    this.state.compliance = clamp(this.state.compliance + record.complianceDelta, 0, 100);
    this.state.rebellion = clamp(this.state.rebellion + record.rebellionDelta, 0, 100);

    // 暗格如果一直没合上，记录监控警告
    if (this.state.secret.compartmentOpen && this.state.day < 7) {
      this.state.secret.cameraWarnings += 1;
    }

    const collapsed = this.adjustSan(record.sanDelta);
    if (collapsed) {
      this.emit();
      return { record, dayCompleted: false, triggerFinale: false, earlyCollapsed: true };
    }

    if (cfg.isOverloadDay) {
      this.state.overloadProcessed += 1;
      // 动态递减加时：24s 起步，每单延长从 +4.5s 递减至 0s，让玩家高压全流程下畅快审约 10~13 张单据直至不可避免清零
      const n = this.state.overloadProcessed;
      const bonus = Math.max(0, Number((4.5 - (n - 1) * 0.45).toFixed(2)));
      this.state.overloadLastBonusSec = bonus;
      this.state.overloadTimerSec = Math.min(32, this.state.overloadTimerSec + bonus);
      const shouldReveal = this.state.overloadTimerSec <= 0 || this.state.overloadProcessed >= 18;
      if (shouldReveal) {
        this.triggerFinaleReveal();
      } else {
        this.emit();
      }
      return {
        record,
        dayCompleted: false,
        triggerFinale: shouldReveal,
        earlyCollapsed: false
      };
    }

    this.state.currentVoucherIndex += 1;
    const dayCompleted = this.state.currentVoucherIndex >= cfg.vouchers.length;

    if (dayCompleted) {
      const report = buildDayReport(
        cfg,
        this.state.todayRecords,
        this.state.san,
        this.state.hunger,
        this.state.todayHatchPenalties,
        this.state.compliance
      );
      this.state.dayReports = [...this.state.dayReports, report];
      this.state.rationTier = report.nextRation;
      // 奖励读物将随次日食物一起从管道投放！
      this.state.pendingBookInChute = report.bookGranted ?? null;
      this.state.secret.compartmentOpen = false;
      this.state.phase = 'day_summary';
      this.state.station = 'room';
    }

    this.emit();
    return { record, dayCompleted, triggerFinale: false, earlyCollapsed: false };
  }

  tickOverloadTimer(dt: number): boolean {
    if (this.state.phase !== 'day7_overload') return false;
    this.state.overloadTimerSec = Math.max(0, this.state.overloadTimerSec - dt);
    if (this.state.overloadTimerSec <= 0) {
      this.triggerFinaleReveal();
      return true;
    }
    return false;
  }

  /** 开始闭眼入睡过渡阶段 */
  beginSleepTransition(): void {
    this.state.phase = 'sleep_transition';
    this.state.station = 'bed';
    this.emit();
  }

  /** 完成睡眠进入下一天，并根据天数恢复基础睡眠 SAN */
  advanceToNextDay(): void {
    if (this.state.day >= 7) {
      this.triggerFinaleReveal();
      return;
    }
    this.state.day += 1;
    this.state.phase = 'wake_up';
    this.state.station = 'bed';
    this.state.ateRationToday = false;
    this.state.pickedBookToday = false;
    this.state.coffeeState = 'idle';
    this.state.checkedPlantToday = false;
    this.state.wateredPlantToday = false;
    this.state.readBookToday = false;
    this.state.rebelMessageReadToday = false;
    this.state.startedDeskToday = false;
    this.state.caffeineBoost = false;
    this.state.euphoricActive = this.state.rationTier === 'euphoric';
    this.state.currentVoucherIndex = 0;
    this.state.todayRecords = [];
    this.state.todayHatchPenalties = 0;
    this.state.secret.compartmentOpen = false;
    // Day 1~2 的随意敲管不计入 Day 3+ 的 3 次回敲计数，确保 Day 3 必须完整连敲 3 下
    if (!this.state.secret.pipeReplied) {
      this.state.secret.pipeKnocks = 0;
    }

    // 每日起床饥饿值下降（Day 2..6 归零直接触发饿死结局；Day 7 过载日无食物保留残余体力进终幕）
    if (this.state.day < 7) {
      const starved = this.adjustHunger(-DAILY_HUNGER_DECAY);
      if (starved) {
        return;
      }
    } else {
      this.state.hunger = Math.max(12, this.state.hunger - 24);
      this.state.minHunger = Math.min(this.state.minHunger, this.state.hunger);
    }

    // 每日睡眠基础 SAN 恢复（略微收紧以提高整体难度，全反抗极限操作可擦边存活）
    if (this.state.day <= 4) {
      this.adjustSan(6, true);
    } else if (this.state.day === 5) {
      this.adjustSan(4, true);
    } else if (this.state.day === 6) {
      this.adjustSan(4, true);
    } else if (this.state.day === 7) {
      // 第 7 天强压开场（不覆写前 6 天的 minSan 统计）
      this.state.san = Math.min(this.state.san, 24);
    }

    this.addLog(`07:00 // 第 ${this.state.day} 天开始。`);
    this.emit();
  }

  /** 调试直跳指定天数与阶段（不污染正常流程，供 ?day=1..7 测试使用） */
  debugJumpToDay(day: number, targetPhase: 'wake' | 'room' | 'desk' = 'desk'): void {
    const safeDay = clamp(Math.floor(day), 1, DAYS.length);
    this.state = createInitialState();
    this.state.day = safeDay;
    this.state.san = safeDay >= 7 ? 24 : 85;
    this.state.minSan = this.state.san;
    this.state.hunger = 80;
    this.state.minHunger = 80;
    this.state.startedDeskToday = targetPhase === 'desk';
    if (targetPhase === 'wake') {
      this.state.phase = 'wake_up';
      this.state.station = 'bed';
    } else if (targetPhase === 'room') {
      this.state.phase = 'room_explore';
      this.state.station = 'room';
    } else {
      this.state.station = 'desk';
      if (this.getCurrentDayConfig().isOverloadDay) {
        this.state.phase = 'day7_overload';
        this.state.overloadProcessed = 0;
        this.state.overloadTimerSec = 24;
        this.state.overloadLastBonusSec = 0;
      } else {
        this.state.phase = 'desk_audit';
      }
    }
    this.addLog(`[DEBUG] 直跳第 ${safeDay} 天 (${this.state.phase})`);
    this.emit();
  }

  triggerFinaleReveal(): void {
    this.state.phase = 'finale_reveal';
    this.state.station = 'wall';
    this.state.san = Math.min(this.state.san, 5);
    this.emit();
  }

  triggerGasReset(): void {
    this.state.phase = 'gas_reset';
    this.emit();
  }

  triggerEarlyCollapse(reason: CollapseReason = 'san'): void {
    this.state.earlyCollapsed = true;
    this.state.collapseReason = reason;
    if (reason === 'starvation') {
      this.state.hunger = 0;
      this.state.minHunger = 0;
      this.addLog(`【紧急中止】样本 7741 于第 ${this.state.day} 天饥饿值归零，因低血糖休克倒毙。`);
    } else {
      this.state.san = 0;
      this.state.minSan = 0;
      this.addLog(`【紧急中止】样本 7741 于第 ${this.state.day} 天理智归零，提前执行清除程序。`);
    }
    this.state.phase = 'early_collapse';
    this.state.station = 'room';
    this.state.secret.compartmentOpen = false;
    this.emit();
  }

  enterEndingReview(): void {
    this.state.endingSummary = buildEndingSummary(this.state);
    this.state.phase = 'ending_review';
    this.emit();
  }

  setPhase(phase: GamePhase): void {
    this.state.phase = phase;
    this.emit();
  }

  /** 调整饥饿值；若第 1~6 天内归零，直接触发饿死结局并返回 true */
  private adjustHunger(delta: number, suppressCollapse = false): boolean {
    this.state.hunger = clamp(this.state.hunger + delta, 0, 100);
    if (this.state.hunger < this.state.minHunger) {
      this.state.minHunger = this.state.hunger;
    }
    if (!suppressCollapse && this.state.day < 7 && this.state.hunger <= 0) {
      this.triggerEarlyCollapse('starvation');
      return true;
    }
    return false;
  }

  /** 调整 SAN；前 6 天才计入 minSan 统计（排除第 7 天剧情强制归零）；第 1~6 天内归零直接触发提前崩溃结局 */
  private adjustSan(delta: number, suppressCollapse = false): boolean {
    this.state.san = clamp(this.state.san + delta, 0, 100);
    if (this.state.day < 7 && this.state.san < this.state.minSan) {
      this.state.minSan = this.state.san;
    }
    if (!suppressCollapse && this.state.day < 7 && this.state.san <= 0) {
      this.triggerEarlyCollapse('san');
      return true;
    }
    return false;
  }
}
