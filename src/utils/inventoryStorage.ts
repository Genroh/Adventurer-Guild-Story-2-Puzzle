import { CLASS_MAP, NORMAL_TITLE_MAP, PERSONALITY_MAP, RACE_MAP, SUPER_RARE_MAP } from '../data/catalog';
import { CORE_MAP } from '../data/cores';
import { NPC_MAP } from '../data/npcs';
import type { CharacterSex, VerifiedStats } from '../types';
import type {
  InventoryCharacterRecord,
  InventoryItemRecord,
  InventoryStore,
} from '../types/inventory';
import {
  asBoolean,
  asFiniteNumber,
  asNullableString,
  asString,
  clampInt,
  isRecord,
  uniqueId,
  type NormalizeResult,
} from './protoValidation';

const INVENTORY_PROTO_KEY = 'bokugiru2_inventory_proto_v1';
const STAT_KEYS: (keyof VerifiedStats)[] = [
  'atk', 'hitPct', 'critPct', 'hits', 'def', 'eva', 'mag', 'heal', 'mdef', 'hp', 'trap',
  'str', 'wis', 'spr', 'vit', 'agi', 'luk',
];

export function emptyInventoryStore(): InventoryStore {
  return { version: 1, items: [], characters: [], isSampleLoaded: false };
}

function normalizeBaseStats(raw: unknown): VerifiedStats | undefined {
  if (!isRecord(raw)) return undefined;
  const out: VerifiedStats = {};
  for (const key of STAT_KEYS) {
    const v = raw[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function normalizeInventoryStore(raw: unknown): NormalizeResult<InventoryStore> | null {
  if (!isRecord(raw) || !Array.isArray(raw.items) || !Array.isArray(raw.characters)) return null;
  const warnings: string[] = [];
  let dropped = 0;
  const itemIds = new Set<string>();
  const items: InventoryItemRecord[] = [];
  for (const entry of raw.items) {
    if (!isRecord(entry) || typeof entry.itemId !== 'string' || entry.itemId === '') {
      dropped += 1;
      continue;
    }
    const normalTitleId =
      typeof entry.normalTitleId === 'string' && NORMAL_TITLE_MAP[entry.normalTitleId]
        ? entry.normalTitleId
        : 'none';
    if (normalTitleId !== entry.normalTitleId) warnings.push('未知の通常称号IDを「なし」に正規化しました');
    const superRareId =
      typeof entry.superRareId === 'string' && SUPER_RARE_MAP[entry.superRareId]
        ? entry.superRareId
        : null;
    if (entry.superRareId != null && superRareId === null) {
      warnings.push('未知の超レアIDを「なし」に正規化しました');
    }
    items.push({
      id: uniqueId(entry.id, 'inv', itemIds),
      itemId: entry.itemId,
      normalTitleId,
      superRareId,
      gemModId: asNullableString(entry.gemModId),
      quantity: clampInt(entry.quantity, 1, 9999, 1),
      locked: asBoolean(entry.locked),
      reservedParty: asString(entry.reservedParty),
      reservedPartyId: asNullableString(entry.reservedPartyId),
      note: asString(entry.note),
      updatedAt: asFiniteNumber(entry.updatedAt, 0),
    });
  }
  const charIds = new Set<string>();
  const characters: InventoryCharacterRecord[] = [];
  for (const entry of raw.characters) {
    if (
      !isRecord(entry) ||
      typeof entry.raceId !== 'string' || !RACE_MAP[entry.raceId] ||
      typeof entry.mainClassId !== 'string' || !CLASS_MAP[entry.mainClassId]
    ) {
      dropped += 1;
      continue;
    }
    const subClassId =
      typeof entry.subClassId === 'string' && CLASS_MAP[entry.subClassId]
        ? entry.subClassId
        : 'none';
    const personalityId =
      typeof entry.personalityId === 'string' && PERSONALITY_MAP[entry.personalityId]
        ? entry.personalityId
        : 'none';
    const personality2Id =
      typeof entry.personality2Id === 'string' && PERSONALITY_MAP[entry.personality2Id]
        ? entry.personality2Id
        : undefined;
    const sex: CharacterSex | undefined =
      entry.sex === 'male' || entry.sex === 'female' || entry.sex === 'unknown'
        ? entry.sex
        : undefined;
    const npcId =
      typeof entry.npcId === 'string' && NPC_MAP[entry.npcId] ? entry.npcId : null;
    if (entry.npcId != null && npcId === null) warnings.push('未知の固有NPC IDを外しました');
    characters.push({
      id: uniqueId(entry.id, 'chr', charIds),
      name: asString(entry.name, '名称未設定') || '名称未設定',
      raceId: entry.raceId,
      mainClassId: entry.mainClassId,
      subClassId,
      personalityId,
      personality2Id,
      sex,
      npcId,
      npcFormId: npcId ? asNullableString(entry.npcFormId) : null,
      coreId:
        typeof entry.coreId === 'string' && CORE_MAP[entry.coreId] ? entry.coreId : null,
      baseStats: normalizeBaseStats(entry.baseStats),
      level: clampInt(entry.level, 1, 999, 1),
      roleTag: asString(entry.roleTag, '未設定') || '未設定',
      locked: asBoolean(entry.locked),
      reservedParty: asString(entry.reservedParty),
      reservedPartyId: asNullableString(entry.reservedPartyId),
      sourceBuildId: typeof entry.sourceBuildId === 'string' ? entry.sourceBuildId : undefined,
      note: asString(entry.note),
      updatedAt: asFiniteNumber(entry.updatedAt, 0),
    });
  }
  if (dropped > 0) warnings.push(`不正なレコード${dropped}件を取り込みませんでした`);
  return {
    store: {
      version: 1,
      items,
      characters,
      isSampleLoaded: asBoolean(raw.isSampleLoaded),
    },
    dropped,
    warnings: [...new Set(warnings)],
  };
}

export function loadInventoryStore(): InventoryStore | null {
  try {
    const raw = localStorage.getItem(INVENTORY_PROTO_KEY);
    if (!raw) return null;
    return normalizeInventoryStore(JSON.parse(raw))?.store ?? null;
  } catch {
    return null;
  }
}

export function saveInventoryStore(store: InventoryStore): boolean {
  try {
    localStorage.setItem(INVENTORY_PROTO_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}
