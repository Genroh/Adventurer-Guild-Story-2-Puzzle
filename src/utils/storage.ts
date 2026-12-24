import type { ItemRegistryData, SavedBuild, VerifiedStats } from '../types';

const BUILDS_KEY = 'bokugiru2_planner_builds_v3';
const DRAFT_KEY = 'bokugiru2_planner_draft_v3';
const ITEM_REGISTRY_KEY = 'bokugiru2_item_registry_v1';

export interface ActiveDraft {
  raceId: string;
  mainClassId: string;
  subClassId: string;
  personalityId: string;
  level: number;
  slotOffset: number;
  baseStats?: VerifiedStats;
  equipped: SavedBuild['equipped'];
}

export function loadSavedBuilds(): SavedBuild[] {
  try {
    const raw = localStorage.getItem(BUILDS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as SavedBuild[];
  } catch {
    return [];
  }
}

export function saveBuildList(builds: SavedBuild[]) {
  try {
    localStorage.setItem(BUILDS_KEY, JSON.stringify(builds));
  } catch {
    // ignore
  }
}

export function loadActiveDraft(): ActiveDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveDraft;
  } catch {
    return null;
  }
}

export function saveActiveDraft(draft: ActiveDraft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore
  }
}

export function loadItemRegistry(): ItemRegistryData {
  try {
    const raw = localStorage.getItem(ITEM_REGISTRY_KEY);
    if (!raw) return { overrides: {}, customItems: [] };
    const parsed = JSON.parse(raw) as Partial<ItemRegistryData>;
    return {
      overrides:
        parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
      customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
    };
  } catch {
    return { overrides: {}, customItems: [] };
  }
}

export function saveItemRegistry(data: ItemRegistryData) {
  try {
    localStorage.setItem(ITEM_REGISTRY_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}
