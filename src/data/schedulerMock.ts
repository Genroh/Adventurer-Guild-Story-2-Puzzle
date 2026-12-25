import type { SchedulerStore } from '../types/scheduler';

/**
 * 試作UI確認用の7PTスケジュール例。
 * 時間・倍率・失敗時割合はすべてUI確認用の仮入力値（isEstimate: true）であり、
 * 実機の正確な探索時間・時短式ではありません。明示ボタンでのみ読み込まれます。
 */
export function createSchedulerSampleStore(): SchedulerStore {
  const now = Date.now();
  const presets = [
    { baseMinutes: 120, startOffsetMinutes: 0, timeMult: 0.75, note: '仮入力: 隠密3/4想定' },
    { baseMinutes: 90, startOffsetMinutes: 20, timeMult: 0.8, note: '仮入力: 隠密4/5想定' },
    { baseMinutes: 60, startOffsetMinutes: 30, timeMult: 1.0, note: '仮入力: 時短なし' },
    { baseMinutes: 100, startOffsetMinutes: 10, timeMult: 0.8, note: '仮入力' },
    { baseMinutes: 80, startOffsetMinutes: 25, timeMult: 0.75, note: '仮入力' },
    { baseMinutes: 70, startOffsetMinutes: 35, timeMult: 1.0, note: '仮入力' },
    { baseMinutes: 50, startOffsetMinutes: 40, timeMult: 0.8, note: '仮入力' },
  ];
  return {
    version: 1,
    baseStartTime: '20:00',
    isSampleLoaded: true,
    slots: presets.map((preset, i) => ({
      id: `sc_sample_${i + 1}`,
      partyName: `第${i + 1}PT`,
      partyId: null,
      dungeonName: `神魔周回枠 ${String.fromCharCode(65 + i)}（仮）`,
      dungeonId: null,
      ...preset,
      flatReduceMinutes: 0,
      returnCondition: i === 2 ? '全滅前帰還' : '完走',
      failReturnRatio: 0.5,
      enabled: true,
      isEstimate: true,
      updatedAt: now,
    })),
  };
}
