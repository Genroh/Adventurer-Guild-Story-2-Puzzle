import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { EQUIPMENT_ITEMS } from '../data/catalog';
import type { EquipmentItem, ItemRegistryData } from '../types';

const BASE_ITEM_IDS = new Set(EQUIPMENT_ITEMS.map((i) => i.id));
const BASE_ITEM_MAP: Record<string, EquipmentItem> = Object.fromEntries(
  EQUIPMENT_ITEMS.map((i) => [i.id, i])
);

interface ItemRegistryContextValue {
  items: EquipmentItem[];
  itemMap: Record<string, EquipmentItem>;
  gemItems: EquipmentItem[];
  overrideIds: Set<string>;
  customIds: Set<string>;
  overrideCount: number;
  customCount: number;
  getBaseItem: (id: string) => EquipmentItem | undefined;
  saveOverride: (item: EquipmentItem) => void;
  addCustomItem: (draft: Omit<EquipmentItem, 'id'>) => EquipmentItem;
  resetItem: (id: string) => void;
  resetAllOverrides: () => void;
  deleteCustomItem: (id: string) => void;
  /** テキスト取り込みで追加するカスタム装備（既存IDは上書きしない） */
  addImportedCustomItems: (items: EquipmentItem[]) => void;
  exportRegistryJson: () => string;
  importRegistryJson: (raw: string) => { ok: boolean; message: string };
}

const ItemRegistryContext = createContext<ItemRegistryContextValue | null>(null);

function sanitizeItem(raw: unknown): EquipmentItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<EquipmentItem>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null;
  if (typeof obj.category !== 'string') return null;
  const isGem = obj.category === '宝石' || Boolean(obj.isGem);
  return {
    id: obj.id,
    name: obj.name.trim(),
    category: obj.category,
    subcategory: typeof obj.subcategory === 'string' ? obj.subcategory : undefined,
    sourceNote: typeof obj.sourceNote === 'string' ? obj.sourceNote : 'カスタム入力',
    stats: obj.stats && typeof obj.stats === 'object' ? { ...obj.stats } : {},
    partialStats: Boolean(obj.partialStats),
    isEstimated: Boolean(obj.isEstimated),
    skills: Array.isArray(obj.skills)
      ? obj.skills.filter(
          (s) => s && typeof s.label === 'string' && s.label.trim() && typeof s.group === 'string'
        )
      : [],
    price: typeof obj.price === 'number' ? obj.price : undefined,
    isGem: isGem || undefined,
    gemGrade: isGem ? obj.gemGrade : undefined,
    gemSlots: typeof obj.gemSlots === 'number' ? obj.gemSlots : undefined,
    note: typeof obj.note === 'string' && obj.note.trim() ? obj.note.trim() : undefined,
  };
}

export function ItemRegistryProvider({
  children,
  initialRegistry,
  onRegistryChange,
}: {
  children: ReactNode;
  /** Registry loaded from localStorage (see App). */
  initialRegistry: ItemRegistryData;
  /** Called on every change; App persists it to localStorage. */
  onRegistryChange: (registry: ItemRegistryData) => void;
}) {
  const [registry, setRegistry] = useState<ItemRegistryData>(initialRegistry);

  useEffect(() => {
    onRegistryChange(registry);
  }, [registry, onRegistryChange]);

  const overrideIds = useMemo(
    () => new Set(Object.keys(registry.overrides).filter((id) => BASE_ITEM_IDS.has(id))),
    [registry.overrides]
  );

  const customIds = useMemo(
    () => new Set(registry.customItems.map((i) => i.id)),
    [registry.customItems]
  );

  const items = useMemo<EquipmentItem[]>(() => {
    const mergedBuiltIn = EQUIPMENT_ITEMS.map((base) => {
      const ov = registry.overrides[base.id];
      return ov ? ov : base;
    });
    return [...mergedBuiltIn, ...registry.customItems];
  }, [registry]);

  const itemMap = useMemo<Record<string, EquipmentItem>>(
    () => Object.fromEntries(items.map((i) => [i.id, i])),
    [items]
  );

  const gemItems = useMemo<EquipmentItem[]>(
    () => items.filter((i) => i.isGem || i.category === '宝石'),
    [items]
  );

  const getBaseItem = useCallback((id: string) => BASE_ITEM_MAP[id], []);

  const saveOverride = useCallback((updated: EquipmentItem) => {
    const normalized: EquipmentItem = {
      ...updated,
      isGem: updated.category === '宝石' || Boolean(updated.isGem) ? true : undefined,
      gemGrade: updated.category === '宝石' ? updated.gemGrade : undefined,
      note: updated.note?.trim() ? updated.note.trim() : undefined,
    };
    setRegistry((prev) => {
      if (BASE_ITEM_IDS.has(normalized.id)) {
        return {
          ...prev,
          overrides: {
            ...prev.overrides,
            [normalized.id]: normalized,
          },
        };
      }
      return {
        ...prev,
        customItems: prev.customItems.map((i) => (i.id === normalized.id ? normalized : i)),
      };
    });
  }, []);

  const addCustomItem = useCallback((draft: Omit<EquipmentItem, 'id'>): EquipmentItem => {
    const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const created: EquipmentItem = {
      ...draft,
      id,
      isGem: draft.category === '宝石' || Boolean(draft.isGem) ? true : undefined,
      gemGrade: draft.category === '宝石' ? draft.gemGrade : undefined,
      note: draft.note?.trim() ? draft.note.trim() : undefined,
    };
    setRegistry((prev) => ({
      ...prev,
      customItems: [...prev.customItems, created],
    }));
    return created;
  }, []);

  const resetItem = useCallback((id: string) => {
    setRegistry((prev) => {
      if (!(id in prev.overrides)) return prev;
      const nextOverrides = { ...prev.overrides };
      delete nextOverrides[id];
      return { ...prev, overrides: nextOverrides };
    });
  }, []);

  const resetAllOverrides = useCallback(() => {
    setRegistry((prev) => ({ ...prev, overrides: {} }));
  }, []);

  const deleteCustomItem = useCallback((id: string) => {
    setRegistry((prev) => ({
      ...prev,
      customItems: prev.customItems.filter((i) => i.id !== id),
    }));
  }, []);

  const addImportedCustomItems = useCallback((items: EquipmentItem[]) => {
    if (items.length === 0) return;
    setRegistry((prev) => {
      const existingIds = new Set([
        ...BASE_ITEM_IDS,
        ...prev.customItems.map((i) => i.id),
      ]);
      const additions = items.filter((i) => !existingIds.has(i.id));
      if (additions.length === 0) return prev;
      return { ...prev, customItems: [...prev.customItems, ...additions] };
    });
  }, []);

  const exportRegistryJson = useCallback(() => {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        overrides: registry.overrides,
        customItems: registry.customItems,
      },
      null,
      2
    );
  }, [registry]);

  const importRegistryJson = useCallback((raw: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(raw) as Partial<ItemRegistryData>;
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, message: 'JSON形式が不正です。' };
      }
      const nextOverrides: Record<string, EquipmentItem> = {};
      if (parsed.overrides && typeof parsed.overrides === 'object') {
        for (const [k, v] of Object.entries(parsed.overrides)) {
          if (!BASE_ITEM_IDS.has(k)) continue;
          const clean = sanitizeItem({ ...(v as object), id: k });
          if (clean) nextOverrides[k] = clean;
        }
      }
      const nextCustom: EquipmentItem[] = [];
      if (Array.isArray(parsed.customItems)) {
        for (const entry of parsed.customItems) {
          const clean = sanitizeItem(entry);
          if (clean && !BASE_ITEM_IDS.has(clean.id)) {
            nextCustom.push(clean);
          }
        }
      }
      const ovCount = Object.keys(nextOverrides).length;
      const cuCount = nextCustom.length;
      if (ovCount === 0 && cuCount === 0) {
        return { ok: false, message: '読み込める装備修正・追加データがありませんでした。' };
      }
      setRegistry((prev) => ({
        overrides: { ...prev.overrides, ...nextOverrides },
        customItems: [
          ...prev.customItems.filter((c) => !nextCustom.some((n) => n.id === c.id)),
          ...nextCustom,
        ],
      }));
      return {
        ok: true,
        message: `修正 ${ovCount}件・追加 ${cuCount}件 を読み込みました。`,
      };
    } catch {
      return { ok: false, message: 'JSONの解析に失敗しました。ファイル内容を確認してください。' };
    }
  }, []);

  const value = useMemo<ItemRegistryContextValue>(
    () => ({
      items,
      itemMap,
      gemItems,
      overrideIds,
      customIds,
      overrideCount: overrideIds.size,
      customCount: customIds.size,
      getBaseItem,
      saveOverride,
      addCustomItem,
      resetItem,
      resetAllOverrides,
      deleteCustomItem,
      addImportedCustomItems,
      exportRegistryJson,
      importRegistryJson,
    }),
    [
      items,
      itemMap,
      gemItems,
      overrideIds,
      customIds,
      getBaseItem,
      saveOverride,
      addCustomItem,
      resetItem,
      resetAllOverrides,
      deleteCustomItem,
      addImportedCustomItems,
      exportRegistryJson,
      importRegistryJson,
    ]
  );

  return (
    <ItemRegistryContext.Provider value={value}>{children}</ItemRegistryContext.Provider>
  );
}

export function useItemRegistry(): ItemRegistryContextValue {
  const ctx = useContext(ItemRegistryContext);
  if (!ctx) {
    throw new Error('useItemRegistry must be used within ItemRegistryProvider');
  }
  return ctx;
}
