import type {
  DungeonEnemySlot,
  DungeonFloorEntry,
  DungeonKind,
  DungeonRecord,
  DungeonStore,
} from '../types/dungeon';
import {
  asBoolean,
  asFiniteNumber,
  asNullableNumber,
  asString,
  clampInt,
  isRecord,
  uniqueId,
  type NormalizeResult,
} from './protoValidation';

const DUNGEON_PROTO_KEY = 'bokugiru2_dungeons_proto_v1';

export function emptyDungeonStore(): DungeonStore {
  return { version: 1, dungeons: [], isSampleLoaded: false };
}

function normalizeEnemy(raw: unknown, seen: Set<string>): DungeonEnemySlot | null {
  if (!isRecord(raw)) return null;
  const role = raw.role === 'boss' || raw.role === 'guard' || raw.role === 'mob' ? raw.role : 'mob';
  return {
    id: uniqueId(raw.id, 'en', seen),
    name: asString(raw.name, '敵枠（未照合）') || '敵枠（未照合）',
    role,
    hp: asNullableNumber(raw.hp),
    atk: asNullableNumber(raw.atk),
    hitPct: asNullableNumber(raw.hitPct),
    def: asNullableNumber(raw.def),
    eva: asNullableNumber(raw.eva),
    mag: asNullableNumber(raw.mag),
    mdef: asNullableNumber(raw.mdef),
    count: raw.count == null ? null : clampInt(raw.count, 1, 999, 1),
    race: asString(raw.race),
    className: asString(raw.className),
    resistances: asString(raw.resistances),
    statusEffects: asString(raw.statusEffects),
    specialActions: asString(raw.specialActions),
    titleMultiplierNote: asString(raw.titleMultiplierNote),
    traits: asString(raw.traits),
    marker: raw.marker === 'star' || raw.marker === 'diamond' ? raw.marker : null,
    titlePrefix: asString(raw.titlePrefix),
    lv: asNullableNumber(raw.lv),
    hits: asNullableNumber(raw.hits),
    critPct: asNullableNumber(raw.critPct),
    heal: asNullableNumber(raw.heal),
    atkPower: asNullableNumber(raw.atkPower),
    magPower: asNullableNumber(raw.magPower),
    spells: asString(raw.spells),
    breath: asString(raw.breath),
    masterName: asString(raw.masterName),
  };
}

function normalizeTitleTimes(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  const out = [];
  for (const t of raw) {
    if (!isRecord(t) || typeof t.title !== 'string') continue;
    const progressSeconds: Record<string, number> = {};
    if (isRecord(t.progressSeconds)) {
      for (const [k, v] of Object.entries(t.progressSeconds)) {
        if (typeof v === 'number' && Number.isFinite(v)) progressSeconds[k] = v;
      }
    }
    out.push({
      title: t.title,
      recommendedLv: asNullableNumber(t.recommendedLv),
      clearLv: asNullableNumber(t.clearLv),
      progressSeconds,
      estimated: Array.isArray(t.estimated)
        ? t.estimated.filter((x): x is string => typeof x === 'string')
        : undefined,
      note: asString(t.note) || undefined,
    });
  }
  return out.length > 0 ? out : undefined;
}

export function normalizeDungeonStore(raw: unknown): NormalizeResult<DungeonStore> | null {
  if (!isRecord(raw) || !Array.isArray(raw.dungeons)) return null;
  let dropped = 0;
  const dungeonIds = new Set<string>();
  const dungeons: DungeonRecord[] = [];
  for (const entry of raw.dungeons) {
    if (!isRecord(entry)) {
      dropped += 1;
      continue;
    }
    const kind: DungeonKind =
      entry.kind === 'babel' || entry.kind === 'shinma' || entry.kind === 'other'
        ? entry.kind
        : 'other';
    const floorIds = new Set<string>();
    const floors: DungeonFloorEntry[] = [];
    if (Array.isArray(entry.floors)) {
      for (const f of entry.floors) {
        if (!isRecord(f)) {
          dropped += 1;
          continue;
        }
        const enemyIds = new Set<string>();
        const enemies: DungeonEnemySlot[] = [];
        if (Array.isArray(f.enemies)) {
          for (const e of f.enemies) {
            const enemy = normalizeEnemy(e, enemyIds);
            if (enemy) enemies.push(enemy);
            else dropped += 1;
          }
        }
        floors.push({
          id: uniqueId(f.id, 'fl', floorIds),
          floor: clampInt(f.floor, 1, 999, 1),
          title: asString(f.title),
          enemies,
          note: asString(f.note),
        });
      }
    }
    floors.sort((a, b) => a.floor - b.floor);
    dungeons.push({
      id: uniqueId(entry.id, 'dg', dungeonIds),
      name: asString(entry.name, '名称未設定ダンジョン') || '名称未設定ダンジョン',
      kind,
      totalFloors: clampInt(entry.totalFloors, 1, 999, 1),
      targetTitle: asString(entry.targetTitle, '未設定'),
      baseMinutes: asNullableNumber(entry.baseMinutes),
      speedNote: asString(entry.speedNote),
      returnCondition: asString(entry.returnCondition),
      requirementTags: Array.isArray(entry.requirementTags)
        ? entry.requirementTags.filter((t): t is string => typeof t === 'string')
        : [],
      isUnverified: asBoolean(entry.isUnverified, true),
      floors,
      note: asString(entry.note),
      updatedAt: asFiniteNumber(entry.updatedAt, 0),
      sourceUrl: asString(entry.sourceUrl) || undefined,
      verifiedAt: asString(entry.verifiedAt) || undefined,
      titleTimes: normalizeTitleTimes(entry.titleTimes),
      unverifiedNotes: Array.isArray(entry.unverifiedNotes)
        ? entry.unverifiedNotes.filter((x): x is string => typeof x === 'string')
        : undefined,
    });
  }
  return {
    store: { version: 1, dungeons, isSampleLoaded: asBoolean(raw.isSampleLoaded) },
    dropped,
    warnings: dropped > 0 ? [`不正なレコード${dropped}件を取り込みませんでした`] : [],
  };
}

export function loadDungeonStore(): DungeonStore | null {
  try {
    const raw = localStorage.getItem(DUNGEON_PROTO_KEY);
    if (!raw) return null;
    return normalizeDungeonStore(JSON.parse(raw))?.store ?? null;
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
