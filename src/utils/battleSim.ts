/**
 * 伝説バベル1階層 戦闘シミュレーター（モンテカルロ）。
 * 精密化第1段（2026-12-26）: 初撃/追加ダメージボーナス、劣化、隊列補正、
 * ブレス威力表、防御時回復、ヒット数基準のダメージ減衰、結界の状態異常1/3、
 * 混乱標的への自分包含をWiki本文準拠で反映。
 * 精密化第2段（2026-12-26）: キャラ別行動率（ブレス30〜70%制限・防御選択）、
 * 僧侶魔法の使用条件（キュア>回復>バリア）、習得魔法の実データ化
 * （[Lv◯]魔法使い/僧侶魔法・[習得]/[忘却]/[◯回]スキルから導出、
 * 魔法使い魔法の選択重み1:3:5:…、バリア半減・アタックアップ1.6倍のPT全体化）。
 * 出典追加: Wiki「魔法使い／僧侶魔法一覧」。
 *
 * 出典: Wiki「戦闘データ」https://wikiwiki.jp/guildmono2/%E6%88%A6%E9%97%98%E3%83%87%E3%83%BC%E3%82%BF
 * （2026-12-26照合）。Wikiは二次情報で、実機と食い違う場合は実機優先。
 *
 * Wiki本文で確認できた仕様はそのまま実装し、画像式で本文未取得だった
 * 行動速度・命中率・物理/ブレスダメージ基本式・状態異常付与率は
 * 「近似」として実装し、UNIMPLEMENTED_NOTES / APPROXIMATION_NOTES で明示する。
 * 推測値を確定仕様として扱わないこと。
 */
import { BABEL_ENEMY_MASTER, createBabelCatalogRecord } from '../data/babelCatalog';
import type { EnemyMasterRecord } from '../types/dungeon';
import type { ActionRates, PuzzleAnalysis } from '../types';

export const BATTLE_SIM_APPROXIMATIONS: string[] = [
  '行動速度の基本式（Wiki画像式・本文未取得）: 敏捷×乱数B×速度補正スキル倍率で近似',
  '命中率の基本式（Wiki画像式・本文未取得）: 命中/(命中+回避) を最低/最高命中率で制限して近似。攻撃回数減衰とHP残量による回避低下はWiki記載どおり',
  '物理ダメージ基本式（Wiki画像式・本文未取得）: (攻撃力×乱数A−防御力×乱数A×(必殺時0.5)+追加ダメージ)×攻撃威力×隊列補正×攻撃回数補正×物理耐性 で近似',
  'ブレスダメージ基本式（Wiki画像式・本文未取得）: 敵は敵マスターのブレス威力、味方は本文の基本威力表（Lv別、Lv95超は外挿近似）×(体力/10)²×(1+ブレス威力%)で算出し、乱数B・HP割合・強烈なブレス1.8倍・ブレス耐性を適用',
  '状態異常付与率（Wiki画像式・本文未取得）: 眠り攻撃10%/スリープクラウド50%/精神攻撃10%を基礎とし、耐性%と運で減衰する近似',
  '結界Lv◯は「◯ターン目に◯枚」と解釈（Wiki本文では発動ターン・枚数の詳細未確認）',
  '敵の行動率は敵マスターに無いため推定（ブレス50%・僧侶100%・魔法50%・攻撃100%）。味方は保存ビルドの行動率設定（未設定は同じ既定値）を使う',
  'パーティヒールの「全体的に満遍なくHPが減っている場合」の条件は、生存者全員が負傷し平均残HP80%以下で近似',
  '僧侶魔法の使用条件を満たさない場合は行動を消費せず次の優先順位へ落とす解釈（Wiki本文では未明記）',
];

export const BATTLE_SIM_UNIMPLEMENTED: string[] = [
  '追撃・反撃・再攻撃（魔法支援/達人/殺意/必殺連撃等）の大半',
  '格闘戦、パリィ・大盾、かばう、食いしばり、加速',
  '魔造生物の核スキル（幸せのウサギの全体バフ、隠れ身、加速、シフトアップ、毒の刃）は有効スキル表示のみで戦闘中効果は未反映。核の耐性・全体回復・回復能力・追加ダメージ等は反映。対応核はハッピーラビット／オメガのみ（他核は未対応）',
  '破壊魔法の劣化係数（係数表が画像のため、マスターのファイヤーボール10%・マジックアロー5%のみ本文例から反映）',
  '眠りの物理被弾時起床率（Wiki要調査）、結界が混乱確率に効くか（Wiki不明）',
  '先制行動・ターン終了時行動の特殊攻撃（光の斬撃、招雷、熱風等）',
  '種族特効、ブースト、トランス等の戦闘中補正スキル',
  '石化・毒・暴走・吸血衝動、即時蘇生・デスマーチ・活性蘇生',
  '味方の呪文倍率スキル、増幅Lv、連続詠唱・剣と魔法',
  '信仰・吸精・魔力回復/魔力吸収・祈り等の呪文回数回復スキル（発動率がWiki本文未確認。知の扉・防御回復・10ターン回復は反映）',
  '45Fエルダー軍団の称号別内訳、14F軍隊アリ増援（カタログ注記どおり未確認）',
];

/** 味方1人分の入力（保存済みビルドを calculator で解析済みのもの） */
export interface BattleAllyInput {
  name: string;
  level: number;
  /** 現職・前職の職業名（救出・回復結界等の職業スキル判定に使う） */
  classNames: string[];
  /** 現職・前職の職業系統ID（マスター判定用。未指定なら名前のみで判定） */
  mainClassId?: string;
  subClassId?: string;
  /** キャラ別行動率（未設定項目は既定50%） */
  actionRates?: ActionRates;
  /** 保存ビルドID（行動率編集の保存先。シミュレーション自体では未使用） */
  buildId?: string;
  analysis: PuzzleAnalysis;
}

/**
 * 行動率の既定値（%）。未設定キャラ・敵（推定）に使う。
 * ブレスは範囲中央の50%、僧侶魔法は条件成立時のみ発動するため100%、
 * 魔法使い魔法50%、攻撃100%（防御は攻撃率を下げた場合のみ選ばれる）。
 */
export const DEFAULT_ACTION_RATES: Required<ActionRates> = {
  breathPct: 50,
  priestPct: 100,
  magePct: 50,
  attackPct: 100,
};

/** 行動率を正規化する（0〜100%、ブレスのみ30〜70%制限） */
export function normalizeActionRates(rates?: ActionRates): Required<ActionRates> {
  const clamp = (v: number | undefined, fallback: number, lo: number, hi: number) =>
    v == null || !Number.isFinite(v) ? fallback : Math.min(hi, Math.max(lo, v));
  return {
    breathPct: clamp(rates?.breathPct, DEFAULT_ACTION_RATES.breathPct, 30, 70),
    priestPct: clamp(rates?.priestPct, DEFAULT_ACTION_RATES.priestPct, 0, 100),
    magePct: clamp(rates?.magePct, DEFAULT_ACTION_RATES.magePct, 0, 100),
    attackPct: clamp(rates?.attackPct, DEFAULT_ACTION_RATES.attackPct, 0, 100),
  };
}

export interface BattleSimOptions {
  floor: number;
  trials: number;
  seed: number;
  maxTurns?: number;
  collectLog?: boolean;
}

export interface BattleSimResult {
  floor: number;
  trials: number;
  seed: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  /** 勝率の標準誤差（%ポイント） */
  winRateStdErrPct: number;
  avgTurns: number;
  /** キャラ別死亡率（%） */
  deathRatePct: { name: string; pct: number }[];
  /** 勝利時の味方残HP割合分布（%帯ごとの回数） */
  remainingHpBuckets: { label: string; count: number }[];
  avgRemainingHpPct: number;
  enemyNames: string[];
  log: string[];
  approximations: string[];
  unimplemented: string[];
}

// ---------- 乱数（シード再現可能） ----------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 乱数A: (40+運)%〜100%（運10以下は50%〜100%） */
function randA(rng: () => number, luk: number): number {
  const lo = luk <= 10 ? 0.5 : (40 + luk) / 100;
  return lo + rng() * (1 - lo);
}

/** 乱数B: (運-10)×2%〜100%（運10以下は0%〜100%） */
function randB(rng: () => number, luk: number): number {
  const lo = luk <= 10 ? 0 : ((luk - 10) * 2) / 100;
  return lo + rng() * (1 - lo);
}

// ---------- 戦闘員 ----------
type Side = 'ally' | 'enemy';
type BarrierKind = 'phys' | 'magic' | 'breath';

interface Combatant {
  side: Side;
  name: string;
  level: number;
  /** 隊列順（0=最前列） */
  position: number;
  maxHp: number;
  hp: number;
  atk: number;
  hit: number;
  hits: number;
  critPct: number;
  def: number;
  eva: number;
  mag: number;
  heal: number;
  mdef: number;
  additionalDamage: number;
  atkPower: number;
  critPower: number;
  magPower: number;
  physResist: number; // 倍率（1=等倍）
  magicResist: number;
  breathResist: number;
  /** 個別魔法耐性（呪文名→倍率） */
  spellResist: Record<string, number>;
  sleepResistPct: number; // 耐性%（100=無効寄り。敵マスター表記は被付与率%）
  confusionResistPct: number;
  instantDeathResistPct: number;
  base: { str: number; wis: number; spr: number; vit: number; agi: number; luk: number };
  skills: string[];
  mageSpells: string[];
  priestSpells: string[];
  spellUses: Record<string, number>;
  spellUseCaps: Record<string, number>;
  /** 劣化%（防御力・魔法防御力・回避能力がこの割合だけ減少） */
  degradationPct: number;
  breathKinds: number;
  breathUses: number;
  breathPower: number;
  actionsPerTurn: number;
  speedMult: number;
  melee: boolean;
  ranged: boolean;
  bothUse: boolean;
  meleeApt: boolean;
  rangedApt: boolean;
  sleepAttack: boolean;
  mentalAttack: boolean;
  rescue: boolean;
  defending: boolean;
  asleep: boolean;
  confused: boolean;
  shieldBarrier: boolean;
  magicBarrier: boolean;
  attackUp: boolean;
  /** 行動率（正規化済み） */
  rates: Required<ActionRates>;
  /** 救出が必ず発動するか（僧侶マスターLv70）。falseは僧侶魔法使用率で判定 */
  rescueGuaranteed: boolean;
  /** 回復結界の回復量倍率（賢者Lv70=2.0/マスター2.4。無ければ1） */
  healBarrierValue: number;
  /** このターン残り行動回数（救出消費判定用） */
  actionsLeft: number;
  actedThisTurn: boolean;
  deadAtTurnStart: boolean;
  deathCounted: boolean;
}

const MAGE_SPELLS: Record<string, { coef: number; base: number | ((lv: number) => number); range: (lv: number) => number; element: string }> = {
  マジックアロー: { coef: 0.8, base: 50, range: () => 3, element: '魔矢' },
  ファイヤーボール: { coef: 0.5, base: 50, range: (lv) => Math.floor(6 + lv / 12), element: '火炎' },
  ブリザード: {
    coef: 0.15,
    base: (lv) => (lv <= 50 ? 50 + lv : lv <= 100 ? 100 + (lv - 50) * 2 : 200),
    range: (lv) => Math.floor(8 + lv / 8),
    element: '吹雪',
  },
  サンダーボルト: { coef: 1.5, base: 100, range: () => 1, element: '稲妻' },
  ニュークリア: { coef: 0.25, base: 150, range: (lv) => Math.floor(15 + lv / 4), element: '核撃' },
};

function lvLimit(lv: number): number {
  if (lv <= 5) return 0.282;
  if (lv <= 10) return 0.422;
  if (lv <= 15) return 0.63;
  if (lv <= 20) return 0.758;
  if (lv <= 25) return 0.91;
  return 1;
}

function hasSkill(c: Combatant, needle: string): boolean {
  return c.skills.some((s) => s.includes(needle));
}

function speedMultFromSkills(skills: string[]): number {
  let m = 1;
  if (skills.some((s) => s.includes('高速行動'))) m *= 2;
  if (skills.some((s) => s.includes('先制攻撃'))) m *= 1.5;
  if (skills.some((s) => s.includes('待機攻撃'))) m *= 2 / 3;
  if (skills.some((s) => s.includes('鈍足行動'))) m *= 0.5;
  return m;
}

/** 敵マスターの特殊スキル原文から、伝説時点で有効なスキルラベルを抽出（恐ろしい以上は除外） */
function parseEnemySkills(master: EnemyMasterRecord): string[] {
  const labels: string[] = [];
  for (const segment of master.specialSkills.split('/')) {
    if (segment.includes('恐ろしい以上')) continue;
    for (const m of segment.matchAll(/\[([^\]]+)\]([^\s、/]+)/g)) {
      labels.push(`[${m[1]}]${m[2]}`);
    }
  }
  return labels;
}

function parseResistPct(text: string, key: string): number | null {
  const m = text.match(new RegExp(`${key}：([\\d.]+)%`));
  return m ? Number(m[1]) : null;
}

function parseSpellUses(spellsText: string, names: string[]): { known: string[]; uses: Record<string, number> } {
  const known: string[] = [];
  const uses: Record<string, number> = {};
  for (const name of names) {
    const idx = spellsText.indexOf(name);
    if (idx < 0) continue;
    known.push(name);
    const rest = spellsText.slice(idx + name.length, idx + name.length + 12);
    const m = rest.match(/(\d+)回/);
    uses[name] = m ? Number(m[1]) : 1;
  }
  return { known, uses };
}

const ALL_MAGE = [...Object.keys(MAGE_SPELLS), 'スリープクラウド', 'アタックアップ'];
const ALL_PRIEST = ['ヒール', 'ヒールプラス', 'フルヒール', 'パーティヒール', 'キュア', 'シールドバリア', 'マジックバリア'];

/** 魔法使い魔法（魔法Lv順）。習得Lvは 1+3×(魔法Lv-1) */
export const MAGE_SPELL_ORDER = [
  'マジックアロー', 'スリープクラウド', 'ファイヤーボール', 'ブリザード',
  'アタックアップ', 'サンダーボルト', 'ニュークリア',
];
/** 僧侶魔法（魔法Lv順）。習得Lvは 1+3×(魔法Lv-1) */
export const PRIEST_SPELL_ORDER = [
  'ヒール', 'シールドバリア', 'キュア', 'ヒールプラス',
  'マジックバリア', 'フルヒール', 'パーティヒール',
];

/**
 * 有効スキルから習得魔法と使用回数を導出する（Wiki「魔法使い／僧侶魔法一覧」）。
 * - [Lv◯]魔法使い魔法/[Lv◯]僧侶魔法: 魔法Lv◯以下を、キャラLvが習得Lv
 *   （1,4,7,10,13,16,19）に達したものだけ習得
 * - [習得]呪文名: キャラLv無関係に習得
 * - [忘却]呪文名: 習得していても使用しない
 * - [◯回]呪文名: 初期使用回数と上限を◯回に（複数あれば最大値）
 * バリア/アタックアップは回数の概念が無いため上限1として扱う（再使用は条件側で防止）。
 */
export function deriveSpells(
  skills: string[],
  level: number
): { mageSpells: string[]; priestSpells: string[]; spellUses: Record<string, number> } {
  const maxMagicLv = (kind: string) => {
    let max = 0;
    for (const label of skills) {
      const m = label.match(new RegExp(`\\[Lv(\\d+)\\]${kind}`));
      if (m) max = Math.max(max, Number(m[1]));
    }
    return max;
  };
  const learned = (order: string[], kind: string) => {
    const cap = maxMagicLv(kind);
    return order.filter((name, i) => {
      if (skills.some((x) => x.includes(`[忘却]${name}`))) return false;
      if (skills.some((x) => x.includes(`[習得]${name}`))) return true;
      return i + 1 <= cap && level >= 1 + 3 * i;
    });
  };
  const mageSpells = learned(MAGE_SPELL_ORDER, '魔法使い魔法');
  const priestSpells = learned(PRIEST_SPELL_ORDER, '僧侶魔法');
  const spellUses: Record<string, number> = {};
  for (const name of [...mageSpells, ...priestSpells]) {
    let uses = 1;
    for (const label of skills) {
      const m = label.match(new RegExp(`\\[(\\d+)回\\]${name}`));
      if (m) uses = Math.max(uses, Number(m[1]));
    }
    spellUses[name] = uses;
  }
  return { mageSpells, priestSpells, spellUses };
}

function attackMethodFlags(skills: string[]): { melee: boolean; ranged: boolean; bothUse: boolean } {
  const has = (needle: string) =>
    skills.some((s) => s.includes(needle) && !s.includes('適正'));
  return {
    melee: has('近距離攻撃'),
    ranged: has('遠距離攻撃'),
    bothUse: skills.some((s) => s.includes('遠近両用')),
  };
}

/** ブレス基本威力（Wiki表: Lv5=35〜Lv95=855。表外は補間/外挿近似） */
function breathBasePower(level: number): number {
  const table: [number, number][] = [
    [5, 35], [15, 75], [25, 135], [35, 200], [45, 280],
    [55, 370], [65, 475], [75, 585], [85, 715], [95, 855],
  ];
  if (level <= table[0][0]) return table[0][1] * (level / table[0][0]);
  for (let i = 1; i < table.length; i++) {
    if (level <= table[i][0]) {
      const [lv0, v0] = table[i - 1];
      const [lv1, v1] = table[i];
      return v0 + ((v1 - v0) * (level - lv0)) / (lv1 - lv0);
    }
  }
  // Lv95超は表への二次近似で外挿（要検証）
  return 0.0597 * level * level + 3.14 * level + 17.1;
}

function enemyCombatant(master: EnemyMasterRecord, position: number, suffix: string): Combatant {
  const lg = master.legendary;
  const skills = parseEnemySkills(master);
  const mage = parseSpellUses(master.spells, ALL_MAGE);
  const priest = parseSpellUses(master.spells, ALL_PRIEST);
  const breathKinds = master.breath ? Number(master.breath.match(/(\d+)種/)?.[1] ?? 1) : 0;
  const spellResist: Record<string, number> = {};
  for (const el of ['魔矢', '火炎', '吹雪', '稲妻', '核撃']) {
    const v = parseResistPct(master.resistances, el);
    if (v != null) spellResist[el] = v / 100;
  }
  return {
    side: 'enemy',
    name: master.name + suffix,
    level: lg.lv ?? 1,
    position,
    maxHp: lg.hp ?? 1,
    hp: lg.hp ?? 1,
    atk: lg.atk ?? 0,
    hit: lg.hit ?? 0,
    hits: Math.max(1, Math.round(lg.hits ?? 1)),
    critPct: lg.critPct ?? 0,
    def: lg.def ?? 0,
    eva: lg.eva ?? 0,
    mag: lg.mag ?? 0,
    heal: lg.heal ?? 0,
    mdef: lg.mdef ?? 0,
    additionalDamage: lg.additionalDamage ?? 0,
    atkPower: lg.atkPower ?? 1,
    critPower: lg.critPower ?? 1,
    magPower: lg.magPower ?? 1,
    physResist: (lg.physResistPct ?? 100) / 100,
    magicResist: (lg.magicResistPct ?? 100) / 100,
    breathResist: (parseResistPct(master.resistances, 'ブレス耐性') ?? 100) / 100,
    spellResist,
    sleepResistPct: parseResistPct(master.resistances, '眠り耐性') ?? 100,
    confusionResistPct: parseResistPct(master.resistances, '混乱耐性') ?? 100,
    instantDeathResistPct: parseResistPct(master.resistances, '即死耐性') ?? 100,
    base: {
      str: master.baseStats.str ?? 10,
      wis: master.baseStats.wis ?? 10,
      spr: master.baseStats.spr ?? 10,
      vit: master.baseStats.vit ?? 10,
      agi: master.baseStats.agi ?? 10,
      luk: master.baseStats.luk ?? 10,
    },
    skills,
    mageSpells: mage.known,
    priestSpells: priest.known,
    spellUses: { ...mage.uses, ...priest.uses },
    spellUseCaps: { ...mage.uses, ...priest.uses },
    degradationPct: 0,
    breathKinds,
    breathUses: breathKinds,
    breathPower: master.breathPower ?? 0,
    actionsPerTurn: skills.some((s) => s.includes('3回行動'))
      ? 3
      : skills.some((s) => s.includes('2回行動') || s.includes('連続行動'))
        ? 2
        : 1,
    speedMult: speedMultFromSkills(skills),
    ...attackMethodFlags(skills),
    meleeApt: skills.some((s) => s.includes('近距離攻撃適正')),
    rangedApt: skills.some((s) => s.includes('遠距離攻撃適正')),
    sleepAttack: skills.some((s) => s.includes('眠り攻撃')),
    mentalAttack: skills.some((s) => s.includes('精神攻撃')),
    rescue: skills.some((s) => s.includes('救出')),
    defending: false,
    asleep: false,
    confused: false,
    shieldBarrier: false,
    magicBarrier: false,
    attackUp: false,
    // 敵の行動率はマスターに無いため推定（既定値）
    rates: { ...DEFAULT_ACTION_RATES },
    rescueGuaranteed: false,
    healBarrierValue: skills.some((x) => x.includes('回復結界')) ? 2 : 1,
    actionsLeft: 0,
    actedThisTurn: false,
    deadAtTurnStart: false,
    deathCounted: false,
  };
}

function allyCombatant(input: BattleAllyInput, position: number): Combatant {
  const a = input.analysis;
  const s = a.stats;
  const skills = a.activeSkills.map((o) => o.label);
  const { mageSpells, priestSpells, spellUses } = deriveSpells(skills, input.level);
  const breathKinds = skills.filter((x) => /ブレス/.test(x) && !/結界|耐性|弱い|強い|軽減|強化|増幅/.test(x)).length;
  // ブレス威力: 本文の基本威力表（Lv別）× 体力倍率(体力/10)² × (1+ブレス威力%/100)
  const breathPower =
    breathKinds > 0
      ? breathBasePower(input.level) * Math.pow(s.vit / 10, 2) * (1 + a.breathAmpPct / 100)
      : 0;
  const cut = (needle: string) => {
    let pct = 0;
    for (const label of skills) {
      const m = label.match(new RegExp(`\\[-(\\d+(?:\\.\\d+)?)%\\]${needle}`));
      if (m) pct += Number(m[1]);
    }
    return Math.max(0.01, 1 - pct / 100);
  };
  const strong = (needle: string) => {
    let mult = 1;
    for (const label of skills) {
      const m = label.match(new RegExp(`\\[(\\d+)\\/(\\d+)\\]${needle}`));
      if (m) mult *= Number(m[1]) / Number(m[2]);
      if (label.includes(`[弱点]${needle}`)) mult *= 2;
    }
    return mult;
  };
  const spellResist: Record<string, number> = {};
  const spellNames: Record<string, string> = {
    マジックアロー: '魔矢',
    ファイヤーボール: '火炎',
    ブリザード: '吹雪',
    サンダーボルト: '稲妻',
    ニュークリア: '核撃',
  };
  for (const [spell, el] of Object.entries(spellNames)) {
    let mult = 1;
    if (skills.some((x) => x.includes(`[抵抗]${spell}`))) mult *= 2 / 3;
    if (skills.some((x) => x.includes(`[耐性]${spell}`))) mult *= 1 / 3;
    if (skills.some((x) => x.includes(`[弱点]${spell}`))) mult *= 2;
    spellResist[el] = mult;
  }
  const statusResist = (needle: string) => {
    if (skills.some((x) => x.includes(`${needle}無効`))) return 0;
    let pct = 100;
    for (const label of skills) {
      const m = label.match(new RegExp(`\\[(\\d+)\\/(\\d+)\\]${needle}`));
      if (m) pct *= Number(m[1]) / Number(m[2]);
    }
    return pct;
  };
  return {
    side: 'ally',
    name: input.name,
    level: input.level,
    position,
    maxHp: Math.max(1, Math.round(s.hp)),
    hp: Math.max(1, Math.round(s.hp)),
    atk: s.atk,
    hit: s.hitPct,
    hits: Math.max(1, Math.round(s.hits)),
    critPct: s.critPct,
    def: s.def,
    eva: s.eva,
    mag: s.mag,
    heal: s.heal,
    mdef: s.mdef,
    additionalDamage: a.additionalDamage.final,
    atkPower: 1 + a.atkAmpPct / 100,
    critPower: 1 + a.critAmpPct / 100,
    magPower: 1 + a.magAmpPct / 100,
    physResist: Math.max(0.01, 1 - a.physCutPct / 100) * strong('攻撃に強い'),
    magicResist: cut('魔法ダメージ軽減') * strong('魔法に強い'),
    breathResist: cut('ブレスダメージ軽減') * strong('ブレスに強い'),
    spellResist,
    sleepResistPct: statusResist('眠り'),
    confusionResistPct: statusResist('混乱'),
    instantDeathResistPct: statusResist('即死'),
    base: { str: s.str, wis: s.wis, spr: s.spr, vit: s.vit, agi: s.agi, luk: s.luk },
    skills,
    mageSpells,
    priestSpells,
    spellUses,
    spellUseCaps: { ...spellUses },
    degradationPct: 0,
    breathKinds: Math.min(3, breathKinds),
    breathUses: Math.min(3, breathKinds),
    breathPower,
    actionsPerTurn:
      skills.some((x) => x.includes('3回行動'))
        ? 3
        : skills.some((x) => x.includes('連続行動')) ||
            (input.classNames.some((c) => c.includes('盗賊')) && input.level >= 30)
          ? 2
          : 1,
    speedMult: speedMultFromSkills(skills),
    ...attackMethodFlags(skills),
    meleeApt: skills.some((x) => x.includes('近距離攻撃適正')),
    rangedApt: skills.some((x) => x.includes('遠距離攻撃適正')),
    sleepAttack: skills.some((x) => x.includes('眠り攻撃')),
    mentalAttack: skills.some((x) => x.includes('精神攻撃')),
    rescue:
      (input.mainClassId === 'priest' ||
        input.subClassId === 'priest' ||
        input.classNames.some((c) => c.includes('僧侶'))) &&
      input.level >= 70,
    defending: false,
    asleep: false,
    confused: false,
    shieldBarrier: false,
    magicBarrier: false,
    attackUp: false,
    rates: normalizeActionRates(input.actionRates),
    rescueGuaranteed:
      input.mainClassId != null &&
      input.mainClassId === input.subClassId &&
      input.mainClassId === 'priest' &&
      input.level >= 70,
    healBarrierValue:
      input.level >= 70 && (input.mainClassId === 'sage' || input.subClassId === 'sage')
        ? input.mainClassId === 'sage' && input.subClassId === 'sage'
          ? 2.4
          : 2
        : skills.some((x) => x.includes('回復結界'))
          ? 2
          : 1,
    actionsLeft: 0,
    actedThisTurn: false,
    deadAtTurnStart: false,
    deathCounted: false,
  };
}

// ---------- 戦闘 ----------
interface BattleState {
  allies: Combatant[];
  enemies: Combatant[];
  barriers: Record<Side, Record<BarrierKind, number>>;
  rng: () => number;
  log: string[] | null;
  turn: number;
}

function alive(list: Combatant[]): Combatant[] {
  return list.filter((c) => c.hp > 0);
}

function sideList(st: BattleState, side: Side): Combatant[] {
  return side === 'ally' ? st.allies : st.enemies;
}

function logLine(st: BattleState, text: string) {
  if (st.log && st.log.length < 400) st.log.push(text);
}

/** 狙われ率: 序数 i の重み 1/2^(i+1)、最後の2体は同率（Wiki隊列表） */
function pickTarget(st: BattleState, targets: Combatant[]): Combatant | null {
  const pool = alive(targets).sort((a, b) => a.position - b.position);
  if (pool.length === 0) return null;
  const weights = pool.map((_, i) => {
    const exp = i === pool.length - 1 && pool.length > 1 ? i : i + 1;
    return 1 / Math.pow(2, exp);
  });
  const total = weights.reduce((x, y) => x + y, 0);
  let r = st.rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** 隊列の攻撃補正（Wiki計算式表: ペナルティ×ボーナス） */
function formationMult(actor: Combatant, alliesOfActor: Combatant[]): number {
  const living = alive(alliesOfActor);
  const front = living.filter((c) => c.position < actor.position).length;
  const back = living.filter((c) => c.position > actor.position).length;
  const mixed = actor.melee && actor.ranged;
  const rangedOnly = actor.ranged && !actor.melee;
  let penalty: number;
  if (actor.bothUse) penalty = 0.8;
  else if (mixed) penalty = Math.pow(0.85, front + back);
  else if (rangedOnly) penalty = Math.pow(0.85, back);
  else penalty = Math.pow(0.85, front); // 近距離のみ・どちらも無し
  let bonus = 1;
  if (actor.meleeApt && actor.rangedApt) {
    bonus = mixed ? Math.pow(1.05, front + back) : rangedOnly ? Math.pow(1.05, front) : Math.pow(1.05, back);
  } else if (actor.meleeApt && !rangedOnly) {
    bonus = Math.pow(1.05, back);
  } else if (actor.rangedApt && (mixed || rangedOnly)) {
    bonus = Math.pow(1.05, front);
  }
  return penalty * bonus;
}

/** 劣化を反映した実効値（防御力・魔法防御力・回避能力） */
function degraded(value: number, c: Combatant): number {
  return value * (1 - c.degradationPct / 100);
}

/** 物理攻撃ヒットによる劣化（Wiki: <10%は1発0.5%、<30%は0.3%、>=30%は残装甲の0.1%） */
function applyPhysicalDegradation(target: Combatant) {
  const d = target.degradationPct;
  if (d < 10) target.degradationPct = d + 0.5;
  else if (d < 30) target.degradationPct = d + 0.3;
  else target.degradationPct = 100 - (100 - d) * (1 - 0.001);
}

/** 残装甲のn%を破壊する劣化（破壊魔法・アシッドブレス式） */
function applyArmorBreak(target: Combatant, pct: number) {
  target.degradationPct = 100 - (100 - target.degradationPct) * (1 - pct / 100);
}

/**
 * 初撃ボーナス倍率（Wiki倍率表から再構成）。
 * 攻-防x3 が 500k(k+1) 以上で 1+0.1k 倍（k=1:1000→1.1、k=10:55000→2.0、k=24:300000→3.4）。
 */
function firstStrikeBonus(atk: number, def: number): number {
  const diff = atk - def * 3;
  if (diff < 1000) return 1;
  const k = Math.floor((-500 + Math.sqrt(250000 + 2000 * diff)) / 1000);
  return 1 + 0.1 * Math.max(0, k);
}

/**
 * 追加ダメージボーナス倍率（Wiki倍率表から再構成、表の全行と一致）。
 * 同じ敵へのn発目（n>=11）、t=n-10（21発目以降は伸び半分、10発刻みで更に半分）。
 * 倍率 = (1+0.1t) × min(1+0.1t, 1+有効差/60000)。
 * 有効差 = 命中-回避x3（60000超は超過分の1/10。Wiki「60000以上は60000刻みで0.1」）。
 */
function additionalDamageBonus(hit: number, eva: number, nthHitOnTarget: number): number {
  if (nthHitOnTarget < 11) return 1;
  let t = nthHitOnTarget - 10;
  if (t > 10) {
    let eff = 10;
    let rest = t - 10;
    let scale = 0.5;
    while (rest > 0) {
      const chunk = Math.min(10, rest);
      eff += chunk * scale;
      rest -= chunk;
      scale /= 2;
    }
    t = eff;
  }
  const diff = hit - eva * 3;
  const effDiff = diff <= 60000 ? diff : 60000 + (diff - 60000) / 10;
  const mult = (1 + 0.1 * t) * Math.min(1 + 0.1 * t, 1 + effDiff / 60000);
  return Math.max(1, mult);
}

function applyBarrier(st: BattleState, target: Combatant, kind: BarrierKind, damage: number): number {
  const store = st.barriers[target.side];
  if (store[kind] > 0) {
    store[kind] -= 1;
    return damage / 3;
  }
  return damage;
}

function dealDamage(
  st: BattleState,
  target: Combatant,
  damage: number,
  kind: BarrierKind
): { dmg: number; barrierUsed: boolean } {
  const barrierUsed = st.barriers[target.side][kind] > 0;
  let dmg = applyBarrier(st, target, kind, damage);
  if (target.defending) dmg /= 2;
  // シールドバリア: 攻撃・ブレスダメージ半減 / マジックバリア: 魔法ダメージ半減
  if ((kind === 'phys' || kind === 'breath') && target.shieldBarrier) dmg *= 0.5;
  if (kind === 'magic' && target.magicBarrier) dmg *= 0.5;
  dmg = Math.max(0, Math.floor(dmg));
  target.hp = Math.max(0, target.hp - dmg);
  if (target.hp === 0) tryRescue(st, target);
  return { dmg, barrierUsed };
}

/** 回復結界: 所持者が生存している間、全ての回復量が2.0倍（マスター2.4倍） */
function healBarrierMult(st: BattleState, side: Side): number {
  return Math.max(1, ...alive(sideList(st, side)).map((c) => c.healBarrierValue));
}

function tryRescue(st: BattleState, fallen: Combatant) {
  const rescuers = alive(sideList(st, fallen.side))
    .filter((c) => c !== fallen && c.rescue && !c.asleep && c.actionsLeft > 0)
    .sort((a, b) => a.position - b.position);
  for (const r of rescuers) {
    // [僧侶Lv70]救出は僧侶魔法使用率で発動判定、マスターは必ず発動
    if (!r.rescueGuaranteed && st.rng() * 100 >= r.rates.priestPct) continue;
    const healSpell = ['フルヒール', 'ヒールプラス', 'パーティヒール', 'ヒール'].find(
      (n) => r.priestSpells.includes(n) && (r.spellUses[n] ?? 0) > 0
    );
    if (!healSpell) continue;
    r.spellUses[healSpell] -= 1;
    r.actionsLeft -= 1;
    const amount =
      healSpell === 'フルヒール'
        ? fallen.maxHp
        : (r.heal + 50) *
          randA(st.rng, r.base.luk) *
          r.magPower *
          (healSpell === 'ヒールプラス' ? 2.5 : 1) *
          healBarrierMult(st, r.side);
    fallen.hp = Math.min(fallen.maxHp, Math.max(1, Math.floor(amount)));
    logLine(st, `  ${r.name}の救出！ ${fallen.name}がHP${fallen.hp}で蘇生`);
    return;
  }
}

function statusChance(
  st: BattleState,
  basePct: number,
  target: Combatant,
  resistPct: number,
  barrierKind?: BarrierKind,
  barrierAlreadyUsed = false
): boolean {
  // 近似: 基礎率 × 耐性% × 運補正。結界が効いた攻撃は状態異常確率も1/3（Wiki結界）。
  // 混乱への結界効果はWiki不明のため、呼び出し側で barrierKind を渡さない。
  let barrierFactor = 1;
  if (barrierKind) {
    if (barrierAlreadyUsed) barrierFactor = 1 / 3;
    else if (st.barriers[target.side][barrierKind] > 0) {
      st.barriers[target.side][barrierKind] -= 1;
      barrierFactor = 1 / 3;
    }
  }
  const luckFactor = Math.max(0.05, (100 - (target.base.luk - 10) * 2) / 100);
  const pct = Math.min(95, basePct * (resistPct / 100) * luckFactor * barrierFactor);
  return st.rng() * 100 < pct;
}

function physicalAttack(st: BattleState, actor: Combatant, foes: Combatant[]) {
  const crit = st.rng() * 100 < actor.critPct;
  const form = formationMult(actor, sideList(st, actor.side));
  let total = 0;
  let hitCount = 0;
  const hitsOnTarget = new Map<Combatant, number>();
  const doubleSword = hasSkill(actor, '双剣');
  for (let i = 0; i < actor.hits; i++) {
    const target = pickTarget(st, foes);
    if (!target) break;
    // 命中精度減衰: 2撃目60%、以降×0.9（双剣は1撃遅れ）
    const decayIndex = doubleSword ? Math.max(0, i - 1) : i;
    const hitDecay = decayIndex === 0 ? 1 : 0.6 * Math.pow(0.9, decayIndex - 1);
    const evaEff =
      degraded(target.eva, target) *
      (target.asleep ? 1 / 3 : 1) *
      (0.5 + 0.5 * (target.hp / target.maxHp));
    const hitEff = actor.hit * hitDecay;
    // 近似命中率 + 最低/最高命中率（Wiki補正）
    let minHit = 5;
    if (hasSkill(actor, '命中スキル')) minHit *= 2;
    if (hasSkill(target, '回避スキル')) minHit *= 0.6;
    if (target.base.agi > 20) minHit *= Math.pow(0.88, target.base.agi - 20);
    let minEva = 5;
    if (hasSkill(target, '回避スキル')) minEva *= 0.6;
    if (target.base.agi > 20) minEva *= Math.pow(0.88, target.base.agi - 20);
    if (hasSkill(target, '見切り')) minEva = 30;
    const rawRate = hitEff + evaEff > 0 ? (hitEff / (hitEff + evaEff)) * 100 : 50;
    const rate = Math.min(100 - minEva, Math.max(minHit, rawRate));
    if (st.rng() * 100 >= rate) continue;
    hitCount += 1;
    const nthOnTarget = (hitsOnTarget.get(target) ?? 0) + 1;
    hitsOnTarget.set(target, nthOnTarget);
    // ダメージ減衰はヒット数基準: 2ヒット目まで等倍、3ヒット目から×0.9（連続攻撃で無効）
    const dmgDecay =
      hasSkill(actor, '連続攻撃') || hitCount <= 2 ? 1 : Math.pow(0.9, hitCount - 2);
    const atkRoll = actor.atk * randA(st.rng, actor.base.luk);
    const defNow = degraded(target.def, target);
    const defRoll = defNow * randA(st.rng, target.base.luk) * (crit ? 0.5 : 1);
    // 初撃ボーナス: 1撃目のみ、防御力を上回った威力部分を増幅（乱数前・劣化込みの攻防で判定）
    let atkPart = atkRoll - defRoll;
    if (i === 0 && atkPart > 0) atkPart *= firstStrikeBonus(actor.atk, defNow);
    // 追加ダメージボーナス: 同じ敵への11ヒット目以降に追加ダメージを増幅
    const addPart =
      actor.additionalDamage *
      additionalDamageBonus(actor.hit, degraded(target.eva, target), nthOnTarget);
    let dmg =
      (atkPart + addPart) *
      actor.atkPower *
      (actor.attackUp ? 1.6 : 1) *
      form *
      dmgDecay *
      target.physResist;
    if (crit) dmg *= actor.critPower;
    const dealt = dealDamage(st, target, dmg, 'phys');
    total += dealt.dmg;
    applyPhysicalDegradation(target);
    if (target.hp > 0 && actor.sleepAttack && !target.asleep) {
      if (statusChance(st, 10, target, target.sleepResistPct, 'phys', dealt.barrierUsed)) {
        target.asleep = true;
        logLine(st, `  ${target.name}は眠ってしまった`);
      }
    }
    if (target.hp > 0 && actor.mentalAttack && !target.confused) {
      if (statusChance(st, 10, target, target.confusionResistPct)) {
        target.confused = true;
        logLine(st, `  ${target.name}は混乱した`);
      }
    }
  }
  logLine(
    st,
    `${actor.name}の物理攻撃${crit ? '（必殺）' : ''}: ${hitCount}/${actor.hits}ヒット 合計${total}ダメージ`
  );
}

function magicAttack(st: BattleState, actor: Combatant, foes: Combatant[], spell: string) {
  actor.spellUses[spell] = Math.max(0, (actor.spellUses[spell] ?? 1) - 1);
  if (spell === 'スリープクラウド') {
    const range = Math.floor(12 + actor.level / 6);
    const targets = alive(foes).sort((a, b) => a.position - b.position).slice(0, range);
    let slept = 0;
    for (const t of targets) {
      if (!t.asleep && statusChance(st, 50, t, t.sleepResistPct, 'magic')) {
        t.asleep = true;
        slept += 1;
      }
    }
    logLine(st, `${actor.name}のスリープクラウド: ${slept}体が眠った`);
    return;
  }
  const def = MAGE_SPELLS[spell];
  if (!def) return;
  const range = def.range(actor.level);
  let targets: Combatant[];
  if (spell === 'マジックアロー') {
    targets = [0, 1, 2].map(() => pickTarget(st, foes)).filter((t): t is Combatant => !!t);
  } else if (spell === 'サンダーボルト') {
    const t = pickTarget(st, foes);
    targets = t ? [t] : [];
  } else {
    targets = alive(foes).sort((a, b) => a.position - b.position).slice(0, range);
  }
  const baseVal = typeof def.base === 'function' ? def.base(actor.level) : def.base;
  const addDmg = baseVal * (1 + actor.level / 20);
  let total = 0;
  for (const target of targets) {
    if (target.hp <= 0) continue;
    const rA = randA(st.rng, actor.base.luk);
    const rB = randB(st.rng, actor.base.luk);
    const mdef = degraded(target.mdef, target) * (spell === 'ニュークリア' ? 0.5 : 1);
    const body = actor.mag * rA * def.coef - mdef * rA * 0.5 + addDmg;
    const pierce = (actor.mag * 0.1 + addDmg * 0.2) * rB * (spell === 'ニュークリア' ? 1.5 : 1);
    const dmg =
      (body * lvLimit(actor.level) + pierce) *
      actor.magPower *
      target.magicResist *
      (target.spellResist[def.element] ?? 1);
    total += dealDamage(st, target, Math.max(0, dmg), 'magic').dmg;
    // 破壊魔法: 係数表は画像のため、本文例で確定できるマスター分のみ反映
    if (hasSkill(actor, '破壊魔法')) {
      const isMaster = actor.skills.some((x) => x.includes('魔法使いマスター'));
      if (isMaster && spell === 'ファイヤーボール') applyArmorBreak(target, 10);
      else if (isMaster && spell === 'マジックアロー') applyArmorBreak(target, 5);
    }
  }
  logLine(st, `${actor.name}の${spell}: 合計${total}ダメージ`);
}

function breathAttack(st: BattleState, actor: Combatant, foes: Combatant[]) {
  actor.breathUses = Math.max(0, actor.breathUses - 1);
  const range = Math.max(1, Math.floor((actor.base.vit + 1) / 2));
  const targets = alive(foes).sort((a, b) => a.position - b.position).slice(0, range);
  const strong = actor.hp / actor.maxHp >= 0.99 && st.rng() < 0.5;
  let total = 0;
  for (const target of targets) {
    // ブレス回避: 敏捷21以上のボーナス近似
    const evadePct = target.base.agi > 20 ? Math.min(50, (target.base.agi - 20) * 2) : 0;
    if (st.rng() * 100 < evadePct) continue;
    const dmg =
      actor.breathPower *
      randB(st.rng, actor.base.luk) *
      (actor.hp / actor.maxHp) *
      (strong ? 1.8 : 1) *
      target.breathResist;
    total += dealDamage(st, target, dmg, 'breath').dmg;
  }
  logLine(st, `${actor.name}の${strong ? '強烈な' : ''}ブレス: 合計${total}ダメージ`);
}

type PriestPlan =
  | { spell: 'キュア'; target: Combatant }
  | { spell: 'パーティヒール' }
  | { spell: 'フルヒール' | 'ヒールプラス' | 'ヒール'; target: Combatant }
  | { spell: 'シールドバリア' | 'マジックバリア' };

/**
 * 僧侶魔法の使用条件と優先順位（Wiki戦闘データ・魔法一覧）。
 * キュア（眠り/混乱の味方がいる）> 回復 > バリア（未使用時のみ、シールド優先）。
 * 回復: フルヒールはHP50%以下の味方がいる場合、それ以外は70%以下。
 * 該当者が複数ならパーティヒール、1人ならヒールプラス/フルヒール優先。
 * 全員70%以上でも全体的に満遍なく減っていればパーティヒールを使うことがある
 * （条件詳細はWiki未明記のため、生存者全員負傷かつ平均残HP80%以下で近似）。
 * 条件を満たさなければ null（僧侶魔法は使用しない）。
 */
function planPriest(st: BattleState, actor: Combatant): PriestPlan | null {
  const friends = alive(sideList(st, actor.side));
  const usable = (n: string) => actor.priestSpells.includes(n) && (actor.spellUses[n] ?? 0) > 0;
  const afflicted = friends
    .filter((c) => c.asleep || c.confused)
    .sort((a, b) => a.position - b.position)[0];
  if (afflicted && usable('キュア')) return { spell: 'キュア', target: afflicted };
  const hurt = friends.filter((c) => c.hp / c.maxHp <= 0.7);
  const critical = friends.filter((c) => c.hp / c.maxHp <= 0.5);
  const worst = [...friends].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  if (hurt.length >= 2 && usable('パーティヒール')) return { spell: 'パーティヒール' };
  if (critical.length >= 1 && usable('フルヒール')) {
    return {
      spell: 'フルヒール',
      target: [...critical].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0],
    };
  }
  if (hurt.length >= 1 && usable('ヒールプラス')) return { spell: 'ヒールプラス', target: worst };
  if (hurt.length >= 1 && usable('ヒール')) return { spell: 'ヒール', target: worst };
  if (hurt.length >= 1 && usable('パーティヒール')) return { spell: 'パーティヒール' };
  if (
    usable('パーティヒール') &&
    friends.length > 1 &&
    friends.every((c) => c.hp < c.maxHp) &&
    friends.reduce((x, c) => x + c.hp / c.maxHp, 0) / friends.length <= 0.8
  ) {
    return { spell: 'パーティヒール' };
  }
  // バリア: 誰か1回使えば戦闘中永続。シールドバリアがマジックバリアより優先
  const party = sideList(st, actor.side);
  if (actor.priestSpells.includes('シールドバリア') && !party.some((c) => c.shieldBarrier)) {
    return { spell: 'シールドバリア' };
  }
  if (actor.priestSpells.includes('マジックバリア') && !party.some((c) => c.magicBarrier)) {
    return { spell: 'マジックバリア' };
  }
  return null;
}

function priestAction(st: BattleState, actor: Combatant, plan: PriestPlan) {
  const friends = alive(sideList(st, actor.side));
  const healAmount = (mult: number) =>
    Math.floor(
      (actor.heal + 50) *
        randA(st.rng, actor.base.luk) *
        actor.magPower *
        mult *
        healBarrierMult(st, actor.side)
    );
  switch (plan.spell) {
    case 'キュア': {
      actor.spellUses['キュア'] -= 1;
      // 眠りと混乱の両方なら、治るのはどちらか片方（ランダム）
      if (plan.target.asleep && plan.target.confused) {
        if (st.rng() < 0.5) plan.target.asleep = false;
        else plan.target.confused = false;
      } else if (plan.target.asleep) plan.target.asleep = false;
      else plan.target.confused = false;
      logLine(st, `${actor.name}のキュア: ${plan.target.name}が回復`);
      return;
    }
    case 'パーティヒール': {
      actor.spellUses['パーティヒール'] -= 1;
      for (const c of friends) c.hp = Math.min(c.maxHp, c.hp + healAmount(1));
      logLine(st, `${actor.name}のパーティヒール`);
      return;
    }
    case 'フルヒール': {
      actor.spellUses['フルヒール'] -= 1;
      plan.target.hp = plan.target.maxHp;
      logLine(st, `${actor.name}のフルヒール: ${plan.target.name}全回復`);
      return;
    }
    case 'ヒールプラス':
    case 'ヒール': {
      actor.spellUses[plan.spell] -= 1;
      plan.target.hp = Math.min(
        plan.target.maxHp,
        plan.target.hp + healAmount(plan.spell === 'ヒールプラス' ? 2.5 : 1)
      );
      logLine(st, `${actor.name}の${plan.spell}: ${plan.target.name}を回復`);
      return;
    }
    case 'シールドバリア': {
      for (const c of sideList(st, actor.side)) c.shieldBarrier = true;
      logLine(st, `${actor.name}のシールドバリア`);
      return;
    }
    case 'マジックバリア': {
      for (const c of sideList(st, actor.side)) c.magicBarrier = true;
      logLine(st, `${actor.name}のマジックバリア`);
      return;
    }
  }
}

/** 防御行動: 被ダメージ1/2＋ブレス/魔法回数回復・防御結界・劣化修復（Wiki防御行動） */
function defendAction(st: BattleState, actor: Combatant) {
  actor.defending = true;
  if (actor.breathKinds > 0) actor.breathUses += 1; // 1種類・1回分（上限なし）
  if (hasSkill(actor, '防御回復')) {
    const recoverable = Object.keys(actor.spellUses).filter(
      (n) => actor.spellUses[n] < (actor.spellUseCaps[n] ?? 1)
    );
    if (recoverable.length > 0) {
      const name = recoverable[Math.floor(st.rng() * recoverable.length)];
      actor.spellUses[name] += 1;
    }
  }
  for (const [needle, kind] of [
    ['防御結界(物理)', 'phys'],
    ['防御結界(魔法)', 'magic'],
    ['防御結界(ブレス)', 'breath'],
  ] as [string, BarrierKind][]) {
    if (hasSkill(actor, needle)) st.barriers[actor.side][kind] += 1; // 加算ルール
  }
  repairDegradation(st, actor);
  logLine(st, `${actor.name}は防御した`);
}

/** 劣化修復機能Lv◯: Lv%〜3Lv%回復（最高Lvのみ、修復機能強化で増量） */
function repairDegradation(st: BattleState, actor: Combatant) {
  let maxLv = 0;
  let enhancePct = 0;
  for (const s of actor.skills) {
    const m = s.match(/劣化修復機能Lv(\d+)/);
    if (m) maxLv = Math.max(maxLv, Number(m[1]));
    const e = s.match(/\[\+(\d+(?:\.\d+)?)%\]修復機能強化/);
    if (e) enhancePct += Number(e[1]);
  }
  if (maxLv <= 0 || actor.degradationPct <= 0) return;
  const amount = (maxLv + st.rng() * 2 * maxLv) * (1 + enhancePct / 100);
  actor.degradationPct = Math.max(0, actor.degradationPct - amount);
}

type ActionChoice =
  | { kind: 'breath' | 'physical' | 'defend' }
  | { kind: 'priest'; plan: PriestPlan }
  | { kind: 'mage'; spell: string };

/**
 * 行動選択: キャラ別行動率で優先順位順に判定する（Wiki行動の優先順位）。
 * ブレス（30〜70%）> 僧侶魔法 > 魔法使い魔法 > 物理 > 防御。
 * 例: 全50%ならブレス1/2・僧侶1/4・魔法1/8・物理1/16・防御1/16。
 * ブレス/魔法は使用回数が残っていない場合、僧侶魔法は使用条件を
 * 満たさない場合はその段を飛ばして次の優先順位へ落とす。
 * 魔法使い魔法の選択は使用可能な呪文を魔法Lv順に並べ、
 * 重み1:3:5:…（後から覚えるものほど使いやすい）で選ぶ。
 * アタックアップはPT内で使用済みなら候補から外す。
 */
function chooseAction(st: BattleState, actor: Combatant): ActionChoice {
  const rates = actor.rates;
  if (actor.breathKinds > 0 && actor.breathUses > 0 && st.rng() * 100 < rates.breathPct) {
    return { kind: 'breath' };
  }
  if (!actor.confused && actor.priestSpells.length > 0) {
    const plan = planPriest(st, actor);
    if (plan && st.rng() * 100 < rates.priestPct) return { kind: 'priest', plan };
  }
  const partyAttackUp = sideList(st, actor.side).some((c) => c.attackUp);
  const usableMage = MAGE_SPELL_ORDER.filter(
    (n) =>
      actor.mageSpells.includes(n) &&
      (actor.spellUses[n] ?? 0) > 0 &&
      !(n === 'アタックアップ' && (partyAttackUp || actor.confused))
  );
  if (usableMage.length > 0 && st.rng() * 100 < rates.magePct) {
    const weights = usableMage.map((_, i) => 2 * i + 1);
    let r = st.rng() * weights.reduce((x, y) => x + y, 0);
    for (let i = 0; i < usableMage.length; i++) {
      r -= weights[i];
      if (r <= 0) return { kind: 'mage', spell: usableMage[i] };
    }
    return { kind: 'mage', spell: usableMage[usableMage.length - 1] };
  }
  if (st.rng() * 100 < rates.attackPct) return { kind: 'physical' };
  return { kind: 'defend' };
}

function runBattle(
  allyInputs: BattleAllyInput[],
  enemyMasters: { master: EnemyMasterRecord; count: number }[],
  rng: () => number,
  maxTurns: number,
  collectLog: boolean
): { outcome: 'win' | 'lose' | 'draw'; turns: number; allies: Combatant[]; log: string[] } {
  const allies = allyInputs.map((input, i) => allyCombatant(input, i));
  const enemies: Combatant[] = [];
  let pos = 0;
  for (const { master, count } of enemyMasters) {
    for (let i = 0; i < count; i++) {
      enemies.push(enemyCombatant(master, pos++, count > 1 ? `${String.fromCharCode(65 + i)}` : ''));
    }
  }
  const st: BattleState = {
    allies,
    enemies,
    barriers: {
      ally: { phys: 0, magic: 0, breath: 0 },
      enemy: { phys: 0, magic: 0, breath: 0 },
    },
    rng,
    log: collectLog ? [] : null,
    turn: 0,
  };

  // [戦術]知の扉: 味方全員の全呪文の初期使用回数を上限無視で+1
  for (const party of [allies, enemies]) {
    if (party.some((c) => hasSkill(c, '知の扉'))) {
      for (const c of party) {
        for (const name of Object.keys(c.spellUses)) c.spellUses[name] += 1;
      }
    }
  }

  for (let turn = 1; turn <= maxTurns; turn++) {
    st.turn = turn;
    logLine(st, `--- ${turn}ターン目 ---`);
    // 10ターン目に呪文使用回数+1回復
    if (turn === 10) {
      for (const c of [...allies, ...enemies]) {
        for (const name of Object.keys(c.spellUses)) {
          c.spellUses[name] = Math.min(c.spellUseCaps[name] ?? 1, c.spellUses[name] + 1);
        }
      }
    }
    // 自動結界Lv◯: ◯ターン目に◯枚（近似解釈）
    for (const c of [...allies, ...enemies]) {
      if (c.hp <= 0) continue;
      for (const [needle, kind] of [
        ['物理結界Lv', 'phys'],
        ['魔法結界Lv', 'magic'],
        ['ブレス結界Lv', 'breath'],
      ] as [string, BarrierKind][]) {
        for (const s of c.skills) {
          const m = s.match(new RegExp(`${needle}(\\d+)`));
          if (m && Number(m[1]) === turn) {
            const store = st.barriers[c.side];
            store[kind] = Math.max(store[kind], Number(m[1]));
          }
        }
      }
    }
    for (const c of [...allies, ...enemies]) {
      c.defending = false;
      c.actedThisTurn = false;
      c.deadAtTurnStart = c.hp <= 0;
      let actions = c.actionsPerTurn;
      if (hasSkill(c, '重装') && !hasSkill(c, '重装無効') && turn % 2 === 0) actions = 0;
      if (hasSkill(c, 'まどろみ') && turn % 3 !== 0) actions = 0;
      c.actionsLeft = c.hp > 0 ? actions : 0;
    }

    // 行動順決定: 行動ごとに速度を振る
    interface Queued {
      actor: Combatant;
      speed: number;
    }
    const queue: Queued[] = [];
    for (const c of [...allies, ...enemies]) {
      for (let i = 0; i < c.actionsLeft; i++) {
        queue.push({ actor: c, speed: c.base.agi * randB(rng, c.base.luk) * c.speedMult });
      }
    }
    queue.sort((a, b) => b.speed - a.speed);

    for (const { actor } of queue) {
      if (alive(enemies).length === 0 || alive(allies).length === 0) break;
      if (actor.hp <= 0 || actor.deadAtTurnStart) continue;
      if (actor.actionsLeft <= 0) continue;
      actor.actionsLeft -= 1;
      actor.actedThisTurn = true;
      if (actor.asleep) {
        // 自身の行動を消費して起床判定
        if (rng() * 100 < 60 + (actor.base.luk - 10) * 0.75) {
          actor.asleep = false;
          logLine(st, `${actor.name}は目を覚ました`);
        } else {
          logLine(st, `${actor.name}は眠っている`);
        }
        continue;
      }
      // 混乱時: 物理は敵味方両方（自分含む）、魔法は味方のみ（自分含む）、ブレス無影響
      const foes = actor.confused
        ? [...allies, ...enemies]
        : actor.side === 'ally'
          ? enemies
          : allies;
      const choice = chooseAction(st, actor);
      if (choice.kind === 'defend') {
        defendAction(st, actor);
      } else if (choice.kind === 'breath') {
        breathAttack(st, actor, foes);
      } else if (choice.kind === 'priest') {
        priestAction(st, actor, choice.plan);
      } else if (choice.kind === 'mage' && choice.spell === 'アタックアップ') {
        actor.spellUses['アタックアップ'] = Math.max(
          0,
          (actor.spellUses['アタックアップ'] ?? 1) - 1
        );
        // PT全体の物理ダメージ1.6倍・戦闘中永続（使用者が倒れても継続）
        for (const c of sideList(st, actor.side)) c.attackUp = true;
        logLine(st, `${actor.name}のアタックアップ`);
      } else if (choice.kind === 'mage') {
        const targets = actor.confused ? sideList(st, actor.side) : foes;
        magicAttack(st, actor, targets, choice.spell);
      } else {
        physicalAttack(st, actor, foes);
      }
    }

    // ターン終了: 回復能力・全体回復（近似: スキル%をそのまま適用）
    for (const c of [...allies, ...enemies]) {
      if (c.hp <= 0) continue;
      for (const s of c.skills) {
        const rec = s.match(/\[(\d+(?:\.\d+)?)%\]回復能力/);
        if (rec) c.hp = Math.min(c.maxHp, c.hp + Math.floor((c.maxHp * Number(rec[1])) / 100));
        const all = s.match(/\[(\d+(?:\.\d+)?)%\]全体回復/);
        if (all) {
          for (const f of alive(sideList(st, c.side))) {
            f.hp = Math.min(f.maxHp, f.hp + Math.floor((c.heal * Number(all[1])) / 100));
          }
        }
      }
      if (hasSkill(c, '自動劣化修復')) repairDegradation(st, c);
      if (c.confused && rng() < 0.5) c.confused = false;
    }

    if (alive(enemies).length === 0) return { outcome: 'win', turns: turn, allies, log: st.log ?? [] };
    if (alive(allies).length === 0) return { outcome: 'lose', turns: turn, allies, log: st.log ?? [] };
  }
  return { outcome: 'draw', turns: maxTurns, allies, log: st.log ?? [] };
}

/** バベル指定階層の敵編成（公式カタログ） */
export function babelFloorEnemies(floor: number): { master: EnemyMasterRecord; count: number }[] {
  const record = createBabelCatalogRecord();
  const entry = record.floors.find((f) => f.floor === floor);
  if (!entry) return [];
  const masterMap = new Map(BABEL_ENEMY_MASTER.map((m) => [m.name, m]));
  const out: { master: EnemyMasterRecord; count: number }[] = [];
  for (const slot of entry.enemies) {
    const master = masterMap.get(slot.masterName ?? slot.name);
    if (master) out.push({ master, count: slot.count ?? 1 });
  }
  return out;
}

export function runBattleMonteCarlo(
  allyInputs: BattleAllyInput[],
  options: BattleSimOptions
): BattleSimResult {
  const trials = Math.max(1, Math.min(10000, Math.floor(options.trials)));
  const maxTurns = options.maxTurns ?? 20;
  const enemyMasters = babelFloorEnemies(options.floor);
  const rng = mulberry32(options.seed);
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let turnSum = 0;
  const deathCounts = allyInputs.map(() => 0);
  const buckets = [
    { label: '0-25%', count: 0 },
    { label: '25-50%', count: 0 },
    { label: '50-75%', count: 0 },
    { label: '75-100%', count: 0 },
  ];
  let remainingSum = 0;
  let log: string[] = [];
  for (let i = 0; i < trials; i++) {
    const result = runBattle(allyInputs, enemyMasters, rng, maxTurns, Boolean(options.collectLog) && i === 0);
    if (i === 0) log = result.log;
    turnSum += result.turns;
    if (result.outcome === 'win') wins += 1;
    else if (result.outcome === 'lose') losses += 1;
    else draws += 1;
    result.allies.forEach((c, idx) => {
      if (c.hp <= 0) deathCounts[idx] += 1;
    });
    const totalMax = result.allies.reduce((x, c) => x + c.maxHp, 0);
    const totalHp = result.allies.reduce((x, c) => x + c.hp, 0);
    const pct = totalMax > 0 ? (totalHp / totalMax) * 100 : 0;
    remainingSum += pct;
    if (result.outcome === 'win') {
      const b = pct < 25 ? 0 : pct < 50 ? 1 : pct < 75 ? 2 : 3;
      buckets[b].count += 1;
    }
  }
  const winRate = wins / trials;
  return {
    floor: options.floor,
    trials,
    seed: options.seed,
    wins,
    losses,
    draws,
    winRate,
    winRateStdErrPct: Math.sqrt((winRate * (1 - winRate)) / trials) * 100,
    avgTurns: turnSum / trials,
    deathRatePct: allyInputs.map((input, i) => ({
      name: input.name,
      pct: (deathCounts[i] / trials) * 100,
    })),
    remainingHpBuckets: buckets,
    avgRemainingHpPct: remainingSum / trials,
    enemyNames: enemyMasters.map(({ master, count }) => `${master.name}×${count}`),
    log,
    approximations: BATTLE_SIM_APPROXIMATIONS,
    unimplemented: BATTLE_SIM_UNIMPLEMENTED,
  };
}
