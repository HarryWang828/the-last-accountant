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
  DayConfig,
  GamePhase,
  GameState
} from './types';

type Listener = (state: GameState) => void;

export function createInitialState(): GameState {
  return {
    day: 1,
    phase: 'title',
    station: 'bed',
    san: 90,
    minSan: 90,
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
    overloadTimerSec: 25,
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

  /** 饮食：取出定量 1 瓶装水与预制食品并吃掉，恢复/扣减基础 SAN */
  interactRation(): { message: string; sanDelta: number; collapsed: boolean } {
    if (this.state.day === 7) {
      const msg = '投放槽空空如也。今天没有水，也没有食物。';
      this.addLog(msg);
      this.emit();
      return { message: msg, sanDelta: 0, collapsed: false };
    }
    if (this.state.ateRationToday) {
      return { message: '今天的配给已经吃完了。', sanDelta: 0, collapsed: false };
    }
    this.state.ateRationToday = true;

    let msg = '';
    let delta = 0;
    switch (this.state.rationTier) {
      case 'worms':
        delta = -10;
        msg = '你撕开包装——里面是一团蠕动的灰白色像素虫子。胃部痉挛，强忍着咽了下去（SAN -10）。';
        break;
      case 'reduced':
        delta = -4;
        msg = '减半的冷硬营养糊与微温回收水。胃里依旧空落落的（SAN -4）。';
        break;
      case 'euphoric':
        delta = 14;
        this.state.euphoricActive = true;
        msg = '定量 1 营养块与瓶装水。通风口喷出淡粉欣快气雾，紧绷的神经瞬间舒缓（SAN +14）。';
        break;
      case 'enhanced':
        delta = 7;
        msg = '定量 1 饮用水与预制营养块。吞咽完毕，感觉有了力气（SAN +7）。';
        break;
      default:
        delta = 6;
        msg = '喝完定量 1 瓶装水，嚼完无味预制营养块。至少能让你保持清醒（SAN +6）。';
        break;
    }

    const collapsed = this.adjustSan(delta);
    this.addLog(msg);
    this.emit();
    return { message: msg, sanDelta: delta, collapsed };
  }

  /** 从投放槽拾取随食物一起掉下来的实体受控纸质书 */
  pickupBookFromChute(): { picked: boolean; title?: string; message: string } {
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
    return { picked: true, title: book.title, message: msg };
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

  /** 物理隐秘链路步骤 1：敲击右侧真空归档管道金属壁 */
  knockVacuumPipe(): PipeKnockResult {
    const s = this.state.secret;
    s.pipeKnocks += 1;

    if (this.state.day < 3) {
      const msg =
        s.pipeKnocks === 1
          ? '咚——空心的金属回响，听起来像连通着十几层深的地底。'
          : '咚——除了回声，管道里什么也没有。';
      this.emit();
      return { replied: false, message: msg };
    }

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
      this.state.overloadTimerSec = 25;
      this.addLog('警报：单据队列过载！');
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
      const shouldReveal = this.state.overloadProcessed >= 6 || this.state.san <= 2;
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
      const report = buildDayReport(cfg, this.state.todayRecords, this.state.san);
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
    this.state.secret.compartmentOpen = false;

    // 每日睡眠基础 SAN 恢复（后期噩梦导致恢复衰减）
    if (this.state.day <= 4) {
      this.adjustSan(8, true);
    } else if (this.state.day === 5) {
      this.adjustSan(5, true);
    } else if (this.state.day === 6) {
      this.adjustSan(2, true);
    } else if (this.state.day === 7) {
      // 第 7 天强压开场
      this.state.san = Math.min(this.state.san, 24);
      this.state.minSan = Math.min(this.state.minSan, this.state.san);
    }

    this.addLog(`07:00 // 第 ${this.state.day} 天开始。`);
    this.emit();
  }

  triggerFinaleReveal(): void {
    this.state.phase = 'finale_reveal';
    this.state.station = 'wall';
    this.state.san = Math.min(this.state.san, 5);
    this.state.minSan = Math.min(this.state.minSan, this.state.san);
    this.emit();
  }

  triggerGasReset(): void {
    this.state.phase = 'gas_reset';
    this.emit();
  }

  triggerEarlyCollapse(): void {
    this.state.earlyCollapsed = true;
    this.state.san = 0;
    this.state.minSan = 0;
    this.state.phase = 'early_collapse';
    this.state.station = 'room';
    this.state.secret.compartmentOpen = false;
    this.addLog(`【紧急中止】样本 7741 于第 ${this.state.day} 天理智归零，提前执行清除程序。`);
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

  /** 调整 SAN；若第 1~6 天内归零，直接触发提前崩溃结局并返回 true */
  private adjustSan(delta: number, suppressCollapse = false): boolean {
    this.state.san = clamp(this.state.san + delta, 0, 100);
    if (this.state.san < this.state.minSan) {
      this.state.minSan = this.state.san;
    }
    if (!suppressCollapse && this.state.day < 7 && this.state.san <= 0) {
      this.triggerEarlyCollapse();
      return true;
    }
    return false;
  }
}
