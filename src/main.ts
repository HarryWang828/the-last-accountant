import './styles/base.css';
import './styles/desk.css';
import { GameController } from './game/state';
import { GameState } from './game/types';
import { RoomScene, InteractiveTarget } from './scene/RoomScene';
import { SoundEngine, AmbienceMode, MusicTrack } from './audio/SoundEngine';
import { GameUI, UIHooks } from './ui/GameUI';
import {
  loadArchive,
  recordBookUnlock,
  recordEndingUnlock,
  resetArchive,
  saveAudioPrefs
} from './game/achievements';

function getElementOrThrow<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`[main.ts] 缺少必需的 DOM 节点 #${id}`);
  }
  return el as T;
}

function getAmbienceForState(state: GameState): AmbienceMode {
  switch (state.phase) {
    case 'title':
    case 'ending_review':
      return 'off';
    case 'day7_overload':
    case 'early_collapse':
      return 'overload';
    case 'finale_reveal':
      return 'finale';
    case 'gas_reset':
      return 'gas';
    default:
      return state.day >= 7 ? 'overload' : 'room';
  }
}

function getMusicForState(state: GameState): MusicTrack {
  switch (state.phase) {
    case 'title':
    case 'ending_review':
    case 'early_collapse':
    case 'gas_reset':
      return 'off';
    case 'day7_overload':
      return 'overload';
    case 'finale_reveal':
      return 'finale';
    default:
      return state.day >= 7 ? 'overload' : 'bureaucracy';
  }
}

function boot(): void {
  const appEl = getElementOrThrow<HTMLElement>('app');
  const canvasEl = getElementOrThrow<HTMLCanvasElement>('scene-canvas');
  const uiRootEl = getElementOrThrow<HTMLElement>('ui-root');

  const controller = new GameController();
  const sound = new SoundEngine();

  // 启动时恢复上次保存的音乐/音效偏好
  const initialArchive = loadArchive();
  sound.setMusicMuted(initialArchive.musicMuted);
  sound.setSfxMuted(initialArchive.sfxMuted);

  let finaleStep = 0;
  let finaleResetInFlight = false;
  let sleepInFlight = false;
  let overloadHeartbeatAcc = 0;
  let recordedEndingForRun = false;

  let ui!: GameUI;
  let hooks!: UIHooks;
  let roomScene!: RoomScene;

  ui = new GameUI(uiRootEl, appEl, controller, {
    onStartGame: () => hooks.onStartGame(),
    onFinishWakeUp: () => hooks.onFinishWakeUp(),
    onSelectStation: (station) => hooks.onSelectStation(station),
    onInteractTarget: (target) => hooks.onInteractTarget(target),
    onEatRation: () => hooks.onEatRation(),
    onPickupBook: () => hooks.onPickupBook(),
    onCoffeeBrewResult: (success) => hooks.onCoffeeBrewResult(success),
    onDrinkCoffee: () => hooks.onDrinkCoffee(),
    onWaterPlant: () => hooks.onWaterPlant(),
    onEnterDesk: () => hooks.onEnterDesk(),
    onLeaveDesk: () => hooks.onLeaveDesk(),
    onDeskIntake: () => hooks.onDeskIntake(),
    onDeskScanStart: () => hooks.onDeskScanStart(),
    onDeskStamp: (decision) => hooks.onDeskStamp(decision),
    onDeskVacuum: () => hooks.onDeskVacuum(),
    onKnockPipe: () => hooks.onKnockPipe(),
    onTurnScrew: () => hooks.onTurnScrew(),
    onCloseHatch: () => hooks.onCloseHatch(),
    onHatchTimeout: () => hooks.onHatchTimeout(),
    onSubmitDecision: (decision) => hooks.onSubmitDecision(decision),
    onNextDay: () => hooks.onNextDay(),
    onToggleMute: () => hooks.onToggleMute(),
    onToggleMusic: () => hooks.onToggleMusic(),
    onToggleSfx: () => hooks.onToggleSfx(),
    onResetArchive: () => hooks.onResetArchive(),
    getAudioPrefs: () => hooks.getAudioPrefs(),
    onPlayClick: () => hooks.onPlayClick(),
    onOpenBook: () => hooks.onOpenBook(),
    onFinaleNext: () => hooks.onFinaleNext(),
    onEarlyCollapseReview: () => hooks.onEarlyCollapseReview(),
    onRestartGame: () => hooks.onRestartGame()
  });

  hooks = {
    onStartGame: () => {
      sound.unlock();
      finaleStep = 0;
      finaleResetInFlight = false;
      sleepInFlight = false;
      recordedEndingForRun = false;
      controller.startNewGame();
      sound.playAlarm();
      window.setTimeout(() => {
        sound.playChuteDrop();
      }, 700);
    },

    onFinishWakeUp: () => {
      sound.playUiClick();
      controller.finishWakeUp();
    },

    onSelectStation: (station) => {
      sound.playUiClick();
      controller.setStation(station);
    },

    onInteractTarget: (target: InteractiveTarget) => {
      if (target === 'desk') {
        sound.playPaper();
        controller.enterDesk();
        return;
      }
      if (target === 'chute') {
        controller.setStation('chute');
        sound.playUiClick();
        ui.openRoomModal('chute');
        return;
      }
      if (target === 'coffee') {
        controller.setStation('coffee');
        sound.playUiClick();
        ui.openRoomModal('coffee');
        return;
      }
      if (target === 'plant') {
        controller.setStation('plant');
        const msg = controller.interactPlant();
        if (controller.getState().san < 45) {
          sound.playGlitch();
        } else {
          sound.playUiClick();
        }
        ui.openRoomModal('plant');
        ui.showToast(msg, controller.getState().san < 45 ? 'warn' : 'normal');
      }
    },

    onEatRation: () => {
      const res = controller.interactRation();
      sound.playEatDrink();
      if (res.collapsed) {
        sound.playGlitch();
        sound.playWarningBeep();
        return;
      }
      if (res.hungerDelta <= 20) {
        sound.playGlitch();
        ui.showToast(res.message, 'warn');
      } else {
        ui.showToast(res.message, 'good');
      }
    },

    onPickupBook: () => {
      const res = controller.pickupBookFromChute();
      if (res.picked) {
        if (res.bookId) recordBookUnlock(res.bookId);
        sound.playPaper();
        ui.showToast(res.message, 'good');
      } else {
        sound.playUiClick();
        ui.showToast(res.message, 'normal');
      }
    },

    onCoffeeBrewResult: (success: boolean) => {
      const res = controller.resolveCoffeeBrew(success);
      if (success) {
        sound.playCoffee();
        ui.showToast(res.message, 'good');
      } else {
        sound.playGlitch();
        ui.showToast(res.message, 'warn');
      }
    },

    onDrinkCoffee: () => {
      const res = controller.drinkBrewedCoffee();
      sound.playEatDrink();
      if (res.collapsed) {
        sound.playGlitch();
        sound.playWarningBeep();
        return;
      }
      if (res.sanDelta < 0) {
        sound.playGlitch();
        ui.showToast(res.message, 'warn');
      } else {
        ui.showToast(res.message, 'good');
      }
    },

    onWaterPlant: () => {
      const res = controller.waterPlant();
      if (!res.alreadyWatered) {
        sound.playWaterPlant();
      } else {
        sound.playUiClick();
      }
    },

    onEnterDesk: () => {
      sound.playPaper();
      controller.enterDesk();
    },

    onLeaveDesk: () => {
      const res = controller.leaveDesk();
      if (res.slackingWarning && res.warningText) {
        sound.playWarningBeep();
        ui.showToast(res.warningText, 'warn');
      } else {
        sound.playUiClick();
      }
    },

    onDeskIntake: () => {
      sound.playPaper();
      roomScene.triggerDeskAction('intake');
    },

    onDeskScanStart: () => {
      sound.playFingerprintScan();
      roomScene.triggerDeskAction('scan');
    },

    onDeskStamp: (decision) => {
      sound.playHydraulicStamp(decision === 'approve');
      sound.playSteamHiss();
      roomScene.triggerDeskAction(
        decision === 'approve' ? 'stamp_approve' : 'stamp_reject'
      );
    },

    onDeskVacuum: () => {
      sound.playVacuumSuck();
      roomScene.triggerDeskAction('vacuum');
    },

    onKnockPipe: () => {
      sound.playPipeKnock();
      const res = controller.knockVacuumPipe();
      if (res.replied) {
        sound.playPipeReply();
        window.setTimeout(() => sound.playGlitch(), 550);
      }
      return res;
    },

    onTurnScrew: () => {
      const res = controller.interactDeskScrew();
      if (res.unlockedNow) {
        sound.playHatchOpen();
        sound.playGlitch();
      } else if (res.toggledOpen) {
        sound.playHatchOpen();
      } else {
        sound.playScrewTurn();
      }
      return res;
    },

    onCloseHatch: () => {
      sound.playHatchOpen();
      controller.closeSecretCompartment();
    },

    onHatchTimeout: () => {
      const res = controller.penalizeHatchTimeout();
      sound.playWarningBeep();
      sound.playGlitch();
      if (!res.collapsed) {
        ui.setPipeFlash(res.message, 'bad');
      }
    },

    onSubmitDecision: (decision) => {
      const result = controller.submitVoucherDecision(decision);
      const { record, triggerFinale, earlyCollapsed } = result;

      if (earlyCollapsed) {
        sound.playGlitch();
        sound.playWarningBeep();
        return;
      }

      if (triggerFinale) {
        finaleStep = 0;
        ui.setFinaleStep(0);
        roomScene.setFinaleAct(0);
        sound.playWallOpen();
        return;
      }

      const sanTag =
        record.sanDelta > 0
          ? ` (SAN +${record.sanDelta})`
          : record.sanDelta < 0
            ? ` (SAN ${record.sanDelta})`
            : '';

      if (record.followedRebel) {
        ui.setAuditFeedback(
          `[偏移] 按暗格密信处理了 ${record.voucherId}${sanTag}`,
          'rebel'
        );
        sound.playGlitch();
      } else if (record.followedManual) {
        ui.setAuditFeedback(
          `[正确] ${record.voucherId} 符合当日《核算手册》${sanTag}`,
          'good'
        );
      } else {
        const reason = record.violationReason
          ? `误判：${record.violationReason}`
          : `误判：${record.voucherId} 应选择【${record.expectedDecision === 'approve' ? '批准' : '退回'}】`;
        ui.setAuditFeedback(`[错误] ${reason}${sanTag}`, 'bad');
        sound.playWarningBeep();
      }
    },

    onNextDay: () => {
      if (sleepInFlight) return;
      sleepInFlight = true;
      sound.playUiClick();
      // 先触发闭眼黑屏睡眠动画（1.25 秒），再切入下一天 07:00 起床睁眼
      controller.beginSleepTransition();
      window.setTimeout(() => {
        controller.advanceToNextDay();
        sleepInFlight = false;
        const stNow = controller.getState();
        if (stNow.phase === 'early_collapse') {
          sound.playGlitch();
          sound.playWarningBeep();
          return;
        }
        sound.playAlarm();
        if (stNow.day >= 7) {
          sound.playGlitch();
        } else {
          window.setTimeout(() => {
            sound.playChuteDrop();
          }, 700);
        }
      }, 1250);
    },

    onToggleMute: () => {
      const next = !sound.isMuted();
      sound.setMuted(next);
      saveAudioPrefs(sound.isMusicMuted(), sound.isSfxMuted());
      return next;
    },

    onToggleMusic: () => {
      sound.unlock();
      const next = !sound.isMusicMuted();
      sound.setMusicMuted(next);
      saveAudioPrefs(sound.isMusicMuted(), sound.isSfxMuted());
      return next;
    },

    onToggleSfx: () => {
      sound.unlock();
      const next = !sound.isSfxMuted();
      sound.setSfxMuted(next);
      saveAudioPrefs(sound.isMusicMuted(), sound.isSfxMuted());
      return next;
    },

    onResetArchive: () => {
      resetArchive();
    },

    getAudioPrefs: () => ({
      musicMuted: sound.isMusicMuted(),
      sfxMuted: sound.isSfxMuted()
    }),

    onPlayClick: () => {
      sound.unlock();
      sound.playUiClick();
    },

    onOpenBook: () => {
      sound.playPaper();
      controller.markBookRead();
    },

    onFinaleNext: () => {
      if (finaleResetInFlight) return;
      finaleStep += 1;
      if (finaleStep < 5) {
        ui.setFinaleStep(finaleStep);
        roomScene.setFinaleAct(finaleStep);
        sound.playUiClick();
        return;
      }
      finaleStep = 5;
      finaleResetInFlight = true;
      controller.triggerGasReset();
      window.setTimeout(() => {
        sound.playAlarm();
        window.setTimeout(() => {
          controller.enterEndingReview();
          finaleStep = 0;
          finaleResetInFlight = false;
        }, 900);
      }, 3400);
    },

    onEarlyCollapseReview: () => {
      sound.playUiClick();
      controller.enterEndingReview();
    },

    onRestartGame: () => {
      finaleStep = 0;
      finaleResetInFlight = false;
      sleepInFlight = false;
      recordedEndingForRun = false;
      controller.startNewGame();
      sound.playAlarm();
      window.setTimeout(() => {
        sound.playChuteDrop();
      }, 700);
    }
  };

  roomScene = new RoomScene(
    canvasEl,
    (target: InteractiveTarget) => {
      hooks.onInteractTarget(target);
    },
    (target: InteractiveTarget | null) => {
      ui.setHoveredTarget(target);
    }
  );

  const syncAll = (state: GameState): void => {
    if (state.phase === 'ending_review' && state.endingSummary && !recordedEndingForRun) {
      recordedEndingForRun = true;
      recordEndingUnlock(state.endingSummary);
    }
    roomScene.syncState(state);
    ui.render(state);
    sound.setAmbience(getAmbienceForState(state));
    sound.setMusic(getMusicForState(state), state.day, state.san);
  };

  controller.subscribe(syncAll);
  syncAll(controller.getState());

  // 调试直达入口：
  //   1) 终幕预览：?preview=finale&act=0..4（可加 &crack=1 切换已触发暗格台词）
  //   2) 指定天数：?day=1..7（可选 &phase=desk|room|wake，默认 desk；可选 &crack=1 解锁暗格）
  const params = new URLSearchParams(window.location.search);
  const debugDayParam = params.get('day');
  if (params.get('preview') === 'finale') {
    const act = Math.max(0, Math.min(4, Number(params.get('act') ?? '0') || 0));
    if (params.get('crack') === '1') {
      controller.getState().secret.pipeReplied = true;
      controller.getState().secret.compartmentUnlocked = true;
    }
    finaleStep = act;
    controller.triggerFinaleReveal();
    ui.setFinaleStep(act);
    roomScene.setFinaleAct(act);
  } else if (debugDayParam !== null) {
    const day = Number(debugDayParam);
    if (Number.isFinite(day) && day >= 1 && day <= 7) {
      const phaseParam = params.get('phase');
      const targetPhase: 'wake' | 'room' | 'desk' =
        phaseParam === 'wake' || phaseParam === 'room' ? phaseParam : 'desk';
      controller.debugJumpToDay(day, targetPhase);
      if (params.get('crack') === '1') {
        const st = controller.getState();
        st.secret.compartmentUnlocked = true;
        st.secret.pipeReplied = true;
        ui.render(st);
      }
    }
  }

  // 第 7 天过载倒计时 & 心跳循环
  const TICK_MS = 200;
  window.setInterval(() => {
    const state = controller.getState();
    if (state.phase !== 'day7_overload') {
      overloadHeartbeatAcc = 0;
      return;
    }
    const triggered = controller.tickOverloadTimer(TICK_MS / 1000);
    if (triggered) {
      finaleStep = 0;
      ui.setFinaleStep(0);
      roomScene.setFinaleAct(0);
      sound.playWallOpen();
      overloadHeartbeatAcc = 0;
      return;
    }
    ui.paintOverloadStrip(controller.getState());
    overloadHeartbeatAcc += TICK_MS;
    if (overloadHeartbeatAcc >= 950) {
      overloadHeartbeatAcc = 0;
      const urgency = 1 - Math.min(1, controller.getState().overloadTimerSec / 18);
      sound.playHeartbeat(0.55 + urgency * 0.45);
    }
  }, TICK_MS);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
