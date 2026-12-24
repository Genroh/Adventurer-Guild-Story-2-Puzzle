import {
  CLASS_MAP,
  ITEM_MAP,
  NORMAL_TITLE_MAP,
  PERSONALITY_MAP,
  RACE_MAP,
  SUPER_RARE_MAP,
} from '../data/catalog';
import type {
  EquipmentItem,
  EquippedEntry,
  ItemCategory,
  PuzzleAnalysis,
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

export function getEntryDisplayName(
  entry: EquippedEntry,
  itemMap: Record<string, EquipmentItem> = ITEM_MAP
): string {
  const item = itemMap[entry.itemId];
  const nt = NORMAL_TITLE_MAP[entry.normalTitleId];
  const sr = entry.superRareId ? SUPER_RARE_MAP[entry.superRareId] : null;
  const gem = entry.gemModId ? itemMap[entry.gemModId] : null;
  if (!item) return '不明な装備';
  const srPrefix = sr ? `${sr.name}` : '';
  const ntPrefix = nt && nt.id !== 'none' ? nt.name : '';
  const gemSuffix = gem ? ` [${gem.name}改造]` : '';
  return `${srPrefix}${ntPrefix}${item.name}${gemSuffix}`;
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
    out[k] = Number.isInteger(scaled) ? scaled : Number(scaled.toFixed(1));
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
  slotOffset: number
): SlotBreakdown {
  const race = RACE_MAP[raceId];
  const mainCls = CLASS_MAP[mainClassId];
  const isDistinctSub = Boolean(subClassId && subClassId !== 'none' && subClassId !== mainClassId);
  const subCls = isDistinctSub ? CLASS_MAP[subClassId] : undefined;
  const pers = PERSONALITY_MAP[personalityId];

  const hasSlotTalent = Boolean(mainCls?.hasSlotTalent || subCls?.hasSlotTalent);
  const normalLevelSlots = lookupBaseSlotsByLevel(level, false);
  const levelSlots = lookupBaseSlotsByLevel(level, hasSlotTalent);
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

  const total = Math.max(
    1,
    levelSlots + raceBonus + mainClassBonus + subClassBonus + personalityBonus + manualOffset
  );

  return {
    normalLevelSlots,
    levelSlots,
    hasSlotTalent,
    talentBonus,
    raceBonus,
    mainClassBonus,
    subClassBonus,
    personalityBonus,
    manualOffset,
    duplicateSlotBonuses,
    total,
  };
}

/**
 * Apply real 冒ギル2 normal title scaling:
 * (base item stats + gem modification contribution) scaled by plusMult / minusMult.
 */
export function computeEntryStats(
  entry: EquippedEntry,
  itemMap: Record<string, EquipmentItem> = ITEM_MAP
): VerifiedStats {
  const item = itemMap[entry.itemId];
  const nt = NORMAL_TITLE_MAP[entry.normalTitleId] ?? NORMAL_TITLE_MAP.none;
  const gem = entry.gemModId && !item?.isGem ? itemMap[entry.gemModId] : null;
  const gemContrib = computeGemModContribution(gem);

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
    const scaled = combined >= 0 ? combined * nt.plusMult : combined * nt.minusMult;
    out[k] =
      Number.isInteger(combined) &&
      k !== 'hitPct' &&
      k !== 'critPct' &&
      k !== 'hits' &&
      k !== 'mdef'
        ? Math.round(scaled)
        : Number(scaled.toFixed(1));
  }
  return out;
}

const SKILL_STAT_NAME_MAP: Record<string, keyof VerifiedStats> = {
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

const EQUIP_MULT_TARGETS: Record<string, { category: ItemCategory; subPrefix?: string }> = {
  刀: { category: '刀' },
  剣: { category: '剣' },
  細剣: { category: '細剣' },
  弓: { category: '弓' },
  小手: { category: '小手' },
  鎧: { category: '鎧' },
  重鎧: { category: '重鎧' },
  盾: { category: '盾' },
  法衣: { category: '法衣' },
  ワンド: { category: 'ワンド・ロッド・杖', subPrefix: 'ワンド' },
  ロッド: { category: 'ワンド・ロッド・杖', subPrefix: 'ロッド' },
  魔道書: { category: '魔道書' },
  宝石: { category: '宝石' },
  その他: { category: 'その他' },
};

const FLOAT_STAT_KEYS = new Set<keyof VerifiedStats>(['hitPct', 'critPct', 'hits', 'mdef']);

function roundStatValue(key: keyof VerifiedStats, value: number): number {
  if (!Number.isFinite(value)) return 0;
  return FLOAT_STAT_KEYS.has(key) ? Number(value.toFixed(1)) : Math.round(value);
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

interface ParsedConversion {
  kind: 'pct' | 'hitsMult';
  src: keyof VerifiedStats;
  target: keyof VerifiedStats;
  factor: number; // pct: N/100, hitsMult: N
  label: string;
}

const CONVERSION_TARGET_ORDER: Record<keyof VerifiedStats, number> = {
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
  str: 3,
  wis: 3,
  spr: 3,
  vit: 3,
  agi: 3,
  luk: 3,
  hp: 4,
};

function computeAllStats(
  equipped: EquippedEntry[],
  itemMap: Record<string, EquipmentItem>,
  activeSkills: SkillOccurrence[],
  baseStats?: VerifiedStats
): {
  rawEquipStats: Required<VerifiedStats>;
  computedStats: Record<keyof VerifiedStats, StatBreakdownEntry>;
  unappliedStatNotes: string[];
} {
  const rawEquipStats = makeEmptyStats();
  const equipMultEquipStats = makeEmptyStats();
  const equipMultByTarget = new Map<string, { factor: number; labels: string[] }>();
  const itemStatMult: Partial<Record<keyof VerifiedStats, { factor: number; labels: string[] }>> = {};
  const flatSkillBonus = makeEmptyStats();
  const pctSkillAdd = makeEmptyStats();
  const totalMult = makeEmptyStats();
  for (const k of STAT_KEYS) totalMult[k] = 1;

  const hasTalent: Partial<Record<keyof VerifiedStats, boolean>> = {};
  const hasHalf: Partial<Record<keyof VerifiedStats, boolean>> = {};
  const modifiersByStat = Object.fromEntries(
    STAT_KEYS.map((k) => [k, [] as StatModifierTag[]])
  ) as Record<keyof VerifiedStats, StatModifierTag[]>;
  const conversions: ParsedConversion[] = [];
  const unappliedStatNotes: string[] = [];
  const critCapNotes: string[] = [];

  const pushUniqueNote = (note: string) => {
    if (!unappliedStatNotes.includes(note)) unappliedStatNotes.push(note);
  };

  // 1. Parse ALL stat-affecting modifiers strictly from deduplicated activeSkills
  for (const s of activeSkills) {
    const label = s.label.trim();

    // [X倍]◯◯装備
    const eqMultMatch = label.match(/^\[(\d+(?:\.\d+)?)倍\](.+)装備$/);
    if (eqMultMatch) {
      const mult = Number(eqMultMatch[1]);
      const targetName = eqMultMatch[2];
      if (targetName in EQUIP_MULT_TARGETS && Number.isFinite(mult)) {
        const cur = equipMultByTarget.get(targetName) ?? { factor: 1, labels: [] };
        cur.factor *= mult;
        cur.labels.push(label);
        equipMultByTarget.set(targetName, cur);
      }
      continue;
    }

    // [Lv倍]◯◯装備 (exact scaling varies; surface transparently without guessing)
    const lvEqMultMatch = label.match(/^\[Lv倍\](.+)装備$/);
    if (lvEqMultMatch) {
      pushUniqueNote(`${label}（Lv依存倍率のため未加算）`);
      continue;
    }

    // [X倍]アイテム魔法攻撃力 / アイテム魔法回復量 (tolerates replacement char in source data)
    const itemMagMatch = label.match(/^\[(\d+(?:\.\d+)?)倍\]アイテム魔法攻.?力$/);
    if (itemMagMatch) {
      const mult = Number(itemMagMatch[1]);
      if (Number.isFinite(mult)) {
        const cur = itemStatMult.mag ?? { factor: 1, labels: [] };
        cur.factor *= mult;
        cur.labels.push('[×' + mult + ']アイテム魔法攻撃力');
        itemStatMult.mag = cur;
      }
      continue;
    }
    const itemHealMatch = label.match(/^\[(\d+(?:\.\d+)?)倍\]アイテム魔法回復量$/);
    if (itemHealMatch) {
      const mult = Number(itemHealMatch[1]);
      if (Number.isFinite(mult)) {
        const cur = itemStatMult.heal ?? { factor: 1, labels: [] };
        cur.factor *= mult;
        cur.labels.push(label);
        itemStatMult.heal = cur;
      }
      continue;
    }

    // [+N]◯◯アップ
    const flatMatch = label.match(/^\[\+(\d+(?:\.\d+)?)\](.+)アップ$/);
    if (flatMatch) {
      const amount = Number(flatMatch[1]);
      const statKey = SKILL_STAT_NAME_MAP[flatMatch[2]];
      if (statKey && Number.isFinite(amount)) {
        flatSkillBonus[statKey] += amount;
        modifiersByStat[statKey].push({ kind: 'flatSkill', label, amount });
      }
      continue;
    }

    // [+N%]最大HP上昇(%)
    const hpPctMatch = label.match(/^\[\+(\d+(?:\.\d+)?)%\]最大HP上昇(?:\(%\))?$/);
    if (hpPctMatch) {
      const pct = Number(hpPctMatch[1]);
      if (Number.isFinite(pct)) {
        pctSkillAdd.hp += pct;
        modifiersByStat.hp.push({ kind: 'pctSkill', label, amount: pct });
      }
      continue;
    }

    // [X倍]魔法攻撃力 (total stat multiplier)
    const totalMagMultMatch = label.match(/^\[(\d+(?:\.\d+)?)倍\]魔法攻撃力$/);
    if (totalMagMultMatch) {
      const mult = Number(totalMagMultMatch[1]);
      if (Number.isFinite(mult)) {
        totalMult.mag *= mult;
        modifiersByStat.mag.push({ kind: 'totalMult', label, amount: mult });
      }
      continue;
    }

    // [才能]◯◯
    const talentMatch = label.match(/^\[才能\](.+)$/);
    if (talentMatch) {
      const statKey = SKILL_STAT_NAME_MAP[talentMatch[1]];
      if (statKey) {
        hasTalent[statKey] = true;
      }
      continue;
    }

    // [半減]◯◯ / [無能]◯◯
    const halfMatch = label.match(/^\[(?:半減|無能)\](.+)$/);
    if (halfMatch) {
      const statKey = SKILL_STAT_NAME_MAP[halfMatch[1]];
      if (statKey) {
        hasHalf[statKey] = true;
      }
      continue;
    }

    // [N%]A→B conversion
    const pctConvMatch = label.match(/^\[(\d+(?:\.\d+)?)%\]([^→]+)→(.+)$/);
    if (pctConvMatch) {
      const pct = Number(pctConvMatch[1]);
      const src = SKILL_STAT_NAME_MAP[pctConvMatch[2].trim()];
      const target = SKILL_STAT_NAME_MAP[pctConvMatch[3].trim()];
      if (src && target && Number.isFinite(pct)) {
        conversions.push({ kind: 'pct', src, target, factor: pct / 100, label });
      }
      continue;
    }

    // [xN]攻撃回数→B or [xN%]攻撃回数→B
    const hitsConvMatch = label.match(/^\[x(\d+(?:\.\d+)?)(%?)\]攻撃回数→(.+)$/);
    if (hitsConvMatch) {
      const factor = Number(hitsConvMatch[1]);
      const target = SKILL_STAT_NAME_MAP[hitsConvMatch[3].trim()];
      if (target && Number.isFinite(factor)) {
        conversions.push({ kind: 'hitsMult', src: 'hits', target, factor, label });
      }
      continue;
    }

    // Crit cap notes
    if (/^\[最大[^\]]*\]必殺率最大値/.test(label)) {
      critCapNotes.push(label);
      modifiersByStat.critPct.push({ kind: 'cap', label });
      continue;
    }
  }

  // 2. Sum equipped items: rawEquipStats (unchanged base) and equipMultEquipStats (after [X倍]◯◯装備)
  const equipMultUsedLabels = new Map<keyof VerifiedStats, Set<string>>();
  for (const k of STAT_KEYS) equipMultUsedLabels.set(k, new Set<string>());

  for (const entry of equipped) {
    const item = itemMap[entry.itemId];
    if (!item) continue;
    const entryStats = computeEntryStats(entry, itemMap);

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

    for (const k of STAT_KEYS) {
      const val = entryStats[k];
      if (val === undefined) continue;
      rawEquipStats[k] = Number((rawEquipStats[k] + val).toFixed(1));
      const scaledVal = val > 0 && itemCatMult !== 1 ? val * itemCatMult : val;
      equipMultEquipStats[k] += scaledVal;
      if (val > 0 && appliedLabels.length > 0) {
        const set = equipMultUsedLabels.get(k);
        if (set) appliedLabels.forEach((lbl) => set.add(lbl));
      }
    }
  }

  // 3. Apply [X倍]アイテム魔法攻撃力 / [X倍]アイテム魔法回復量 to positive equipment stat totals
  const equipTotal = makeEmptyStats();
  for (const k of STAT_KEYS) {
    const multInfo = itemStatMult[k];
    const baseVal = equipMultEquipStats[k];
    if (multInfo && baseVal > 0) {
      equipTotal[k] = baseVal * multInfo.factor;
      for (const lbl of multInfo.labels) {
        modifiersByStat[k].push({ kind: 'itemMult', label: lbl, amount: multInfo.factor });
      }
    } else {
      equipTotal[k] = baseVal;
    }
    const catLabels = equipMultUsedLabels.get(k);
    if (catLabels && catLabels.size > 0) {
      for (const lbl of catLabels) {
        modifiersByStat[k].push({ kind: 'equipMult', label: lbl });
      }
    }
  }

  // 4. Optional naked base stats with [才能] (×1.5) / [無能][半減] (×0.5) (cancels to 1.0 if both)
  const baseInput = makeEmptyStats();
  const baseMult = makeEmptyStats();
  const baseAdjusted = makeEmptyStats();
  for (const k of STAT_KEYS) {
    const rawBase = baseStats?.[k];
    baseInput[k] = typeof rawBase === 'number' && Number.isFinite(rawBase) ? rawBase : 0;
    const t = Boolean(hasTalent[k]);
    const h = Boolean(hasHalf[k]);
    if (t && h) {
      baseMult[k] = 1;
      modifiersByStat[k].push({ kind: 'info', label: '才能×半減（相殺 1.0倍）' });
    } else if (t) {
      baseMult[k] = 1.5;
      modifiersByStat[k].push({ kind: 'talent', label: '[才能]素の能力×1.5', amount: 1.5 });
    } else if (h) {
      baseMult[k] = 0.5;
      modifiersByStat[k].push({ kind: 'half', label: '[半減/無能]素の能力×0.5', amount: 0.5 });
    } else {
      baseMult[k] = 1;
    }
    baseAdjusted[k] = baseInput[k] * baseMult[k];
  }

  // 5. Evaluate conversions in dependency order (heal -> mag -> combat -> hp)
  const convertBonus = makeEmptyStats();
  const currentTotal = (k: keyof VerifiedStats): number => {
    const pre = baseAdjusted[k] + equipTotal[k] + flatSkillBonus[k] + convertBonus[k];
    return pre * totalMult[k] * (1 + pctSkillAdd[k] / 100);
  };

  conversions.sort(
    (a, b) => (CONVERSION_TARGET_ORDER[a.target] ?? 3) - (CONVERSION_TARGET_ORDER[b.target] ?? 3)
  );

  for (const conv of conversions) {
    const srcVal = Math.max(0, currentTotal(conv.src));
    const added = srcVal * conv.factor;
    convertBonus[conv.target] += added;
    modifiersByStat[conv.target].push({
      kind: 'convert',
      label: conv.label,
      amount: roundStatValue(conv.target, added),
    });
  }

  // 6. Build final StatBreakdownEntry map
  const computedStats = {} as Record<keyof VerifiedStats, StatBreakdownEntry>;
  for (const k of STAT_KEYS) {
    const eqTot = roundStatValue(k, equipTotal[k]);
    const eqRaw = roundStatValue(k, rawEquipStats[k]);
    const eqMultBonus = roundStatValue(k, equipTotal[k] - rawEquipStats[k]);
    const flat = roundStatValue(k, flatSkillBonus[k]);
    const conv = roundStatValue(k, convertBonus[k]);
    const baseAdj = roundStatValue(k, baseAdjusted[k]);
    const finalVal = roundStatValue(k, currentTotal(k));

    computedStats[k] = {
      key: k,
      baseInput: baseInput[k],
      baseMult: baseMult[k],
      baseAdjusted: baseAdj,
      equipRaw: eqRaw,
      equipTotal: eqTot,
      equipMultBonus: eqMultBonus,
      flatSkillBonus: flat,
      convertBonus: conv,
      pctSkillAdd: Number(pctSkillAdd[k].toFixed(1)),
      totalMult: Number(totalMult[k].toFixed(2)),
      final: finalVal,
      modifiers: modifiersByStat[k],
      hasTalent: Boolean(hasTalent[k]),
      hasHalf: Boolean(hasHalf[k]),
      capNote: k === 'critPct' && critCapNotes.length > 0 ? critCapNotes.join(' / ') : undefined,
    };
  }

  return { rawEquipStats, computedStats, unappliedStatNotes };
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
  baseStats?: VerifiedStats
): PuzzleAnalysis {
  const slotBreakdown = computeSlotBreakdown(
    raceId,
    mainClassId,
    subClassId,
    personalityId,
    level,
    slotOffset
  );

  // Deduplicate immediately as occurrences are registered so every slot/source
  // gets an exact active/disabled status and the first source is recorded.
  const firstSeenByKey = new Map<string, string>();
  const activeSkills: SkillOccurrence[] = [];
  const duplicateSkills: SkillOccurrence[] = [];

  const registerSkill = (skill: SkillEntry, sourceName: string): SkillOccurrence => {
    const key = getCanonicalSkillKey(skill.label);
    const firstSource = firstSeenByKey.get(key);
    const isDuplicate = firstSource !== undefined;
    const occ: SkillOccurrence = {
      label: skill.label,
      group: skill.group,
      value: skill.value,
      sourceName,
      isDuplicate,
      firstSourceName: firstSource,
    };
    if (isDuplicate) {
      duplicateSkills.push(occ);
    } else {
      firstSeenByKey.set(key, sourceName);
      activeSkills.push(occ);
    }
    return occ;
  };

  const race = RACE_MAP[raceId];
  const raceOccs = race
    ? race.skills.map((skill) => registerSkill(skill, `種族: ${race.name}`))
    : [];

  const mainCls = CLASS_MAP[mainClassId];
  const mainClassOccs = mainCls
    ? mainCls.skills.map((skill) => registerSkill(skill, `現職: ${mainCls.name}`))
    : [];

  const subCls =
    subClassId && subClassId !== 'none' && subClassId !== mainClassId
      ? CLASS_MAP[subClassId]
      : undefined;
  const subClassOccs = subCls
    ? subCls.skills.map((skill) => registerSkill(skill, `前職: ${subCls.name}`))
    : [];

  const pers = PERSONALITY_MAP[personalityId];
  const personalityOccs = pers
    ? pers.skills.map((skill) => registerSkill(skill, `個性: ${pers.name}`))
    : [];

  const entrySkillStatuses: Record<string, SkillOccurrence[]> = {};

  for (const entry of equipped) {
    const item = itemMap[entry.itemId];
    if (!item) continue;
    const label = getEntryDisplayName(entry, itemMap);
    const slotOccs: SkillOccurrence[] = [];
    for (const skill of item.skills) {
      slotOccs.push(registerSkill(skill, label));
    }
    if (entry.superRareId) {
      const sr = SUPER_RARE_MAP[entry.superRareId];
      if (sr) {
        for (const skill of sr.skills) {
          slotOccs.push(registerSkill(skill, `${label}（超レア「${sr.name}」）`));
        }
      }
    }
    entrySkillStatuses[entry.instanceId] = slotOccs;
  }

  const { rawEquipStats: stats, computedStats, unappliedStatNotes } = computeAllStats(
    equipped,
    itemMap,
    activeSkills,
    baseStats
  );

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
  let gpMultFactor = 1;
  const growthValues: number[] = [];
  const armorCutTiers = new Set<number>();

  // Aggregate ONLY from activeSkills (duplicates are completely excluded)
  for (const s of activeSkills) {
    switch (s.group) {
      case 'physCut':
        if (s.value) {
          physCutPct += s.value;
          armorCutTiers.add(s.value);
        }
        break;
      case 'atkAmp':
        if (s.value) atkAmpPct += s.value;
        break;
      case 'magAmp':
        if (s.value) magAmpPct += s.value;
        break;
      case 'critAmp':
        if (s.value) critAmpPct += s.value;
        break;
      case 'breathAmp':
        if (s.value) breathAmpPct += s.value;
        break;
      case 'lootAdd':
        if (s.value) lootAddPct += s.value;
        break;
      case 'lootMult':
        if (s.value) lootMultFactor *= s.value;
        break;
      case 'titleAdd':
        if (s.value) titleAddPct += s.value;
        break;
      case 'expAdd':
        if (s.value) expAddPct += s.value;
        break;
      case 'expMult':
        if (s.value) expMultFactor *= s.value;
        break;
      case 'gpMult':
        if (s.value) gpMultFactor *= s.value;
        break;
      case 'growth':
        if (s.value) growthValues.push(s.value);
        break;
      default:
        break;
    }
  }

  const warnings: string[] = [];
  if (equipped.length > slotBreakdown.total) {
    warnings.push(`装備枠上限を超えています（${equipped.length} / ${slotBreakdown.total}枠）`);
  }
  if (duplicateSkills.length > 0) {
    warnings.push(`同名スキル${duplicateSkills.length}件を重複無効化しています（初回1件のみ適用）`);
  }
  if (stats.hits < 0) {
    warnings.push(`装備による攻撃回数補正がマイナス（${stats.hits}）です`);
  }
  const hasJyouzai = equipped.some((e) => e.itemId === 'ot_jyouzai');
  if (hasJyouzai && raceId !== 'cyborg') {
    warnings.push('「常在戦場」はサイボーグ専用装備です');
  }

  return {
    stats,
    computedStats,
    unappliedStatNotes,
    physCutPct,
    atkAmpPct,
    magAmpPct,
    critAmpPct,
    breathAmpPct,
    lootAddPct,
    lootMultFactor: Number(lootMultFactor.toFixed(2)),
    titleAddPct,
    expAddPct,
    expMultFactor: Number(expMultFactor.toFixed(2)),
    gpMultFactor: Number(gpMultFactor.toFixed(2)),
    growthValues,
    armorCutTiers: Array.from(armorCutTiers).sort((a, b) => a - b),
    activeSkills,
    duplicateSkills,
    entrySkillStatuses,
    characterSkillStatuses: {
      race: raceOccs,
      mainClass: mainClassOccs,
      subClass: subClassOccs,
      personality: personalityOccs,
    },
    warnings,
    usedSlots: equipped.length,
    slotBreakdown,
  };
}
