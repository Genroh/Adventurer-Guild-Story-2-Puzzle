import type { DungeonStore } from '../types/dungeon';

/**
 * 試作用ダンジョンカタログ専用の localStorage キー。
 * 既存の `bokugiru2_planner_*` キーとは完全に分離している。
 */
const DUNGEON_PROTO_KEY = 'bokugiru2_dungeons_proto_v1';

export function emptyDungeonStore(): DungeonStore {
  return {
    version: 1,
    dungeons: [],
    isSampleLoaded: false,
  };
}

export function loadDungeonStore(): DungeonStore | null {
  try {
    const raw = localStorage.getItem(DUNGEON_PROTO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DungeonStore>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      version: 1,
      dungeons: Array.isArray(parsed.dungeons) ? parsed.dungeons : [],
      isSampleLoaded: Boolean(parsed.isSampleLoaded),
    };
  } catch {
    return null;
  }
}

export function saveDungeonStore(store: DungeonStore): boolean {
  try {
    localStorage.setItem(DUNGEON_PROTO_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}
