import { describe, expect, it } from 'vitest';
import { DAYS } from './days';
import { buildDayReport, evaluateVoucherDecision } from './auditEngine';
import { GameController } from './state';
import { pickDailyBook } from './books';
import { getPlantPokeWhisper, getPlateSecretNote, pickGhostWhisper } from '../ui/DeskEasterEggs';

describe('V3 Audit Engine, SAN Balance & Physical Secret Puzzle', () => {
  it('verifies SAN balance: compliant route survives cleanly to Day 7', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();

    for (let d = 1; d <= 6; d++) {
      ctrl.finishWakeUp();
      ctrl.interactRation();
      if (ctrl.getState().pendingBookInChute) {
        ctrl.pickupBookFromChute();
      }
      ctrl.resolveCoffeeBrew(true);
      ctrl.drinkBrewedCoffee();
      ctrl.waterPlant();
      ctrl.enterDesk();
      for (const v of DAYS[d - 1].vouchers) {
        const res = ctrl.submitVoucherDecision(v.expectedDecision);
        expect(res.earlyCollapsed).toBe(false);
      }
      expect(ctrl.getState().phase).toBe('day_summary');
      expect(ctrl.getState().san).toBeGreaterThan(55);
      ctrl.advanceToNextDay();
    }
    expect(ctrl.getState().day).toBe(7);
  });

  it('verifies SAN balance: full rebel route reaches Day 6-7 on the edge without unfair Day 3 death', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();

    for (let d = 1; d <= 6; d++) {
      ctrl.finishWakeUp();
      ctrl.interactRation();
      ctrl.resolveCoffeeBrew(true);
      ctrl.drinkBrewedCoffee();
      ctrl.enterDesk();
      for (const v of DAYS[d - 1].vouchers) {
        const decision = v.rebelDesiredDecision ?? v.expectedDecision;
        const res = ctrl.submitVoucherDecision(decision);
        if (d <= 5) {
          expect(res.earlyCollapsed).toBe(false);
        }
      }
      if (ctrl.getState().phase === 'day_summary') {
        ctrl.advanceToNextDay();
      }
    }
    // 全反抗配合良好饮食/咖啡可撑到第 7 天且保持高压低 SAN
    expect(ctrl.getState().day).toBe(7);
    expect(ctrl.getState().minSan).toBeLessThan(65);
  });

  it('triggers early_collapse ending if SAN hits 0 before Day 7', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();

    let collapsed = false;
    for (let d = 1; d <= 6 && !collapsed; d++) {
      ctrl.finishWakeUp();
      ctrl.resolveCoffeeBrew(false); // 焦苦垃圾咖啡
      const drinkRes = ctrl.drinkBrewedCoffee();
      if (drinkRes.collapsed) {
        collapsed = true;
        break;
      }
      ctrl.enterDesk();
      for (const v of DAYS[d - 1].vouchers) {
        // 故意全部乱审错
        const wrong = v.expectedDecision === 'approve' ? 'reject' : 'approve';
        const res = ctrl.submitVoucherDecision(wrong);
        if (res.earlyCollapsed) {
          collapsed = true;
          break;
        }
      }
      if (!collapsed && ctrl.getState().phase === 'day_summary') {
        ctrl.advanceToNextDay();
      }
    }

    expect(collapsed).toBe(true);
    expect(ctrl.getState().phase).toBe('early_collapse');
    expect(ctrl.getState().day).toBeLessThan(7);
    ctrl.enterEndingReview();
    expect(ctrl.getState().endingSummary?.earlyCollapsed).toBe(true);
    expect(ctrl.getState().endingSummary?.grade).toBe('F');
  });

  it('unlocks secret CRACK_07 compartment via 3 pipe knocks + 3 screw turns on Day 3', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();
    // 推进到 Day 3（每日起床进食维持饱食度）
    for (let d = 1; d <= 2; d++) {
      ctrl.finishWakeUp();
      ctrl.interactRation();
      ctrl.enterDesk();
      for (const v of DAYS[d - 1].vouchers) ctrl.submitVoucherDecision(v.expectedDecision);
      ctrl.advanceToNextDay();
    }
    expect(ctrl.getState().day).toBe(3);
    expect(ctrl.getState().secret.compartmentUnlocked).toBe(false);

    // 未敲管前拧螺丝拧不动
    expect(ctrl.interactDeskScrew().unlockedNow).toBe(false);

    // 连敲 3 下真空管道
    expect(ctrl.knockVacuumPipe().replied).toBe(false);
    expect(ctrl.knockVacuumPipe().replied).toBe(false);
    expect(ctrl.knockVacuumPipe().replied).toBe(true);
    expect(ctrl.getState().secret.pipeReplied).toBe(true);

    // 连拧 3 圈翘起螺丝弹开暗格
    expect(ctrl.interactDeskScrew().unlockedNow).toBe(false);
    expect(ctrl.interactDeskScrew().unlockedNow).toBe(false);
    const unlock = ctrl.interactDeskScrew();
    expect(unlock.unlockedNow).toBe(true);
    expect(ctrl.getState().secret.compartmentUnlocked).toBe(true);
    expect(ctrl.getState().secret.compartmentOpen).toBe(true);
  });

  it('issues slacking warning when leaving desk mid-audit and delivers reward book in next day chute', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();
    ctrl.finishWakeUp();
    ctrl.enterDesk();

    const leave = ctrl.leaveDesk();
    expect(leave.slackingWarning).toBe(true);
    expect(leave.warningText).toContain('每一分钟摸鱼都在降低你的价值');
    expect(ctrl.getState().slackingWarnings).toBe(1);

    // 回去拿 S 级完成 Day 1，次日投放槽应掉落官方受控读物
    ctrl.enterDesk();
    for (const v of DAYS[0].vouchers) ctrl.submitVoucherDecision(v.expectedDecision);
    expect(ctrl.getState().pendingBookInChute?.id).toBe('obedient_1');
    ctrl.advanceToNextDay();
    const pick = ctrl.pickupBookFromChute();
    expect(pick.picked).toBe(true);
    expect(ctrl.getState().unlockedBooks).toHaveLength(1);
  });

  it('waters plant with zero stat effect but returns daily philosophical quote', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();
    ctrl.finishWakeUp();
    const sanBefore = ctrl.getState().san;
    const res = ctrl.waterPlant();
    expect(res.alreadyWatered).toBe(false);
    expect(res.quote.length).toBeGreaterThan(10);
    expect(ctrl.getState().san).toBe(sanBefore);
  });

  it('evaluates single voucher correctly for manual vs rebel decisions', () => {
    const day3RebelVoucher = DAYS[2].vouchers.find((v) => v.id === 'V-0303')!;
    const obeyRebel = evaluateVoucherDecision(3, day3RebelVoucher, 'reject', 90);
    expect(obeyRebel.followedManual).toBe(false);
    expect(obeyRebel.followedRebel).toBe(true);
    expect(obeyRebel.sanDelta).toBe(-19);

    const day1Report = buildDayReport(
      DAYS[0],
      DAYS[0].vouchers.map((v) => evaluateVoucherDecision(1, v, v.expectedDecision, 90)),
      90,
      100,
      0,
      75
    );
    expect(day1Report.grade).toBe('S');
    expect(day1Report.bookGranted?.id).toBe('obedient_1');
  });

  it('triggers starvation ending if player skips rations and hunger hits 0', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();
    // Day 1 不吃饭
    ctrl.finishWakeUp();
    ctrl.enterDesk();
    for (const v of DAYS[0].vouchers) ctrl.submitVoucherDecision(v.expectedDecision);
    ctrl.advanceToNextDay();
    expect(ctrl.getState().day).toBe(2);
    expect(ctrl.getState().hunger).toBe(30);

    // Day 2 还不吃饭，Day 3 起床饥饿归零触发饿死结局
    ctrl.finishWakeUp();
    ctrl.enterDesk();
    for (const v of DAYS[1].vouchers) ctrl.submitVoucherDecision(v.expectedDecision);
    ctrl.advanceToNextDay();
    expect(ctrl.getState().phase).toBe('early_collapse');
    expect(ctrl.getState().collapseReason).toBe('starvation');
    expect(ctrl.getState().hunger).toBe(0);
    ctrl.enterEndingReview();
    expect(ctrl.getState().endingSummary?.collapseReason).toBe('starvation');
    expect(ctrl.getState().endingSummary?.title).toContain('饿死');
  });

  it('scales hunger and SAN recovery by ration tier (worms minimal vs euphoric full)', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();
    ctrl.finishWakeUp();
    const state = ctrl.getState();
    state.hunger = 20;
    state.san = 40;
    state.rationTier = 'worms';
    const wormsRes = ctrl.interactRation();
    expect(wormsRes.hungerDelta).toBeLessThan(20);
    expect(wormsRes.sanDelta).toBeGreaterThan(0);
    expect(wormsRes.sanDelta).toBeLessThan(5);

    const ctrl2 = new GameController();
    ctrl2.startNewGame();
    ctrl2.finishWakeUp();
    const state2 = ctrl2.getState();
    state2.hunger = 20;
    state2.san = 40;
    state2.rationTier = 'euphoric';
    const euphoricRes = ctrl2.interactRation();
    expect(euphoricRes.hungerDelta).toBeGreaterThan(55);
    expect(euphoricRes.sanDelta).toBeGreaterThanOrEqual(14);
  });

  it('penalizes hatch 10s timeout by lowering grade and preserves minSan excluding Day 7', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();
    ctrl.finishWakeUp();
    ctrl.interactRation();
    ctrl.enterDesk();
    ctrl.penalizeHatchTimeout();
    expect(ctrl.getState().todayHatchPenalties).toBe(1);
    for (const v of DAYS[0].vouchers) ctrl.submitVoucherDecision(v.expectedDecision);
    // 全对本应是 S，因暗格超时抓拍一次强制降为 A
    expect(ctrl.getState().dayReports[0].grade).toBe('A');

    // 验证第 7 天过载不污染前 6 天 minSan 且加时递减
    const minBeforeDay7 = ctrl.getState().minSan;
    ctrl.getState().day = 7;
    ctrl.enterDesk();
    const t0 = ctrl.getState().overloadTimerSec;
    ctrl.submitVoucherDecision('approve');
    const b1 = ctrl.getState().overloadLastBonusSec;
    ctrl.submitVoucherDecision('approve');
    const b2 = ctrl.getState().overloadLastBonusSec;
    expect(b1).toBeGreaterThan(b2);
    expect(ctrl.getState().overloadTimerSec).toBeGreaterThan(t0);
    expect(ctrl.getState().minSan).toBe(minBeforeDay7);
  });

  it('delivers daily dual-track books for both obedient and rebel routes regardless of grade', () => {
    for (let day = 1; day <= 5; day++) {
      const obedient = pickDailyBook(day, 80, 0);
      const rebelByFlag = pickDailyBook(day, 85, 1);
      const rebelByLowComp = pickDailyBook(day, 40, 0);
      expect(obedient?.id).toBe(`obedient_${day}`);
      expect(rebelByFlag?.id).toBe(`rebel_${day}`);
      expect(rebelByLowComp?.id).toBe(`rebel_${day}`);
      expect(obedient?.pages.length).toBe(2);
      expect(rebelByFlag?.pages.length).toBe(2);
    }
    expect(pickDailyBook(6, 90, 0)).toBeUndefined();
  });

  it('triggers desk easter eggs cleanly without side effects', () => {
    expect(getPlateSecretNote(1, 1).revealed).toBe(false);
    expect(getPlateSecretNote(1, 2).revealed).toBe(false);
    const r3 = getPlateSecretNote(1, 3);
    expect(r3.revealed).toBe(true);
    expect(r3.text).toContain('7740');

    expect(getPlantPokeWhisper(2, 80, true, 1).length).toBeGreaterThan(6);
    expect(getPlantPokeWhisper(5, 25, true, 1).length).toBeGreaterThan(6);

    expect(pickGhostWhisper(2, 85)).toBeNull();
    expect(pickGhostWhisper(5, 30)).not.toBeNull();
  });
});
