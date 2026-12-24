export type ItemCategory =
  | '刀'
  | '剣'
  | '細剣'
  | '槍・斧・槌'
  | '弓'
  | '小手'
  | '鎧'
  | '重鎧'
  | '盾'
  | '法衣'
  | 'ワンド・ロッド・杖'
  | '魔道書'
  | '宝石'
  | 'その他';

export type GemGrade = '最高級' | '高級' | '中級' | '下級' | '最下級';

export type SkillGroup =
  | 'physCut'
  | 'atkAmp'
  | 'magAmp'
  | 'critAmp'
  | 'breathAmp'
  | 'lootAdd'
  | 'lootMult'
  | 'titleAdd'
  | 'expAdd'
  | 'expMult'
  | 'gpMult'
  | 'growth'
  | 'guard'
  | 'slayer'
  | 'resist'
  | 'convert'
  | 'other';

export interface SkillEntry {
  label: string;
  group: SkillGroup;
  value?: number;
}

export interface VerifiedStats {
  atk?: number;
  hitPct?: number;
  critPct?: number;
  hits?: number;
  def?: number;
  eva?: number;
  mag?: number;
  heal?: number;
  mdef?: number;
  hp?: number;
  trap?: number;
  str?: number;
  wis?: number;
  spr?: number;
  vit?: number;
  agi?: number;
  luk?: number;
}

export interface EquipmentItem {
  id: string;
  name: string;
  category: ItemCategory;
  subcategory?: string;
  sourceNote: string;
  stats: VerifiedStats;
  partialStats?: boolean;
  /** True when added with provisional/estimated values for catalog coverage; editable by user */
  isEstimated?: boolean;
  skills: SkillEntry[];
  /** Base price in GP, when verified. */
  price?: number;
  isGem?: boolean;
  gemGrade?: GemGrade;
  gemSlots?: number;
  note?: string;
}

export interface ItemRegistryData {
  overrides: Record<string, EquipmentItem>;
  customItems: EquipmentItem[];
}

export interface NormalTitle {
  id: string;
  name: string;
  plusMult: number;
  minusMult: number;
  priceMult: number;
  note: string;
}

export interface SuperRareTitle {
  id: string;
  name: string;
  skills: SkillEntry[];
  artifactExchange?: string;
  note: string;
}

export interface RaceDef {
  id: string;
  name: string;
  /** Wiki-verified max level (reference cap) */
  maxLv: number;
  /** Whether maxLv is wiki-confirmed verbatim */
  maxLvVerified?: boolean;
  /** Innate item slot bonus (e.g. ピグミーチャム +1) */
  slotBonus: number;
  skills: SkillEntry[];
  note: string;
}

export interface ClassDef {
  id: string;
  name: string;
  /** Fixed item slot bonus (e.g. 賢者 +3, 狩人/修道者/忍者/君主 +2, 剣士 +1) */
  slotBonus: number;
  /** True for 戦士 ([才能]アイテム装備可能数) */
  hasSlotTalent?: boolean;
  skills: SkillEntry[];
  note: string;
}

export interface PersonalityDef {
  id: string;
  name: string;
  /** Fixed item slot bonus (e.g. 使い魔所有 +3, 隠遁者の知識 +2, 武家の出/傭兵経験/騎士の家系/鷹の目 +1) */
  slotBonus: number;
  skills: SkillEntry[];
  note: string;
}

export interface EquippedEntry {
  instanceId: string;
  itemId: string;
  normalTitleId: string;
  superRareId: string | null;
  gemModId: string | null;
}

export interface SlotBreakdown {
  /** 才能なし時のLv枠（通常テーブル参照値） */
  normalLevelSlots: number;
  /** 実際のLv枠（[才能]適用後のテーブル値） */
  levelSlots: number;
  /** [才能]アイテム装備可能数が適用されているか */
  hasSlotTalent: boolean;
  /** [才能]により増えた純粋な枠数 (levelSlots - normalLevelSlots) */
  talentBonus: number;
  raceBonus: number;
  mainClassBonus: number;
  subClassBonus: number;
  personalityBonus: number;
  manualOffset: number;
  duplicateSlotBonuses: {
    sourceName: string;
    bonus: number;
    firstSourceName: string;
  }[];
  total: number;
}

export interface SkillOccurrence {
  label: string;
  group: SkillGroup;
  value?: number;
  sourceName: string;
  isDuplicate: boolean;
  firstSourceName?: string;
}

export type StatModifierKind =
  | 'equipMult'
  | 'itemMult'
  | 'flatSkill'
  | 'pctSkill'
  | 'convert'
  | 'totalMult'
  | 'talent'
  | 'half'
  | 'cap'
  | 'info';

export interface StatModifierTag {
  kind: StatModifierKind;
  label: string;
  amount?: number;
}

export interface StatBreakdownEntry {
  key: keyof VerifiedStats;
  /** User-entered naked character base stat (default 0) */
  baseInput: number;
  /** Multiplier applied to baseInput from [才能] (1.5) / [無能][半減] (0.5); cancels to 1.0 if both */
  baseMult: number;
  /** baseInput * baseMult */
  baseAdjusted: number;
  /** Raw sum of equipped items (+ normal title + gem mod) before category/item multipliers */
  equipRaw: number;
  /** Total equipped contribution after [X倍]◯◯装備 and [X倍]アイテム◯◯ multipliers */
  equipTotal: number;
  /** equipTotal - equipRaw */
  equipMultBonus: number;
  /** Flat additions from deduplicated activeSkills (e.g. [+150]防御力アップ) */
  flatSkillBonus: number;
  /** Additions from conversion skills (e.g. [10%]防御力→HP, [x40]攻撃回数→防御力) */
  convertBonus: number;
  /** Additive percent bonus from deduplicated skills (e.g. [+10%]最大HP上昇(%)) */
  pctSkillAdd: number;
  /** Multiplicative factor from deduplicated skills (e.g. [2.0倍]魔法攻撃力) */
  totalMult: number;
  /** Final calculated value */
  final: number;
  /** Active modifiers contributing to this stat */
  modifiers: StatModifierTag[];
  hasTalent: boolean;
  hasHalf: boolean;
  capNote?: string;
}

export interface PuzzleAnalysis {
  stats: Required<VerifiedStats>;
  computedStats: Record<keyof VerifiedStats, StatBreakdownEntry>;
  unappliedStatNotes: string[];
  physCutPct: number;
  atkAmpPct: number;
  magAmpPct: number;
  critAmpPct: number;
  breathAmpPct: number;
  lootAddPct: number;
  lootMultFactor: number;
  titleAddPct: number;
  expAddPct: number;
  expMultFactor: number;
  gpMultFactor: number;
  growthValues: number[];
  armorCutTiers: number[];
  activeSkills: SkillOccurrence[];
  duplicateSkills: SkillOccurrence[];
  entrySkillStatuses: Record<string, SkillOccurrence[]>;
  characterSkillStatuses: {
    race: SkillOccurrence[];
    mainClass: SkillOccurrence[];
    subClass: SkillOccurrence[];
    personality: SkillOccurrence[];
  };
  warnings: string[];
  usedSlots: number;
  slotBreakdown: SlotBreakdown;
}

export interface SavedBuild {
  id: string;
  name: string;
  raceId: string;
  mainClassId: string;
  subClassId: string;
  personalityId: string;
  level: number;
  slotOffset: number;
  baseStats?: VerifiedStats;
  equipped: EquippedEntry[];
  updatedAt: number;
}

export interface LoadoutTemplate {
  id: string;
  name: string;
  summary: string;
  raceId: string;
  mainClassId: string;
  subClassId: string;
  personalityId: string;
  level: number;
  slotOffset: number;
  equipped: Omit<EquippedEntry, 'instanceId'>[];
}

export type AppView = 'builder' | 'titles' | 'catalog';
