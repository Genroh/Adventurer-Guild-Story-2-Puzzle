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
  | 'gpAdd'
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
  /** Wiki 図鑑番号（1〜80） */
  no: number;
  id: string;
  name: string;
  skills: SkillEntry[];
  artifactExchange?: string;
  note: string;
}

/** 基本能力値6種のキー */
export type BasicStatKey = 'str' | 'wis' | 'spr' | 'vit' | 'agi' | 'luk';

/** 戦闘能力値11種のキー */
export type CombatStatKey =
  | 'atk'
  | 'hitPct'
  | 'critPct'
  | 'hits'
  | 'def'
  | 'eva'
  | 'mag'
  | 'heal'
  | 'mdef'
  | 'hp'
  | 'trap';

export type CharacterSex = 'male' | 'female' | 'unknown';

export interface RaceDef {
  id: string;
  name: string;
  /** Wiki-verified max level (reference cap) */
  maxLv: number;
  /** Whether maxLv is wiki-confirmed verbatim */
  maxLvVerified?: boolean;
  /** Innate item slot bonus (e.g. ピグミーチャム +1) */
  slotBonus: number;
  /** 種族の基本能力値（性別で異なる種族のみ複数。Wiki「種族データ」） */
  baseStats: Partial<Record<CharacterSex, Record<BasicStatKey, number>>>;
  /** 性別選択肢（基本能力値が男女で違う種族のみ2件） */
  sexes: CharacterSex[];
  skills: SkillEntry[];
  /** 種族スキル（Lv50/99等。戦闘シミュレーターで処理済みのものだけ付与する） */
  raceSkills?: { level: number; label: string }[];
  note: string;
}

export interface ClassJobSkill {
  level: 15 | 30 | 70;
  name: string;
  /** 通常職での効果説明（Wiki「職業データ」要約） */
  note: string;
  /** マスター職での効果説明 */
  masterNote: string;
}

export interface ClassDef {
  id: string;
  name: string;
  /** 職業系統ID（通常職とマスター職で共通。'none' は未設定） */
  lineId: string;
  /** マスター職（同職転職）かどうか */
  isMaster?: boolean;
  /** Fixed item slot bonus (e.g. 賢者 +3, 狩人/修道者/忍者/君主 +2, 剣士 +1) */
  slotBonus: number;
  /** True for 戦士 ([才能]アイテム装備可能数) */
  hasSlotTalent?: boolean;
  /** 現職時の職業係数（Wiki「ステータスについて」分布表）。前職では適用しない */
  coefficients: Partial<Record<CombatStatKey, number>>;
  /** 職業スキルLv15/30/70（現職のみ・Lv到達で発動） */
  jobSkills: ClassJobSkill[];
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

/** 個性その2（基本能力値+2/+2。Wiki「基本能力値一覧」） */
export interface Personality2Def {
  id: string;
  name: string;
  bonus: Partial<Record<BasicStatKey, number>>;
}

/**
 * 魔造生物の核（先行対応: ハッピーラビット／オメガ。他核は未対応）。
 * 基本能力値補正は個性その2・装備等と同じ補正枠（±10上限）へ入る。
 * 固定個性は個性その1の代わり（魔造生物は個性その1を付けられない）。
 */
export interface CoreDef {
  id: string;
  name: string;
  /** 基本能力値補正（Wiki「魔造生物データ」） */
  baseCorrection: Record<BasicStatKey, number>;
  /** 固定個性の名前（スキル一覧にも [個性] として含まれる） */
  personalities: string[];
  skills: SkillEntry[];
  /** 探索時間短縮倍率（脱兎3/4など。無ければ未設定） */
  timeShortenFactor?: number;
  /** ゴーレム（ゴーレム改造対象。改造自体は未対応） */
  isGolem?: boolean;
  note: string;
  sourceUrl: string;
}

/**
 * 固有NPCの固定装備（外せない固有枠）。
 * 装備可能数は消費せず、能力値・基本能力値補正・スキルだけが計算へ入る。
 * category があるもの（伝説のエクスカリバー・宝石類など）は装備区分倍率の対象。
 */
export interface NpcFixedItem {
  name: string;
  category?: ItemCategory;
  subcategory?: string;
  stats: VerifiedStats;
  skills: SkillEntry[];
  note?: string;
}

/** 固有NPCの形態（ヘリウスのように種族・職業・固有装備が大きく変わる場合に複数） */
export interface NpcFormDef {
  id: string;
  /** 形態名（例: 初期（ヒューマノイド）／再加入後（アンデッドマン）） */
  label: string;
  raceId: string;
  sex: CharacterSex;
  /** NPC固有の上限Lv（種族上限と異なる場合がある） */
  maxLv: number;
  /** 初期の現職（転職後は変更可能） */
  mainClassId: string;
  /** 初期の前職（'none' は前職なし＝転職で前職が付く） */
  subClassId: string;
  fixedItems: NpcFixedItem[];
  /** 採用した構成・ストーリー進行で増減する固有装備の注記 */
  note: string;
}

export interface NpcDef {
  id: string;
  name: string;
  forms: NpcFormDef[];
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
  /** 固有NPCの固定スキルによる枠増減（[+N]/[-N]アイテム装備可能数。重複無効分は除く） */
  npcBonus?: number;
  /** 魔造生物の核スキルによる枠増減（[+N]/[半減]/[2.0倍]アイテム装備可能数） */
  coreBonus?: number;
  /** [半減]アイテム装備可能数でLv基本枠が半減しているか */
  slotHalf?: boolean;
  total: number;
}

export interface SkillOccurrence {
  label: string;
  group: SkillGroup;
  value?: number;
  sourceName: string;
  isDuplicate: boolean;
  firstSourceName?: string;
  /** Lv依存スキルで必要Lvに未到達（未発動）の場合 true */
  locked?: boolean;
  /** Lv依存スキルの必要Lv */
  requiredLv?: number;
}

export type StatModifierKind =
  | 'equipMult'
  | 'itemMult'
  | 'pandora'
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
  /** 種族・Lv・現職から自動算出した素の値（基本能力値は有効値） */
  autoBase: number;
  /** 手入力による上書き値（未入力なら undefined） */
  manualBase?: number;
  /** 実際に使った素の値（上書きがあれば上書き、なければ自動値） */
  baseInput: number;
  /** 'auto' = 自動算出 / 'manual' = 手入力上書き */
  baseSource: 'auto' | 'manual';
  /** [才能]×1.5 / [無能]×0.5（攻撃回数は5/4・2/3、両方は相殺/5/6）。自動値に織り込み済み */
  baseMult: number;
  /** 素の値（才能・無能適用後） */
  baseAdjusted: number;
  /** 基本能力式の値（戦闘能力値のみ。例: 攻撃力なら有効な力） */
  basicFormulaValue?: number;
  /** 能力値係数（戦闘能力値のみ） */
  statCoefficient?: number;
  /** 現職の職業係数（戦闘能力値のみ） */
  classCoefficient?: number;
  /** Raw sum of equipped items (+ normal title + gem mod + pandora) before category/item multipliers */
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
  /** Multiplicative factor from deduplicated skills (e.g. [2.0倍]魔法攻撃力、[半減]◯◯) */
  totalMult: number;
  /** Final calculated value */
  final: number;
  /** Active modifiers contributing to this stat */
  modifiers: StatModifierTag[];
  hasTalent: boolean;
  hasHalf: boolean;
  capNote?: string;
}

/** 種族・Lv・現職から決まるキャラクター基礎情報（内訳表示用） */
export interface CharacterBaseInfo {
  raceName: string;
  sex: CharacterSex;
  mainClassName: string;
  subClassName: string;
  level: number;
  /** 種族の基本能力値 */
  raceBase: Record<BasicStatKey, number>;
  /** Lv成長後の基本能力値（種族値+10上限到達前提） */
  grownBase: Record<BasicStatKey, number>;
  /** 個性その2・装備・宝石による補正（±10上限適用後） */
  correction: Record<BasicStatKey, number>;
  /** 補正の上限適用前合計 */
  correctionRaw: Record<BasicStatKey, number>;
  /** 有効な基本能力値（成長後+補正、手入力上書きがあれば上書き） */
  effectiveBase: Record<BasicStatKey, number>;
  /** Lv依存式の値（魔造生物Lv99完成体の1.2倍を含む） */
  lvFactor: number;
  /** 攻撃回数専用のLv依存式の値 */
  hitsLvFactor: number;
  /** [成長◯倍]の合成倍率（重複除外後の乗算） */
  growthMult: number;
  growthLabels: string[];
  /** 現職の職業係数 */
  classCoefficients: Partial<Record<CombatStatKey, number>>;
  /** 発動中の職業スキル（現職・Lv到達分）と反映状況 */
  jobSkillNotes: { label: string; applied: boolean; note: string }[];
  notes: string[];
}

export interface AdditionalDamageInfo {
  /** [+X]追加ダメージの合計（基本値） */
  base: number;
  /** (Lv+40) × 力（シフトチェンジ時は敏捷）依存式 × 威力補正 */
  multiplier: number;
  /** ゲーム内表示値（基本値 × 倍率、小数以下切り捨て） */
  final: number;
  /** 倍率に使った基本能力値 */
  sourceStat: 'str' | 'agi';
  sourceValue: number;
  labels: string[];
}

export interface PuzzleAnalysis {
  stats: Required<VerifiedStats>;
  computedStats: Record<keyof VerifiedStats, StatBreakdownEntry>;
  additionalDamage: AdditionalDamageInfo;
  character: CharacterBaseInfo;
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
  gpAddPct: number;
  gpMultFactor: number;
  growthValues: number[];
  growthMult: number;
  armorCutTiers: number[];
  activeSkills: SkillOccurrence[];
  duplicateSkills: SkillOccurrence[];
  entrySkillStatuses: Record<string, SkillOccurrence[]>;
  characterSkillStatuses: {
    race: SkillOccurrence[];
    mainClass: SkillOccurrence[];
    subClass: SkillOccurrence[];
    personality: SkillOccurrence[];
    /** 固有NPCの固定装備スキル（Lv未到達分は locked） */
    npc: SkillOccurrence[];
    /** 魔造生物の核スキル（Lv未到達分は locked） */
    core: SkillOccurrence[];
  };
  /** 固有NPC編成時の情報（通常キャラでは undefined） */
  npcInfo?: {
    npcId: string;
    formId: string;
    name: string;
    formLabel: string;
    maxLv: number;
    fixedItemNames: string[];
    /** Lv未到達で未発動の固有スキル */
    lockedSkills: SkillOccurrence[];
    notes: string[];
  };
  /** 魔造生物の核編成時の情報（核未選択では undefined） */
  coreInfo?: {
    coreId: string;
    name: string;
    /** 探索時間短縮倍率（脱兎など。本人のみ） */
    timeShortenFactor?: number;
    /** Lv未到達で未発動の核スキル */
    lockedSkills: SkillOccurrence[];
    notes: string[];
  };
  warnings: string[];
  usedSlots: number;
  slotBreakdown: SlotBreakdown;
}

/**
 * キャラごとの行動率（%）。戦闘シミュレーター用。
 * 実ゲーム同様、ブレス>僧侶魔法>魔法使い魔法>物理>防御の優先順位で判定する。
 * ブレス使用率は30〜70%の範囲制限がある。未設定項目は既定値（ブレス50/僧侶100/魔法50/攻撃100）として扱う。
 */
export interface ActionRates {
  breathPct?: number;
  priestPct?: number;
  magePct?: number;
  attackPct?: number;
}

export interface SavedBuild {
  id: string;
  name: string;
  /** 固有NPC ID（通常キャラ・旧データでは未設定） */
  npcId?: string | null;
  /** 固有NPCの形態ID（旧データでは未設定＝先頭形態） */
  npcFormId?: string | null;
  raceId: string;
  /** 性別（旧データには無い。男女で基本能力値が違う種族のみ意味を持つ） */
  sex?: CharacterSex;
  mainClassId: string;
  subClassId: string;
  personalityId: string;
  /** 個性その2（旧データには無い） */
  personality2Id?: string;
  level: number;
  slotOffset: number;
  baseStats?: VerifiedStats;
  /** 行動率（旧データには無い。未設定は既定値） */
  actionRates?: ActionRates;
  /** 魔造生物の核ID（旧データ・核未選択では未設定） */
  coreId?: string | null;
  /** 核アイテムの通常称号ID（宝石改造の効果にのみ影響） */
  coreNormalTitleId?: string;
  /** 核アイテムの超レア称号ID（スキル追加＋宝石改造2倍） */
  coreSuperRareId?: string | null;
  /** 核への宝石改造（装備枠を消費しない+1枠） */
  coreGemModId?: string | null;
  equipped: EquippedEntry[];
  updatedAt: number;
}

/**
 * PT編成。メンバーは保存済みビルドへの参照で保持し、ビルド更新をそのまま反映する。
 * memberBuildIds は常に6枠（空枠は null）。参照先が削除された枠は欠落として表示する。
 */
export interface SavedParty {
  id: string;
  name: string;
  memberBuildIds: (string | null)[];
  updatedAt: number;
}

export interface LoadoutTemplate {
  id: string;
  name: string;
  summary: string;
  raceId: string;
  sex?: CharacterSex;
  mainClassId: string;
  subClassId: string;
  personalityId: string;
  personality2Id?: string;
  level: number;
  slotOffset: number;
  equipped: Omit<EquippedEntry, 'instanceId'>[];
}

export type AppView = 'builder' | 'party' | 'inventory' | 'dungeon' | 'scheduler' | 'titles' | 'catalog';
