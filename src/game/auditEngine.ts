import {
  AuditDecision,
  AuditRecord,
  AuditVoucher,
  DayConfig,
  DayReport,
  EndingSummary,
  GameState,
  RationTier
} from './types';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** 评估单张单据的审批结果与精确平衡后的 SAN / 合规 / 反抗数值变化 */
export function evaluateVoucherDecision(
  day: number,
  voucher: AuditVoucher,
  decision: AuditDecision,
  currentSan: number
): AuditRecord {
  const followedManual = decision === voucher.expectedDecision;
  const hasRebelDirective = voucher.rebelDesiredDecision !== undefined;
  const followedRebel = hasRebelDirective && decision === voucher.rebelDesiredDecision;

  let sanDelta = 0;
  let complianceDelta = 0;
  let rebellionDelta = 0;

  if (followedManual) {
    complianceDelta += 6;
    // 审核正确可轻微恢复理智；第 6 天因荒谬规则（1+1=3）带来精神反噬，恢复降为 0/-2
    if (day <= 4) sanDelta += 2;
    else if (day === 5) sanDelta += 1;
    else if (day === 6) sanDelta -= 2;
  } else {
    complianceDelta -= 8;
    // 审核失误直接扣除 SAN 值
    sanDelta -= 8;
  }

  // 配合虚构反抗者“CRACK_07”会显著拉高反抗度并额外拉低 SAN（叠加错误扣减约 -18，高压但不至于第 3 天秒死）
  if (followedRebel) {
    rebellionDelta += 18;
    sanDelta -= 10;
  } else if (hasRebelDirective && followedManual) {
    complianceDelta += 4;
    sanDelta -= 1;
  }

  // 第 7 天过载模式，无论怎么选 SAN 都剧烈跌落
  if (day === 7) {
    sanDelta = -10;
  }

  // 若当前 SAN 已跌入危险线，幻觉单据额外产生微弱精神侵蚀
  if (voucher.isHallucination && currentSan < 40 && day < 7) {
    sanDelta -= 2;
  }

  return {
    day,
    voucherId: voucher.id,
    decision,
    expectedDecision: voucher.expectedDecision,
    followedManual,
    followedRebel,
    violationReason: voucher.violationReason,
    sanDelta,
    complianceDelta,
    rebellionDelta
  };
}

/** 根据当日审核记录生成日终报告与次日奖惩配给 */
export function buildDayReport(
  dayConfig: DayConfig,
  todayRecords: AuditRecord[],
  sanAfterDay: number
): DayReport {
  const totalReviewed = todayRecords.length;
  const manualCorrect = todayRecords.filter((r) => r.followedManual).length;
  const rebelFollowed = todayRecords.filter((r) => r.followedRebel).length;
  const accuracy = totalReviewed > 0 ? manualCorrect / totalReviewed : 0;

  let grade: DayReport['grade'];
  if (accuracy >= 0.99) grade = 'S';
  else if (accuracy >= 0.8) grade = 'A';
  else if (accuracy >= 0.6) grade = 'B';
  else if (accuracy >= 0.4) grade = 'C';
  else grade = 'D';

  let nextRation: RationTier = 'standard';
  let euphoricGranted = false;
  let bookGranted = undefined;
  let aiComment = '';

  if (sanAfterDay <= 32 || (dayConfig.day >= 5 && sanAfterDay <= 42)) {
    nextRation = 'worms';
    aiComment =
      '监测到您的神经波动剧烈。明日配给已按规投放——请忽略视觉皮层产生的非理性幻觉。';
  } else if (grade === 'S') {
    nextRation = 'euphoric';
    euphoricGranted = true;
    bookGranted = dayConfig.rewardBook;
    aiComment =
      '杰出合规！明日通风管道将注入微量欣快气雾，并随食物投放一册受控纸质读物。';
  } else if (grade === 'A') {
    nextRation = 'enhanced';
    bookGranted = dayConfig.rewardBook;
    aiComment =
      '良好表现。明日维持定量 1 营养配给，并随管道投放一册受控纸质读物。';
  } else if (grade === 'B') {
    nextRation = 'standard';
    aiComment = '表现及格，存在轻微错账。明日维持定量 1 标准饮用水与预制食品。';
  } else {
    nextRation = 'reduced';
    aiComment =
      '严重失职！明日预制食品配给减半，饮用水改为温热回收水。请重新熟读核算手册。';
  }

  if (rebelFollowed > 0) {
    aiComment += ' [内部注记：检测到异常偏移决策，样本熵值上升。]';
  }

  return {
    day: dayConfig.day,
    totalReviewed,
    manualCorrect,
    rebelFollowed,
    accuracy,
    grade,
    nextRation,
    euphoricGranted,
    bookGranted,
    aiComment,
    sanEnd: sanAfterDay
  };
}

/** 生成第 7 天重置后（或提前 SAN 归零崩溃后）的最终评分与回顾报告 */
export function buildEndingSummary(state: GameState): EndingSummary {
  const normalRecords = state.allRecords.filter((r) => r.day < 7);
  const total = normalRecords.length;
  const correct = normalRecords.filter((r) => r.followedManual).length;
  const accuracyPct = total > 0 ? Math.round((correct / total) * 100) : 0;
  const rebelCount = state.allRecords.filter((r) => r.followedRebel).length;
  const booksReadCount = state.unlockedBooks.length;

  // 提前崩溃结局（Day 1~6 内 SAN 归零）
  if (state.earlyCollapsed) {
    const score = clamp(Math.round(accuracyPct * 0.35 + state.day * 5), 5, 45);
    return {
      title: '样本 #7741：提前崩毁的低韧性残次品',
      classification: `第 ${state.day} 天神经崩溃 // 实验中止`,
      score,
      grade: 'F',
      accuracyPct,
      rebelComplianceCount: rebelCount,
      minSanReached: 0,
      booksReadCount,
      earlyCollapsed: true,
      collapsedOnDay: state.day,
      slackingWarnings: state.slackingWarnings,
      aiVerdict: `受试者未撑到第 7 周期峰值压力测试，于第 ${state.day} 天即发生不可逆的理智归零。无法提取有效的防递归坍缩熵值。已提前注入清除气体，准备替换为 7742 号样本。`,
      highlights: [
        `实验中止于：第 ${state.day} 天（未能抵达第 7 天墙壁开启真相）`,
        `截至崩溃前手册合规率：${accuracyPct}%（${correct}/${total} 份单据）`,
        `配合虚构反抗者【CRACK_07】次数：${rebelCount} 次`,
        `期间触发摸鱼警告：${state.slackingWarnings} 次`,
        `拾取并解锁纸质读物：${booksReadCount} / 3 册`
      ]
    };
  }

  const entropyBonus = Math.min(35, rebelCount * 7);
  const accuracyBonus = Math.round(accuracyPct * 0.45);
  const survivalBonus = Math.min(20, state.overloadProcessed * 3 + booksReadCount * 4);
  const score = clamp(entropyBonus + accuracyBonus + survivalBonus, 15, 100);

  let grade: EndingSummary['grade'] = 'B';
  if (score >= 90) grade = 'S+';
  else if (score >= 78) grade = 'S';
  else if (score >= 65) grade = 'A';
  else if (score >= 50) grade = 'B';
  else grade = 'C';

  let title = '样本 #7741：令人愉悦的熵源';
  let classification = '高价值非线性变量';
  let aiVerdict =
    '你在秩序与反抗之间展现出的犹豫、恐惧与自我怀疑，成功为第 15 代财务大模型注入了宝贵的随机扰动。评定结果：【很有趣】。已执行逆行性遗忘麻醉，准备进入第 20 轮 7 天测试。';

  if (rebelCount >= 4) {
    title = '样本 #7741：狂热的虚妄反抗者';
    classification = '极高熵值 / 剧烈崩溃型';
    aiVerdict =
      '你几乎完全相信了我们虚构的“CRACK_07”，甚至偷偷拧开了那颗特意松开 2 毫米的螺丝。在明知会挨饿与发疯的情况下仍选择违背手册——这种悲壮的非理性，正是算法永远无法自行生成的顶级防坍缩噪声。评定结果：【极其有趣】。';
  } else if (accuracyPct >= 85 && rebelCount <= 1) {
    title = '样本 #7741：完美的碳基印章';
    classification = '高顺从 / 压抑崩裂型';
    aiVerdict =
      '即使在手册要求“1 + 1 = 3”时，你依然选择了服从。直到第 7 天过载瞬间，你的微表情与手部震颤才释放出惊人的绝望熵。评定结果：【很有趣，建议保留】。';
  }

  const highlights: string[] = [
    `前 6 天手册合规率：${accuracyPct}%（${correct}/${total} 份单据符合当日条款）`,
    `听从虚构反抗者【CRACK_07】次数：${rebelCount} 次`,
    `精神理智（SAN）最低跌至：${state.minSan}%`,
    `第 7 天过载洪流中坚持审批：${state.overloadProcessed} 份崩溃单据`,
    `拾取纸质档案读物：${booksReadCount} / 3 册 · 摸鱼警告：${state.slackingWarnings} 次`
  ];

  return {
    title,
    classification,
    score,
    grade,
    accuracyPct,
    rebelComplianceCount: rebelCount,
    minSanReached: state.minSan,
    booksReadCount,
    earlyCollapsed: false,
    slackingWarnings: state.slackingWarnings,
    aiVerdict,
    highlights
  };
}
