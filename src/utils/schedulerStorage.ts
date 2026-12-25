import type { SchedulerStore } from '../types/scheduler';

/**
 * 試作用周回スケジューラ専用の localStorage キー。
 * 既存の `bokugiru2_planner_*` キーとは完全に分離している。
 */
const SCHEDULER_PROTO_KEY = 'bokugiru2_scheduler_proto_v1';

export function emptySchedulerStore(): SchedulerStore {
  return {
    version: 1,
    baseStartTime: '20:00',
    slots: [],
    isSampleLoaded: false,
  };
}

export function loadSchedulerStore(): SchedulerStore | null {
  try {
    const raw = localStorage.getItem(SCHEDULER_PROTO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SchedulerStore>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      version: 1,
      baseStartTime:
        typeof parsed.baseStartTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.baseStartTime)
          ? parsed.baseStartTime
          : '20:00',
      slots: Array.isArray(parsed.slots) ? parsed.slots : [],
      isSampleLoaded: Boolean(parsed.isSampleLoaded),
    };
  } catch {
    return null;
  }
}

export function saveSchedulerStore(store: SchedulerStore): boolean {
  try {
    localStorage.setItem(SCHEDULER_PROTO_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}
