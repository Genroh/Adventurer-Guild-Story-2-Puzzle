// テキスト入出力（キャラ1人分 / PT単位）
//
// 形式: 人が読める要約テキスト + 末尾の機械可読コード。
//   ```bokugiru2-transfer-v1
//   { "format": "bokugiru2-transfer", "version": 1, "kind": "character"|"party", ... }
//   ```
// コードには保存済みビルドIDではなくビルド実体（ID群・装備・称号・超レア・
// 宝石改造・baseStats）を保持するので、Space版とGitHub版（standalone）の間で
// そのまま移せる。カスタム装備・装備上書きを参照している場合は定義も含める。
// 取り込み側で既存定義と食い違う場合は上書きせず、カスタム装備コピーとして
// 追加して参照を差し替える（既存データを黙って上書きしない）。
//
// 旧形式（機械可読コードなしの要約テキスト）も、見出しと装備一覧から
// 名前で逆引きして可能な範囲で解析する。曖昧・未解決の項目は一覧表示する。

import {
  CLASS_MAP,
  CLASSES,
  EQUIPMENT_ITEMS,
  ITEM_CATEGORIES,
  NORMAL_TITLES,
  NORMAL_TITLE_MAP,
  PERSONALITIES,
  PERSONALITIES2,
  PERSONALITY2_MAP,
  PERSONALITY_MAP,
  RACES,
  RACE_MAP,
  SUPER_RARE_TITLES,
  SUPER_RARE_MAP,
  effectiveMainClassId,
  normalizeClassId,
} from '../data/catalog';
import { CORE_MAP, resolveCore } from '../data/cores';
import { NPCS, resolveNpc } from '../data/npcs';
import { getEquipmentSignature } from './calculator';
import type {
  ActionRates,
  CharacterSex,
  EquipmentItem,
  EquippedEntry,
  SavedBuild,
  SkillGroup,
  VerifiedStats,
} from '../types';

export const TRANSFER_FORMAT = 'bokugiru2-transfer';
export const TRANSFER_VERSION = 1;

export interface TransferEquippedEntry {
  itemId: string;
  normalTitleId: string;
  superRareId: string | null;
  gemModId: string | null;
}

export interface TransferBuildData {
  name: string;
  npcId: string | null;
  npcFormId: string | null;
  raceId: string;
  sex: CharacterSex;
  mainClassId: string;
  subClassId: string;
  personalityId: string;
  personality2Id: string;
  level: number;
  slotOffset: number;
  baseStats: VerifiedStats;
  /** 行動率（任意項目。旧形式コードには無い＝未設定として取り込む） */
  actionRates?: ActionRates;
  /** 魔造生物の核（任意項目。旧形式コードには無い＝核未選択として取り込む） */
  coreId?: string | null;
  coreNormalTitleId?: string;
  coreSuperRareId?: string | null;
  coreGemModId?: string | null;
  equipped: TransferEquippedEntry[];
}

export interface TransferItemDefinition {
  kind: 'custom' | 'override';
  item: EquipmentItem;
}

export interface TransferContext {
  itemMap: Record<string, EquipmentItem>;
  overrideIds: Set<string>;
  customIds: Set<string>;
  /**
   * パンドラボックス登録済みシグネチャ（要約テキストの†表示専用）。
   * 全体設定のため転送コード自体には含めない。
   */
  pandoraSignatures?: ReadonlySet<string>;
}

export interface TransferParseResult {
  ok: boolean;
  kind: 'character' | 'party' | null;
  /** 旧形式（コードなし）として解析した場合 true */
  legacy: boolean;
  formatVersion: number | null;
  build: TransferBuildData | null;
  party: { name: string; members: (TransferBuildData | null)[] } | null;
  errors: string[];
  warnings: string[];
  /** 旧形式で複数候補があり、採用候補を選んだ項目 */
  ambiguous: string[];
  /** 取り込み実行時にカスタム装備として追加すべき定義 */
  itemsToAdd: EquipmentItem[];
}

const BASE_ITEM_MAP: Record<string, EquipmentItem> = Object.fromEntries(
  EQUIPMENT_ITEMS.map((i) => [i.id, i])
);
const STAT_KEYS = new Set([
  'atk', 'hitPct', 'critPct', 'hits', 'def', 'eva', 'mag', 'heal', 'mdef', 'hp', 'trap',
  'str', 'wis', 'spr', 'vit', 'agi', 'luk',
]);
const SKILL_GROUPS = new Set<SkillGroup>([
  'physCut', 'atkAmp', 'magAmp', 'critAmp', 'breathAmp', 'lootAdd', 'lootMult', 'titleAdd',
  'expAdd', 'expMult', 'gpAdd', 'gpMult', 'growth', 'guard', 'slayer', 'resist', 'convert',
  'other',
]);

// --- 小道具 ---

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

function fnv1aHex(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** 同名があれば「（取り込み）」「（取り込み2）」…と区別できる名前にする。 */
export function uniqueImportName(name: string, existingNames: Iterable<string>): string {
  const used = new Set(existingNames);
  const base = name.trim() || '無名';
  if (!used.has(base)) return base;
  const first = `${base}（取り込み）`;
  if (!used.has(first)) return first;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}（取り込み${n}）`;
    if (!used.has(candidate)) return candidate;
  }
}

export function transferBuildFromSaved(build: SavedBuild): TransferBuildData {
  return {
    name: build.name,
    npcId: build.npcId ?? null,
    npcFormId: build.npcFormId ?? null,
    raceId: build.raceId,
    sex: build.sex ?? 'male',
    mainClassId: normalizeClassId(build.mainClassId),
    subClassId: normalizeClassId(build.subClassId),
    personalityId: build.personalityId,
    personality2Id: build.personality2Id ?? 'none',
    level: build.level,
    slotOffset: build.slotOffset,
    baseStats: { ...(build.baseStats ?? {}) },
    ...(build.actionRates ? { actionRates: { ...build.actionRates } } : {}),
    ...(build.coreId
      ? {
          coreId: build.coreId,
          coreNormalTitleId: build.coreNormalTitleId ?? 'none',
          coreSuperRareId: build.coreSuperRareId ?? null,
          coreGemModId: build.coreGemModId ?? null,
        }
      : {}),
    equipped: build.equipped.map((e) => ({
      itemId: e.itemId,
      normalTitleId: e.normalTitleId,
      superRareId: e.superRareId,
      gemModId: e.gemModId,
    })),
  };
}

export function equippedEntriesFromTransfer(
  build: TransferBuildData,
  makeInstanceId: () => string
): EquippedEntry[] {
  return build.equipped.map((e) => ({ ...e, instanceId: makeInstanceId() }));
}

/** 要約テキストの見出し行（旧形式の出力と同じ書式。旧形式解析の対象でもある）。 */
export function buildHeadingLine(build: TransferBuildData): string {
  const race = RACE_MAP[build.raceId];
  const mainName = CLASS_MAP[effectiveMainClassId(build.mainClassId, build.subClassId)]?.name ?? build.mainClassId;
  const subName = CLASS_MAP[normalizeClassId(build.subClassId)]?.name ?? build.subClassId;
  const npc = resolveNpc(build.npcId, build.npcFormId);
  if (npc) {
    return `【固有NPC ${npc.npc.name}（${npc.form.label}） ${race?.name ?? build.raceId} Lv${build.level}/${npc.form.maxLv} / 現職:${mainName} / 前職:${subName}】`;
  }
  const personality = PERSONALITY_MAP[build.personalityId];
  const personality2 = PERSONALITY2_MAP[build.personality2Id];
  const sexLabel =
    race && race.sexes.length > 1 ? `（${build.sex === 'female' ? '女性' : '男性'}）` : '';
  const core = build.raceId === 'homunculus' ? resolveCore(build.coreId) : undefined;
  return `【${race?.name ?? build.raceId}${core ? `「${core.name}」` : ''}${sexLabel} Lv${build.level} / 現職:${mainName} / 前職:${subName} / 個性:${personality?.name ?? build.personalityId}${
    personality2 && personality2.id !== 'none' ? ` / 個性その2:${personality2.name}` : ''
  }】`;
}

export function entryDisplayName(
  entry: TransferEquippedEntry,
  itemMap: Record<string, EquipmentItem>,
  pandoraSignatures?: ReadonlySet<string>
): string {
  const item = itemMap[entry.itemId];
  if (!item) return `不明な装備（ID: ${entry.itemId}）`;
  const nt = NORMAL_TITLE_MAP[entry.normalTitleId];
  const sr = entry.superRareId ? SUPER_RARE_MAP[entry.superRareId] : null;
  const gem = entry.gemModId ? itemMap[entry.gemModId] : null;
  const gemSuffix = entry.gemModId ? ` [${gem?.name ?? entry.gemModId}改造]` : '';
  const pandoraPrefix = pandoraSignatures?.has(getEquipmentSignature(entry)) ? '†' : '';
  return `${pandoraPrefix}${sr?.name ?? ''}${nt && nt.id !== 'none' ? nt.name : ''}${item.name}${gemSuffix}`;
}

export function describeTransferBuild(build: TransferBuildData): string {
  const npc = resolveNpc(build.npcId, build.npcFormId);
  const race = RACE_MAP[build.raceId]?.name ?? build.raceId;
  const mainName =
    CLASS_MAP[effectiveMainClassId(build.mainClassId, build.subClassId)]?.name ?? build.mainClassId;
  return `${npc ? `固有NPC ${npc.npc.name}（${npc.form.label}） · ` : ''}${race} / ${mainName} Lv${build.level} · 装備${build.equipped.length}件`;
}

// --- 出力 ---

function collectDefinitions(
  builds: TransferBuildData[],
  ctx: TransferContext
): TransferItemDefinition[] {
  const defs = new Map<string, TransferItemDefinition>();
  for (const build of builds) {
    for (const entry of build.equipped) {
      for (const id of [entry.itemId, entry.gemModId, build.coreGemModId]) {
        if (!id || defs.has(id)) continue;
        const item = ctx.itemMap[id];
        if (!item) continue; // 欠落装備はIDだけ残し、取り込み側でエラー表示される
        if (ctx.customIds.has(id)) defs.set(id, { kind: 'custom', item });
        else if (ctx.overrideIds.has(id)) defs.set(id, { kind: 'override', item });
      }
    }
  }
  return [...defs.values()];
}

function encodeCodeBlock(payload: Record<string, unknown>): string {
  const checksum = fnv1aHex(stableStringify(payload));
  const body = JSON.stringify({ ...payload, checksum }, null, 1);
  return [
    `--- 取り込み用コード（${TRANSFER_FORMAT} v${TRANSFER_VERSION}）: このテキスト全体を「テキスト取り込み」に貼ると復元できます ---`,
    `\`\`\`${TRANSFER_FORMAT}-v${TRANSFER_VERSION}`,
    body,
    '```',
  ].join('\n');
}

export function encodeCharacterText(
  humanLines: string[],
  build: TransferBuildData,
  ctx: TransferContext
): string {
  const payload: Record<string, unknown> = {
    format: TRANSFER_FORMAT,
    version: TRANSFER_VERSION,
    kind: 'character',
    exportedAt: new Date().toISOString(),
    build,
    items: collectDefinitions([build], ctx),
  };
  return [...humanLines, '', encodeCodeBlock(payload)].join('\n');
}

export function encodePartyText(
  partyName: string,
  members: (TransferBuildData | null)[],
  missingSlots: boolean[],
  ctx: TransferContext
): string {
  const filled = members.filter((m): m is TransferBuildData => m !== null);
  const lines: string[] = [
    `【PT編成: ${partyName}】`,
    `メンバー: ${filled.length}/6名`,
  ];
  members.forEach((member, index) => {
    lines.push('');
    if (!member) {
      lines.push(
        `--- メンバー${index + 1}: ${missingSlots[index] ? '欠落（参照先ビルドなし）' : '空枠'} ---`
      );
      return;
    }
    lines.push(`--- メンバー${index + 1}: ${member.name} ---`);
    lines.push(buildHeadingLine(member));
    const npc = resolveNpc(member.npcId, member.npcFormId);
    if (npc) {
      lines.push('--- 固有装備（固定枠） ---');
      for (const fixed of npc.form.fixedItems) lines.push(`・${fixed.name}`);
    }
    lines.push('--- 装備 ---');
    member.equipped.forEach((entry, i) => {
      lines.push(`${i + 1}. ${entryDisplayName(entry, ctx.itemMap, ctx.pandoraSignatures)}`);
    });
  });
  const payload: Record<string, unknown> = {
    format: TRANSFER_FORMAT,
    version: TRANSFER_VERSION,
    kind: 'party',
    exportedAt: new Date().toISOString(),
    party: { name: partyName, members },
    items: collectDefinitions(filled, ctx),
  };
  return [...lines, '', encodeCodeBlock(payload)].join('\n');
}

// --- 装備定義の検証・正規化 ---

function normalizeItemDefinition(
  raw: unknown,
  label: string,
  errors: string[]
): EquipmentItem | null {
  if (!isRecord(raw)) {
    errors.push(`${label}: 装備定義がオブジェクトではありません`);
    return null;
  }
  const id = raw.id;
  const name = raw.name;
  const category = raw.category;
  if (typeof id !== 'string' || !id.trim()) {
    errors.push(`${label}: 装備IDがありません`);
    return null;
  }
  if (typeof name !== 'string' || !name.trim()) {
    errors.push(`${label}（ID: ${id}）: 装備名がありません`);
    return null;
  }
  if (typeof category !== 'string' || !ITEM_CATEGORIES.includes(category as EquipmentItem['category'])) {
    errors.push(`${label}「${name}」: 未知の装備カテゴリ「${String(category)}」`);
    return null;
  }
  const stats: Record<string, number> = {};
  if (raw.stats !== undefined) {
    if (!isRecord(raw.stats)) {
      errors.push(`${label}「${name}」: stats がオブジェクトではありません`);
      return null;
    }
    for (const [key, value] of Object.entries(raw.stats)) {
      if (!STAT_KEYS.has(key)) {
        errors.push(`${label}「${name}」: 未知のステータスキー「${key}」`);
        return null;
      }
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors.push(`${label}「${name}」: ステータス「${key}」が数値ではありません`);
        return null;
      }
      stats[key] = value;
    }
  }
  const skills: EquipmentItem['skills'] = [];
  if (raw.skills !== undefined) {
    if (!Array.isArray(raw.skills)) {
      errors.push(`${label}「${name}」: skills が配列ではありません`);
      return null;
    }
    for (const skill of raw.skills) {
      if (
        !isRecord(skill) ||
        typeof skill.label !== 'string' ||
        !skill.label.trim() ||
        typeof skill.group !== 'string' ||
        !SKILL_GROUPS.has(skill.group as SkillGroup) ||
        (skill.value !== undefined && (typeof skill.value !== 'number' || !Number.isFinite(skill.value)))
      ) {
        errors.push(`${label}「${name}」: 不正なスキル定義があります`);
        return null;
      }
      skills.push({
        label: skill.label,
        group: skill.group as SkillGroup,
        ...(typeof skill.value === 'number' ? { value: skill.value } : {}),
      });
    }
  }
  const isGem = category === '宝石' || raw.isGem === true;
  return {
    id,
    name: name.trim(),
    category: category as EquipmentItem['category'],
    ...(typeof raw.subcategory === 'string' ? { subcategory: raw.subcategory } : {}),
    sourceNote: typeof raw.sourceNote === 'string' ? raw.sourceNote : '取り込み',
    stats: stats as VerifiedStats,
    ...(raw.partialStats === true ? { partialStats: true } : {}),
    ...(raw.isEstimated === true ? { isEstimated: true } : {}),
    skills,
    ...(typeof raw.price === 'number' && Number.isFinite(raw.price) ? { price: raw.price } : {}),
    ...(isGem ? { isGem: true } : {}),
    ...(isGem && typeof raw.gemGrade === 'string'
      ? { gemGrade: raw.gemGrade as EquipmentItem['gemGrade'] }
      : {}),
    ...(typeof raw.gemSlots === 'number' && Number.isFinite(raw.gemSlots)
      ? { gemSlots: raw.gemSlots }
      : {}),
    ...(typeof raw.note === 'string' && raw.note.trim() ? { note: raw.note.trim() } : {}),
  };
}

function normalizedForCompare(item: EquipmentItem): string {
  const errors: string[] = [];
  const normalized = normalizeItemDefinition(item, '比較', errors);
  return stableStringify(normalized ?? item);
}

// --- ビルド実体の検証 ---

interface BuildValidation {
  build: TransferBuildData | null;
}

function validateBuild(
  raw: unknown,
  label: string,
  errors: string[],
  warnings: string[]
): BuildValidation {
  if (!isRecord(raw)) {
    errors.push(`${label}: ビルドデータがオブジェクトではありません`);
    return { build: null };
  }
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : '';
  if (!name) errors.push(`${label}: ビルド名がありません`);
  const where = name ? `${label}「${name}」` : label;

  const npcId = raw.npcId === null || raw.npcId === undefined ? null : raw.npcId;
  const npcFormId = raw.npcFormId === null || raw.npcFormId === undefined ? null : raw.npcFormId;
  if (npcId !== null && typeof npcId !== 'string') {
    errors.push(`${where}: npcId が文字列ではありません`);
    return { build: null };
  }
  if (npcFormId !== null && typeof npcFormId !== 'string') {
    errors.push(`${where}: npcFormId が文字列ではありません`);
    return { build: null };
  }
  let npcResolved: ReturnType<typeof resolveNpc> = null;
  if (typeof npcId === 'string') {
    const npc = NPCS.find((n) => n.id === npcId);
    if (!npc) {
      errors.push(`${where}: 未知の固有NPC ID「${npcId}」`);
      return { build: null };
    }
    if (typeof npcFormId === 'string' && !npc.forms.some((f) => f.id === npcFormId)) {
      errors.push(`${where}: 固有NPC「${npc.name}」に未知の形態ID「${npcFormId}」`);
      return { build: null };
    }
    npcResolved = resolveNpc(npcId, npcFormId);
    if (!npcFormId && npc.forms.length > 1) {
      warnings.push(
        `${where}: 形態が未指定のため「${npcResolved?.form.label}」として取り込みます`
      );
    }
  } else if (npcFormId) {
    warnings.push(`${where}: 通常キャラに形態IDがあるため無視します`);
  }

  const raceId = typeof raw.raceId === 'string' ? raw.raceId : '';
  const race = RACE_MAP[raceId];
  if (!race) {
    errors.push(`${where}: 未知の種族ID「${String(raw.raceId)}」`);
    return { build: null };
  }
  const sex: CharacterSex =
    raw.sex === 'male' || raw.sex === 'female' || raw.sex === 'unknown' ? raw.sex : 'male';
  if (raw.sex !== undefined && raw.sex !== 'male' && raw.sex !== 'female' && raw.sex !== 'unknown') {
    errors.push(`${where}: 不正な性別「${String(raw.sex)}」`);
    return { build: null };
  }

  const classId = (value: unknown, field: string): string | null => {
    if (typeof value !== 'string' || !value) {
      errors.push(`${where}: ${field}がありません`);
      return null;
    }
    const normalized = normalizeClassId(value);
    if (!CLASS_MAP[normalized] || CLASS_MAP[normalized]?.isMaster) {
      errors.push(`${where}: 未知の職業ID「${value}」`);
      return null;
    }
    if (normalized !== value) {
      warnings.push(`${where}: 職業ID「${value}」を系統ID「${normalized}」へ正規化します`);
    }
    return normalized;
  };
  const mainClassId = classId(raw.mainClassId, '現職');
  const subClassId = classId(raw.subClassId, '前職');
  if (!mainClassId || !subClassId) return { build: null };
  if (mainClassId === 'none') {
    errors.push(`${where}: 現職が未設定（none）です`);
    return { build: null };
  }

  const personalityId = typeof raw.personalityId === 'string' ? raw.personalityId : '';
  if (!PERSONALITY_MAP[personalityId]) {
    errors.push(`${where}: 未知の個性ID「${String(raw.personalityId)}」`);
    return { build: null };
  }
  const personality2Id =
    raw.personality2Id === undefined ? 'none' : typeof raw.personality2Id === 'string' ? raw.personality2Id : '';
  if (!PERSONALITY2_MAP[personality2Id]) {
    errors.push(`${where}: 未知の個性その2 ID「${String(raw.personality2Id)}」`);
    return { build: null };
  }

  if (typeof raw.level !== 'number' || !Number.isInteger(raw.level) || raw.level < 1 || raw.level > 999) {
    errors.push(`${where}: Lvが不正です（${String(raw.level)}）`);
    return { build: null };
  }
  let level = raw.level;
  const maxLv = npcResolved ? npcResolved.form.maxLv : race.maxLv;
  if (level > maxLv) {
    warnings.push(`${where}: Lv${level}は上限Lv${maxLv}を超えるため上限へ丸めます`);
    level = maxLv;
  }
  if (
    typeof raw.slotOffset !== 'number' ||
    !Number.isInteger(raw.slotOffset) ||
    raw.slotOffset < -20 ||
    raw.slotOffset > 20
  ) {
    errors.push(`${where}: 枠補正が不正です（${String(raw.slotOffset)}）`);
    return { build: null };
  }

  const baseStats: Record<string, number> = {};
  if (raw.baseStats !== undefined) {
    if (!isRecord(raw.baseStats)) {
      errors.push(`${where}: baseStats がオブジェクトではありません`);
      return { build: null };
    }
    for (const [key, value] of Object.entries(raw.baseStats)) {
      if (!STAT_KEYS.has(key)) {
        errors.push(`${where}: baseStats に未知のキー「${key}」`);
        return { build: null };
      }
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors.push(`${where}: baseStats「${key}」が数値ではありません`);
        return { build: null };
      }
      baseStats[key] = value;
    }
  }

  let actionRates: ActionRates | undefined;
  if (raw.actionRates !== undefined) {
    if (!isRecord(raw.actionRates)) {
      errors.push(`${where}: actionRates がオブジェクトではありません`);
      return { build: null };
    }
    const rateKeys = ['breathPct', 'priestPct', 'magePct', 'attackPct'] as const;
    const parsed: ActionRates = {};
    for (const [key, value] of Object.entries(raw.actionRates)) {
      if (!(rateKeys as readonly string[]).includes(key)) {
        errors.push(`${where}: actionRates に未知のキー「${key}」`);
        return { build: null };
      }
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
        errors.push(`${where}: actionRates「${key}」が0〜100の数値ではありません`);
        return { build: null };
      }
      parsed[key as (typeof rateKeys)[number]] = value;
    }
    if (Object.keys(parsed).length > 0) actionRates = parsed;
  }

  // 魔造生物の核（任意項目。未知IDはエラー、魔造生物以外では警告して無効化）
  let coreId: string | null = null;
  let coreNormalTitleId = 'none';
  let coreSuperRareId: string | null = null;
  let coreGemModId: string | null = null;
  if (raw.coreId !== undefined && raw.coreId !== null) {
    if (typeof raw.coreId !== 'string' || !CORE_MAP[raw.coreId]) {
      errors.push(`${where}: 未知の核ID「${String(raw.coreId)}」`);
      return { build: null };
    }
    coreId = raw.coreId;
  }
  if (raw.coreNormalTitleId !== undefined) {
    if (typeof raw.coreNormalTitleId !== 'string' || !NORMAL_TITLE_MAP[raw.coreNormalTitleId]) {
      errors.push(`${where}: 未知の核の通常称号ID「${String(raw.coreNormalTitleId)}」`);
      return { build: null };
    }
    coreNormalTitleId = raw.coreNormalTitleId;
  }
  if (raw.coreSuperRareId !== undefined && raw.coreSuperRareId !== null) {
    if (typeof raw.coreSuperRareId !== 'string' || !SUPER_RARE_MAP[raw.coreSuperRareId]) {
      errors.push(`${where}: 未知の核の超レアID「${String(raw.coreSuperRareId)}」`);
      return { build: null };
    }
    coreSuperRareId = raw.coreSuperRareId;
  }
  if (raw.coreGemModId !== undefined && raw.coreGemModId !== null) {
    if (typeof raw.coreGemModId !== 'string' || !raw.coreGemModId) {
      errors.push(`${where}: 核の宝石改造IDが不正です`);
      return { build: null };
    }
    coreGemModId = raw.coreGemModId;
  }
  if (coreId && (npcResolved || raceId !== 'homunculus')) {
    warnings.push(`${where}: 魔造生物以外のため核を無効化します`);
    coreId = null;
    coreSuperRareId = null;
    coreGemModId = null;
  }

  if (!Array.isArray(raw.equipped)) {
    errors.push(`${where}: 装備一覧が配列ではありません`);
    return { build: null };
  }
  if (raw.equipped.length > 100) {
    errors.push(`${where}: 装備が多すぎます（${raw.equipped.length}件）`);
    return { build: null };
  }
  const equipped: TransferEquippedEntry[] = [];
  for (let i = 0; i < raw.equipped.length; i += 1) {
    const entry: unknown = raw.equipped[i];
    const entryLabel = `${where} 装備${i + 1}`;
    if (!isRecord(entry) || typeof entry.itemId !== 'string' || !entry.itemId) {
      errors.push(`${entryLabel}: 装備IDがありません`);
      return { build: null };
    }
    const normalTitleId =
      entry.normalTitleId === undefined ? 'none' : entry.normalTitleId;
    if (typeof normalTitleId !== 'string' || !NORMAL_TITLE_MAP[normalTitleId]) {
      errors.push(`${entryLabel}: 未知の通常称号ID「${String(entry.normalTitleId)}」`);
      return { build: null };
    }
    const superRareId = entry.superRareId ?? null;
    if (superRareId !== null && (typeof superRareId !== 'string' || !SUPER_RARE_MAP[superRareId])) {
      errors.push(`${entryLabel}: 未知の超レアID「${String(entry.superRareId)}」`);
      return { build: null };
    }
    const gemModId = entry.gemModId ?? null;
    if (gemModId !== null && (typeof gemModId !== 'string' || !gemModId)) {
      errors.push(`${entryLabel}: 宝石改造IDが不正です`);
      return { build: null };
    }
    equipped.push({
      itemId: entry.itemId,
      normalTitleId,
      superRareId: superRareId as string | null,
      gemModId: gemModId as string | null,
    });
  }

  // 固有NPCは種族・性別・個性が固定。食い違いは警告して形態側へ寄せる。
  let finalRaceId = raceId;
  let finalSex = sex;
  let finalPersonalityId = personalityId;
  let finalPersonality2Id = personality2Id;
  if (npcResolved) {
    if (raceId !== npcResolved.form.raceId) {
      warnings.push(
        `${where}: 種族が固有NPCの形態と違うため「${RACE_MAP[npcResolved.form.raceId]?.name}」へ直します`
      );
      finalRaceId = npcResolved.form.raceId;
    }
    if (sex !== npcResolved.form.sex) {
      warnings.push(`${where}: 性別が固有NPCの形態と違うため形態側へ直します`);
      finalSex = npcResolved.form.sex;
    }
    if (personalityId !== 'none' || personality2Id !== 'none') {
      warnings.push(`${where}: 固有NPCは個性を選べないため個性を無効化します`);
      finalPersonalityId = 'none';
      finalPersonality2Id = 'none';
    }
  }

  if (!name) return { build: null };
  return {
    build: {
      name,
      npcId: typeof npcId === 'string' ? npcId : null,
      npcFormId: npcResolved ? npcResolved.form.id : null,
      raceId: finalRaceId,
      sex: finalSex,
      mainClassId,
      subClassId,
      personalityId: finalPersonalityId,
      personality2Id: finalPersonality2Id,
      level,
      slotOffset: raw.slotOffset,
      baseStats: baseStats as VerifiedStats,
      ...(actionRates ? { actionRates } : {}),
      ...(coreId
        ? { coreId, coreNormalTitleId, coreSuperRareId, coreGemModId }
        : {}),
      equipped,
    },
  };
}

// --- 装備定義の取り込み計画（既存データを上書きしない） ---

function planItemImport(
  builds: TransferBuildData[],
  rawDefinitions: unknown,
  ctx: TransferContext,
  errors: string[],
  warnings: string[]
): EquipmentItem[] {
  const referenced = new Map<string, { asGem: boolean; labels: string[] }>();
  for (const build of builds) {
    build.equipped.forEach((entry, i) => {
      const addRef = (id: string, asGem: boolean) => {
        const ref = referenced.get(id) ?? { asGem: false, labels: [] };
        ref.asGem = ref.asGem || asGem;
        ref.labels.push(`「${build.name}」装備${i + 1}`);
        referenced.set(id, ref);
      };
      addRef(entry.itemId, false);
      if (entry.gemModId) addRef(entry.gemModId, true);
    });
    if (build.coreGemModId) {
      const ref = referenced.get(build.coreGemModId) ?? { asGem: false, labels: [] };
      ref.asGem = true;
      ref.labels.push(`「${build.name}」核の宝石改造`);
      referenced.set(build.coreGemModId, ref);
    }
  }

  const definitions = new Map<string, TransferItemDefinition>();
  if (rawDefinitions !== undefined) {
    if (!Array.isArray(rawDefinitions)) {
      errors.push('装備定義（items）が配列ではありません');
    } else {
      rawDefinitions.forEach((rawDef, i) => {
        const label = `装備定義${i + 1}`;
        if (!isRecord(rawDef) || (rawDef.kind !== 'custom' && rawDef.kind !== 'override')) {
          errors.push(`${label}: kind が custom / override ではありません`);
          return;
        }
        const item = normalizeItemDefinition(rawDef.item, label, errors);
        if (!item) return;
        const existing = definitions.get(item.id);
        if (existing && normalizedForCompare(existing.item) !== normalizedForCompare(item)) {
          errors.push(`${label}「${item.name}」: 同じ装備ID「${item.id}」の定義が食い違っています`);
          return;
        }
        definitions.set(item.id, { kind: rawDef.kind, item });
      });
    }
  }
  for (const [id, def] of definitions) {
    if (!referenced.has(id)) {
      warnings.push(`装備定義「${def.item.name}」（ID: ${id}）は編成から参照されていないため取り込みません`);
    }
  }

  const itemsToAdd: EquipmentItem[] = [];
  const remap = new Map<string, string>();
  const plannedById = new Map<string, EquipmentItem>();

  const addCopy = (source: EquipmentItem, reason: string): string => {
    const hash = fnv1aHex(normalizedForCompare(source));
    let copyId = `custom_import_${hash}`;
    let suffix = 2;
    for (;;) {
      const local = ctx.itemMap[copyId] ?? plannedById.get(copyId);
      if (!local) break;
      if (normalizedForCompare(local) === normalizedForCompare({ ...source, id: copyId })) {
        return copyId;
      }
      copyId = `custom_import_${hash}_${suffix}`;
      suffix += 1;
    }
    const copy: EquipmentItem = { ...source, id: copyId };
    itemsToAdd.push(copy);
    plannedById.set(copyId, copy);
    warnings.push(
      `装備「${source.name}」は${reason}ため、カスタム装備コピー（ID: ${copyId}）として追加し、この編成の参照だけ差し替えます（既存データは上書きしません）`
    );
    return copyId;
  };

  for (const [id, ref] of referenced) {
    const def = definitions.get(id);
    const local = ctx.itemMap[id];
    if (def) {
      if (!local) {
        // 取り込み先に無いカスタム装備（または未知の基本装備IDの上書き定義）。
        // IDを保ったままカスタム装備として追加する。
        const item = def.item;
        itemsToAdd.push(item);
        plannedById.set(id, item);
        warnings.push(
          `${def.kind === 'custom' ? 'カスタム装備' : '装備定義'}「${item.name}」（ID: ${id}）をカスタム装備として追加します`
        );
      } else if (normalizedForCompare(local) === normalizedForCompare(def.item)) {
        // 同じ定義が既にある。そのまま使う。
      } else {
        remap.set(
          id,
          addCopy(
            def.item,
            def.kind === 'override'
              ? '出力元の装備上書きが取り込み先の定義と違う'
              : '同じIDのカスタム装備が取り込み先に既にあり内容が違う'
          )
        );
      }
    } else if (!local) {
      errors.push(
        `欠落装備: ${ref.labels.join('、')} の装備ID「${id}」が取り込み先に無く、定義も含まれていません`
      );
      continue;
    } else if (BASE_ITEM_MAP[id] && ctx.overrideIds.has(id)) {
      // 出力元は基本定義（上書きなし）だが、取り込み先には上書きがある。
      // 上書きを黙って適用せず、基本定義のコピーを参照させる。
      const base = BASE_ITEM_MAP[id];
      if (base) {
        remap.set(id, addCopy(base, '取り込み先に装備上書きがあり、出力元の基本定義と違う'));
      }
    } else if (ctx.customIds.has(id)) {
      warnings.push(
        `装備「${local.name}」（ID: ${id}）は定義が含まれていないため、取り込み先のカスタム装備をそのまま使います（出力元と内容が違う可能性があります）`
      );
    }

    if (ref.asGem) {
      const effectiveId = remap.get(id) ?? id;
      const effective =
        plannedById.get(effectiveId) ?? ctx.itemMap[effectiveId] ?? def?.item;
      if (effective && effective.category !== '宝石' && !effective.isGem) {
        errors.push(
          `宝石改造: ${ref.labels.join('、')} の改造宝石「${effective.name}」は宝石カテゴリではありません`
        );
      }
    }
  }

  if (remap.size > 0) {
    for (const build of builds) {
      for (const entry of build.equipped) {
        entry.itemId = remap.get(entry.itemId) ?? entry.itemId;
        if (entry.gemModId) entry.gemModId = remap.get(entry.gemModId) ?? entry.gemModId;
      }
      if (build.coreGemModId) {
        build.coreGemModId = remap.get(build.coreGemModId) ?? build.coreGemModId;
      }
    }
  }
  return itemsToAdd;
}

function partyWarnings(
  members: (TransferBuildData | null)[],
  warnings: string[]
): void {
  const npcCounts = new Map<string, string[]>();
  for (const member of members) {
    if (member?.npcId) {
      npcCounts.set(member.npcId, [...(npcCounts.get(member.npcId) ?? []), member.name]);
    }
  }
  for (const [npcId, names] of npcCounts) {
    if (names.length > 1) {
      const npcName = NPCS.find((n) => n.id === npcId)?.name ?? npcId;
      warnings.push(
        `同一固有NPC「${npcName}」がPT内に重複しています（${names.join('、')}）。ゲーム内では同一NPCは1人だけです`
      );
    }
  }
  const empty = members.filter((m) => m === null).length;
  if (empty > 0) warnings.push(`空枠が${empty}枠あります（欠落・空枠として取り込みます）`);
}

// --- コード付きテキストの解析 ---

function parseCodedPayload(
  payload: Record<string, unknown>,
  ctx: TransferContext
): TransferParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const base: TransferParseResult = {
    ok: false,
    kind: null,
    legacy: false,
    formatVersion: typeof payload.version === 'number' ? payload.version : null,
    build: null,
    party: null,
    errors,
    warnings,
    ambiguous: [],
    itemsToAdd: [],
  };

  if (payload.format !== TRANSFER_FORMAT) {
    errors.push(`形式名が違います（format: ${String(payload.format)}）。${TRANSFER_FORMAT} のコードを貼ってください`);
    return base;
  }
  if (payload.version !== TRANSFER_VERSION) {
    errors.push(
      `未知の形式バージョンです（version: ${String(payload.version)}）。このアプリは ${TRANSFER_FORMAT} v${TRANSFER_VERSION} に対応しています`
    );
    return base;
  }
  if (typeof payload.checksum !== 'string') {
    errors.push('チェックサムがありません。コードが途中で切れている可能性があります');
    return base;
  }
  const { checksum, ...rest } = payload;
  if (fnv1aHex(stableStringify(rest)) !== checksum) {
    errors.push('チェックサムが一致しません。コードが壊れているか、途中で書き換えられています');
    return base;
  }

  if (payload.kind === 'character') {
    const { build } = validateBuild(payload.build, 'キャラ', errors, warnings);
    if (!build || errors.length > 0) return { ...base, kind: 'character' };
    const itemsToAdd = planItemImport([build], payload.items, ctx, errors, warnings);
    return {
      ...base,
      ok: errors.length === 0,
      kind: 'character',
      build: errors.length === 0 ? build : null,
      itemsToAdd: errors.length === 0 ? itemsToAdd : [],
    };
  }

  if (payload.kind === 'party') {
    if (!isRecord(payload.party)) {
      errors.push('PTデータ（party）がオブジェクトではありません');
      return { ...base, kind: 'party' };
    }
    const partyName =
      typeof payload.party.name === 'string' && payload.party.name.trim()
        ? payload.party.name.trim()
        : '';
    if (!partyName) errors.push('PT名がありません');
    if (!Array.isArray(payload.party.members)) {
      errors.push('PTメンバー（members）が配列ではありません');
      return { ...base, kind: 'party' };
    }
    if (payload.party.members.length > 6) {
      errors.push(`PTメンバーが6人を超えています（${payload.party.members.length}人）`);
      return { ...base, kind: 'party' };
    }
    const members: (TransferBuildData | null)[] = [];
    payload.party.members.forEach((rawMember, i) => {
      if (rawMember === null) {
        members.push(null);
        return;
      }
      const { build } = validateBuild(rawMember, `メンバー${i + 1}`, errors, warnings);
      members.push(build);
    });
    while (members.length < 6) members.push(null);
    if (errors.length > 0 || !partyName) return { ...base, kind: 'party' };
    const filled = members.filter((m): m is TransferBuildData => m !== null);
    if (filled.length === 0) {
      errors.push('PTにメンバーが1人もいません');
      return { ...base, kind: 'party' };
    }
    const itemsToAdd = planItemImport(filled, payload.items, ctx, errors, warnings);
    partyWarnings(members, warnings);
    return {
      ...base,
      ok: errors.length === 0,
      kind: 'party',
      party: errors.length === 0 ? { name: partyName, members } : null,
      itemsToAdd: errors.length === 0 ? itemsToAdd : [],
    };
  }

  errors.push(`未知の種別です（kind: ${String(payload.kind)}）。character / party のどちらかが必要です`);
  return base;
}

// --- 旧形式（コードなし）の解析 ---

function classByName(name: string): { lineId: string; isMaster: boolean } | null {
  const found = CLASSES.find((c) => c.name === name);
  if (!found) return null;
  return { lineId: found.lineId, isMaster: Boolean(found.isMaster) };
}

interface LegacyBlock {
  memberName: string | null;
  lines: string[];
}

function parseLegacyBlock(
  block: LegacyBlock,
  label: string,
  ctx: TransferContext,
  errors: string[],
  warnings: string[],
  ambiguous: string[]
): TransferBuildData | null {
  const headingIndex = block.lines.findIndex((l) => l.startsWith('【') && l.endsWith('】'));
  if (headingIndex < 0) {
    errors.push(`${label}: キャラ見出し（【…】）が見つかりません`);
    return null;
  }
  const heading = (block.lines[headingIndex] ?? '').slice(1, -1);

  let npcId: string | null = null;
  let npcFormId: string | null = null;
  let raceId = '';
  let sex: CharacterSex = 'male';
  let level = 0;
  let mainClassId = '';
  let subClassId = 'none';
  let personalityId = 'none';
  let personality2Id = 'none';

  const parseClasses = (mainName: string, subName: string): boolean => {
    const main = classByName(mainName);
    const sub = classByName(subName);
    if (!main) {
      errors.push(`${label}: 現職「${mainName}」を特定できません`);
      return false;
    }
    if (!sub) {
      errors.push(`${label}: 前職「${subName}」を特定できません`);
      return false;
    }
    mainClassId = main.lineId;
    subClassId = sub.lineId;
    if (main.isMaster && sub.lineId !== main.lineId) {
      warnings.push(
        `${label}: 現職がマスター職表記ですが前職が同職でないため、通常職「${CLASS_MAP[main.lineId]?.name}」として取り込みます`
      );
    }
    if (sub.isMaster) {
      warnings.push(`${label}: 前職のマスター職表記を系統職へ読み替えます`);
    }
    return true;
  };

  if (heading.startsWith('固有NPC ')) {
    const rest = heading.slice('固有NPC '.length);
    const npc = NPCS.find((n) => rest.startsWith(`${n.name}（`));
    if (!npc) {
      errors.push(`${label}: 固有NPC名を特定できません（見出し: ${heading}）`);
      return null;
    }
    const form = npc.forms.find((f) => rest.startsWith(`${npc.name}（${f.label}） `));
    if (!form) {
      errors.push(
        `${label}: 固有NPC「${npc.name}」の形態を特定できません（候補: ${npc.forms.map((f) => f.label).join(' / ')}）`
      );
      return null;
    }
    npcId = npc.id;
    npcFormId = form.id;
    raceId = form.raceId;
    sex = form.sex;
    const tail = rest.slice(`${npc.name}（${form.label}） `.length);
    const parts = tail.split(' / ');
    const head = parts[0] ?? '';
    const lvMatch = head.match(/ Lv(\d+)(?:\/\d+)?$/);
    if (!lvMatch) {
      errors.push(`${label}: Lvを読み取れません（見出し: ${heading}）`);
      return null;
    }
    level = Number(lvMatch[1]);
    const raceName = head.slice(0, head.length - lvMatch[0].length);
    if (raceName !== RACE_MAP[form.raceId]?.name) {
      warnings.push(
        `${label}: 見出しの種族「${raceName}」が形態の種族と違うため、形態側の種族を使います`
      );
    }
    const mainPart = parts.find((p) => p.startsWith('現職:'));
    const subPart = parts.find((p) => p.startsWith('前職:'));
    if (!mainPart || !subPart || !parseClasses(mainPart.slice(3), subPart.slice(3))) {
      if (!mainPart || !subPart) errors.push(`${label}: 現職・前職を読み取れません`);
      return null;
    }
  } else {
    const parts = heading.split(' / ');
    const head = parts[0] ?? '';
    const lvMatch = head.match(/ Lv(\d+)$/);
    if (!lvMatch) {
      errors.push(`${label}: Lvを読み取れません（見出し: ${heading}）`);
      return null;
    }
    level = Number(lvMatch[1]);
    let raceName = head.slice(0, head.length - lvMatch[0].length);
    const sexMatch = raceName.match(/（(男性|女性)）$/);
    if (sexMatch) {
      sex = sexMatch[1] === '女性' ? 'female' : 'male';
      raceName = raceName.slice(0, raceName.length - sexMatch[0].length);
    }
    const race = RACES.find((r) => r.name === raceName);
    if (!race) {
      errors.push(`${label}: 種族「${raceName}」を特定できません`);
      return null;
    }
    raceId = race.id;
    if (!sexMatch && race.sexes.length > 1) {
      sex = race.sexes[0] ?? 'male';
      warnings.push(`${label}: 性別表記がないため「${sex === 'female' ? '女性' : '男性'}」として取り込みます`);
    }
    const mainPart = parts.find((p) => p.startsWith('現職:'));
    const subPart = parts.find((p) => p.startsWith('前職:'));
    if (!mainPart || !subPart || !parseClasses(mainPart.slice(3), subPart.slice(3))) {
      if (!mainPart || !subPart) errors.push(`${label}: 現職・前職を読み取れません`);
      return null;
    }
    const personalityPart = parts.find((p) => p.startsWith('個性:'));
    if (personalityPart) {
      const personalityName = personalityPart.slice(3);
      const personality = PERSONALITIES.find((p) => p.name === personalityName);
      if (!personality) {
        errors.push(`${label}: 個性「${personalityName}」を特定できません`);
        return null;
      }
      personalityId = personality.id;
    }
    const personality2Part = parts.find((p) => p.startsWith('個性その2:'));
    if (personality2Part) {
      const personality2Name = personality2Part.slice('個性その2:'.length);
      const personality2 = PERSONALITIES2.find((p) => p.name === personality2Name);
      if (!personality2) {
        errors.push(`${label}: 個性その2「${personality2Name}」を特定できません`);
        return null;
      }
      personality2Id = personality2.id;
    }
  }

  const npcResolved = resolveNpc(npcId, npcFormId);
  const maxLv = npcResolved ? npcResolved.form.maxLv : (RACE_MAP[raceId]?.maxLv ?? level);
  if (level > maxLv) {
    warnings.push(`${label}: Lv${level}は上限Lv${maxLv}を超えるため上限へ丸めます`);
    level = maxLv;
  }
  if (level < 1) {
    errors.push(`${label}: Lvが不正です`);
    return null;
  }

  // 枠補正は「枠数:」行の「+補正N」から復元する（旧形式に無い場合は0）。
  let slotOffset = 0;
  const slotLine = block.lines.find((l) => l.startsWith('枠数:'));
  if (slotLine) {
    const offsetMatch = slotLine.match(/補正([+-]?\d+)/);
    if (offsetMatch) slotOffset = Number(offsetMatch[1]);
  }

  // 装備一覧（「--- 装備 ---」以降の番号付き行。無ければ見出し以降の番号付き行）
  const equipSectionIndex = block.lines.findIndex((l) => l.trim() === '--- 装備 ---');
  const searchFrom = equipSectionIndex >= 0 ? equipSectionIndex + 1 : headingIndex + 1;
  const equipLines: string[] = [];
  for (let i = searchFrom; i < block.lines.length; i += 1) {
    const line = (block.lines[i] ?? '').trim();
    const m = line.match(/^\d+\.\s+(.+)$/);
    if (m?.[1]) equipLines.push(m[1].trim());
    else if (equipSectionIndex >= 0 && line.startsWith('---')) break;
  }

  // 称号プレフィックス（超レア + 通常称号）の逆引き表
  const prefixMap = new Map<string, { superRareId: string | null; normalTitleId: string }[]>();
  const addPrefix = (prefix: string, superRareId: string | null, normalTitleId: string) => {
    const list = prefixMap.get(prefix) ?? [];
    list.push({ superRareId, normalTitleId });
    prefixMap.set(prefix, list);
  };
  addPrefix('', null, 'none');
  for (const nt of NORMAL_TITLES) {
    if (nt.id !== 'none') addPrefix(nt.name, null, nt.id);
  }
  for (const sr of SUPER_RARE_TITLES) {
    addPrefix(sr.name, sr.id, 'none');
    for (const nt of NORMAL_TITLES) {
      if (nt.id !== 'none') addPrefix(`${sr.name}${nt.name}`, sr.id, nt.id);
    }
  }

  const allItems = Object.values(ctx.itemMap);
  const gemItems = allItems.filter((i) => i.category === '宝石' || i.isGem);
  const equipped: TransferEquippedEntry[] = [];

  equipLines.forEach((rawLine, index) => {
    const entryLabel = `${label} 装備${index + 1}「${rawLine}」`;
    // パンドラボックスの†（Wiki表記‡）は全体設定の表示印なので逆引き前に外す
    let text = rawLine.replace(/^[†‡]/, '');
    let gemModId: string | null = null;
    const gemMatch = text.match(/ \[([^\]]+)改造\]$/);
    if (gemMatch?.[1]) {
      const gemName = gemMatch[1];
      text = text.slice(0, text.length - gemMatch[0].length);
      const gems = gemItems.filter((g) => g.name === gemName);
      if (gems.length === 0) {
        errors.push(`${entryLabel}: 改造宝石「${gemName}」を特定できません`);
        return;
      }
      if (gems.length > 1) {
        ambiguous.push(
          `${entryLabel}: 改造宝石「${gemName}」に候補が${gems.length}件あるため、先頭（ID: ${gems[0]?.id}）を採用します`
        );
      }
      gemModId = gems[0]?.id ?? null;
    }

    interface Candidate {
      item: EquipmentItem;
      superRareId: string | null;
      normalTitleId: string;
    }
    const candidates: Candidate[] = [];
    for (const item of allItems) {
      if (!text.endsWith(item.name)) continue;
      const prefix = text.slice(0, text.length - item.name.length);
      const combos = prefixMap.get(prefix);
      if (!combos) continue;
      for (const combo of combos) {
        candidates.push({ item, superRareId: combo.superRareId, normalTitleId: combo.normalTitleId });
      }
    }
    if (candidates.length === 0) {
      errors.push(`${entryLabel}: 装備・称号・超レアを特定できません（未解決）`);
      return;
    }
    // 装備名が最も長い候補を優先する（接頭辞の取り違えを減らす）。
    candidates.sort((a, b) => b.item.name.length - a.item.name.length);
    const chosen = candidates[0];
    if (!chosen) return;
    if (candidates.length > 1) {
      const describe = (c: Candidate) =>
        `${c.superRareId ? `${SUPER_RARE_MAP[c.superRareId]?.name ?? c.superRareId}（超レア）` : ''}${
          c.normalTitleId !== 'none' ? `${NORMAL_TITLE_MAP[c.normalTitleId]?.name ?? c.normalTitleId}（通常称号）` : ''
        }${c.item.name}`;
      ambiguous.push(
        `${entryLabel}: 候補が${candidates.length}件あります（${candidates.map(describe).join(' / ')}）。「${describe(chosen)}」を採用します`
      );
    }
    equipped.push({
      itemId: chosen.item.id,
      normalTitleId: chosen.normalTitleId,
      superRareId: chosen.superRareId,
      gemModId,
    });
  });

  if (errors.length > 0) return null;

  const name =
    block.memberName ??
    (npcResolved
      ? `${npcResolved.npc.name} ${CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)]?.name ?? ''} Lv${level}`
      : `${RACE_MAP[raceId]?.name ?? raceId} ${CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)]?.name ?? ''} Lv${level}`);

  return {
    name: name.trim(),
    npcId,
    npcFormId,
    raceId,
    sex,
    mainClassId,
    subClassId,
    personalityId,
    personality2Id,
    level,
    slotOffset,
    baseStats: {},
    equipped,
  };
}

function parseLegacyText(raw: string, ctx: TransferContext): TransferParseResult {
  const errors: string[] = [];
  const warnings: string[] = [
    '旧形式（取り込み用コードなし）のテキストとして解析しました。ビルド名・素の値の手入力上書き（baseStats）・カスタム装備や装備上書きの定義は含まれていないため復元されません',
  ];
  const ambiguous: string[] = [];
  const lines = raw.split(/\r?\n/);

  const ptLineIndex = lines.findIndex((l) => /^【PT編成:\s*.+】$/.test(l.trim()));
  const memberHeaderIndexes = lines
    .map((l, i) => (/^---\s*メンバー\d+:/.test(l.trim()) ? i : -1))
    .filter((i) => i >= 0);

  if (ptLineIndex >= 0 || memberHeaderIndexes.length > 1) {
    const ptNameMatch = ptLineIndex >= 0 ? (lines[ptLineIndex] ?? '').trim().match(/^【PT編成:\s*(.+)】$/) : null;
    const partyName = ptNameMatch?.[1]?.trim() || '取り込みPT';
    const blocks: LegacyBlock[] = [];
    const emptySlots = new Set<number>();
    if (memberHeaderIndexes.length > 0) {
      memberHeaderIndexes.forEach((start, order) => {
        const end = memberHeaderIndexes[order + 1] ?? lines.length;
        const header = (lines[start] ?? '').trim();
        const headerMatch = header.match(/^---\s*メンバー(\d+):\s*(.+?)\s*---$/);
        const slotNumber = headerMatch ? Number(headerMatch[1]) : order + 1;
        const memberName = headerMatch?.[2]?.trim() ?? null;
        if (memberName === '空枠' || memberName?.startsWith('欠落')) {
          emptySlots.add(slotNumber - 1);
          if (memberName.startsWith('欠落')) {
            warnings.push(`メンバー${slotNumber}は欠落として出力されていたため空枠で取り込みます`);
          }
          blocks.push({ memberName: null, lines: [] });
        } else {
          blocks.push({ memberName, lines: lines.slice(start + 1, end) });
        }
      });
    } else {
      // PT名だけあってメンバー区切りが無い場合は見出しごとに分割する。
      const headingIndexes = lines
        .map((l, i) => (l.startsWith('【') && l.endsWith('】') && i !== ptLineIndex ? i : -1))
        .filter((i) => i >= 0);
      headingIndexes.forEach((start, order) => {
        const end = headingIndexes[order + 1] ?? lines.length;
        blocks.push({ memberName: null, lines: lines.slice(start, end) });
      });
    }
    if (blocks.length === 0 || blocks.length > 6) {
      errors.push(
        blocks.length === 0
          ? 'PTのメンバーが見つかりません'
          : `PTメンバーが6人を超えています（${blocks.length}人）`
      );
      return {
        ok: false, kind: 'party', legacy: true, formatVersion: null,
        build: null, party: null, errors, warnings, ambiguous, itemsToAdd: [],
      };
    }
    const members: (TransferBuildData | null)[] = blocks.map((block, i) =>
      emptySlots.has(i)
        ? null
        : parseLegacyBlock(block, `メンバー${i + 1}`, ctx, errors, warnings, ambiguous)
    );
    while (members.length < 6) members.push(null);
    if (errors.length === 0) partyWarnings(members, warnings);
    return {
      ok: errors.length === 0,
      kind: 'party',
      legacy: true,
      formatVersion: null,
      build: null,
      party: errors.length === 0 ? { name: partyName, members } : null,
      errors,
      warnings,
      ambiguous,
      itemsToAdd: [],
    };
  }

  const build = parseLegacyBlock({ memberName: null, lines }, 'キャラ', ctx, errors, warnings, ambiguous);
  return {
    ok: errors.length === 0 && build !== null,
    kind: 'character',
    legacy: true,
    formatVersion: null,
    build: errors.length === 0 ? build : null,
    party: null,
    errors,
    warnings,
    ambiguous,
    itemsToAdd: [],
  };
}

// --- 入口 ---

export function parseTransferText(raw: string, ctx: TransferContext): TransferParseResult {
  const text = raw.trim();
  if (!text) {
    return {
      ok: false, kind: null, legacy: false, formatVersion: null, build: null, party: null,
      errors: ['テキストが空です。出力したテキスト全体を貼ってください'],
      warnings: [], ambiguous: [], itemsToAdd: [],
    };
  }

  const fencePattern = new RegExp(
    '```' + TRANSFER_FORMAT + '-v(\\d+)\\s*\\n([\\s\\S]*?)```',
    'g'
  );
  const fences = [...text.matchAll(fencePattern)];
  if (fences.length > 1) {
    return {
      ok: false, kind: null, legacy: false, formatVersion: null, build: null, party: null,
      errors: ['取り込み用コードが複数含まれています。1件分だけ貼ってください'],
      warnings: [], ambiguous: [], itemsToAdd: [],
    };
  }
  const fence = fences[0];
  if (fence) {
    const fenceVersion = Number(fence[1]);
    if (fenceVersion !== TRANSFER_VERSION) {
      return {
        ok: false, kind: null, legacy: false, formatVersion: fenceVersion, build: null, party: null,
        errors: [
          `未知の形式バージョンです（${TRANSFER_FORMAT}-v${fenceVersion}）。このアプリは v${TRANSFER_VERSION} に対応しています`,
        ],
        warnings: [], ambiguous: [], itemsToAdd: [],
      };
    }
    let payload: unknown;
    try {
      payload = JSON.parse(fence[2] ?? '');
    } catch {
      return {
        ok: false, kind: null, legacy: false, formatVersion: fenceVersion, build: null, party: null,
        errors: ['取り込み用コードのJSONが壊れています。コード全体を欠けなく貼り直してください'],
        warnings: [], ambiguous: [], itemsToAdd: [],
      };
    }
    if (!isRecord(payload)) {
      return {
        ok: false, kind: null, legacy: false, formatVersion: fenceVersion, build: null, party: null,
        errors: ['取り込み用コードの中身がオブジェクトではありません'],
        warnings: [], ambiguous: [], itemsToAdd: [],
      };
    }
    return parseCodedPayload(payload, ctx);
  }

  if (text.includes(TRANSFER_FORMAT)) {
    return {
      ok: false, kind: null, legacy: false, formatVersion: null, build: null, party: null,
      errors: [
        `取り込み用コードの開始・終了マーカー（\`\`\`${TRANSFER_FORMAT}-v${TRANSFER_VERSION} 〜 \`\`\`）が欠けています。出力テキスト全体を貼り直してください`,
      ],
      warnings: [], ambiguous: [], itemsToAdd: [],
    };
  }

  // コードだけ（JSON単体）を貼った場合も受け付ける。
  if (text.startsWith('{')) {
    try {
      const payload: unknown = JSON.parse(text);
      if (isRecord(payload) && payload.format === TRANSFER_FORMAT) {
        return parseCodedPayload(payload, ctx);
      }
    } catch {
      return {
        ok: false, kind: null, legacy: false, formatVersion: null, build: null, party: null,
        errors: ['JSONが壊れています。出力テキスト全体を貼り直してください'],
        warnings: [], ambiguous: [], itemsToAdd: [],
      };
    }
  }

  return parseLegacyText(text, ctx);
}
