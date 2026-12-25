/** 試作ストア（所持資産・ダンジョン・スケジューラ）共通の検証ヘルパー。 */

export interface NormalizeResult<T> {
  store: T;
  /** 取り込めなかったレコード数 */
  dropped: number;
  /** 正規化・警告の要約（ユーザー表示用） */
  warnings: string[];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

export function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function asFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = asFiniteNumber(value, fallback);
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = asFiniteNumber(value, fallback);
  return Math.min(max, Math.max(min, n));
}

/** 重複・欠落IDを一意化する。戻り値が元と違えば警告対象。 */
export function uniqueId(raw: unknown, prefix: string, seen: Set<string>): string {
  let id = typeof raw === 'string' && raw.trim() !== '' ? raw : `${prefix}_restored_${seen.size + 1}`;
  if (seen.has(id)) {
    let i = 2;
    while (seen.has(`${id}_${i}`)) i += 1;
    id = `${id}_${i}`;
  }
  seen.add(id);
  return id;
}
