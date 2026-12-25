import type { InventoryStore } from '../types/inventory';

/**
 * 試作用インベントリ専用の localStorage キー。
 * 既存の `bokugiru2_planner_*` キーとは完全に分離している。
 */
const INVENTORY_PROTO_KEY = 'bokugiru2_inventory_proto_v1';

export function emptyInventoryStore(): InventoryStore {
  return {
    version: 1,
    items: [],
    characters: [],
    isSampleLoaded: false,
  };
}

export function loadInventoryStore(): InventoryStore | null {
  try {
    const raw = localStorage.getItem(INVENTORY_PROTO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<InventoryStore>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      version: 1,
      items: Array.isArray(parsed.items) ? parsed.items : [],
      characters: Array.isArray(parsed.characters) ? parsed.characters : [],
      isSampleLoaded: Boolean(parsed.isSampleLoaded),
    };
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
