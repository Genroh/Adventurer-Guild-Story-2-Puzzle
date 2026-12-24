import type { EquipmentItem, GemGrade, ItemCategory, SkillEntry, VerifiedStats } from '../types';

/**
 * 装備データの共通形式。
 * [id, name, category, subcategory, sourceNote, stats, note, options]
 * 数値は無称号時の基礎値。partial はWiki一覧に効果欄がない合成用・魔造素材など。
 */
export type RawEquipmentItem = [
  id: string,
  name: string,
  category: ItemCategory,
  subcategory: string,
  sourceNote: string,
  stats: Partial<VerifiedStats>,
  note?: string,
  options?: {
    partial?: boolean;
    price?: number;
    skills?: SkillEntry[];
    isGem?: boolean;
    gemGrade?: GemGrade;
    gemSlots?: number;
  },
];

export function defineItems(rows: RawEquipmentItem[]): EquipmentItem[] {
  return rows.map(([id, name, category, subcategory, sourceNote, stats, note, options]) => ({
    id,
    name,
    category,
    subcategory,
    sourceNote,
    stats,
    partialStats: !!options?.partial,
    isEstimated: false,
    skills: options?.skills ?? [],
    ...(options?.price !== undefined ? { price: options.price } : {}),
    ...(note ? { note } : {}),
    ...(options?.isGem ? { isGem: true } : {}),
    ...(options?.gemGrade ? { gemGrade: options.gemGrade } : {}),
    ...(options?.gemSlots !== undefined ? { gemSlots: options.gemSlots } : {}),
  }));
}
