import { normalizeClassId } from '../data/characters';
import type { CharacterSex, ItemRegistryData, SavedBuild, SavedParty, VerifiedStats } from '../types';

// Persistence for the standalone app: the in-progress draft, saved builds,
// parties and item overrides / custom items live in localStorage under the same
// keys the original app used, so existing browser data keeps loading.

const BUILDS_KEY = 'bokugiru2_planner_builds_v3';
const DRAFT_KEY = 'bokugiru2_planner_draft_v3';
const ITEM_REGISTRY_KEY = 'bokugiru2_item_registry_v1';
const PARTIES_KEY = 'bokugiru2_planner_parties_v1';
export const PARTY_SIZE = 6;

export interface ActiveDraft {
  /** 固有NPC ID（通常キャラ・旧データでは未設定） */
  npcId?: string | null;
  /** 固有NPCの形態ID（旧データでは未設定） */
  npcFormId?: string | null;
  raceId: string;
  /** 性別（旧データには無い） */
  sex?: CharacterSex;
  /** 個性その2（旧データには無い） */
  personality2Id?: string;
  /** 魔造生物の核ID（旧データには無い） */
  coreId?: string | null;
  coreNormalTitleId?: string;
  coreSuperRareId?: string | null;
  coreGemModId?: string | null;
  mainClassId: string;
  subClassId: string;
  personalityId: string;
  level: number;
  slotOffset: number;
  /** 素の基礎能力値（旧データには無いので任意） */
  baseStats?: VerifiedStats;
  equipped: SavedBuild['equipped'];
  /** 編集中の保存済みビルドID（PTメンバー編集・ビルド読み込み時。旧データには無い） */
  editingBuildId?: string | null;
}

/** Keep only finite numeric stat values; anything else becomes empty. */
export function sanitizeBaseStats(raw: unknown): VerifiedStats {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
  }
  return out as VerifiedStats;
}

function parseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function sanitizeDraft(raw: unknown): ActiveDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<ActiveDraft>;
  if (
    typeof d.raceId !== 'string' ||
    typeof d.mainClassId !== 'string' ||
    typeof d.subClassId !== 'string' ||
    typeof d.personalityId !== 'string' ||
    typeof d.level !== 'number' ||
    typeof d.slotOffset !== 'number' ||
    !Array.isArray(d.equipped)
  ) {
    return null;
  }
  return {
    npcId: typeof d.npcId === 'string' ? d.npcId : null,
    npcFormId: typeof d.npcFormId === 'string' ? d.npcFormId : null,
    raceId: d.raceId,
    sex: d.sex === 'male' || d.sex === 'female' || d.sex === 'unknown' ? d.sex : undefined,
    personality2Id: typeof d.personality2Id === 'string' ? d.personality2Id : undefined,
    coreId: typeof d.coreId === 'string' ? d.coreId : null,
    coreNormalTitleId: typeof d.coreNormalTitleId === 'string' ? d.coreNormalTitleId : undefined,
    coreSuperRareId: typeof d.coreSuperRareId === 'string' ? d.coreSuperRareId : null,
    coreGemModId: typeof d.coreGemModId === 'string' ? d.coreGemModId : null,
    // マスター職は現職・前職が同系統の時に導出するため、旧 `*_master` は系統IDへ戻す。
    mainClassId: normalizeClassId(d.mainClassId),
    subClassId: normalizeClassId(d.subClassId),
    personalityId: d.personalityId,
    level: d.level,
    slotOffset: d.slotOffset,
    baseStats: sanitizeBaseStats(d.baseStats),
    equipped: d.equipped.filter(
      (e) => e && typeof e === 'object' && typeof e.itemId === 'string'
    ),
    editingBuildId: typeof d.editingBuildId === 'string' ? d.editingBuildId : null,
  };
}

export function sanitizeBuilds(raw: unknown): SavedBuild[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (b): b is SavedBuild =>
        Boolean(b) &&
        typeof b === 'object' &&
        typeof (b as SavedBuild).id === 'string' &&
        typeof (b as SavedBuild).name === 'string' &&
        Array.isArray((b as SavedBuild).equipped)
    )
    .map((b) => ({
      ...b,
      npcId: typeof b.npcId === 'string' ? b.npcId : null,
      npcFormId: typeof b.npcFormId === 'string' ? b.npcFormId : null,
      // マスター職は現職・前職が同系統の時に導出するため、旧 `*_master` は系統IDへ戻す。
      mainClassId: typeof b.mainClassId === 'string' ? normalizeClassId(b.mainClassId) : b.mainClassId,
      subClassId: typeof b.subClassId === 'string' ? normalizeClassId(b.subClassId) : b.subClassId,
      sex: b.sex === 'male' || b.sex === 'female' || b.sex === 'unknown' ? b.sex : undefined,
      personality2Id: typeof b.personality2Id === 'string' ? b.personality2Id : undefined,
      baseStats: sanitizeBaseStats(b.baseStats),
    }));
}

export function sanitizeParties(raw: unknown): SavedParty[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const parties: SavedParty[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const p = entry as Partial<SavedParty>;
    if (typeof p.id !== 'string' || !p.id || seen.has(p.id)) continue;
    seen.add(p.id);
    const rawMembers = Array.isArray(p.memberBuildIds) ? p.memberBuildIds : [];
    const memberBuildIds: (string | null)[] = Array.from({ length: PARTY_SIZE }, (_, i) => {
      const value = rawMembers[i];
      return typeof value === 'string' && value ? value : null;
    });
    parties.push({
      id: p.id,
      name: typeof p.name === 'string' && p.name.trim() ? p.name : '無名PT',
      memberBuildIds,
      updatedAt: typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt) ? p.updatedAt : 0,
    });
  }
  return parties;
}

export function sanitizeRegistry(raw: unknown): ItemRegistryData {
  if (!raw || typeof raw !== 'object') return { overrides: {}, customItems: [] };
  const parsed = raw as Partial<ItemRegistryData>;
  return {
    overrides:
      parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
    customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
  };
}

/** Parse a JSON document (e.g. an imported registry/builds payload). */
export function parseDraftDocument(raw: string | null): ActiveDraft | null {
  return sanitizeDraft(parseJson(raw));
}

export function parseBuildsDocument(raw: string | null): SavedBuild[] {
  return sanitizeBuilds(parseJson(raw));
}

export function parsePartiesDocument(raw: string | null): SavedParty[] {
  return sanitizeParties(parseJson(raw));
}

export function parseRegistryDocument(raw: string | null): ItemRegistryData {
  return sanitizeRegistry(parseJson(raw));
}

// --- localStorage load / save ---

export function loadSavedBuilds(): SavedBuild[] {
  try {
    return sanitizeBuilds(parseJson(localStorage.getItem(BUILDS_KEY)));
  } catch {
    return [];
  }
}

export function loadActiveDraft(): ActiveDraft | null {
  try {
    return sanitizeDraft(parseJson(localStorage.getItem(DRAFT_KEY)));
  } catch {
    return null;
  }
}

export function loadSavedParties(): SavedParty[] {
  try {
    return sanitizeParties(parseJson(localStorage.getItem(PARTIES_KEY)));
  } catch {
    return [];
  }
}

export function loadItemRegistry(): ItemRegistryData {
  try {
    return sanitizeRegistry(parseJson(localStorage.getItem(ITEM_REGISTRY_KEY)));
  } catch {
    return { overrides: {}, customItems: [] };
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function saveSavedBuilds(builds: SavedBuild[]): boolean {
  return writeJson(BUILDS_KEY, builds);
}

export function saveActiveDraft(draft: ActiveDraft): boolean {
  return writeJson(DRAFT_KEY, draft);
}

export function saveItemRegistry(registry: ItemRegistryData): boolean {
  return writeJson(ITEM_REGISTRY_KEY, registry);
}

export function saveSavedParties(parties: SavedParty[]): boolean {
  return writeJson(PARTIES_KEY, parties);
}
