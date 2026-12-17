import { describe, expect, it } from 'vitest';
import { DAYS } from './days';
import { buildDayReport, evaluateVoucherDecision } from './auditEngine';
import { GameController } from './state';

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
    // 推进到 Day 3
    for (let d = 1; d <= 2; d++) {
      ctrl.finishWakeUp();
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

    // 回去拿 S 级完成 Day 1，次日投放槽应掉落纸质书
    ctrl.enterDesk();
    for (const v of DAYS[0].vouchers) ctrl.submitVoucherDecision(v.expectedDecision);
    expect(ctrl.getState().pendingBookInChute?.id).toBe('book1');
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
    expect(obeyRebel.sanDelta).toBe(-18);

    const day1Report = buildDayReport(
      DAYS[0],
      DAYS[0].vouchers.map((v) => evaluateVoucherDecision(1, v, v.expectedDecision, 90)),
      90
    );
    expect(day1Report.grade).toBe('S');
    expect(day1Report.bookGranted?.id).toBe('book1');
  });
});
