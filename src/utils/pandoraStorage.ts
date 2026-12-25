import { NORMAL_TITLE_MAP, SUPER_RARE_MAP } from '../data/catalog';
import { PANDORA_CAPACITY, type PandoraEntry, type PandoraStore } from '../types/pandora';
import { getEquipmentSignature } from './calculator';
import { asNullableString, isRecord, type NormalizeResult } from './protoValidation';

const PANDORA_KEY = 'bokugiru2_pandora_v1';

export function emptyPandoraStore(): PandoraStore {
  return { version: 1, entries: [] };
}

export function normalizePandoraStore(raw: unknown): NormalizeResult<PandoraStore> | null {
  if (!isRecord(raw) || !Array.isArray(raw.entries)) return null;
  const warnings: string[] = [];
  let dropped = 0;
  const seen = new Set<string>();
  const entries: PandoraEntry[] = [];
  for (const entry of raw.entries) {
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
    const normalized: PandoraEntry = {
      itemId: entry.itemId,
      normalTitleId,
      superRareId,
      gemModId: asNullableString(entry.gemModId),
    };
    const sig = getEquipmentSignature(normalized);
    if (seen.has(sig)) {
      dropped += 1;
      continue;
    }
    if (entries.length >= PANDORA_CAPACITY) {
      dropped += 1;
      warnings.push(`パンドラボックスは最大${PANDORA_CAPACITY}種のため、超過分を取り込みませんでした`);
      continue;
    }
    seen.add(sig);
    entries.push(normalized);
  }
  if (dropped > 0) warnings.push(`不正・重複・超過の登録${dropped}件を取り込みませんでした`);
  return {
    store: { version: 1, entries },
    dropped,
    warnings: [...new Set(warnings)],
  };
}

/** 旧データにパンドラ情報が無ければ null（呼び出し側で空として扱う） */
export function loadPandoraStore(): PandoraStore | null {
  try {
    const raw = localStorage.getItem(PANDORA_KEY);
    if (!raw) return null;
    return normalizePandoraStore(JSON.parse(raw))?.store ?? null;
  } catch {
    return null;
  }
}

export function savePandoraStore(store: PandoraStore): boolean {
  try {
    localStorage.setItem(PANDORA_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

/** 登録済みシグネチャ集合（計算・表示の一致判定用） */
export function pandoraSignatureSet(store: PandoraStore): Set<string> {
  return new Set(store.entries.map((e) => getEquipmentSignature(e)));
}
