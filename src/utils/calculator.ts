import {
  CLASS_MAP,
  ITEM_MAP,
  NORMAL_TITLE_MAP,
  PERSONALITY2_MAP,
  PERSONALITY_MAP,
  RACE_MAP,
  SUPER_RARE_MAP,
  effectiveMainClassId,
  normalizeClassId,
} from '../data/catalog';
import { resolveCore } from '../data/cores';
import { resolveNpc, skillRequiredLv } from '../data/npcs';
import type {
  AdditionalDamageInfo,
  BasicStatKey,
  CharacterBaseInfo,
  CharacterSex,
  ClassDef,
  CombatStatKey,
  EquipmentItem,
  EquippedEntry,
  ItemCategory,
  NpcFixedItem,
  PuzzleAnalysis,
  RaceDef,
  SkillEntry,
  SkillOccurrence,
  SlotBreakdown,
  StatBreakdownEntry,
  StatModifierTag,
  VerifiedStats,
} from '../types';

export const BASE_STAT_KEYS: (keyof VerifiedStats)[] = [
  'str',
  'wis',
  'spr',
  'vit',
  'agi',
  'luk',
];

export const STAT_KEYS: (keyof VerifiedStats)[] = [
  'atk',
  'hitPct',
  'critPct',
  'hits',
  'def',
  'eva',
  'mag',
  'heal',
  'mdef',
  'hp',
  'trap',
  'str',
  'wis',
  'spr',
  'vit',
  'agi',
  'luk',
];

/**
 * 冒険者ギルド物語2 Wiki* 確認済み「レベル別 アイテム装備可能数 対応表」
 * 要素は [必要Lv, 装備可能数] の昇順配列
 */
export const SLOT_TABLE_NORMAL: readonly [number, number][] = [
  [1, 1],
  [3, 2],
  [6, 3],
  [9, 4],
  [12, 5],
  [16, 6],
  [20, 7],
  [25, 8],
  [30, 9],
  [36, 10],
  [42, 11],
  [49, 12],
  [58, 13],
  [67, 14],
  [77, 15],
  [89, 16],
  [102, 17],
  [118, 18],
  [134, 19],
  [150, 20],
  [166, 21],
  [183, 22],
  [200, 23],
];

export const SLOT_TABLE_TALENT: readonly [number, number][] = [
  [1, 1],
  [2, 2],
  [5, 3],
  [7, 4],
  [10, 5],
  [13, 6],
  [16, 7],
  [20, 8],
  [24, 9],
  [29, 10],
  [34, 11],
  [40, 12],
  [46, 13],
  [53, 14],
  [60, 15],
  [67, 16],
  [75, 17],
  [83, 18],
  [91, 19],
  [99, 20],
  [108, 21],
  [117, 22],
  [126, 23],
  [135, 24],
  [145, 25],
  [158, 26],
  [172, 27],
  [187, 28],
];

export function lookupBaseSlotsByLevel(level: number, hasTalent: boolean): number {
  const lv = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  const table = hasTalent ? SLOT_TABLE_TALENT : SLOT_TABLE_NORMAL;
  let slots = 1;
  for (const [reqLv, count] of table) {
    if (lv >= reqLv) slots = count;
    else break;
  }
  return slots;
}

export const ARMOR_CUT_TIERS = [
  { value: 8, name: 'ロイヤルアーマー', label: '[-8%]' },
  { value: 9, name: 'カイザーアーマー', label: '[-9%]' },
  { value: 10, name: 'エンシェントアーマー', label: '[-10%]' },
  { value: 11, name: 'ドラゴンアーマー', label: '[-11%]' },
  { value: 12, name: 'アダマントアーマー', label: '[-12%]' },
  { value: 13, name: '神魔アーマー / 選ばれし', label: '[-13%]' },
];

/**
 * 表記ゆれ（末尾の "(%)" や "の増減" など）を正規化して重複スキルを確実に判定する
 */
export function getCanonicalSkillKey(label: string): string {
  return label
    .trim()
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/の増減$/g, '')
    .replace(/\s+/g, '');
}

/**
 * 装備の完全一致シグネチャ（装備ID・通常称号・超レア称号・宝石改造）。
 * 所持資産の個数集計とパンドラボックスの一致判定で共通に使う。
 * 宝石改造は現行データモデルでは宝石1個のため、ID一致が配置・順序の一致と同義。
 */
export function getEquipmentSignature(entry: {
  itemId: string;
  normalTitleId: string;
  superRareId: string | null;
  gemModId: string | null;
}): string {
  return `${entry.itemId}|${entry.normalTitleId}|${entry.superRareId ?? ''}|${entry.gemModId ?? ''}`;
}

export function getEntryDisplayName(
  entry: EquippedEntry,
  itemMap: Record<string, EquipmentItem> = ITEM_MAP,
  pandoraSignatures?: ReadonlySet<string>
): string {
  const item = itemMap[entry.itemId];
  const nt = NORMAL_TITLE_MAP[entry.normalTitleId];
  const sr = entry.superRareId ? SUPER_RARE_MAP[entry.superRareId] : null;
  const gem = entry.gemModId ? itemMap[entry.gemModId] : null;
  if (!item) return '不明な装備';
  const srPrefix = sr ? `${sr.name}` : '';
  const ntPrefix = nt && nt.id !== 'none' ? nt.name : '';
  const gemSuffix = gem ? ` [${gem.name}改造]` : '';
  // パンドラボックス登録と完全一致した装備はゲーム内表示どおり「†」を付ける
  const pandoraPrefix = pandoraSignatures?.has(getEquipmentSignature(entry)) ? '†' : '';
  return `${pandoraPrefix}${srPrefix}${ntPrefix}${item.name}${gemSuffix}`;
}

/**
 * 宝石改造時に装備へ加算される素の数値（改造先の称号倍率をかける前）
 * - 基礎能力値（力・知恵・精神・体力・敏捷・運）: 等倍 (×1)
 * - 魔法防御力 (mdef): 1/4 (×0.25)
 * - その他の戦闘数値: 1/2 (×0.5)
 * ※スキル・抵抗・才能・超レア称号は引き継がれない
 */
export function computeGemModContribution(gem: EquipmentItem | null | undefined): VerifiedStats {
  const out: VerifiedStats = {};
  if (!gem) return out;

  for (const k of STAT_KEYS) {
    const raw = gem.stats[k];
    if (raw === undefined || raw === 0) continue;
    let scaled: number;
    if (BASE_STAT_KEYS.includes(k)) {
      scaled = raw;
    } else if (k === 'mdef') {
      scaled = raw * 0.25;
    } else {
      scaled = raw * 0.5;
    }
    out[k] = scaled;
  }
  return out;
}

/**
 * 種族・現職・前職・個性・Lv・手動補正から装備可能数を厳密に計算する
 * ※Lv枠と[才能]アイテム装備可能数は Wiki 確認済みの成長テーブルを参照
 */
export function computeSlotBreakdown(
  raceId: string,
  mainClassId: string,
  subClassId: string,
  personalityId: string,
  level: number,
  slotOffset: number,
  npcSlotSkills: SkillEntry[] = [],
  coreSlotSkills: SkillEntry[] = []
): SlotBreakdown {
  const race = RACE_MAP[raceId];
  // マスター職は現職と前職が同系統（同職転職）の時だけ。前職は通常職として扱う。
  const mainCls = CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)];
  const subClsRaw = CLASS_MAP[normalizeClassId(subClassId)];
  const isDistinctSub = Boolean(
    subClsRaw && subClsRaw.lineId !== 'none' && subClsRaw.lineId !== mainCls?.lineId
  );
  const subCls = isDistinctSub ? subClsRaw : undefined;
  const pers = PERSONALITY_MAP[personalityId];

  const hasSlotTalent = Boolean(mainCls?.hasSlotTalent || subCls?.hasSlotTalent);
  // 魔造生物は[魔造Lv99]完成体でアイテム装備可能数がLv120相当になる（Wiki「種族データ」）
  const slotLevel = raceId === 'homunculus' && level >= 99 ? 120 : level;
  const normalLevelSlots = lookupBaseSlotsByLevel(slotLevel, false);
  const levelSlots = lookupBaseSlotsByLevel(slotLevel, hasSlotTalent);
  const talentBonus = levelSlots - normalLevelSlots;

  const seenBonusSources = new Map<number, string>();
  const duplicateSlotBonuses: SlotBreakdown['duplicateSlotBonuses'] = [];

  const applySlotBonus = (rawBonus: number, sourceName: string): number => {
    if (rawBonus <= 0) return 0;
    const first = seenBonusSources.get(rawBonus);
    if (first !== undefined) {
      duplicateSlotBonuses.push({
        sourceName,
        bonus: rawBonus,
        firstSourceName: first,
      });
      return 0;
    }
    seenBonusSources.set(rawBonus, sourceName);
    return rawBonus;
  };

  const raceBonus = race ? applySlotBonus(race.slotBonus, `種族: ${race.name}`) : 0;
  const mainClassBonus = mainCls
    ? applySlotBonus(mainCls.slotBonus, `現職: ${mainCls.name}`)
    : 0;
  const subClassBonus = subCls
    ? applySlotBonus(subCls.slotBonus, `前職: ${subCls.name}`)
    : 0;
  const personalityBonus = pers
    ? applySlotBonus(pers.slotBonus, `個性: ${pers.name}`)
    : 0;
  const manualOffset = Math.trunc(Number.isFinite(slotOffset) ? slotOffset : 0);

  // 固有NPCの固定スキル: [+N]/[-N]アイテム装備可能数と[半減]アイテム装備可能数。
  // [半減]はLv基本枠だけを半減し（切り上げ）、スキルによる増減にはかからない
  // （Wiki「ステータス関連スキル」「基本能力値一覧」の半減テーブルと一致。
  //  例: ファウストLv200 = 才能枠28→14 + [+1]重複除外後1 + [+2] = 17枠）。
  // [+N]は同値の重複無効ルールを種族・職業・個性と共通で適用する。
  let npcBonus = 0;
  let slotHalf = false;
  for (const skill of npcSlotSkills) {
    if (skill.label === '[半減]アイテム装備可能数') {
      slotHalf = true;
      continue;
    }
    const m = skill.label.match(/^\[([+-]\d+)\]アイテム装備可能数$/);
    if (!m) continue;
    const value = Number(m[1]);
    if (!Number.isFinite(value) || value === 0) continue;
    npcBonus += value > 0 ? applySlotBonus(value, `固有NPC ${skill.label}`) : value;
  }
  // 魔造生物の核スキル: [半減]/[2.0倍]はLv基本枠へ、[+N]は同値重複ルールで加算。
  // 例: オメガLv99・戦士才能 = 才能枠22×2 + [+4] = 48枠（Wikiキャラメイク例と一致）。
  // ハッピーラビットは [半減] + [+4]。
  let coreBonus = 0;
  let coreSlotMult = 1;
  for (const skill of coreSlotSkills) {
    if (skill.label === '[半減]アイテム装備可能数') {
      slotHalf = true;
      continue;
    }
    const multMatch = skill.label.match(/^\[(\d+(?:\.\d+)?)倍\]アイテム装備可能数$/);
    if (multMatch) {
      coreSlotMult *= Number(multMatch[1]);
      continue;
    }
    const m = skill.label.match(/^\[([+-]\d+)\]アイテム装備可能数$/);
    if (!m) continue;
    const value = Number(m[1]);
    if (!Number.isFinite(value) || value === 0) continue;
    coreBonus += value > 0 ? applySlotBonus(value, `核 ${skill.label}`) : value;
  }
  const multipliedLevelSlots = Math.floor(levelSlots * coreSlotMult);
  const effectiveLevelSlots = slotHalf
    ? Math.ceil(multipliedLevelSlots / 2)
    : multipliedLevelSlots;

  const total = Math.max(
    1,
    effectiveLevelSlots +
      raceBonus +
      mainClassBonus +
      subClassBonus +
      personalityBonus +
      npcBonus +
      coreBonus +
      manualOffset
  );

  return {
    normalLevelSlots,
    levelSlots: effectiveLevelSlots,
    hasSlotTalent,
    talentBonus,
    raceBonus,
    mainClassBonus,
    subClassBonus,
    personalityBonus,
    manualOffset,
    duplicateSlotBonuses,
    npcBonus,
    coreBonus,
    slotHalf,
    total,
  };
}

/**
 * 装備1件の性能（通常称号・超レア称号・宝石改造・パンドラボックス込み）。
 *
 * Wiki「称号付きアイテム」「ステータスについて」の例外をそのまま適用する:
 * - 基本能力値6種と必殺率は通常称号・超レア称号で変化しない
 * - 攻撃回数は小手だけ通常称号・超レア称号の影響を受ける
 * - 超レア称号は対象の戦闘能力値を2倍する（マイナス性能も2倍）
 * - マイナス性能の通常称号倍率は表示用の丸め値ではなくプラス倍率の逆数
 * - パンドラボックス（options.pandora）は戦闘能力値を1.5倍する。
 *   称号と違いマイナス補正・必殺率も1.5倍、攻撃回数は小手のみ、
 *   基本能力値6種にはかからない。計算順は
 *   (本体+改造) × 称号 × 超レア × パンドラ × 装備区分 × アイテム能力値 × ペナルティ
 *   のうち、装備区分以降は呼び出し側（computeAllStats）で適用する。
 * 途中では丸めない。ゲーム内表示の整数化は最終値でのみ行う。
 */
export function computeEntryStats(
  entry: EquippedEntry,
  itemMap: Record<string, EquipmentItem> = ITEM_MAP,
  options: { pandora?: boolean } = {}
): VerifiedStats {
  const item = itemMap[entry.itemId];
  const nt = NORMAL_TITLE_MAP[entry.normalTitleId] ?? NORMAL_TITLE_MAP.none ?? {
    id: 'none',
    name: '無称号',
    plusMult: 1,
    minusMult: 1,
    priceMult: 1,
    note: '',
  };
  const gem = entry.gemModId && !item?.isGem ? itemMap[entry.gemModId] : null;
  const gemContrib = computeGemModContribution(gem);
  const hasSuperRare = Boolean(entry.superRareId && SUPER_RARE_MAP[entry.superRareId]);

  const out: VerifiedStats = {};
  if (!item) return out;

  for (const k of STAT_KEYS) {
    const base = item.stats[k];
    const gVal = gemContrib[k];
    if (base === undefined && gVal === undefined) continue;

    const combined = (base ?? 0) + (gVal ?? 0);
    if (combined === 0) {
      out[k] = 0;
      continue;
    }
    const titleApplies =
      !BASE_STAT_KEYS.includes(k) &&
      k !== 'critPct' &&
      (k !== 'hits' || item.category === '小手');
    let scaled = combined;
    if (titleApplies) {
      scaled *= combined >= 0 ? nt.plusMult : 1 / nt.plusMult;
      if (hasSuperRare) scaled *= 2;
    }
    // パンドラボックス: 基本能力値6種以外（必殺率含む）を1.5倍。
    // 攻撃回数は小手のみ。マイナス補正もそのまま1.5倍。
    const pandoraApplies =
      options.pandora &&
      !BASE_STAT_KEYS.includes(k) &&
      (k !== 'hits' || item.category === '小手');
    if (pandoraApplies) scaled *= 1.5;
    out[k] = scaled;
  }
  return out;
}

// ---------------------------------------------------------------------------
// ステータス計算（Wiki「ステータスについて」2026-12-25 照合）
//
// 素の戦闘能力値 = 基本能力式 × (1 + Lv依存式 × 能力値係数 × 現職の職業係数
//                  × [成長◯倍]) × [才能][無能]
// 最大HP・命中精度・罠解除は定数項あり、必殺率は下限0、攻撃回数は専用式。
// 職業係数は現職のみ（前職はパッシブスキル継承のみ）。
// [半減]◯◯ は素の値ではなく全体への ×0.5（[◯倍]能力値）として扱う。
// ---------------------------------------------------------------------------

const SKILL_STAT_NAME_MAP: Record<string, CombatStatKey> = {
  攻撃力: 'atk',
  防御力: 'def',
  命中: 'hitPct',
  命中精度: 'hitPct',
  回避: 'eva',
  回避能力: 'eva',
  回避性能: 'eva',
  必殺率: 'critPct',
  攻撃回数: 'hits',
  魔法攻撃力: 'mag',
  魔法回復量: 'heal',
  回復: 'heal',
  魔法防御力: 'mdef',
  HP: 'hp',
  最大HP: 'hp',
  罠解除能力: 'trap',
  罠解除: 'trap',
};

const COMBAT_STAT_KEYS: CombatStatKey[] = [
  'atk',
  'hitPct',
  'critPct',
  'hits',
  'def',
  'eva',
  'mag',
  'heal',
  'mdef',
  'hp',
  'trap',
];

const BASIC_KEYS: BasicStatKey[] = ['str', 'wis', 'spr', 'vit', 'agi', 'luk'];

/** 能力値係数（Wiki「ステータスについて」能力毎の使用値） */
const STAT_COEFFICIENTS: Record<CombatStatKey, number> = {
  hp: 10,
  atk: 1,
  hitPct: 2,
  hits: 0.025,
  critPct: 0.16,
  def: 1,
  eva: 1,
  mag: 1,
  heal: 2,
  mdef: 1,
  trap: 0.5,
};

const EQUIP_MULT_TARGETS: Record<string, { category: ItemCategory; subPrefix?: string }> = {
  刀: { category: '刀' },
  剣: { category: '剣' },
  細剣: { category: '細剣' },
  槍: { category: '槍・斧・槌', subPrefix: '槍' },
  斧: { category: '槍・斧・槌', subPrefix: '斧' },
  槌: { category: '槍・斧・槌', subPrefix: '槌' },
  弓: { category: '弓' },
  小手: { category: '小手' },
  鎧: { category: '鎧' },
  重鎧: { category: '重鎧' },
  盾: { category: '盾' },
  法衣: { category: '法衣' },
  ワンド: { category: 'ワンド・ロッド・杖', subPrefix: 'ワンド' },
  ロッド: { category: 'ワンド・ロッド・杖', subPrefix: 'ロッド' },
  杖: { category: 'ワンド・ロッド・杖', subPrefix: '杖' },
  魔道書: { category: '魔道書' },
  宝石: { category: '宝石' },
  その他: { category: 'その他' },
};

/** 内訳表示用の丸め（計算途中では使わない） */
function roundStatValue(_key: keyof VerifiedStats, value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(1));
}

/** ゲーム内表示の整数化（小数以下切り捨て。浮動小数点誤差だけ吸収する） */
function truncStatValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.trunc(value + Math.sign(value) * 1e-7);
}

/** 0.5切り捨ての四捨五入（攻撃回数用） */
function roundHalfDown(value: number): number {
  return Math.ceil(value - 0.5);
}

/** 装備品ごとの攻撃回数整数化（+0.5は0、-0.5も0、±0.7は±1） */
function roundItemHits(value: number): number {
  return Math.sign(value) * Math.ceil(Math.abs(value) - 0.5);
}

function makeEmptyStats(): Required<VerifiedStats> {
  return {
    atk: 0,
    hitPct: 0,
    critPct: 0,
    hits: 0,
    def: 0,
    eva: 0,
    mag: 0,
    heal: 0,
    mdef: 0,
    hp: 0,
    trap: 0,
    str: 0,
    wis: 0,
    spr: 0,
    vit: 0,
    agi: 0,
    luk: 0,
  };
}

/**
 * Lv依存式（Wiki「ステータスについて」）。
 * 人間はLv80超で伸びが緩やかになり、Lv200で他種族Lv125相当。
 * 魔造生物は[魔造Lv99]完成体で1.2倍（Lv99時点で他種族Lv108相当）。
 */
export function lvDependencyFactor(raceId: string, level: number): number {
  const lv = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  let factor: number;
  if (lv <= 30) factor = lv * 0.1;
  else if (lv <= 60) factor = lv * 0.15 - 1.5;
  else if (raceId === 'human') {
    if (lv <= 100) factor = lv * 0.225 - 6;
    else if (lv <= 150) factor = lv * 0.1125 + 5.25;
    else if (lv <= 180) factor = lv * 0.16875 - 3.1875;
    else factor = lv * 0.253125 - 18.375;
  } else if (lv <= 80) factor = lv * 0.225 - 6;
  else factor = lv * 0.45 - 24;
  if (raceId === 'homunculus' && lv >= 99) factor *= 1.2;
  return factor;
}

/** 攻撃回数専用のLv依存式（Wiki表: ～100 Lv×2/9、100～171 Lv×2/13+800/117、172～ Lv×1/10+15） */
export function hitsLvDependencyFactor(level: number): number {
  const lv = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  if (lv <= 100) return (lv * 2) / 9;
  if (lv <= 171) return (lv * 2) / 13 + 800 / 117;
  return lv / 10 + 15;
}

/** 敏捷依存式（Wiki表。敏捷20以下は全て20、35で50.00） */
const AGI_DEPENDENCY_TABLE: [number, number][] = [
  [20, 20],
  [21, 20.84],
  [22, 21.74],
  [23, 22.72],
  [24, 23.8],
  [25, 25],
  [26, 26.34],
  [27, 27.82],
  [28, 29.46],
  [29, 31.26],
  [30, 33.33],
  [31, 35.7],
  [32, 38.48],
  [33, 41.68],
  [34, 45.52],
  [35, 50],
];

export function agilityDependency(agi: number): number {
  if (agi <= 20) return 20;
  const last = AGI_DEPENDENCY_TABLE[AGI_DEPENDENCY_TABLE.length - 1];
  if (!last || agi >= last[0]) return last ? last[1] : 50;
  for (let i = 1; i < AGI_DEPENDENCY_TABLE.length; i++) {
    const cur = AGI_DEPENDENCY_TABLE[i];
    const prev = AGI_DEPENDENCY_TABLE[i - 1];
    if (!cur || !prev) continue;
    if (agi <= cur[0]) {
      const t = (agi - prev[0]) / (cur[0] - prev[0]);
      return prev[1] + (cur[1] - prev[1]) * t;
    }
  }
  return 50;
}

interface ParsedConversion {
  src: CombatStatKey;
  /** 2つ目の変換元（戦士マスター不死身の防御+回避など） */
  src2?: CombatStatKey;
  target: CombatStatKey;
  factor: number;
  label: string;
  /** 変換元をゲーム内表示の整数値で読む（攻防戦術。実機照合で小数部込みだと+1ずれた） */
  srcTrunc?: boolean;
}

const CONVERSION_TARGET_ORDER: Record<CombatStatKey, number> = {
  hits: 0,
  heal: 1,
  mag: 2,
  atk: 3,
  def: 3,
  hitPct: 3,
  eva: 3,
  mdef: 3,
  critPct: 3,
  trap: 3,
  hp: 4,
};

interface CharacterContext {
  race: RaceDef;
  sex: CharacterSex;
  mainCls: ClassDef | undefined;
  subCls: ClassDef | undefined;
  level: number;
  personality2Id: string;
  /** 魔造生物の核の基本能力値補正（補正枠±10へ入る） */
  coreCorrection?: Partial<Record<BasicStatKey, number>>;
  /** 核への宝石改造分（称号・超レア適用済み。装備区分・アイテム倍率は受けない） */
  coreGemStats?: VerifiedStats;
  coreName?: string;
}

interface JobSkillEffects {
  equipMults: { target: string; factor: number; label: string }[];
  conversions: ParsedConversion[];
  totalMults: { key: CombatStatKey; factor: number; label: string }[];
  critAmpPct: number;
  additionalDamageMult: number;
  expPartyMult: number;
  gpPartyMult: number;
  notes: CharacterBaseInfo['jobSkillNotes'];
}

/**
 * 現職の職業スキル（Lv15/30/70）のうちステータス計算へ直接効くものを反映する。
 * 前職の職業スキルは継承されない（Wiki「職業データ」）。
 * パーティ全体・戦闘中条件・威力系など単体ステータスに乗らないものは注記のみ。
 */
function collectJobSkillEffects(mainCls: ClassDef | undefined, level: number): JobSkillEffects {
  const out: JobSkillEffects = {
    equipMults: [],
    conversions: [],
    totalMults: [],
    critAmpPct: 0,
    additionalDamageMult: 1,
    expPartyMult: 1,
    gpPartyMult: 1,
    notes: [],
  };
  if (!mainCls || mainCls.lineId === 'none') return out;
  const master = Boolean(mainCls.isMaster);
  const line = mainCls.lineId;
  const equip = (lv: number, name: string, targets: string[], normal: number, masterFactor: number) => {
    if (level < lv) return;
    const factor = master ? masterFactor : normal;
    for (const target of targets) {
      out.equipMults.push({ target, factor, label: `[${mainCls.name}Lv${lv}]${name}（${target}×${factor}）` });
    }
    out.notes.push({
      label: `[${mainCls.name}Lv${lv}]${name}`,
      applied: true,
      note: `${targets.join('・')}の性能×${factor}を装備分へ反映`,
    });
  };
  const noteOnly = (lv: number, name: string, note: string) => {
    if (level < lv) return;
    out.notes.push({ label: `[${mainCls.name}Lv${lv}]${name}`, applied: false, note });
  };

  switch (line) {
    case 'warrior':
      noteOnly(15, '鉄壁', '後列へのダメージ軽減のため単体ステータス未反映');
      if (level >= 30) {
        out.conversions.push({
          src: 'def',
          src2: master ? 'eva' : undefined,
          target: 'hp',
          factor: 1,
          label: `[${mainCls.name}Lv30]不死身`,
        });
        out.notes.push({
          label: `[${mainCls.name}Lv30]不死身`,
          applied: true,
          note: master ? '防御力+回避能力を最大HPへ加算' : '防御力を最大HPへ加算',
        });
      }
      equip(70, '完全武装', ['盾', '法衣'], 1.3, 1.4);
      break;
    case 'swordsman':
      noteOnly(15, '打ち合い', '反撃系のため未反映');
      noteOnly(30, '魔法支援', '追撃系のため未反映');
      equip(70, '激闘', ['鎧'], 1.3, 1.4);
      if (level >= 70) noteOnly(70, '激闘（攻撃時増大）', '攻撃ごとのダメージ増大は戦闘中補正のため未反映');
      break;
    case 'thief':
      noteOnly(15, '幸運', 'レア率倍率はアイテム獲得集計へ未反映');
      noteOnly(30, '2回行動', '行動回数のため未反映');
      equip(70, '危機回避', ['小手'], 1.3, 1.4);
      break;
    case 'priest':
      noteOnly(15, '保護', '後列への魔法ダメージ軽減のため未反映');
      noteOnly(30, '祝福', 'パーティ全体の魔法威力のため未反映');
      equip(70, '救出', ['ロッド'], 1.3, 1.4);
      break;
    case 'mage':
      noteOnly(15, '魔力増幅(%)', '攻撃魔法ダメージ補正のため未反映');
      noteOnly(30, '魔力吸収', '魔法再使用のため未反映');
      equip(70, '破壊魔法', ['ワンド'], 1.3, 1.4);
      break;
    case 'hunter':
      noteOnly(15, '追撃', '追撃系のため未反映');
      if (level >= 30) {
        const pct = master ? 35 : 25;
        out.conversions.push({
          src: 'heal',
          target: 'hitPct',
          factor: pct / 100,
          label: `[${mainCls.name}Lv30]精神集中`,
        });
        out.notes.push({
          label: `[${mainCls.name}Lv30]精神集中`,
          applied: true,
          note: `魔法回復量の${pct}%を命中精度へ加算`,
        });
      }
      if (level >= 70) {
        equip(70, '見破り', ['弓'], 1.3, 1.4);
        const factor = master ? 1.4 : 1.3;
        out.totalMults.push({ key: 'hitPct', factor, label: `[${mainCls.name}Lv70]見破り（命中精度×${factor}）` });
        out.notes.push({
          label: `[${mainCls.name}Lv70]見破り（命中）`,
          applied: true,
          note: `本人の命中精度×${factor}を反映（パーティ分は対象外）`,
        });
      }
      break;
    case 'monk':
      if (level >= 15) {
        out.notes.push({
          label: `[${mainCls.name}Lv15]不殺`,
          applied: true,
          note: master ? '攻撃力を1に固定' : '攻撃力を半分に固定',
        });
      }
      if (level >= 30) {
        out.expPartyMult = Math.max(out.expPartyMult, master ? 1.4 : 1.3);
        out.notes.push({
          label: `[${mainCls.name}Lv30]人徳`,
          applied: true,
          note: '取得経験値倍率へ反映（修行と重なる場合は高い方のみ）',
        });
      }
      if (level >= 70) {
        equip(70, '修行', ['その他'], 1.8, 2.0);
        out.expPartyMult = Math.max(out.expPartyMult, master ? 1.8 : 1.7);
        out.notes.push({
          label: `[${mainCls.name}Lv70]修行（経験）`,
          applied: true,
          note: '取得経験値倍率へ反映（人徳と重なる場合は高い方のみ）',
        });
      }
      break;
    case 'samurai':
      if (level >= 15) {
        out.notes.push({
          label: `[${mainCls.name}Lv15]一撃必殺`,
          applied: true,
          note: `攻撃回数1回の時に攻撃力×${master ? 2.4 : 2.0}を反映（攻撃威力のLv増大分は未反映）`,
        });
      }
      noteOnly(30, '不屈', 'HP減少時のダメージ補正のため未反映');
      equip(70, '剣豪', ['刀'], 1.2, 1.3);
      if (level >= 70) {
        const critAmpPct = master ? 30 : 20;
        out.critAmpPct += critAmpPct;
        out.notes.push({
          label: `[${mainCls.name}Lv70]剣豪（必殺威力）`,
          applied: true,
          note: `必殺威力+${critAmpPct}%を集計へ反映`,
        });
      }
      break;
    case 'kensei':
      noteOnly(15, '連続攻撃(%)', '減衰・ダメージ補正のため未反映');
      if (level >= 30) {
        out.notes.push({
          label: `[${mainCls.name}Lv30]心眼`,
          applied: true,
          note: `命中精度が攻撃力の2倍超の時に命中精度×${master ? 2.4 : 2.0}を反映`,
        });
      }
      equip(70, '見切り', ['細剣'], 1.3, 1.4);
      break;
    case 'spellsword':
      noteOnly(15, 'ブースト', 'HP条件付きダメージ補正のため未反映');
      noteOnly(30, '剣と魔法', '連続行動のため未反映');
      if (level >= 70) {
        equip(70, '魔人', ['剣'], 1.3, 1.4);
        out.conversions.push({
          src: 'atk',
          target: 'hp',
          factor: 1 / 3,
          label: `[${mainCls.name}Lv70]魔人`,
        });
        out.notes.push({
          label: `[${mainCls.name}Lv70]魔人（HP）`,
          applied: true,
          note: '攻撃力の1/3を最大HPへ加算',
        });
      }
      break;
    case 'sage':
      if (level >= 15) {
        const factor = 1 + level * (master ? 0.01 : 0.008);
        out.equipMults.push({
          target: '魔道書',
          factor,
          label: `[${mainCls.name}Lv15]魔道書装備（魔道書×${factor.toFixed(2)}）`,
        });
        out.notes.push({
          label: `[${mainCls.name}Lv15]魔道書装備`,
          applied: true,
          note: `魔道書の性能×${factor.toFixed(2)}（Lv×${master ? '1.0' : '0.8'}%増大）を装備分へ反映`,
        });
      }
      noteOnly(30, '連続詠唱(%)', '魔法回数・威力補正のため未反映');
      equip(70, '回復結界', ['魔道書'], 1.2, 1.3);
      break;
    case 'ninja':
      noteOnly(15, '隠密', '探索時間短縮のため未反映');
      noteOnly(30, '達人', '反撃系のため未反映');
      noteOnly(70, '必殺連撃', '必殺威力・再攻撃のため未反映');
      break;
    case 'lord':
      noteOnly(15, '守護', '後列へのブレスダメージ軽減のため未反映');
      noteOnly(30, '指揮', 'パーティ全体の攻撃ダメージ補正のため未反映');
      equip(70, '貫通', ['重鎧'], 1.3, 1.4);
      if (level >= 70) {
        out.additionalDamageMult = master ? 2.2 : 1.8;
        out.notes.push({
          label: `[${mainCls.name}Lv70]貫通（追加ダメージ）`,
          applied: true,
          note: `追加ダメージ倍率×${out.additionalDamageMult}を反映`,
        });
      }
      break;
    case 'royal':
      noteOnly(15, '賠償', 'GP減少のため未反映');
      if (level >= 30) {
        out.gpPartyMult = Math.max(out.gpPartyMult, master ? 1.4 : 1.3);
        out.notes.push({
          label: `[${mainCls.name}Lv30]栄華`,
          applied: true,
          note: '取得GP倍率へ反映（搾取と重なる場合は高い方のみ）',
        });
      }
      if (level >= 70) {
        equip(70, '搾取', ['宝石'], 1.8, 2.0);
        out.gpPartyMult = Math.max(out.gpPartyMult, master ? 2.0 : 1.8);
        out.notes.push({
          label: `[${mainCls.name}Lv70]搾取（GP）`,
          applied: true,
          note: '取得GP倍率へ反映（栄華と重なる場合は高い方のみ）',
        });
      }
      break;
    default:
      break;
  }
  return out;
}

function additionalStrengthFactor(str: number): number {
  if (str <= 10) return 0.04;
  if (str <= 20) return 0.004 * str;
  if (str <= 25) return 0.008 * (str - 10);
  if (str <= 30) return 0.024 * (str - 20);
  if (str <= 33) return 0.04 * (str - 24);
  return 0.06 * (str - 27);
}

function additionalAgilityFactor(agi: number): number {
  if (agi <= 10) return 0.04;
  if (agi <= 15) return 0.008 * (agi - 5);
  if (agi <= 25) return 0.012 * (agi - 25 / 3);
  if (agi <= 30) return 0.016 * (agi - 12.5);
  return 0.024 * (agi - 55 / 3);
}

function computeAllStats(
  equipped: EquippedEntry[],
  itemMap: Record<string, EquipmentItem>,
  activeSkills: SkillOccurrence[],
  baseStats: VerifiedStats | undefined,
  char: CharacterContext,
  fixedItems: NpcFixedItem[] = [],
  pandoraSignatures: ReadonlySet<string> = new Set()
): {
  rawEquipStats: Required<VerifiedStats>;
  computedStats: Record<keyof VerifiedStats, StatBreakdownEntry>;
  character: CharacterBaseInfo;
  additionalDamage: AdditionalDamageInfo;
  unappliedStatNotes: string[];
  growthMult: number;
  growthLabels: string[];
  jobCritAmpPct: number;
  jobExpPartyMult: number;
  jobGpPartyMult: number;
} {
  const rawEquipStats = makeEmptyStats();
  const equipMultByTarget = new Map<string, { factor: number; labels: string[] }>();
  const itemStatMult: Partial<Record<CombatStatKey, { factor: number; labels: string[] }>> = {};
  const flatSkillBonus = makeEmptyStats();
  const pctSkillAdd = makeEmptyStats();
  const totalMult = makeEmptyStats();
  for (const k of STAT_KEYS) totalMult[k] = 1;

  const hasTalent: Partial<Record<CombatStatKey, boolean>> = {};
  const hasIncompetent: Partial<Record<CombatStatKey, boolean>> = {};
  const hasHalf: Partial<Record<CombatStatKey, boolean>> = {};
  const modifiersByStat = Object.fromEntries(
    STAT_KEYS.map((k) => [k, [] as StatModifierTag[]])
  ) as Record<keyof VerifiedStats, StatModifierTag[]>;
  const conversions: ParsedConversion[] = [];
  const unappliedStatNotes: string[] = [];
  const growthLabels: string[] = [];
  let growthMult = 1;
  let critCapBase = 40;
  let critCapAdd = 0;
  const critCapLabels: string[] = [];
  let hitsDown = 0;
  let hitsHalf = false;
  let hitsBaseMult = 1;
  let grapplePct = 0;
  let grappleMult = 1;
  const grappleLabels: string[] = [];
  let additionalBase = 0;
  let additionalSkillMult = 1;
  const additionalLabels: string[] = [];
  let shiftChange = false;
  let trapZero = false;
  let grantedGekitou = false;

  const pushUniqueNote = (note: string) => {
    if (!unappliedStatNotes.includes(note)) unappliedStatNotes.push(note);
  };
  const addEquipMult = (target: string, factor: number, label: string) => {
    const cur = equipMultByTarget.get(target) ?? { factor: 1, labels: [] };
    cur.factor *= factor;
    cur.labels.push(label);
    equipMultByTarget.set(target, cur);
  };

  // 1. 重複除外後の有効スキルからステータス補正を解釈する
  for (const s of activeSkills) {
    const label = s.label.trim();

    const growthMatch = label.match(/^\[成長(\d+(?:\.\d+)?)倍\]/);
    if (growthMatch) {
      const value = Number(growthMatch[1]);
      if (Number.isFinite(value) && value > 0) {
        growthMult *= value;
        growthLabels.push(label);
      }
      continue;
    }

    const grapplePctMatch = label.match(/^\[\+(\d+(?:\.\d+)?)%\]格闘/);
    if (grapplePctMatch) {
      grapplePct += Number(grapplePctMatch[1]);
      grappleLabels.push(label);
      continue;
    }
    const grappleMultMatch = label.match(/^\[(\d+(?:\.\d+)?)倍\]格闘/);
    if (grappleMultMatch) {
      grappleMult *= Number(grappleMultMatch[1]);
      grappleLabels.push(label);
      continue;
    }
    const additionalBaseMatch = label.match(/^\[\+(\d+(?:\.\d+)?)\]追加ダメージ$/);
    if (additionalBaseMatch) {
      additionalBase += Number(additionalBaseMatch[1]);
      additionalLabels.push(label);
      continue;
    }
    const additionalMultMatch = label.match(/^\[(\d+(?:\.\d+)?)倍\]追加ダメージの威力$/);
    if (additionalMultMatch) {
      additionalSkillMult *= Number(additionalMultMatch[1]);
      additionalLabels.push(label);
      continue;
    }
    if (label === '[戦術]シフトチェンジ') {
      shiftChange = true;
      additionalLabels.push(label);
      continue;
    }

    const eqMultMatch = label.match(/^\[(\d+(?:\.\d+)?)倍\](.+)装備$/);
    if (eqMultMatch) {
      const mult = Number(eqMultMatch[1]);
      const targetName = eqMultMatch[2] ?? '';
      if (targetName in EQUIP_MULT_TARGETS && Number.isFinite(mult)) {
        addEquipMult(targetName, mult, label);
      }
      continue;
    }

    const lvEqMultMatch = label.match(/^\[Lv倍\](.+)装備$/);
    if (lvEqMultMatch) {
      // [Lv倍]◯◯装備 = (1 + Lv×0.01)倍（Wiki「ステータス関連スキル」）
      const targetName = lvEqMultMatch[1] ?? '';
      if (targetName in EQUIP_MULT_TARGETS) {
        addEquipMult(targetName, 1 + char.level * 0.01, `${label}（×${(1 + char.level * 0.01).toFixed(2)}）`);
      }
      continue;
    }

    const itemHalfMatch = label.match(/^\[1\/2\]アイテム(.+)$/);
    if (itemHalfMatch) {
      const statKey = SKILL_STAT_NAME_MAP[(itemHalfMatch[1] ?? '').trim()];
      if (statKey) {
        const cur = itemStatMult[statKey] ?? { factor: 1, labels: [] };
        cur.factor *= 0.5;
        cur.labels.push(label);
        itemStatMult[statKey] = cur;
      }
      continue;
    }

    if (label === '[皆無]罠解除能力') {
      trapZero = true;
      continue;
    }

    const itemMultMatch = label.match(/^\[(\d+(?:\.\d+)?)倍\]アイテム(.+)$/);
    if (itemMultMatch) {
      const mult = Number(itemMultMatch[1]);
      const statKey = SKILL_STAT_NAME_MAP[(itemMultMatch[2] ?? '').trim()];
      if (statKey && Number.isFinite(mult)) {
        const cur = itemStatMult[statKey] ?? { factor: 1, labels: [] };
        cur.factor *= mult;
        cur.labels.push(label);
        itemStatMult[statKey] = cur;
      }
      continue;
    }

    const flatMatch = label.match(/^\[\+(\d+(?:\.\d+)?)\](.+)アップ$/);
    if (flatMatch) {
      const amount = Number(flatMatch[1]);
      const statKey = SKILL_STAT_NAME_MAP[flatMatch[2] ?? ''];
      if (statKey && Number.isFinite(amount)) {
        flatSkillBonus[statKey] += amount;
        modifiersByStat[statKey].push({ kind: 'flatSkill', label, amount });
      }
      continue;
    }

    const hitsDownMatch = label.match(/^\[-(\d+(?:\.\d+)?)\]攻撃回数ダウン$/);
    if (hitsDownMatch) {
      const amount = Number(hitsDownMatch[1]);
      if (Number.isFinite(amount)) {
        hitsDown += amount;
        modifiersByStat.hits.push({ kind: 'flatSkill', label, amount: -amount });
      }
      continue;
    }

    const hpPctMatch = label.match(/^\[\+(\d+(?:\.\d+)?)%\]最大HP上昇(?:\(%\))?$/);
    if (hpPctMatch) {
      const pct = Number(hpPctMatch[1]);
      if (Number.isFinite(pct)) {
        pctSkillAdd.hp += pct;
        modifiersByStat.hp.push({ kind: 'pctSkill', label, amount: pct });
      }
      continue;
    }

    const talentMatch = label.match(/^\[才能\](.+)$/);
    if (talentMatch) {
      const statKey = SKILL_STAT_NAME_MAP[talentMatch[1] ?? ''];
      if (statKey) hasTalent[statKey] = true;
      continue;
    }

    const incompetentMatch = label.match(/^\[無能\](.+)$/);
    if (incompetentMatch) {
      const statKey = SKILL_STAT_NAME_MAP[incompetentMatch[1] ?? ''];
      if (statKey) hasIncompetent[statKey] = true;
      continue;
    }

    const halfMatch = label.match(/^\[半減\](.+)$/);
    if (halfMatch) {
      const statKey = SKILL_STAT_NAME_MAP[halfMatch[1] ?? ''];
      if (statKey) {
        hasHalf[statKey] = true;
        if (statKey === 'hits') hitsHalf = true;
        else totalMult[statKey] *= 0.5;
        modifiersByStat[statKey].push({ kind: 'half', label, amount: 0.5 });
      }
      continue;
    }

    const critCapMatch = label.match(/^\[最大(\d+(?:\.\d+)?)\]必殺率最大値$/);
    if (critCapMatch) {
      const cap = Number(critCapMatch[1]);
      if (Number.isFinite(cap)) {
        critCapBase = Math.max(critCapBase, cap);
        critCapLabels.push(label);
      }
      continue;
    }
    const critCapAddMatch = label.match(/^\[最大\+(\d+(?:\.\d+)?)\]必殺率最大値上昇$/);
    if (critCapAddMatch) {
      const add = Number(critCapAddMatch[1]);
      if (Number.isFinite(add)) {
        critCapAdd += add;
        critCapLabels.push(label);
      }
      continue;
    }
    const critCapDownMatch = label.match(/^\[最大-(\d+(?:\.\d+)?)\]必殺率最大値減少$/);
    if (critCapDownMatch) {
      const down = Number(critCapDownMatch[1]);
      if (Number.isFinite(down)) {
        critCapAdd -= down;
        critCapLabels.push(label);
      }
      continue;
    }
    // 旧データの超レア「選ばれし」は [70%]必殺率 と略記されていたが、
    // 実効果は [最大70]必殺率最大値。カスタム装備の旧表記も同じ上限として読む。
    const critCapAliasMatch = label.match(/^\[(\d+(?:\.\d+)?)%\]必殺率$/);
    if (critCapAliasMatch) {
      const cap = Number(critCapAliasMatch[1]);
      if (Number.isFinite(cap)) {
        critCapBase = Math.max(critCapBase, cap);
        critCapLabels.push(label);
      }
      continue;
    }

    // [X%]攻防戦術: 防御力のX%を攻撃力と命中精度へ加算する。
    // 異なる%同士は合算する（実機照合2026-12-25: ロードレオン固有30% +
    // 超レア「先を行く」20% = 防御力16,828の50% = 8,414が両方へ加算）。
    const tacticsMatch = label.match(/^\[(\d+(?:\.\d+)?)%\]攻防戦術$/);
    if (tacticsMatch) {
      const pct = Number(tacticsMatch[1]);
      if (Number.isFinite(pct) && pct > 0) {
        conversions.push({ src: 'def', target: 'atk', factor: pct / 100, label, srcTrunc: true });
        conversions.push({ src: 'def', target: 'hitPct', factor: pct / 100, label, srcTrunc: true });
      }
      continue;
    }

    // 固有装備・通常装備から付与される[剣士Lv70]激闘（伝説のエクスカリバー等）。
    // 鎧×1.3の適用は職業スキルとの重ね掛け判定のため後段で行う。
    if (label === '[剣士Lv70]激闘') {
      grantedGekitou = true;
      continue;
    }

    // [王道Lv200]騎士王（ロードレオン固有）: PT全体の最大HP1.2倍。
    // 本人分は個人ステータスへ反映する（他メンバーへの波及は
    // 人徳・栄華など既存のPT全体効果と同じく未反映）。
    if (label === '[王道Lv200]騎士王') {
      if (char.level >= 200) {
        totalMult.hp *= 1.2;
        modifiersByStat.hp.push({
          kind: 'totalMult',
          label: '[王道Lv200]騎士王（最大HP×1.2）',
          amount: 1.2,
        });
      }
      continue;
    }

    const pctConvMatch = label.match(/^\[(\d+(?:\.\d+)?)%\]([^→]+)→(.+)$/);
    if (pctConvMatch) {
      const pct = Number(pctConvMatch[1]);
      const src = SKILL_STAT_NAME_MAP[(pctConvMatch[2] ?? '').trim()];
      const target = SKILL_STAT_NAME_MAP[(pctConvMatch[3] ?? '').trim()];
      if (src && target && Number.isFinite(pct)) {
        conversions.push({ src, target, factor: pct / 100, label });
      }
      continue;
    }

    const hitsConvMatch = label.match(/^\[x(\d+(?:\.\d+)?)(%?)\]攻撃回数→(.+)$/);
    if (hitsConvMatch) {
      const factor = Number(hitsConvMatch[1]);
      const target = SKILL_STAT_NAME_MAP[(hitsConvMatch[3] ?? '').trim()];
      if (target && Number.isFinite(factor)) {
        conversions.push({ src: 'hits', target, factor, label });
        // [xN]攻撃回数→○○ は [半減]攻撃回数 と同じ効果も持つ（重複しても半減は1回）。
        hitsHalf = true;
        hasHalf.hits = true;
        modifiersByStat.hits.push({ kind: 'half', label: `${label}（攻撃回数半減）`, amount: 0.5 });
      }
      continue;
    }

    // [N/M]能力値（全体倍率。例: オメガ [2/3]最大HP）。「◯に強い」等の耐性は対象外
    const fractionMultMatch = label.match(/^\[(\d+)\/(\d+)\](.+)$/);
    if (fractionMultMatch) {
      const statKey = SKILL_STAT_NAME_MAP[(fractionMultMatch[3] ?? '').trim()];
      const factor = Number(fractionMultMatch[1]) / Number(fractionMultMatch[2]);
      if (statKey && Number.isFinite(factor) && factor > 0) {
        if (statKey === 'hits') hitsBaseMult *= factor;
        else totalMult[statKey] *= factor;
        modifiersByStat[statKey].push({ kind: 'totalMult', label, amount: factor });
        continue;
      }
    }

    // [X倍]能力値（全体倍率）。威力系（魔法威力・必殺威力等）は対象外
    const totalMultMatch = label.match(/^\[(\d+(?:\.\d+)?)倍\](.+)$/);
    if (totalMultMatch) {
      const statKey = SKILL_STAT_NAME_MAP[(totalMultMatch[2] ?? '').trim()];
      const mult = Number(totalMultMatch[1]);
      if (statKey && Number.isFinite(mult)) {
        // [2.0倍]攻撃回数は素の攻撃回数だけにかかり、装備・固定加算にはかからない。
        if (statKey === 'hits') hitsBaseMult *= mult;
        else totalMult[statKey] *= mult;
        modifiersByStat[statKey].push({ kind: 'totalMult', label, amount: mult });
      }
      continue;
    }

  }

  // 2. 職業スキル（現職・Lv到達分）
  const jobEffects = collectJobSkillEffects(char.mainCls, char.level);
  for (const em of jobEffects.equipMults) addEquipMult(em.target, em.factor, em.label);
  // 装備から付与された激闘は鎧の戦闘能力値×1.3（形見の鎧の[1.3倍]鎧装備へ
  // 重ね掛けする。実機照合2026-12-25で防御力・回避・魔攻・回復・魔防・罠が一致）。
  // 現職が剣士で職業スキルとして発動している場合は同じスキルのため重ねない。
  const jobGekitouActive = char.mainCls?.lineId === 'swordsman' && char.level >= 70;
  if (grantedGekitou && char.level >= 70 && !jobGekitouActive) {
    addEquipMult('鎧', 1.3, '[剣士Lv70]激闘（鎧×1.3）');
    pushUniqueNote('激闘の攻撃ごとのダメージ増大（+5%）は戦闘中補正のため未反映');
  }
  conversions.push(...jobEffects.conversions);
  for (const tm of jobEffects.totalMults) {
    totalMult[tm.key] *= tm.factor;
    modifiersByStat[tm.key].push({ kind: 'totalMult', label: tm.label, amount: tm.factor });
  }

  // 3. 装備合計。アイテム能力値の式は装備品ごとに適用する:
  //    (本体+宝石改造) × 通常称号 × 超レア2倍 × パンドラ1.5倍 × 装備区分倍率 × アイテム能力値倍率 × 同一アイテム多数装備ペナルティ
  //    基本能力値はどの倍率も受けない。必殺率は装備区分倍率とペナルティを受けず、
  //    アイテム必殺率倍率はプラスなら×X・マイナスなら÷X（装備品ごとに判定）。
  //    攻撃回数は全倍率適用後に装備品ごとに整数化する。
  //    固有NPCの固定装備はパンドラ対象外（登録できる根拠が無いため）。
  const equipTotal = makeEmptyStats();
  const equipMultUsedLabels = new Map<keyof VerifiedStats, Set<string>>();
  const itemMultUsedLabels = new Map<keyof VerifiedStats, Set<string>>();
  const penaltyUsedLabels = new Map<keyof VerifiedStats, Set<string>>();
  const pandoraUsedLabels = new Map<keyof VerifiedStats, Set<string>>();
  for (const k of STAT_KEYS) {
    equipMultUsedLabels.set(k, new Set<string>());
    itemMultUsedLabels.set(k, new Set<string>());
    penaltyUsedLabels.set(k, new Set<string>());
    pandoraUsedLabels.set(k, new Set<string>());
  }
  const itemCounts = new Map<string, number>();
  for (const entry of equipped) {
    itemCounts.set(entry.itemId, (itemCounts.get(entry.itemId) ?? 0) + 1);
  }
  const sameItemPenalty = (count: number): number => {
    if (count < 3) return 1;
    if (count >= 12) return 0.01;
    return (12 - count) / 10;
  };
  let hasAtkVaryingItem = false;
  let itemAtkNet = 0;

  for (const entry of equipped) {
    const item = itemMap[entry.itemId];
    if (!item) continue;
    const isPandora = pandoraSignatures.has(getEquipmentSignature(entry));
    const entryStats = computeEntryStats(entry, itemMap, { pandora: isPandora });
    const gem = entry.gemModId && !item.isGem ? itemMap[entry.gemModId] : null;
    const combinedAtk = (item.stats.atk ?? 0) + (computeGemModContribution(gem).atk ?? 0);
    if (combinedAtk !== 0) hasAtkVaryingItem = true;
    itemAtkNet += combinedAtk;

    let itemCatMult = 1;
    const appliedLabels: string[] = [];
    for (const [targetName, rule] of Object.entries(EQUIP_MULT_TARGETS)) {
      if (item.category !== rule.category) continue;
      if (rule.subPrefix && !item.subcategory?.startsWith(rule.subPrefix)) continue;
      const multInfo = equipMultByTarget.get(targetName);
      if (multInfo && multInfo.factor !== 1) {
        itemCatMult *= multInfo.factor;
        appliedLabels.push(...multInfo.labels);
      }
    }
    const count = itemCounts.get(entry.itemId) ?? 1;
    const penalty = sameItemPenalty(count);

    for (const k of STAT_KEYS) {
      const val = entryStats[k];
      if (val === undefined) continue;
      rawEquipStats[k] += val;
      if (BASE_STAT_KEYS.includes(k)) {
        equipTotal[k] += val;
        continue;
      }
      let scaled = val;
      if (k !== 'critPct') scaled *= itemCatMult * penalty;
      const multInfo = itemStatMult[k as CombatStatKey];
      if (multInfo) {
        scaled = k === 'critPct' && scaled < 0 ? scaled / multInfo.factor : scaled * multInfo.factor;
      }
      if (k === 'hits') scaled = roundItemHits(scaled);
      equipTotal[k] += scaled;
      if (val !== 0) {
        if (k !== 'critPct' && appliedLabels.length > 0) {
          appliedLabels.forEach((lbl) => equipMultUsedLabels.get(k)?.add(lbl));
        }
        if (multInfo) multInfo.labels.forEach((lbl) => itemMultUsedLabels.get(k)?.add(lbl));
        if (k !== 'critPct' && penalty < 1) {
          penaltyUsedLabels
            .get(k)
            ?.add(`同一アイテム${count}個装備ペナルティ×${penalty}`);
        }
        if (
          isPandora &&
          !BASE_STAT_KEYS.includes(k) &&
          (k !== 'hits' || item.category === '小手')
        ) {
          pandoraUsedLabels
            .get(k)
            ?.add(`†パンドラボックス×1.5（${getEntryDisplayName(entry, itemMap)}）`);
        }
      }
    }
  }
  // 固有NPCの固定装備: 装備枠は消費せず、称号・同一アイテムペナルティも受けない。
  // category があるものだけ装備区分倍率を受け、アイテム能力値倍率は通常装備と同じ。
  for (const fixed of fixedItems) {
    if ((fixed.stats.atk ?? 0) !== 0) hasAtkVaryingItem = true;
    itemAtkNet += fixed.stats.atk ?? 0;
    let itemCatMult = 1;
    const appliedLabels: string[] = [];
    if (fixed.category) {
      for (const [targetName, rule] of Object.entries(EQUIP_MULT_TARGETS)) {
        if (fixed.category !== rule.category) continue;
        if (rule.subPrefix && !fixed.subcategory?.startsWith(rule.subPrefix)) continue;
        const multInfo = equipMultByTarget.get(targetName);
        if (multInfo && multInfo.factor !== 1) {
          itemCatMult *= multInfo.factor;
          appliedLabels.push(...multInfo.labels);
        }
      }
    }
    for (const k of STAT_KEYS) {
      const val = fixed.stats[k];
      if (val === undefined) continue;
      rawEquipStats[k] += val;
      if (BASE_STAT_KEYS.includes(k)) {
        equipTotal[k] += val;
        continue;
      }
      let scaled = val;
      if (k !== 'critPct') scaled *= itemCatMult;
      const multInfo = itemStatMult[k as CombatStatKey];
      if (multInfo) {
        scaled = k === 'critPct' && scaled < 0 ? scaled / multInfo.factor : scaled * multInfo.factor;
      }
      if (k === 'hits') scaled = roundItemHits(scaled);
      equipTotal[k] += scaled;
      if (val !== 0) {
        if (k !== 'critPct' && appliedLabels.length > 0) {
          appliedLabels.forEach((lbl) => equipMultUsedLabels.get(k)?.add(lbl));
        }
        if (multInfo) multInfo.labels.forEach((lbl) => itemMultUsedLabels.get(k)?.add(lbl));
      }
    }
  }

  // 核への宝石改造: 装備枠を消費せず、装備区分倍率・アイテム能力値倍率・
  // 同一アイテムペナルティを受けない（Wiki「魔造生物データ」: 装備倍率の影響なし）。
  // 基本能力値は補正枠（±10）へ、戦闘能力値は装備分へそのまま加算する。
  if (char.coreGemStats) {
    for (const k of STAT_KEYS) {
      const val = char.coreGemStats[k];
      if (val === undefined || val === 0) continue;
      rawEquipStats[k] += val;
      equipTotal[k] += k === 'hits' ? roundItemHits(val) : val;
    }
  }

  for (const k of COMBAT_STAT_KEYS) {
    for (const lbl of equipMultUsedLabels.get(k) ?? []) {
      modifiersByStat[k].push({ kind: 'equipMult', label: lbl });
    }
    const multInfo = itemStatMult[k];
    for (const lbl of itemMultUsedLabels.get(k) ?? []) {
      modifiersByStat[k].push({ kind: 'itemMult', label: lbl, amount: multInfo?.factor });
    }
    for (const lbl of penaltyUsedLabels.get(k) ?? []) {
      modifiersByStat[k].push({ kind: 'info', label: lbl });
    }
    for (const lbl of pandoraUsedLabels.get(k) ?? []) {
      modifiersByStat[k].push({ kind: 'pandora', label: lbl, amount: 1.5 });
    }
  }

  // 格闘: 攻撃力が変動する装備が無ければ格闘スキルが発動し、
  // 命中精度は合計×1.6。攻撃力変動装備同士で相殺して合計0の場合も命中×1.6だけは付く。
  const grappleFactor = hasAtkVaryingItem ? 1 : (1 + grapplePct / 100) * grappleMult;
  if (!hasAtkVaryingItem) {
    for (const lbl of grappleLabels) {
      modifiersByStat.atk.push({ kind: 'totalMult', label: lbl });
    }
  } else if (grappleLabels.length > 0) {
    pushUniqueNote('格闘スキルは攻撃力が変動する装備があるため未発動');
  }
  if (itemAtkNet === 0) {
    totalMult.hitPct *= 1.6;
    modifiersByStat.hitPct.push({ kind: 'totalMult', label: '[格闘]命中精度×1.6', amount: 1.6 });
  }

  // 5. 基本能力値: 種族値 → Lv成長（種族値+10上限）→ 補正（個性その2・装備・宝石、±10上限）
  const raceBaseRecord =
    char.race.baseStats[char.sex] ??
    char.race.baseStats.male ??
    char.race.baseStats.female ??
    char.race.baseStats.unknown ??
    { str: 0, wis: 0, spr: 0, vit: 0, agi: 0, luk: 0 };
  const personality2 = PERSONALITY2_MAP[char.personality2Id];
  const raceBase = { ...raceBaseRecord };
  const grownBase = {} as Record<BasicStatKey, number>;
  const correctionRaw = {} as Record<BasicStatKey, number>;
  const correction = {} as Record<BasicStatKey, number>;
  const effectiveBase = {} as Record<BasicStatKey, number>;
  const basicManual: Partial<Record<BasicStatKey, number>> = {};
  for (const k of BASIC_KEYS) {
    grownBase[k] = raceBase[k] + 10;
    correctionRaw[k] =
      (personality2?.bonus[k] ?? 0) + (char.coreCorrection?.[k] ?? 0) + equipTotal[k];
    correction[k] = Math.max(-10, Math.min(10, correctionRaw[k]));
    const manual = baseStats?.[k];
    if (typeof manual === 'number' && Number.isFinite(manual) && manual > 0) {
      basicManual[k] = manual;
      effectiveBase[k] = manual;
    } else {
      effectiveBase[k] = grownBase[k] + correction[k];
    }
  }

  // 6. 素の戦闘能力値の自動算出
  const lvFactor = lvDependencyFactor(char.race.id, char.level);
  const hitsLvFactor = hitsLvDependencyFactor(char.level);
  const classCoefficients = char.mainCls?.coefficients ?? {};
  const talentMultOf = (k: CombatStatKey): number => {
    const t = Boolean(hasTalent[k]);
    const i = Boolean(hasIncompetent[k]);
    if (k === 'hits') {
      if (t && i) return 5 / 6;
      if (t) return 5 / 4;
      if (i) return 2 / 3;
      return 1;
    }
    if (t && i) return 1;
    if (t) return 1.5;
    if (i) return 0.5;
    return 1;
  };

  const basicFormulaValue = (k: CombatStatKey): number => {
    const b = effectiveBase;
    switch (k) {
      case 'hp':
      case 'def':
        return b.vit;
      case 'atk':
        return b.str;
      case 'hitPct':
        return (b.str + b.agi) / 2;
      case 'hits':
        return agilityDependency(b.agi);
      case 'critPct':
        return Math.max(0, b.agi + b.luk * 2 - 45);
      case 'eva':
      case 'trap':
        return (b.agi + b.luk) / 2;
      case 'mag':
        return b.wis;
      case 'heal':
      case 'mdef':
        return b.spr;
    }
  };

  const autoBase = makeEmptyStats();
  const baseMultRecord = makeEmptyStats();
  for (const k of COMBAT_STAT_KEYS) {
    const cc = classCoefficients[k] ?? 1;
    const talent = talentMultOf(k);
    baseMultRecord[k] = talent;
    const formula = basicFormulaValue(k);
    let value: number;
    if (k === 'hits') {
      // Wiki実例（盗賊・敏捷20・Lv171=15回→Lv172=14回）に合わせ、
      // 基本値 = 敏捷依存式 × Lv依存式 × 0.025 × 職業係数 × 才能/無能 × 0.5 とし、
      // {基本値+0.1} + {基本値-0.3}（0.5切り捨て四捨五入・最低1）を素の値とする。
      // [成長◯倍]は攻撃回数を増やさないため含めない。
      const x = formula * hitsLvFactor * STAT_COEFFICIENTS.hits * cc * talent * 0.5;
      value = Math.max(1, roundHalfDown(x + 0.1) + roundHalfDown(x - 0.3));
    } else {
      const grown = formula * (1 + lvFactor * STAT_COEFFICIENTS[k] * cc * growthMult);
      // 最大HPの定数項はWiki式の+1では実機値より低くなる。実機2件
      // （ピグミーチャムLv135・才能なし・成長なし=23623 /
      //  アンデッドマンLv140・[才能]最大HP・成長合成1.716・[半減]最大HP=17070）
      // の両方に一致する推定として、定数項を 5×成長合成×才能倍率 とする
      // （才能/無能の外側でもう一度才能倍率がかかる形。Wiki本文では未確認）。
      if (k === 'hp') value = (grown + 5 * growthMult * talent) * talent;
      else if (k === 'hitPct') value = (grown + 50) * talent;
      // 実機値との照合（2026-12-25）ではWiki式の結果に+50した値と一致したため、
      // 才能/無能適用後の定数+50として扱う（Wiki本文では未確認）。
      else if (k === 'trap') value = (grown + formula + cc * 50) * talent + 50;
      else value = grown * talent;
    }
    autoBase[k] = value;
    if (hasTalent[k] && hasIncompetent[k]) {
      modifiersByStat[k].push({
        kind: 'info',
        label: k === 'hits' ? '[才能][無能]素の値×5/6' : '[才能][無能]素の値相殺',
      });
    } else if (hasTalent[k]) {
      modifiersByStat[k].push({ kind: 'talent', label: `[才能]素の値×${k === 'hits' ? '5/4' : '1.5'}` });
    } else if (hasIncompetent[k]) {
      modifiersByStat[k].push({ kind: 'half', label: `[無能]素の値×${k === 'hits' ? '2/3' : '0.5'}` });
    }
  }

  // 7. 手入力上書き（空欄・0は自動値を使う）
  const baseAdjusted = makeEmptyStats();
  const manualBase: Partial<Record<CombatStatKey, number>> = {};
  for (const k of COMBAT_STAT_KEYS) {
    const manual = baseStats?.[k];
    if (typeof manual === 'number' && Number.isFinite(manual) && manual > 0) {
      manualBase[k] = manual;
      baseAdjusted[k] = manual;
    } else {
      baseAdjusted[k] = autoBase[k];
    }
  }

  // 8. 変換スキル（依存順: 攻撃回数 → 回復 → 魔攻 → 戦闘系 → HP）
  const convertBonus = makeEmptyStats();
  const critCap = critCapBase + critCapAdd;
  const currentTotal = (k: CombatStatKey): number => {
    let total: number;
    if (k === 'hits') {
      // [2.0倍]攻撃回数は素の値だけ、[半減]/変換の副作用は固定加算まで含めて半減し、
      // [-X]攻撃回数ダウンは半減後に引く。
      const pre =
        baseAdjusted.hits * hitsBaseMult + equipTotal.hits + flatSkillBonus.hits + convertBonus.hits;
      total = Math.max(1, roundHalfDown((hitsHalf ? pre * 0.5 : pre) - hitsDown));
    } else if (k === 'atk') {
      // 格闘倍率は素の値・装備分・固定加算にかかり、変換由来の攻撃力にはかからない。
      const pre =
        (baseAdjusted.atk + equipTotal.atk + flatSkillBonus.atk) * grappleFactor + convertBonus.atk;
      total = pre * totalMult.atk * (1 + pctSkillAdd.atk / 100);
    } else {
      const pre = baseAdjusted[k] + equipTotal[k] + flatSkillBonus[k] + convertBonus[k];
      total = pre * totalMult[k] * (1 + pctSkillAdd[k] / 100);
    }
    // 必殺率上限は全体倍率・%上昇の適用後にかける（最終値が上限を超えない）。
    if (k === 'critPct') total = Math.min(total, critCap);
    return total;
  };

  conversions.sort(
    (a, b) => (CONVERSION_TARGET_ORDER[a.target] ?? 3) - (CONVERSION_TARGET_ORDER[b.target] ?? 3)
  );
  for (const conv of conversions) {
    const srcRaw = Math.max(0, currentTotal(conv.src));
    const srcVal =
      (conv.srcTrunc ? truncStatValue(srcRaw) : srcRaw) +
      (conv.src2 ? Math.max(0, currentTotal(conv.src2)) : 0);
    const added = srcVal * conv.factor;
    convertBonus[conv.target] += added;
    modifiersByStat[conv.target].push({
      kind: 'convert',
      label: conv.label,
      amount: roundStatValue(conv.target, added),
    });
  }

  // 9. 最終値と条件付き職業スキル
  const finalValue = makeEmptyStats();
  for (const k of COMBAT_STAT_KEYS) finalValue[k] = currentTotal(k);

  const mainLine = char.mainCls?.lineId;
  const mainMaster = Boolean(char.mainCls?.isMaster);
  if (mainLine === 'monk' && char.level >= 15) {
    finalValue.atk = mainMaster ? 1 : finalValue.atk * 0.5;
    modifiersByStat.atk.push({
      kind: 'info',
      label: `[${char.mainCls?.name}Lv15]不殺（攻撃力${mainMaster ? '1固定' : '半分'}）`,
    });
  }
  if (mainLine === 'samurai' && char.level >= 15 && finalValue.hits <= 1) {
    const factor = mainMaster ? 2.4 : 2.0;
    finalValue.atk *= factor;
    modifiersByStat.atk.push({
      kind: 'totalMult',
      label: `[${char.mainCls?.name}Lv15]一撃必殺（攻撃力×${factor}）`,
      amount: factor,
    });
  }
  if (mainLine === 'kensei' && char.level >= 30 && finalValue.hitPct > finalValue.atk * 2) {
    const factor = mainMaster ? 2.4 : 2.0;
    finalValue.hitPct *= factor;
    modifiersByStat.hitPct.push({
      kind: 'totalMult',
      label: `[${char.mainCls?.name}Lv30]心眼（命中精度×${factor}）`,
      amount: factor,
    });
  }

  if (trapZero) {
    // [皆無]罠解除能力（ファウスト固有）: 罠解除能力は1に固定される
    finalValue.trap = 1;
    modifiersByStat.trap.push({ kind: 'info', label: '[皆無]罠解除能力（1固定）' });
  }

  const additionalSourceStat = shiftChange ? 'agi' : 'str';
  const additionalSourceValue = effectiveBase[additionalSourceStat];
  const additionalFactor =
    additionalSourceStat === 'agi'
      ? additionalAgilityFactor(additionalSourceValue)
      : additionalStrengthFactor(additionalSourceValue);
  const homunculusAdditionalMult =
    char.race.id === 'homunculus' && char.level >= 99 ? 1.3 : 1;
  const additionalMultiplier =
    (char.level + 40) *
    additionalFactor *
    additionalSkillMult *
    jobEffects.additionalDamageMult *
    homunculusAdditionalMult;
  const additionalDamage: AdditionalDamageInfo = {
    base: additionalBase,
    multiplier: additionalMultiplier,
    // 追加ダメージの最終値は切り捨てではなく四捨五入
    // （実機照合: 51×12.96=660.96→661、33×29.4=970.2→970）。
    final: Math.round(additionalBase * additionalMultiplier),
    sourceStat: additionalSourceStat,
    sourceValue: additionalSourceValue,
    labels: [
      ...additionalLabels,
      ...(jobEffects.additionalDamageMult !== 1
        ? [`[${char.mainCls?.name}Lv70]貫通（追加ダメージ×${jobEffects.additionalDamageMult}）`]
        : []),
      ...(homunculusAdditionalMult !== 1 ? ['[魔造Lv99]追加ダメージ×1.3'] : []),
    ],
  };

  // 10. 内訳エントリ
  const computedStats = {} as Record<keyof VerifiedStats, StatBreakdownEntry>;
  for (const k of COMBAT_STAT_KEYS) {
    computedStats[k] = {
      key: k,
      autoBase: autoBase[k],
      manualBase: manualBase[k],
      baseInput: baseAdjusted[k],
      baseSource: manualBase[k] !== undefined ? 'manual' : 'auto',
      baseMult: Number(baseMultRecord[k].toFixed(3)),
      baseAdjusted: baseAdjusted[k],
      basicFormulaValue: Number(basicFormulaValue(k).toFixed(1)),
      statCoefficient: STAT_COEFFICIENTS[k],
      classCoefficient: classCoefficients[k] ?? 1,
      equipRaw: rawEquipStats[k],
      equipTotal: equipTotal[k],
      equipMultBonus: equipTotal[k] - rawEquipStats[k],
      flatSkillBonus: flatSkillBonus[k],
      convertBonus: convertBonus[k],
      pctSkillAdd: Number(pctSkillAdd[k].toFixed(1)),
      totalMult: Number(
        (k === 'atk'
          ? totalMult[k] * grappleFactor
          : k === 'hits'
            ? hitsBaseMult * (hitsHalf ? 0.5 : 1)
            : totalMult[k]
        ).toFixed(4)
      ),
      final: k === 'hits' ? finalValue[k] : truncStatValue(finalValue[k]),
      modifiers: modifiersByStat[k],
      hasTalent: Boolean(hasTalent[k]),
      hasHalf: Boolean(hasHalf[k] || hasIncompetent[k] || (k === 'hits' && hitsHalf)),
      capNote:
        k === 'critPct'
          ? `必殺率上限${critCap}%${critCapLabels.length > 0 ? `（${critCapLabels.join(' / ')}）` : '（標準）'}`
          : undefined,
    };
  }
  for (const k of BASIC_KEYS) {
    const auto = grownBase[k] + correction[k];
    computedStats[k] = {
      key: k,
      autoBase: auto,
      manualBase: basicManual[k],
      baseInput: effectiveBase[k],
      baseSource: basicManual[k] !== undefined ? 'manual' : 'auto',
      baseMult: 1,
      baseAdjusted: effectiveBase[k],
      equipRaw: rawEquipStats[k],
      equipTotal: correction[k],
      equipMultBonus: 0,
      flatSkillBonus: 0,
      convertBonus: 0,
      pctSkillAdd: 0,
      totalMult: 1,
      final: effectiveBase[k],
      modifiers: modifiersByStat[k],
      hasTalent: false,
      hasHalf: false,
    };
  }

  const characterNotes: string[] = [
    '基本能力値のLv成長は種族値+10の上限到達前提です。育成途中の実値と違う場合は「素の値」上書きで合わせてください。',
  ];
  if (char.race.id === 'homunculus') {
    characterNotes.push(
      char.coreName
        ? `魔造生物「${char.coreName}」の核補正・固定個性・スキルを反映しています（対応核: ハッピーラビット／オメガ。他の核は未対応）。個性その1は付けられないため無効です。`
        : '魔造生物は共通スキル・基本能力値ALL5・成長1.4倍で計算しています。核未選択のため核ごとの個別補正・スキルは未反映です（対応核: ハッピーラビット／オメガ）。'
    );
    if (char.level >= 99) {
      characterNotes.push('[魔造Lv99]完成体によりLv依存式1.2倍・装備枠はLv120相当で計算しています。');
    }
  }
  if (char.race.id === 'humanoid') {
    characterNotes.push('ヒューマノイドのLv上限はWiki未掲載のため99として扱っています。');
  }

  const character: CharacterBaseInfo = {
    raceName: char.race.name,
    sex: char.sex,
    mainClassName: char.mainCls?.name ?? 'なし',
    subClassName: char.subCls?.name ?? 'なし（未設定）',
    level: char.level,
    raceBase,
    grownBase,
    correction,
    correctionRaw,
    effectiveBase,
    lvFactor: Number(lvFactor.toFixed(3)),
    hitsLvFactor: Number(hitsLvFactor.toFixed(3)),
    growthMult: Number(growthMult.toFixed(3)),
    growthLabels,
    classCoefficients,
    jobSkillNotes: jobEffects.notes,
    notes: characterNotes,
  };

  return {
    rawEquipStats,
    computedStats,
    character,
    additionalDamage,
    unappliedStatNotes,
    growthMult,
    growthLabels,
    jobCritAmpPct: jobEffects.critAmpPct,
    jobExpPartyMult: jobEffects.expPartyMult,
    jobGpPartyMult: jobEffects.gpPartyMult,
  };
}

export interface AnalyzeOptions {
  sex?: CharacterSex;
  personality2Id?: string;
  /** 固有NPC ID（指定時は種族・性別・上限Lv・固有装備をNPC定義から解決する） */
  npcId?: string | null;
  npcFormId?: string | null;
  /**
   * パンドラボックス登録済み装備のシグネチャ集合（getEquipmentSignature）。
   * 完全一致した通常装備の戦闘能力値が1.5倍になる。未指定・空なら従来計算と同一。
   * 固有NPCの固定装備は対象外。
   */
  pandoraSignatures?: ReadonlySet<string>;
  /** 魔造生物の核ID（種族が魔造生物の時のみ有効。対応: ハッピーラビット／オメガ） */
  coreId?: string | null;
  /** 核アイテムの通常称号ID（宝石改造の効果にのみ影響） */
  coreNormalTitleId?: string;
  /** 核アイテムの超レア称号ID（スキル追加＋宝石改造2倍） */
  coreSuperRareId?: string | null;
  /** 核への宝石改造ID（装備枠を消費しない+1枠） */
  coreGemModId?: string | null;
}

/** スキル値の取得（value未設定時はラベルの先頭数値から読む） */
function skillNumericValue(occ: SkillOccurrence): number | undefined {
  if (typeof occ.value === 'number' && Number.isFinite(occ.value)) return occ.value;
  const m = occ.label.match(/^\[([+-]?\d+(?:\.\d+)?)/);
  if (!m) return undefined;
  const v = Number(m[1]);
  return Number.isFinite(v) ? v : undefined;
}

/** 威力・付与系の加算%（[±N%]は符号込みでN、[X倍]/[X]は(X-1)×100。例: [10.0]称号付与は+900%） */
function skillAmpPct(occ: SkillOccurrence): number {
  const v = skillNumericValue(occ);
  if (v === undefined) return 0;
  if (/^\[[+-]?\d+(?:\.\d+)?%\]/.test(occ.label)) return v;
  return Number(((v - 1) * 100).toFixed(1));
}

const SEX_LABELS: Record<CharacterSex, string> = {
  male: '男性',
  female: '女性',
  unknown: '性別不明',
};

/**
 * 装備メモの種族・性別専用制限に対する警告。
 * ヒューマノイドとアンデッドマンは他種族の専用装備も装備できるが、
 * 「アンデッドマン不可」の最強専用装備だけは装備できない。性別制限は例外なく受ける。
 */
export function getEquipmentRestrictionWarnings(
  item: EquipmentItem,
  race: RaceDef,
  sex: CharacterSex
): string[] {
  const tokens = (item.note ?? '')
    .split(/[※。]/)
    .map((t) => t.trim())
    .filter(Boolean);
  const exclusiveNames = tokens
    .filter((t) => t.endsWith('専用'))
    .map((t) => t.slice(0, -'専用'.length));
  const warnings: string[] = [];

  const requiredRace = Object.values(RACE_MAP).find((r) => exclusiveNames.includes(r.name));
  if (requiredRace && requiredRace.id !== race.id) {
    const canUseOtherRaceItem =
      (race.id === 'undeadman' || race.id === 'humanoid') &&
      !tokens.includes('アンデッドマン不可');
    if (!canUseOtherRaceItem) {
      warnings.push(
        `装備制限: 「${item.name}」は${requiredRace.name}専用です（現在: ${race.name}）。`
      );
    }
  }

  const requiredSex: CharacterSex | undefined = exclusiveNames.includes('男性')
    ? 'male'
    : exclusiveNames.includes('女性')
      ? 'female'
      : exclusiveNames.includes('性別不明')
        ? 'unknown'
        : undefined;
  if (requiredSex && requiredSex !== sex) {
    warnings.push(
      `装備制限: 「${item.name}」は${SEX_LABELS[requiredSex]}専用です（現在: ${SEX_LABELS[sex]}）。`
    );
  }

  return warnings;
}

export function analyzeLoadout(
  raceId: string,
  mainClassId: string,
  subClassId: string,
  personalityId: string,
  level: number,
  slotOffset: number,
  equipped: EquippedEntry[],
  itemMap: Record<string, EquipmentItem> = ITEM_MAP,
  baseStats?: VerifiedStats,
  options: AnalyzeOptions = {}
): PuzzleAnalysis {
  // 固有NPC: 種族・性別・上限LvはNPC定義を正とし、個性・個性その2は固定（無効）。
  // 現職・前職は転職後の編成を試せるよう引数をそのまま使う。
  const npcResolved = resolveNpc(options.npcId, options.npcFormId);
  const effectiveRaceId = npcResolved ? npcResolved.form.raceId : raceId;
  // 魔造生物の核（NPC編成時は対象外。ケルベロスはNPC扱いのまま）
  const core =
    !npcResolved && effectiveRaceId === 'homunculus'
      ? resolveCore(options.coreId)
      : undefined;
  const effectiveLevel = npcResolved
    ? Math.max(1, Math.min(level, npcResolved.form.maxLv))
    : effectiveRaceId === 'homunculus'
      ? Math.max(1, Math.min(level, 99))
      : level;
  const race = RACE_MAP[effectiveRaceId] ?? RACE_MAP['human'];
  // マスター職は現職と前職が同系統（同職転職）の時だけ成立する。
  // 旧データの `*_master` 単独指定は通常職として扱い、前職も通常職に正規化する。
  const mainCls = CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)];
  const subCls = CLASS_MAP[normalizeClassId(subClassId)];
  // 魔造生物は個性その1を付けられない（Wiki「魔造生物データ」。個性その2は可）
  const personality =
    npcResolved || effectiveRaceId === 'homunculus'
      ? undefined
      : PERSONALITY_MAP[personalityId];

  // 1. 種族・現職・前職・個性・装備（超レア称号含む）のスキルを収集。
  //    宝石改造のスキルは引き継がれないため対象外。
  //    前職が現職と同系統（マスター職）の場合はパッシブを二重登録しない。
  const characterSkillStatuses: PuzzleAnalysis['characterSkillStatuses'] = {
    race: [],
    mainClass: [],
    subClass: [],
    personality: [],
    npc: [],
    core: [],
  };
  const entrySkillStatuses: Record<string, SkillOccurrence[]> = {};
  const allOccurrences: SkillOccurrence[] = [];

  const register = (
    skills: SkillEntry[],
    sourceName: string,
    bucket: SkillOccurrence[]
  ) => {
    for (const s of skills) {
      const occ: SkillOccurrence = {
        label: s.label,
        group: s.group,
        value: s.value,
        sourceName,
        isDuplicate: false,
      };
      bucket.push(occ);
      allOccurrences.push(occ);
    }
  };

  if (race) register(race.skills, `種族「${race.name}」`, characterSkillStatuses.race);
  if (mainCls && mainCls.lineId !== 'none') {
    register(mainCls.skills, `現職「${mainCls.name}」`, characterSkillStatuses.mainClass);
  }
  const subIsDistinct =
    subCls &&
    subCls.lineId !== 'none' &&
    subCls.lineId !== mainCls?.lineId;
  if (subIsDistinct && subCls) {
    register(subCls.skills, `前職「${subCls.name}」`, characterSkillStatuses.subClass);
  }
  if (personality && personality.id !== 'none') {
    register(personality.skills, `個性「${personality.name}」`, characterSkillStatuses.personality);
  }
  // 固有NPCの固定装備スキル。Lv依存スキルは到達Lvでのみ有効化し、
  // 未到達分は locked として表示用に保持する（重複判定・集計には入れない）。
  if (npcResolved) {
    for (const fixed of npcResolved.form.fixedItems) {
      for (const skill of fixed.skills) {
        const requiredLv = skillRequiredLv(skill.label);
        const locked = requiredLv !== undefined && effectiveLevel < requiredLv;
        const occ: SkillOccurrence = {
          label: skill.label,
          group: skill.group,
          value: skill.value,
          sourceName: `固有装備「${fixed.name}」`,
          isDuplicate: false,
          locked,
          requiredLv,
        };
        characterSkillStatuses.npc.push(occ);
        if (!locked) allOccurrences.push(occ);
      }
    }
  }

  // 魔造生物の核スキル＋核の超レア称号スキル。Lv依存は到達Lvでのみ有効化。
  if (core) {
    const coreSkills: { skill: SkillEntry; source: string }[] = core.skills.map(
      (skill) => ({ skill, source: `核「${core.name}」` })
    );
    const coreSr = options.coreSuperRareId
      ? SUPER_RARE_MAP[options.coreSuperRareId]
      : undefined;
    if (coreSr) {
      for (const skill of coreSr.skills) {
        coreSkills.push({ skill, source: `核の超レア「${coreSr.name}」${core.name}` });
      }
    }
    for (const { skill, source } of coreSkills) {
      const requiredLv = skillRequiredLv(skill.label);
      const locked = requiredLv !== undefined && effectiveLevel < requiredLv;
      const occ: SkillOccurrence = {
        label: skill.label,
        group: skill.group,
        value: skill.value,
        sourceName: source,
        isDuplicate: false,
        locked,
        requiredLv,
      };
      characterSkillStatuses.core.push(occ);
      if (!locked) allOccurrences.push(occ);
    }
  }

  for (const entry of equipped) {
    const item = itemMap[entry.itemId];
    const bucket: SkillOccurrence[] = [];
    entrySkillStatuses[entry.instanceId] = bucket;
    if (!item) continue;
    const sr = entry.superRareId ? SUPER_RARE_MAP[entry.superRareId] : undefined;
    if (sr) register(sr.skills, `超レア「${sr.name}」${item.name}`, bucket);
    register(item.skills, item.name, bucket);
  }

  // 2. 重複無効化: 同名（正規化キー一致）スキルは先に登録された1件のみ有効
  const firstByKey = new Map<string, SkillOccurrence>();
  for (const occ of allOccurrences) {
    const key = getCanonicalSkillKey(occ.label);
    const first = firstByKey.get(key);
    if (first) {
      occ.isDuplicate = true;
      occ.firstSourceName = first.sourceName;
    } else {
      firstByKey.set(key, occ);
    }
  }
  const activeSkills = allOccurrences.filter((o) => !o.isDuplicate);
  const duplicateSkills = allOccurrences.filter((o) => o.isDuplicate);

  // 3. 有効スキルの集計
  let physCutPct = 0;
  let atkAmpPct = 0;
  let magAmpPct = 0;
  let critAmpPct = 0;
  let breathAmpPct = 0;
  let lootAddPct = 0;
  let lootMultFactor = 1;
  let titleAddPct = 0;
  let expAddPct = 0;
  let expMultFactor = 1;
  let gpAddPct = 0;
  let gpMultFactor = 1;
  const growthValues: number[] = [];

  for (const s of activeSkills) {
    const v = skillNumericValue(s);
    // 一部装備はラベルが正しくても group が 'other' のままのため、
    // 取得GP+とブレス強化はラベル自体を正として集計する（二重計上防止のため continue）。
    const gpAddMatch = s.label.match(/^\[\+(\d+(?:\.\d+)?)%\]取得GP\+$/);
    if (gpAddMatch) {
      gpAddPct += Number(gpAddMatch[1]);
      continue;
    }
    const breathAmpMatch = s.label.match(/^\[(\d+(?:\.\d+)?)倍\]ブレス強化$/);
    if (breathAmpMatch) {
      breathAmpPct += Number(((Number(breathAmpMatch[1]) - 1) * 100).toFixed(1));
      continue;
    }
    switch (s.group) {
      case 'physCut':
        // 装備データのvalueは負数（-3〜-13）、超レアは正数。軽減率として絶対値で集計
        if (v !== undefined) physCutPct += Math.abs(v);
        break;
      case 'atkAmp':
        atkAmpPct += skillAmpPct(s);
        break;
      case 'magAmp':
        magAmpPct += skillAmpPct(s);
        break;
      case 'critAmp':
        critAmpPct += skillAmpPct(s);
        break;
      case 'breathAmp':
        breathAmpPct += skillAmpPct(s);
        break;
      case 'lootAdd':
        if (v !== undefined) lootAddPct += v;
        break;
      case 'lootMult':
        if (v !== undefined && v > 0) lootMultFactor *= v;
        break;
      case 'titleAdd':
        titleAddPct += skillAmpPct(s);
        break;
      case 'expAdd':
        if (v !== undefined) expAddPct += v;
        break;
      case 'expMult':
        if (v !== undefined && v > 0) expMultFactor *= v;
        break;
      case 'gpAdd':
        if (v !== undefined) gpAddPct += v;
        break;
      case 'gpMult':
        if (v !== undefined && v > 0) gpMultFactor *= v;
        break;
      case 'growth': {
        const m = s.label.match(/^\[成長(\d+(?:\.\d+)?)倍\]/);
        const gv = m ? Number(m[1]) : v;
        if (gv !== undefined && Number.isFinite(gv) && gv > 0) growthValues.push(gv);
        break;
      }
      default:
        break;
    }
  }

  // 4. スロット枠とステータス計算
  const npcSlotSkills = npcResolved
    ? npcResolved.form.fixedItems.flatMap((fixed) => fixed.skills)
    : [];
  const slotBreakdown = computeSlotBreakdown(
    effectiveRaceId,
    mainClassId,
    subClassId,
    npcResolved || effectiveRaceId === 'homunculus' ? 'none' : personalityId,
    effectiveLevel,
    slotOffset,
    npcSlotSkills,
    core ? core.skills : []
  );
  // NPCの性別は種族の性別選択肢に無くても固定（例: 女性サイボーグのリリーナ、
  // 男性天狗のクラマ、性別不明のセッタ／ケルベロス）。装備制限もこの性別で判定する。
  const sex: CharacterSex = npcResolved
    ? npcResolved.form.sex
    : options.sex && race && race.sexes.includes(options.sex)
      ? options.sex
      : race?.sexes[0] ?? 'male';
  const fallbackRace: RaceDef = {
    id: 'human',
    name: '人間',
    maxLv: 200,
    slotBonus: 0,
    baseStats: { male: { str: 7, wis: 7, spr: 8, vit: 7, agi: 7, luk: 7 } },
    sexes: ['male', 'female'],
    skills: [],
    note: '',
  };
  // 核への宝石改造分: 本体性能は無く、宝石分へ通常称号（戦闘能力値のみ）と
  // 超レア2倍がかかる（Wiki: 通常称号は宝石改造にのみ影響、装備倍率は1.0固定）。
  const coreGemStats = core
    ? computeEntryStats(
        {
          instanceId: 'core',
          itemId: '__core__',
          normalTitleId: options.coreNormalTitleId ?? 'none',
          superRareId: options.coreSuperRareId ?? null,
          gemModId: options.coreGemModId ?? null,
        },
        {
          ...itemMap,
          __core__: {
            id: '__core__',
            name: core.name,
            category: 'その他',
            sourceNote: '魔造生物の核',
            stats: {},
            skills: [],
          },
        }
      )
    : undefined;
  const computed = computeAllStats(
    equipped,
    itemMap,
    activeSkills,
    baseStats,
    {
      race: race ?? fallbackRace,
      sex,
      mainCls,
      // 前職名の表示用に同系統（マスター職）でも渡す。パッシブ登録は上で除外済み。
      subCls: subCls && subCls.lineId !== 'none' ? subCls : undefined,
      level: effectiveLevel,
      personality2Id: npcResolved ? 'none' : options.personality2Id ?? 'none',
      coreCorrection: core?.baseCorrection,
      coreGemStats,
      coreName: core?.name,
    },
    npcResolved ? npcResolved.form.fixedItems : [],
    options.pandoraSignatures ?? new Set()
  );

  if (npcResolved) {
    computed.character.notes.push(
      `固有NPC「${npcResolved.npc.name}」（${npcResolved.form.label}・上限Lv${npcResolved.form.maxLv}）として計算しています。固有装備は固定枠で装備可能数を消費しません。${npcResolved.form.note}`
    );
  }

  // [暗黒卿Lv100]再び願う者（ファウスト固有）: 自身の獲得経験値3倍
  if (activeSkills.some((sk) => sk.label === '[暗黒卿Lv100]再び願う者')) {
    expMultFactor *= 3;
  }
  // [王道Lv100]先導者（ロードレオン固有）: PT全体の取得経験値1.2倍。
  // 本人分は経験値倍率へ反映する（他メンバーへの波及は既存のPT全体効果と同じく未反映）。
  if (activeSkills.some((sk) => sk.label === '[王道Lv100]先導者')) {
    expMultFactor *= 1.2;
  }
  // 核由来の[修道者Lv30]人徳（ハッピーラビット）: PT全体の経験値1.3倍。
  // 本人分へ反映する（他メンバーへの波及は既存のPT全体効果と同じく未反映）。
  // 現職修道者の人徳と重なる場合は高い方のみ（職業スキル側で合流済みのため二重にしない）。
  if (
    activeSkills.some((sk) => sk.label === '[修道者Lv30]人徳(経験1.3倍)') &&
    !(mainCls?.lineId === 'monk' && effectiveLevel >= 30)
  ) {
    expMultFactor *= 1.3;
  }
  // 職業スキル由来のパーティ倍率（人徳/修行・栄華/搾取）は高い方のみ合流
  expMultFactor *= computed.jobExpPartyMult;
  gpMultFactor *= computed.jobGpPartyMult;
  // 侍Lv70「剣豪」の必殺威力（通常+20% / マスター+30%）
  critAmpPct += computed.jobCritAmpPct;

  const stats = makeEmptyStats();
  for (const k of STAT_KEYS) stats[k] = computed.computedStats[k].final;

  const armorCutTiers = ARMOR_CUT_TIERS.filter((t) => physCutPct >= t.value).map(
    (t) => t.value
  );

  // 5. 警告
  const warnings: string[] = [];
  if (equipped.length > slotBreakdown.total) {
    warnings.push(
      `装備枠オーバー: ${equipped.length}枠使用 / 上限${slotBreakdown.total}枠（超過${equipped.length - slotBreakdown.total}枠）`
    );
  }
  if (npcResolved && level > npcResolved.form.maxLv) {
    warnings.push(
      `${npcResolved.npc.name}のLv上限は${npcResolved.form.maxLv}です（現在Lv${level}）。上限Lvで計算しています。`
    );
  } else if (!npcResolved && effectiveRaceId === 'homunculus' && level > 99) {
    warnings.push(`魔造生物のLv上限は99です（現在Lv${level}）。上限Lvで計算しています。`);
  } else if (!npcResolved && race && level > race.maxLv) {
    warnings.push(`${race.name}のLv上限は${race.maxLv}です（現在Lv${level}）。`);
  }
  if (race?.id === 'cyborg' && mainCls && mainCls.lineId !== 'none' && mainCls.lineId !== 'warrior') {
    warnings.push(
      `サイボーグの常在戦場: 現職が戦士以外の場合は装備性能が25%減します（現在: ${mainCls.name}）。この減衰はステータス計算へ未反映です。`
    );
  }
  for (const entry of equipped) {
    const item = itemMap[entry.itemId];
    if (!item) continue;
    warnings.push(
      ...getEquipmentRestrictionWarnings(item, race ?? fallbackRace, sex)
    );
  }
  const equippedCounts = new Map<string, number>();
  for (const entry of equipped) {
    equippedCounts.set(entry.itemId, (equippedCounts.get(entry.itemId) ?? 0) + 1);
  }
  for (const [itemId, count] of equippedCounts) {
    if (count >= 3) {
      const itemName = itemMap[itemId]?.name ?? itemId;
      const penalty = count >= 12 ? 0.01 : (12 - count) / 10;
      warnings.push(
        `同一アイテム多数装備ペナルティ: 「${itemName}」${count}個装備のため全ての性能が${Math.round(penalty * 100)}%になっています。`
      );
    }
  }
  const missingItems = equipped.filter((e) => !itemMap[e.itemId]).length;
  if (missingItems > 0) {
    warnings.push(
      `保存データ内の装備${missingItems}件が現在のカタログに無いため、表示と計算から除外しています。`
    );
  }

  return {
    stats,
    computedStats: computed.computedStats,
    additionalDamage: computed.additionalDamage,
    character: computed.character,
    unappliedStatNotes: computed.unappliedStatNotes,
    physCutPct: Number(physCutPct.toFixed(1)),
    atkAmpPct: Number(atkAmpPct.toFixed(1)),
    magAmpPct: Number(magAmpPct.toFixed(1)),
    critAmpPct: Number(critAmpPct.toFixed(1)),
    breathAmpPct: Number(breathAmpPct.toFixed(1)),
    lootAddPct: Number(lootAddPct.toFixed(1)),
    lootMultFactor: Number(lootMultFactor.toFixed(3)),
    titleAddPct: Number(titleAddPct.toFixed(1)),
    expAddPct: Number(expAddPct.toFixed(1)),
    expMultFactor: Number(expMultFactor.toFixed(3)),
    gpAddPct: Number(gpAddPct.toFixed(1)),
    gpMultFactor: Number(gpMultFactor.toFixed(3)),
    growthValues,
    growthMult: Number(computed.growthMult.toFixed(3)),
    armorCutTiers,
    activeSkills,
    duplicateSkills,
    entrySkillStatuses,
    characterSkillStatuses,
    npcInfo: npcResolved
      ? {
          npcId: npcResolved.npc.id,
          formId: npcResolved.form.id,
          name: npcResolved.npc.name,
          formLabel: npcResolved.form.label,
          maxLv: npcResolved.form.maxLv,
          fixedItemNames: npcResolved.form.fixedItems.map((f) => f.name),
          lockedSkills: characterSkillStatuses.npc.filter((o) => o.locked),
          notes: [npcResolved.form.note],
        }
      : undefined,
    coreInfo: core
      ? {
          coreId: core.id,
          name: core.name,
          timeShortenFactor: core.timeShortenFactor,
          lockedSkills: characterSkillStatuses.core.filter((o) => o.locked),
          notes: [core.note],
        }
      : undefined,
    warnings,
    usedSlots: equipped.length,
    slotBreakdown,
  };
}

/**
 * PT全体の探索時間短縮倍率（仮計算。周回日程の試算用）。
 * - [戦術]脱兎（ハッピーラビット）: 3/4。複数いても重ならない
 * - [忍者Lv15]隠密: 現職忍者Lv15以上で4/5、同職転職（マスター）で3/4。
 *   複数いても最も強い1件のみ（マスターがいる場合、通常隠密は無効）
 * - 併用で 3/4×4/5=3/5、マスター併用で 3/4×3/4=9/16（Wiki「ハッピーラビット」）
 * ゲオルグ同行3/4・ゴーレム改造ステルス等は未反映。
 */
export function partyTimeShortenFactor(
  members: {
    raceId: string;
    coreId?: string | null;
    mainClassId: string;
    subClassId: string;
    level: number;
    npcId?: string | null;
  }[]
): { factor: number; labels: string[] } {
  let factor = 1;
  const labels: string[] = [];
  const hasDatto = members.some(
    (m) =>
      !m.npcId &&
      m.raceId === 'homunculus' &&
      resolveCore(m.coreId)?.timeShortenFactor !== undefined
  );
  if (hasDatto) {
    factor *= 0.75;
    labels.push('[戦術]脱兎 3/4');
  }
  let onmitsu: number | undefined;
  for (const m of members) {
    if (normalizeClassId(m.mainClassId) !== 'ninja' || m.level < 15) continue;
    const master = normalizeClassId(m.subClassId) === 'ninja';
    const f = master ? 0.75 : 0.8;
    if (onmitsu === undefined || f < onmitsu) onmitsu = f;
  }
  if (onmitsu !== undefined) {
    factor *= onmitsu;
    labels.push(onmitsu === 0.75 ? '[忍者マスターLv15]隠密 3/4' : '[忍者Lv15]隠密 4/5');
  }
  return { factor: Number(factor.toFixed(4)), labels };
}
