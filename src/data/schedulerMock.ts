import type { SchedulerStore } from '../types/scheduler';

/**
 * 試作UI確認用の7PTスケジュール例。
 * 時間・倍率・失敗時割合はすべてUI確認用の仮入力値（isEstimate: true）であり、
 * 実機の正確な探索時間・時短式ではありません。
 */
export function createSchedulerSampleStore(): SchedulerStore {
  const now = Date.now();
  return {
    version: 1,
    baseStartTime: '20:00',
    isSampleLoaded: true,
    slots: [
      {
        id: 'sc_sample_1',
        partyName: '第1PT',
        dungeonName: '神魔周回枠 A（仮）',
        baseMinutes: 120,
        startOffsetMinutes: 0,
        timeMult: 0.75,
        flatReduceMinutes: 0,
        returnCondition: '完走',
        failReturnRatio: 0.5,
        enabled: true,
        isEstimate: true,
        note: '仮入力: 隠密3/4想定',
        updatedAt: now,
      },
      {
        id: 'sc_sample_2',
        partyName: '第2PT',
        dungeonName: '神魔周回枠 B（仮）',
        baseMinutes: 90,
        startOffsetMinutes: 20,
        timeMult: 0.8,
        flatReduceMinutes: 0,
        returnCondition: '完走',
        failReturnRatio: 0.5,
        enabled: true,
        isEstimate: true,
        note: '仮入力: 隠密4/5想定',
        updatedAt: now,
      },
      {
        id: 'sc_sample_3',
        partyName: '第3PT',
        dungeonName: '神魔周回枠 C（仮）',
        baseMinutes: 60,
        startOffsetMinutes: 30,
        timeMult: 1.0,
        flatReduceMinutes: 0,
        returnCondition: '全滅前帰還',
        failReturnRatio: 0.5,
        enabled: true,
        isEstimate: true,
        note: '仮入力: 時短なし',
        updatedAt: now,
      },
    ],
  };
}
