import type { ScheduleSlotRecord, SchedulerStore } from '../types/scheduler';
import {
  asBoolean,
  asFiniteNumber,
  asNullableString,
  asString,
  clampNumber,
  isRecord,
  uniqueId,
  type NormalizeResult,
} from './protoValidation';

const SCHEDULER_PROTO_KEY = 'bokugiru2_scheduler_proto_v1';
export const MAX_SCHEDULE_SLOTS = 7;

export function emptySchedulerStore(): SchedulerStore {
  return { version: 1, baseStartTime: '20:00', slots: [], isSampleLoaded: false };
}

export function normalizeSchedulerStore(raw: unknown): NormalizeResult<SchedulerStore> | null {
  if (!isRecord(raw) || !Array.isArray(raw.slots)) return null;
  let dropped = 0;
  const seen = new Set<string>();
  const slots: ScheduleSlotRecord[] = [];
  for (const entry of raw.slots) {
    if (!isRecord(entry)) {
      dropped += 1;
      continue;
    }
    if (slots.length >= MAX_SCHEDULE_SLOTS) {
      dropped += 1;
      continue;
    }
    slots.push({
      id: uniqueId(entry.id, 'sc', seen),
      partyName: asString(entry.partyName, `第${slots.length + 1}PT`) || `第${slots.length + 1}PT`,
      partyId: asNullableString(entry.partyId),
      dungeonName: asString(entry.dungeonName, '未設定ダンジョン'),
      dungeonId: asNullableString(entry.dungeonId),
      baseMinutes: clampNumber(entry.baseMinutes, 0, 100000, 60),
      startOffsetMinutes: clampNumber(entry.startOffsetMinutes, 0, 100000, 0),
      timeMult: clampNumber(entry.timeMult, 0.1, 10, 1),
      flatReduceMinutes: clampNumber(entry.flatReduceMinutes, 0, 100000, 0),
      returnCondition: asString(entry.returnCondition, '完走'),
      failReturnRatio: clampNumber(entry.failReturnRatio, 0.1, 1, 0.5),
      enabled: asBoolean(entry.enabled, true),
      isEstimate: asBoolean(entry.isEstimate, true),
      note: asString(entry.note),
      updatedAt: asFiniteNumber(entry.updatedAt, 0),
    });
  }
  const baseStartTime =
    typeof raw.baseStartTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.baseStartTime)
      ? raw.baseStartTime
      : '20:00';
  return {
    store: { version: 1, baseStartTime, slots, isSampleLoaded: asBoolean(raw.isSampleLoaded) },
    dropped,
    warnings: dropped > 0 ? [`不正または上限超過のレコード${dropped}件を取り込みませんでした`] : [],
  };
}

export function loadSchedulerStore(): SchedulerStore | null {
  try {
    const raw = localStorage.getItem(SCHEDULER_PROTO_KEY);
    if (!raw) return null;
    return normalizeSchedulerStore(JSON.parse(raw))?.store ?? null;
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
