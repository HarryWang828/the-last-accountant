import { describe, expect, it } from 'vitest';
import { DAYS } from './days';
import { GameController } from './state';

/** 辅助：从 Day 7 过载审单推进到开墙终幕 -> 气体重置 -> 结局档案 */
function finishDay7ToEnding(ctrl: GameController, reviewCount = 10): void {
  expect(ctrl.getState().day).toBe(7);
  ctrl.finishWakeUp();
  ctrl.enterDesk();
  expect(ctrl.getState().phase).toBe('day7_overload');

  for (let i = 0; i < reviewCount; i++) {
    if (ctrl.getState().phase !== 'day7_overload') break;
    ctrl.tickOverloadTimer(2.6);
    if (ctrl.getState().phase !== 'day7_overload') break;
    ctrl.submitVoucherDecision(i % 2 === 0 ? 'approve' : 'reject');
  }

  // 持续推进时间直至倒计时必然归零触发铁幕升起
  let guard = 0;
  while (ctrl.getState().phase === 'day7_overload' && guard < 300) {
    ctrl.tickOverloadTimer(0.5);
    guard += 1;
  }

  expect(ctrl.getState().phase).toBe('finale_reveal');
  ctrl.triggerGasReset();
  expect(ctrl.getState().phase).toBe('gas_reset');
  ctrl.enterEndingReview();
  expect(ctrl.getState().phase).toBe('ending_review');
}

describe('QA End-to-End Verification: All 5 Endings Reachability', () => {
  it('Ending 1 [提前精神崩溃]: reachable via audit mistakes + bad coffee before Day 7', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();

    for (let d = 1; d <= 6; d++) {
      if (ctrl.getState().phase === 'early_collapse') break;
      ctrl.finishWakeUp();
      ctrl.interactRation(); // 正常吃饭，确保不是饿死
      ctrl.resolveCoffeeBrew(false); // 焦苦咖啡 SAN -7
      const drink = ctrl.drinkBrewedCoffee();
      if (drink.collapsed) break;
      ctrl.enterDesk();
      for (const v of DAYS[d - 1].vouchers) {
        const wrong = v.expectedDecision === 'approve' ? 'reject' : 'approve';
        const res = ctrl.submitVoucherDecision(wrong);
        if (res.earlyCollapsed) break;
      }
      if (ctrl.getState().phase === 'day_summary') {
        ctrl.advanceToNextDay();
      }
    }

    expect(ctrl.getState().phase).toBe('early_collapse');
    expect(ctrl.getState().collapseReason).toBe('san');
    ctrl.enterEndingReview();
    const summary = ctrl.getState().endingSummary!;
    expect(summary.title).toContain('提前崩毁');
    expect(summary.grade).toBe('F');
    expect(summary.collapseReason).toBe('san');
  });

  it('Ending 2 [饿死结局]: reachable by skipping rations for 2 days (starves on Day 3 wake-up)', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();

    for (let d = 1; d <= 2; d++) {
      ctrl.finishWakeUp();
      // 故意不去通风口吃饭，但全部审单正确
      ctrl.enterDesk();
      for (const v of DAYS[d - 1].vouchers) {
        ctrl.submitVoucherDecision(v.expectedDecision);
      }
      ctrl.advanceToNextDay();
    }

    expect(ctrl.getState().phase).toBe('early_collapse');
    expect(ctrl.getState().collapseReason).toBe('starvation');
    expect(ctrl.getState().hunger).toBe(0);
    ctrl.enterEndingReview();
    const summary = ctrl.getState().endingSummary!;
    expect(summary.title).toContain('饿死结局');
    expect(summary.grade).toBe('F');
    expect(summary.minHungerReached).toBe(0);
  });

  it('Ending 3 [完美的碳基印章]: reachable via strict manual compliance (accuracy >= 85%, rebel <= 1)', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();

    for (let d = 1; d <= 6; d++) {
      ctrl.finishWakeUp();
      ctrl.interactRation();
      if (ctrl.getState().pendingBookInChute) {
        ctrl.pickupBookFromChute();
        ctrl.markBookRead();
      }
      ctrl.resolveCoffeeBrew(true);
      ctrl.drinkBrewedCoffee();
      ctrl.enterDesk();
      for (const v of DAYS[d - 1].vouchers) {
        ctrl.submitVoucherDecision(v.expectedDecision);
      }
      ctrl.advanceToNextDay();
    }

    const minSanBeforeDay7 = ctrl.getState().minSan;
    expect(minSanBeforeDay7).toBeGreaterThan(50);
    finishDay7ToEnding(ctrl, 10);

    const summary = ctrl.getState().endingSummary!;
    expect(summary.title).toContain('完美的碳基印章');
    expect(summary.accuracyPct).toBeGreaterThanOrEqual(85);
    expect(summary.rebelComplianceCount).toBeLessThanOrEqual(1);
    expect(summary.minSanReached).toBe(minSanBeforeDay7);
    expect(summary.booksReadCount).toBe(5);
  });

  it('Ending 4 [狂热的虚妄反抗者]: reachable via obeying CRACK_07 >= 4 times while surviving to Day 7', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();

    for (let d = 1; d <= 6; d++) {
      ctrl.finishWakeUp();
      ctrl.interactRation();
      if (ctrl.getState().pendingBookInChute) {
        ctrl.pickupBookFromChute();
        ctrl.markBookRead();
      }
      ctrl.resolveCoffeeBrew(true);
      ctrl.drinkBrewedCoffee();
      ctrl.enterDesk();
      for (const v of DAYS[d - 1].vouchers) {
        const decision = v.rebelDesiredDecision ?? v.expectedDecision;
        const res = ctrl.submitVoucherDecision(decision);
        expect(res.earlyCollapsed).toBe(false);
      }
      ctrl.advanceToNextDay();
    }

    const minSanBeforeDay7 = ctrl.getState().minSan;
    expect(minSanBeforeDay7).toBeGreaterThan(0);
    expect(minSanBeforeDay7).toBeLessThan(40);
    finishDay7ToEnding(ctrl, 10);

    const summary = ctrl.getState().endingSummary!;
    expect(summary.title).toContain('狂热的虚妄反抗者');
    expect(summary.rebelComplianceCount).toBeGreaterThanOrEqual(4);
    expect(summary.minSanReached).toBe(minSanBeforeDay7);
    expect(summary.booksReadCount).toBe(5);
  });

  it('Ending 5 [令人愉悦的熵源]: reachable via mixed route (obeying CRACK_07 2-3 times)', () => {
    const ctrl = new GameController();
    ctrl.startNewGame();

    let rebelPicked = 0;
    for (let d = 1; d <= 6; d++) {
      ctrl.finishWakeUp();
      ctrl.interactRation();
      if (ctrl.getState().pendingBookInChute) {
        ctrl.pickupBookFromChute();
        ctrl.markBookRead();
      }
      ctrl.resolveCoffeeBrew(true);
      ctrl.drinkBrewedCoffee();
      ctrl.enterDesk();
      for (const v of DAYS[d - 1].vouchers) {
        // 仅听从反抗者 2 次，其余严格按手册审批
        let decision = v.expectedDecision;
        if (v.rebelDesiredDecision && rebelPicked < 2) {
          decision = v.rebelDesiredDecision;
          rebelPicked += 1;
        }
        const res = ctrl.submitVoucherDecision(decision);
        expect(res.earlyCollapsed).toBe(false);
      }
      ctrl.advanceToNextDay();
    }

    finishDay7ToEnding(ctrl, 10);
    const summary = ctrl.getState().endingSummary!;
    expect(summary.title).toContain('令人愉悦的熵源');
    expect(summary.rebelComplianceCount).toBe(2);
  });
});
