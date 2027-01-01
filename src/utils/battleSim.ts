/**
 * 伝説バベル1階層 戦闘シミュレーター（モンテカルロ）。
 * 精密化第1段（2026-12-26）: 初撃/追加ダメージボーナス、劣化、隊列補正、
 * ブレス威力表、防御時回復、ヒット数基準のダメージ減衰、結界の状態異常1/3、
 * 混乱標的への自分包含をWiki本文準拠で反映。
 * 精密化第2段（2026-12-26）: キャラ別行動率（ブレス30〜70%制限・防御選択）、
 * 僧侶魔法の使用条件（キュア>回復>バリア）、習得魔法の実データ化
 * （[Lv◯]魔法使い/僧侶魔法・[習得]/[忘却]/[◯回]スキルから導出、
 * 魔法使い魔法の選択重み1:3:5:…、バリア半減・アタックアップ1.6倍のPT全体化）。
 * 精密化第3段（2026-12-26）: 追撃・反撃・再攻撃・二天一流、かばう・
 * パリィ・大盾・食いしばり、吸収能力、即時キュア、回復結界の適用範囲拡大。
 * 出典追加: Wiki「魔法使い／僧侶魔法一覧」「スキル発動率一覧」。
 * 精密化第4段（2026-12-26）: 蘇生系（即時蘇生・デスマーチ・活性蘇生・
 * ネクロマンサー・リザレクション・エレナの娘・瞬間蘇生・強制蘇生・黒の王）、
 * 先制／特殊攻撃（光の斬撃・招雷・熱風・アンチ・ヒーリング・絶対零度・
 * 核爆弾・アシッドブレス・先制ブレス・ターン指定魔法）、種族特効・
 * ブースト・激闘・不屈・覚醒・指揮等の戦闘中補正、ターン終了時発動順
 * （HPダメージ→回復→ステータス上昇→蘇生）、核の戦闘中効果
 * （幸せのウサギ・隠れ身・加速・シフトアップ・毒の刃）、
 * ゾーン・激昂・怒り・タフネス・トランス系のターン終了時上昇。
 * 出典追加: Wiki「スキル発動率一覧」「攻撃系スキル」「メモ帳」
 * （リザレクションの発動ターン・隠れ身の効果量・上昇系の概要）。
 *
 * 出典: Wiki「戦闘データ」https://wikiwiki.jp/guildmono2/%E6%88%A6%E9%97%98%E3%83%87%E3%83%BC%E3%82%BF
 * （2026-12-26照合）。Wikiは二次情報で、実機と食い違う場合は実機優先。
 *
 * Wiki本文で確認できた仕様はそのまま実装し、未確認部分は「近似」として
 * BATTLE_SIM_APPROXIMATIONS / BATTLE_SIM_UNIMPLEMENTED で明示する。
 * 行動速度・ブレス回避率は敵マスター照合で確定。命中・回避判定、物理・
 * 魔法・ブレスダメージ、眠り・混乱付与率、破壊魔法劣化係数、魔法回復量
 * 特殊攻撃（光の斬撃・アンチ・ヒーリング）、連続詠唱・剣と魔法、信仰は
 * Wiki画像式・本文をユーザーが色情報付きで提供した確定式（2026-12-27）。
 * 格闘攻撃の攻撃力式は calculator.ts 側で既に同形であることを確認済み
 * （素の値×才能/無能×成長＋[+◯]アップ）×格闘スキル＋変換加算、
 * 全体倍率（[◯倍]/[半減]/[◯/◯]）は最後に適用。
 * 確定式・検証経緯（UI表示からは整理済み）:
 * - 行動速度: 敏捷²×乱数B×速度補正スキル倍率（敵マスター254件と全件一致。複数所持時は乗算近似）
 * - 命中・回避: 命中精度×乱数A×攻撃回数補正−回避能力×乱数A×残りHP補正(0.5×(1+残HP/最大HP))±限界値補正
 * - 物理ダメージ: [{攻撃力×乱数A−防御力×(乱数A−必殺時0.5)}×初撃ボーナス+追加ダメージ×貫通耐性スキル×追加ダメージボーナス]×与ダメージ補正×被ダメージ補正
 * - 魔法ダメージ: [{魔法攻撃力×乱数A×呪文係数−魔法防御力×乱数A×(ニュークリア時0.5)+呪文基本値×(1+Lv/20)}×Lv制限+{魔法攻撃力×0.1+呪文基本値×(1+Lv/20)×0.2}×乱数B×(ニュークリア時1.5)]×与ダメージ補正×被ダメージ補正
 * - 破壊魔法の劣化: 100−(100−劣化量)×(100−破壊魔法係数)/100（マジックアロー3/5、他6/10）
 * - 信仰: 魔法使用時、精神×1.0%の確率で残り回数を消費しない
 * 推測値を確定仕様として扱わないこと。
 */
import { BABEL_ENEMY_MASTER, createBabelCatalogRecord } from '../data/babelCatalog';
import { RACES } from '../data/characters';
import type { EnemyMasterRecord } from '../types/dungeon';
import type { ActionRates, PuzzleAnalysis } from '../types';

export const BATTLE_SIM_APPROXIMATIONS: string[] = [
  '敵の行動率は敵マスターに無いため推定（ブレス50%・僧侶100%・魔法50%・攻撃100%）',
  '呪文倍率ロールの分布形は対数一様（上限^乱数）で近似',
  'ブレス基本威力のLv95超は二次近似外挿（敵ブレスの乱数幅差は未反映）',
  '種族スキルのうち効果未確認・未実装分（学習能力・君臨・応援・集中詠唱・体当たり・反射回復・魔力分解・弱者狙い・先手必勝・飛翔等）は未反映',
  '発動率上昇スキル（到達者・継承者・超越者・森の民）は未反映（ウサギは生存者数で近似）',
  '種族特効は物理攻撃と光の斬撃に適用（味方分類は種族データから導出。複数特効は乗算で近似）',
  '必殺魔法の魔法防御無視は物理必殺と同型の近似（防御乱数−0.5）',
  '呪文回数回復（祈り・魔力吸収・吸精）はWiki準拠。祈りの複数所持時の重複判定、魔力吸収・吸精の割り込み物理での発動は未確認のため、それぞれ所持者ごと・物理行動ごとに判定する近似。魔力吸収マスターの眠り付与は基本式＋眠り耐性・結界1/3で近似',
  '増幅系は発動後に所持者が倒れても消えない永続バフ（Wiki）。発動ターン開始時の生存時のみ発動する点は未確認。祝福等の発動者は同倍率時に敏捷が最も低い所持者で近似（46F実機でシードラゴンAが発動したことに合わせた解釈、未確認）',
  '眠りの上限補正・Lv比上限・被弾起床率は未確認。結界の混乱軽減は未適用',
  '結界は1行動につき各種1回だけ消費し、その行動の全ヒット・全対象に1/3軽減が効く（Wiki「その攻撃で受けるダメージを1/3」＋実機知見）。結界Lv◯・フィールド系はWiki準拠（◯ターン目に◯枚／1ターン目に10枚、残り回数が多い場合は発動しない上書き）。多重防御結界の多重分は未反映',
  'シールドバリア・マジックバリアは回数制限なし・戦闘中永続（Wiki防御系スキル・戦闘データ）。敵の必殺率・必殺威力は敵マスターの伝説列どおりで、必殺時は見出しに（必殺）と表示',
  '鉄壁・保護・守護は所持者より後列の生存者への軽減で、複数所持時は最強の1件のみ（重ね掛け未確認）',
  '見破りの重ね掛け・一撃必殺の加算位置は未確認（倍率は職業スキル定義どおり）',
  '僧侶魔法の条件不成立時は行動を消費せず次の優先順位へ落とす解釈',
  'パーティヒールはHP70%以下が複数で使用。全員70%以上でも全体的に満遍なく減っていれば使うことがある（Wiki）が数値条件は未明記のため、その分は「生存者全員が負傷し平均残HP80%以下」で近似',
  'パーティヒール救出は倒れた全員をまとめて蘇生し生存者も回復する全体効果、キュアはパーティ全員の状態異常を1人1つまで治す（Wiki魔法一覧・即時キュアも同じ）。救出で使う回復魔法の選択順はWiki未明記のため、全体救出が成立するパーティヒール優先で近似',
  '追撃・反撃・再攻撃の連携は一部（反撃→反撃、魔剣術等）を手がかり不足のため繋がず近似',
  'かばう率は60%、マジックアロー/サンダーボルトへは5%で近似',
  'パリィ・大盾の受け止めは1撃目のダメージ後に残り連続攻撃を中断する解釈',
  'ブーストは物理・魔法攻撃のみ（Wiki）でブレスには未適用。光の斬撃への適用可否は未確認のため未適用',
  '指揮・単騎突撃・王者の咆哮は物理威力のみ、魔力結界は魔法威力1.3倍（いずれも所持者生存中のみ有効）。覚醒・不屈・激闘の適用範囲は未確認のため全攻撃に適用し、激闘の上限は無制限',
  '連続詠唱・剣と魔法でブレスが選ばれた場合の挙動はWiki未確認のため単独行動とする近似',
  '光の斬撃・アンチ・ヒーリングの初撃判定と光の斬撃の連続ヒット数え方は近似',
  '吸収能力は物理攻撃とアンチ・ヒーリングのみ（Wiki）で魔法・ブレスには未適用。上限は20+4×Lv%、回復結界は全ての回復量に適用する解釈',
  '二天一流の構え解除・連続行動中断の細部は近似（倒せなかった物理行動で解除）',
  '活性蘇生は初回のみ反映（2回目以降の思い出し率・デメリット無効は未反映）',
  'リザレクションは生存時のみ発動、蘇生順（ネクロ→リザ→即時蘇生）は近似',
  '先制行動は敏捷順・追撃反撃なし、招雷等は9体・絶対零度はブリザード範囲で近似',
  'ゾーン・激昂・怒り・タフネス・トランス系の大幅上昇量は近似（上限99%、タフネスは最大HPのみ）',
  '加速の追加ダメージ換算と毒の刃の初回ヒット判定は近似（ウサギ補正は未適用）',
  '隠れ身はブレス回避・必殺威力+30%反映。エレナの娘の蘇生対象は死亡味方の最前列で近似',
];

export const BATTLE_SIM_UNIMPLEMENTED: string[] = [
  '神獣の加護（発動条件未確認のため未実装）',
  '格闘戦の専用仕様',
  '魔造生物の核（ハッピーラビット／オメガ以外は未対応）',
  '山崩し・ドラゴンスイング・魔剣術・生贄の儀等の特殊攻撃',
  '石化（保留）・暴走・吸血衝動',
  '45Fエルダー軍団の称号別内訳、14F軍隊アリ増援',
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
  /** 種族ID（種族Lv50/99スキルの付与判定用。固有NPCは未指定） */
  raceId?: string;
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

/**
 * 動的生成する正規表現のキャッシュ。スキル名等を埋め込んだパターンは
 * 種類が有限で、毎回 new RegExp するとコンパイルが支配的になる
 * （1000回試行の計測で全体の約1/3）。g/y フラグ付きは lastIndex の
 * 状態を持つためキャッシュ対象にしない（現状の動的パターンに無し）。
 */
const regexCache = new Map<string, RegExp>();
function cachedRegExp(source: string): RegExp {
  let re = regexCache.get(source);
  if (!re) {
    re = new RegExp(source);
    regexCache.set(source, re);
  }
  return re;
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
  /** 追加ダメージ基本値（パリィ・大盾の成功率計算用） */
  additionalDamageBase: number;
  /** 被反撃率%（敵マスターの特殊耐性。100=通常、0=反撃無効相当） */
  counterResistPct: number;
  /** 二天一流の構え状態（ターン内で敵を倒すと構え直す） */
  nitenStance: boolean;
  atkPower: number;
  critPower: number;
  magPower: number;
  /** 呪文倍率[◯倍]呪文名の上限（呪文名→上限倍率。ロールは1〜上限） */
  spellMultCaps: Record<string, number>;
  /** [術者Lv99]必殺魔法（呪文攻撃で必殺が発動する） */
  critMagic: boolean;
  physResist: number; // 倍率（1=等倍）
  /** 貫通耐性スキル倍率（追加ダメージ部分にのみ掛かる。1=等倍、0=無効） */
  pierceResist: number;
  /** 必殺耐性倍率（必殺時の被ダメージ補正。1=等倍） */
  critResist: number;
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
  /** [秘法剣士Lv30]剣と魔法（連続行動: 物理＋魔法） */
  swordMagic: boolean;
  /** [賢者Lv30]連続詠唱（連続行動: 魔法×2） */
  continuousCast: boolean;
  /** 破壊魔法: null=なし（魔法使いLv70未満）、false=Lv70、true=マスターLv70 */
  destructionMaster: boolean | null;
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
  /** 種族分類（人型/魔物/不死/竜族/神魔。味方は種族データから導出） */
  category: string;
  /** 激昂補正前の攻撃回数 */
  baseHits: number;
  /** 加速の累計ヒット数（[機械Lv50]加速） */
  accelHits: number;
  /** ターン終了時上昇の累計%（ゾーン=命中/回避、激昂=攻撃回数/速度、
   *  タフネス=最大HP、怒り=攻撃/防御、トランス=魔法攻撃/速度） */
  buffZone: number;
  buffGekkou: number;
  buffTough: number;
  buffAnger: number;
  buffTrance: number;
  /** 激闘値%（[剣士Lv70]激闘） */
  gekitouPct: number;
  /** このターン覚醒しているか（[魔族Lv99]覚醒、攻撃威力2.0倍） */
  awakened: boolean;
  /** このターン王者の咆哮が発動しているか（PT全体攻撃1.6倍） */
  roarActive: boolean;
  /** 幸せのウサギ所持の味方の数（自分以外。発動率上昇判定用） */
  rabbitBoosts: number;
  /** [戦術]強制蘇生を使ったか（戦闘中1回だけ即時蘇生100%） */
  forcedReviveUsed: boolean;
  /** 最初の即時蘇生を終えたか（活性蘇生の確定思い出し判定用） */
  instantReviveDone: boolean;
  /** タフネス補正前の最大HP */
  baseMaxHp: number;
  actedThisTurn: boolean;
  deadAtTurnStart: boolean;
  deathCounted: boolean;
  /**
   * スキル判定キャッシュ（高速化用）。skills は戦闘中に変わらないため、
   * テンプレートから複製した戦闘員同士で Map を共有して試行をまたいで再利用する
   */
  /** 自動結界・増幅・ターン終了効果の事前解析（毎ターンのラベル走査回避） */
  autoBarriers: { turn: number; kind: BarrierKind }[];
  amplifyEvents: {
    turn: number;
    type: 'magic' | 'element' | 'breath';
    mult: number;
    labelName: string;
    elementKey?: string;
    spellName?: string;
  }[];
  hpDamagePcts: number[];
  turnEndHeals: { kind: 'rec' | 'all'; pct: number }[];
  skillCache: Record<string, boolean>;
  baseSkillCache: Record<string, string | undefined>;
  skillRateCache: Record<string, number>;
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

/**
 * 基本能力値21以上ボーナス（Wiki「基本能力値一覧」確定）:
 * 力→攻撃の威力・知恵→魔法の威力・運→必殺の威力は 1.04^(値−20)、
 * 体力→攻撃に強い・精神→魔法に強いは 0.96^(値−20)。値20以下は等倍。
 * 敵はマスターの威力・耐性値に反映済みのため味方のみに適用する。
 */
function basePowerBonus(v: number): number {
  return v > 20 ? Math.pow(1.04, v - 20) : 1;
}
function baseResistBonus(v: number): number {
  return v > 20 ? Math.pow(0.96, v - 20) : 1;
}

/**
 * 威力倍率 = (1+[±◯%]◯◯威力の増減 合計/100) × [◯倍]◯◯威力の積。
 * 有効スキルラベルから集計する（calculator の ampPct は両者を%換算で
 * 混ぜているため、表示集計とは別にここで分離する）。
 */
function powerFromSkills(
  activeSkills: { label: string; group: string }[],
  group: string,
  name: string,
  extraPct = 0
): number {
  let pct = extraPct;
  let mult = 1;
  for (const sk of activeSkills) {
    if (sk.group !== group) continue;
    const pctMatch = sk.label.match(
      cachedRegExp(`^\\[([+-]?\\d+(?:\\.\\d+)?)%\\]${name}(?:の増減\\(%\\))?$`)
    );
    if (pctMatch) {
      pct += Number(pctMatch[1]);
      continue;
    }
    const multMatch = sk.label.match(cachedRegExp(`^\\[(\\d+(?:\\.\\d+)?)倍\\]${name}$`));
    if (multMatch) mult *= Number(multMatch[1]);
  }
  return (1 + pct / 100) * mult;
}

/** 呪文倍率[◯倍]呪文名の上限（有効スキルの積。装備画面表示と同値になる想定） */
function spellMultCapsFromSkills(skills: string[]): Record<string, number> {
  const caps: Record<string, number> = {};
  // 回復呪文の[◯倍]ヒール等も攻撃魔法と同じ1〜上限ロール（対象ごと）
  for (const spell of [...Object.keys(MAGE_SPELLS), 'ヒール', 'ヒールプラス', 'パーティヒール']) {
    let cap = 1;
    for (const label of skills) {
      const m = label.match(cachedRegExp(`^\\[(\\d+(?:\\.\\d+)?)倍\\]${spell}$`));
      if (m) cap *= Number(m[1]);
    }
    if (cap !== 1) caps[spell] = cap;
  }
  return caps;
}

/**
 * 呪文倍率ロール: 下限1倍〜上限のランダム倍率（対象ごとに振る）。
 * 分布は上限^乱数（対数一様）の近似。実機48Fログ（上限103.1倍）では
 * 一様分布だと実機値がほぼ0パーセンタイルになり、対数一様で全8体が
 * 32〜72パーセンタイルに入ったためこちらを採用する。
 */
function spellMultRoll(st: BattleState, actor: Combatant, spell: string): number {
  const cap = actor.spellMultCaps[spell] ?? 1;
  return cap > 1 ? Math.pow(cap, st.rng()) : 1;
}

/**
 * 前処理バフの発動者の選び方（近似）: 候補の中で敏捷が最も低い者、
 * 同値なら前列側。46F実機では祝福所持者がミストドラゴン（敏捷20）・
 * シードラゴンA/B（敏捷12）でシードラゴンAが発動したため、
 * 前列順・後列順では説明できず、この解釈で合わせている（未確認）。
 */
function pickBuffHolder(candidates: Combatant[]): Combatant | undefined {
  return [...candidates].sort(
    (a, b) => a.base.agi - b.base.agi || a.position - b.position
  )[0];
}

/**
 * [僧侶Lv30]祝福: PT全員魔法威力1.5倍・マスター1.6倍（所持者生存中のみ）。
 * 発動者は最強の所持者で、同倍率時は pickBuffHolder の解釈。
 */
function blessingInfo(
  st: BattleState,
  side: Side
): { mult: number; holder: Combatant } | null {
  const holders = alive(sideList(st, side)).filter((c) => hasBaseSkill(c, '祝福'));
  if (holders.length === 0) return null;
  const multOf = (c: Combatant) => (isMasterSkill(c, '祝福') ? 1.6 : 1.5);
  const mult = Math.max(...holders.map(multOf));
  const holder = pickBuffHolder(holders.filter((c) => multOf(c) === mult))!;
  return { mult, holder };
}

function blessingMult(st: BattleState, actor: Combatant): number {
  return blessingInfo(st, actor.side)?.mult ?? 1;
}

/**
 * 祝福の発動をログへ出す。所持者・倍率が変わった時だけ出し、
 * 毎ターン繰り返さない（所持者が倒れて消えた場合は次回発動時に再表示）。
 * 結界と同じ2行形式（発動行＋次の行に効果）。マスターは実機どおり(M)。
 * 陣営ごとに呼ぶ（敵の祝福が味方の前処理に混ざらないように）。
 */
function announceBlessing(st: BattleState, side: Side) {
  const info = blessingInfo(st, side);
  const key = info ? `${info.holder.name}:${info.mult}` : '';
  if (info && key !== st.blessingAnnounced[side]) {
    logLine(st, `${info.holder.name}の祝福${info.mult > 1.5 ? '(M)' : ''}`);
    logLine(st, `  パーティメンバーの魔法威力が${info.mult}倍になった`);
  }
  st.blessingAnnounced[side] = key;
}

/**
 * ターン前処理系バフ（指揮・魔力結界・回復結界・単騎突撃）の発動ログ。
 * 結界と同じ2行形式（発動行＋次の行に「パーティメンバーが◯◯になった」）。
 * 所持者が変わった時だけ出す。発動者は最強の所持者で、同倍率時は
 * pickBuffHolder の解釈（祝福と同じ近似）。陣営ごとに呼ぶ。
 */
function announceBuffHolder(
  st: BattleState,
  side: Side,
  buffKey: string,
  holder: Combatant | undefined,
  label: string,
  detail: string
) {
  const key = `${side}:${buffKey}`;
  const holderKey = holder ? holder.name : '';
  if (holder && holderKey !== st.buffAnnounced[key]) {
    logLine(st, `${holder.name}の${label}`);
    logLine(st, `  ${detail}`);
  }
  st.buffAnnounced[key] = holderKey;
}

function announceCommand(st: BattleState, side: Side) {
  const holders = alive(sideList(st, side)).filter((c) => hasBaseSkill(c, '指揮'));
  const multOf = (c: Combatant) => (isMasterSkill(c, '指揮') ? 1.5 : 1.4);
  const best = holders.length > 0 ? Math.max(...holders.map(multOf)) : 1;
  const holder = pickBuffHolder(holders.filter((c) => multOf(c) === best));
  announceBuffHolder(
    st,
    side,
    '指揮',
    holder,
    '指揮',
    `パーティメンバーの物理攻撃威力が${best}倍になった`
  );
}

function announcePartyBuffs(st: BattleState, side: Side) {
  const party = alive(sideList(st, side));
  const holderOf = (needle: string) =>
    pickBuffHolder(party.filter((c) => hasSkill(c, needle)));
  announceBuffHolder(
    st,
    side,
    '魔力結界',
    holderOf('魔力結界'),
    '魔力結界',
    'パーティメンバーの魔法威力が1.3倍になった'
  );
  const healHolders = party.filter((c) => c.healBarrierValue > 1);
  const bestHeal =
    healHolders.length > 0
      ? Math.max(...healHolders.map((c) => c.healBarrierValue))
      : 1;
  const healHolder = pickBuffHolder(
    healHolders.filter((c) => c.healBarrierValue === bestHeal)
  );
  announceBuffHolder(
    st,
    side,
    '回復結界',
    healHolder,
    '回復結界',
    `パーティメンバーの回復量が${bestHeal}倍になった`
  );
  announceBuffHolder(
    st,
    side,
    '単騎突撃',
    holderOf('単騎突撃'),
    '単騎突撃',
    'パーティメンバーの物理攻撃威力が1.3倍になった'
  );
}

function hasSkill(c: Combatant, needle: string): boolean {
  let v = c.skillCache[needle];
  if (v === undefined) {
    v = c.skills.some((s) => s.includes(needle));
    c.skillCache[needle] = v;
  }
  return v;
}

/**
 * 割り込みスキル本体のラベル（[剣士Lv15]打ち合い・[戦術]再攻撃等）。
 * [x1.5]打ち合い・[1.5倍]反撃適正・[+8%]殺意のような倍率/加算ラベルは本体ではない。
 */
function baseSkillLabel(c: Combatant, name: string): string | undefined {
  // キャッシュはテンプレート共有のため試行をまたいで効く
  if (!(name in c.baseSkillCache)) {
    c.baseSkillCache[name] = c.skills.find((s) =>
      cachedRegExp(`^\\[(?:戦術|[^\\]]*Lv\\d+)\\]${name}`).test(s)
    );
  }
  return c.baseSkillCache[name];
}

function hasBaseSkill(c: Combatant, name: string): boolean {
  return baseSkillLabel(c, name) != null;
}

function isMasterSkill(c: Combatant, name: string): boolean {
  return (baseSkillLabel(c, name) ?? '').includes('マスター');
}

/**
 * 割り込みスキルの発動率%（Wiki「スキル発動率一覧」）。
 * 敵マスター原文に率が併記されている場合はその値を優先する。
 * 式で求める場合は [+◯%]加算 → [x◯]/[◯倍]適正・補正の乗算を適用し80%で頭打ち
 * （魔法支援・危機回避・殺意等でWiki明記の上限80%を共通近似とする）。
 */
function skillRate(c: Combatant, name: string, formula: (c: Combatant) => number): number {
  // 発動率は基本能力値・Lv・スキルラベル（いずれも不変）と rabbitBoosts
  // だけで決まるため、名前+ウサギ数でキャッシュできる
  const cacheKey = `${name}:${c.rabbitBoosts}`;
  const cached = c.skillRateCache[cacheKey];
  if (cached !== undefined) return cached;
  const label = baseSkillLabel(c, name);
  if (!label) {
    c.skillRateCache[cacheKey] = 0;
    return 0;
  }
  const embedded = label.match(cachedRegExp(`${name}\\((\\d+(?:\\.\\d+)?)[%％]\\)`));
  if (embedded) {
    const v = Number(embedded[1]);
    c.skillRateCache[cacheKey] = v;
    return v;
  }
  let rate = formula(c);
  for (const s of c.skills) {
    const add = s.match(cachedRegExp(`^\\[\\+(\\d+(?:\\.\\d+)?)%\\]${name}$`));
    if (add) rate += Number(add[1]);
  }
  for (const s of c.skills) {
    const mul =
      s.match(cachedRegExp(`^\\[x(\\d+(?:\\.\\d+)?)\\]${name}$`)) ??
      s.match(cachedRegExp(`^\\[(\\d+(?:\\.\\d+)?)倍\\]${name}(?:適正|補正)$`));
    if (mul) rate *= Number(mul[1]);
  }
  // [月兎Lv99]幸せのウサギ: 自分以外のPTメンバー数だけ発動率上昇判定。
  // 補正後 = 率+(100-率)x0.06（率10%未満は係数半分の0.03。Wiki発動率一覧の表）
  for (let i = 0; i < c.rabbitBoosts; i++) {
    rate += (100 - rate) * (rate < 10 ? 0.03 : 0.06);
  }
  const result = Math.min(80, Math.max(0, rate));
  c.skillRateCache[cacheKey] = result;
  return result;
}

/** 割り込み物理攻撃が可能か（攻撃行動率0%では発動しない。Wiki追撃・反撃・再攻撃） */
function canInterrupt(c: Combatant): boolean {
  return c.hp > 0 && !c.asleep && c.rates.attackPct > 0;
}

/** 基本能力値の合計（発動率式用） */
function baseSum(c: Combatant): number {
  const b = c.base;
  return b.str + b.wis + b.spr + b.vit + b.agi + b.luk;
}

/** 大幅上昇率などの最低保証（計算上0%以下は0.1%） */
function bigRiseRate(raw: number): number {
  return raw <= 0 ? 0.1 : raw;
}

/**
 * 味方種族の分類（Wiki「種族データ」2026-12-28照合）。
 * 敵の種族特効（例: シードラゴンの[2.0倍]不死に特効）を味方にも
 * 適用するために使う。固有NPCは raceId 未指定のため種族名で引く。
 */
const RACE_CATEGORY: Record<string, string> = {
  human: '人型',
  pygmy: '人型',
  gnome: '人型',
  dwarf: '人型',
  darkelf: '人型',
  vampire: '不死',
  elf: '人型',
  psychic: '人型',
  werecat: '人型',
  dragonnewt: '竜族',
  amazoness: '人型',
  homunculus: '魔物',
  undeadman: '不死',
  giant: '人型',
  tengu: '魔物',
  oni: '神魔',
  cyborg: '人型',
  humanoid: '人型',
};
const RACE_NAME_CATEGORY: Record<string, string> = Object.fromEntries(
  RACES.map((r) => [r.name, RACE_CATEGORY[r.id] ?? ''])
);

/**
 * 種族特効倍率（Wiki攻撃系スキル）。
 * [◯倍]◯◯に特効 / [Lv倍]◯◯に特効（Lv×0.01倍）。
 * 物理攻撃と光の斬撃にのみ適用し、魔法・ブレスには効かない。
 * 対象の分類が不明な場合は等倍。
 */
function tokkoMult(actor: Combatant, target: Combatant): number {
  if (!target.category) return 1;
  let mult = 1;
  for (const s of actor.skills) {
    const m = s.match(/^\[(\d+(?:\.\d+)?)倍\](人型|魔物|不死|竜族|神魔)に特効/);
    if (m && m[2] === target.category) mult *= Number(m[1]);
    const lv = s.match(/^\[Lv倍\](人型|魔物|不死|竜族|神魔)に特効/);
    if (lv && lv[1] === target.category) mult *= actor.level * 0.01;
  }
  return mult;
}

/**
 * [秘法剣士Lv15]ブースト: HP99%以上で物理・魔法ダメージが
 * (20+運x3)%〜200%（運10以下は50%〜200%）に変動する独自乱数。
 * マスターは範囲全体が1.2倍。敵マスター原文の下限表記があれば優先する。
 * ブーストが乗った攻撃は対応結界を全て破壊し軽減も受けない（Wiki結界）。
 */
function boostRoll(
  st: BattleState,
  actor: Combatant
): { mult: number; active: boolean } {
  const label = actor.skills.find((s) => /ブースト/.test(s) && /^\[/.test(s));
  if (!label || actor.hp < actor.maxHp * 0.99) return { mult: 1, active: false };
  const master = label.includes('マスター');
  const embeddedLo = label.match(/下限(\d+(?:\.\d+)?)%/);
  const lo = embeddedLo
    ? Number(embeddedLo[1]) / 100
    : ((actor.base.luk <= 10 ? 50 : 20 + actor.base.luk * 3) / 100) * (master ? 1.2 : 1);
  const hi = master ? 2.4 : 2;
  return { mult: lo + st.rng() * (hi - lo), active: true };
}

/**
 * 指揮・単騎突撃・王者の咆哮のPT全体物理威力補正（所持者生存中のみ）。
 * Wiki「攻撃系スキル」「Glossary」ではいずれも物理威力系のため、
 * 魔法・ブレス・光の斬撃/アンチ・ヒーリングには適用しない。
 */
function partyCommandMult(st: BattleState, actor: Combatant): number {
  let mult = 1;
  for (const c of alive(sideList(st, actor.side))) {
    if (hasBaseSkill(c, '指揮')) {
      mult = Math.max(mult, isMasterSkill(c, '指揮') ? 1.5 : 1.4);
    }
    if (hasSkill(c, '単騎突撃')) mult = Math.max(mult, 1.3);
    if (c.roarActive) mult = Math.max(mult, 1.6);
  }
  return mult;
}

/** [狩人Lv70]見破り: PT全員の命中精度1.3倍・マスター1.4倍（所持者生存中のみ、重ね掛け未確認のため最大値） */
function partyHitMult(st: BattleState, actor: Combatant): number {
  let mult = 1;
  for (const c of alive(sideList(st, actor.side))) {
    if (hasBaseSkill(c, '見破り')) {
      mult = Math.max(mult, isMasterSkill(c, '見破り') ? 1.4 : 1.3);
    }
  }
  return mult;
}

/** [侍Lv30]不屈: HP最大で1.0倍、HP1で2.5倍（マスター3.0倍）の直線 */
function fukutsuMult(actor: Combatant): number {
  if (!hasBaseSkill(actor, '不屈')) return 1;
  const cap = isMasterSkill(actor, '不屈') ? 3 : 2.5;
  const ratio = actor.maxHp > 1 ? (actor.hp - 1) / (actor.maxHp - 1) : 1;
  return 1 + (cap - 1) * (1 - Math.min(1, Math.max(0, ratio)));
}

/**
 * [戦術]魔力結界: PT全体の魔法威力1.3倍（Wiki「Glossary」）。
 * 所持者が倒れると消え、複数所持時は1体でも生存していれば残る。
 */
function magicBarrierMult(st: BattleState, actor: Combatant): number {
  return alive(sideList(st, actor.side)).some((c) => hasSkill(c, '魔力結界')) ? 1.3 : 1;
}

/**
 * 戦闘中補正の共通倍率（指揮系・覚醒・不屈・激闘）。
 * 指揮・単騎突撃・王者の咆哮は物理威力のみのため kind='phys' の時だけ含める。
 * 覚醒・不屈・激闘の適用範囲は未確認のため従来どおり全攻撃に適用する。
 */
function battleBuffMult(
  st: BattleState,
  actor: Combatant,
  kind: 'phys' | 'magic' | 'breath'
): number {
  return (
    (kind === 'phys' ? partyCommandMult(st, actor) : 1) *
    (actor.awakened && hasBaseSkill(actor, '覚醒') ? 2 : 1) *
    fukutsuMult(actor) *
    (1 + actor.gekitouPct / 100)
  );
}

/** 激昂補正後の攻撃回数 */
function effectiveHits(c: Combatant): number {
  return Math.max(1, Math.round(c.baseHits * (1 + c.buffGekkou / 100)));
}

/** 加速による命中精度倍率（加速100未満+0.5%/ヒット、100〜999+0.3%、1000以上+0.1%） */
function accelHitMult(c: Combatant): number {
  const n = c.accelHits;
  if (n <= 0 || !hasBaseSkill(c, '加速')) return 1;
  const seg = (count: number, rate: number) => Math.pow(1 + rate, Math.max(0, count));
  return seg(Math.min(n, 100), 0.005) * seg(Math.min(Math.max(n - 100, 0), 900), 0.003) * seg(Math.max(n - 1000, 0), 0.001);
}

function speedMultFromSkills(skills: string[]): number {
  let m = 1;
  if (skills.some((s) => s.includes('高速行動'))) m *= 2;
  if (skills.some((s) => s.includes('先制攻撃'))) m *= 1.5;
  if (skills.some((s) => s.includes('待機攻撃'))) m *= 2 / 3;
  if (skills.some((s) => s.includes('鈍足行動'))) m *= 0.5;
  return m;
}

/**
 * 敵マスターの特殊スキル原文から、伝説時点で有効なスキルラベルを抽出する。
 * 原文は「共通：…／魔性以上：…／宿った以上：…／伝説以上：…／恐ろしい以上：…」
 * の称号閾値で区切られ、伝説列では恐ろしい以上・壊れた以上の分は未発動。
 * 閾値マーカーとラベルを出現順に走査し、直近の閾値で有効/無効を切り替える
 * （旧実装は「/」分割で恐ろしい以上を含むセグメントを丸ごと捨てていたため、
 * 同セグメント内の共通・魔性以上のラベルや[1/2]等の分数ラベルが脱落していた）。
 */
function parseEnemySkills(master: EnemyMasterRecord): string[] {
  const labels: string[] = [];
  let active = true;
  const token =
    /(共通|魔性以上|宿った以上|伝説以上|恐ろしい以上|壊れた以上)[:：]|\[([^\]]+)\]([^\s、/／]+)/g;
  for (const m of master.specialSkills.matchAll(token)) {
    if (m[1]) {
      active = m[1] !== '恐ろしい以上' && m[1] !== '壊れた以上';
    } else if (active) {
      labels.push(`[${m[2]}]${m[3]}`);
    }
  }
  return labels;
}

function parseResistPct(text: string, key: string): number | null {
  // 敵マスターの耐性表記は全角「：」と半角「: 」が混在する。無効は0%
  if (cachedRegExp(`${key}[:：]\\s*無効`).test(text)) return 0;
  const m = text.match(cachedRegExp(`${key}[:：]\\s*([\\d.]+)%`));
  return m ? Number(m[1]) : null;
}

function parseSpellUses(spellsText: string, names: string[]): { known: string[]; uses: Record<string, number> } {
  const known: string[] = [];
  const uses: Record<string, number> = {};
  for (const name of names) {
    // 境界判定: 「ヒールプラス」の中の「ヒール」を拾わない（幻のヒール防止）
    let idx = spellsText.indexOf(name);
    while (idx >= 0 && /[ァ-ヶ]/.test(spellsText[idx + name.length] ?? '')) {
      idx = spellsText.indexOf(name, idx + 1);
    }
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
      const m = label.match(cachedRegExp(`\\[Lv(\\d+)\\]${kind}`));
      if (m) max = Math.max(max, Number(m[1]));
    }
    return max;
  };
  const learned = (order: string[], kind: string) => {
    const cap = maxMagicLv(kind);
    return order.filter((name, i) => {
      // 境界判定: [習得]ヒールプラスでヒールまで習得扱いにしない
      const exact = (prefix: string) =>
        skills.some((x) => cachedRegExp(`\\[${prefix}\\]${name}(?![ァ-ヶ])`).test(x));
      if (exact('忘却')) return false;
      if (exact('習得')) return true;
      return i + 1 <= cap && level >= 1 + 3 * i;
    });
  };
  const mageSpells = learned(MAGE_SPELL_ORDER, '魔法使い魔法');
  const priestSpells = learned(PRIEST_SPELL_ORDER, '僧侶魔法');
  const spellUses: Record<string, number> = {};
  for (const name of [...mageSpells, ...priestSpells]) {
    let uses = 1;
    for (const label of skills) {
      const m = label.match(cachedRegExp(`\\[(\\d+)回\\]${name}(?![ァ-ヶ])`));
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

/** 通常ブレスを使えるようになるスキル（Wiki戦闘データ: この3種のみ） */
const BREATH_SKILL_NAMES = ['ファイヤーブレス', 'コールドブレス', 'サンダーブレス'];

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


/** 自動結界・増幅・ターン終了効果をラベルから事前解析する（順序は従来の走査順） */
function parseSchedules(skills: string[]): Pick<
  Combatant,
  'autoBarriers' | 'amplifyEvents' | 'hpDamagePcts' | 'turnEndHeals'
> {
  const autoBarriers: Combatant['autoBarriers'] = [];
  for (const [needle, kind] of [
    ['物理結界Lv', 'phys'],
    ['魔法結界Lv', 'magic'],
    ['ブレス結界Lv', 'breath'],
  ] as [string, BarrierKind][]) {
    for (const label of skills) {
      const m = label.match(cachedRegExp(`${needle}(\\d+)`));
      if (m) autoBarriers.push({ turn: Number(m[1]), kind });
    }
  }
  const amplifyEvents: Combatant['amplifyEvents'] = [];
  const hpDamagePcts: number[] = [];
  const turnEndHeals: Combatant['turnEndHeals'] = [];
  for (const label of skills) {
    const t = label.match(/魔法威力増幅T(\d+)/);
    if (t) {
      const mult = ({ 5: 1.6, 10: 2, 15: 3, 20: 5 } as Record<number, number>)[
        Number(t[1])
      ];
      if (mult) {
        amplifyEvents.push({
          turn: Number(t[1]),
          type: 'magic',
          mult,
          labelName: `魔法威力増幅T${t[1]}`,
        });
      }
    }
    const el = label.match(/(魔矢|炎撃|冷撃|雷撃|核撃)増幅Lv(\d+)/);
    if (el) {
      const mult = ({ 1: 1.3, 2: 2, 3: 2.8 } as Record<number, number>)[Number(el[2])];
      if (mult) {
        amplifyEvents.push({
          turn: Number(el[2]),
          type: 'element',
          mult,
          labelName: `${el[1]}増幅lv${el[2]}`,
          // 増幅ラベル名（炎撃/冷撃/雷撃）と魔法側の属性キー
          // （火炎/吹雪/稲妻）が異なるため変換して保持する
          elementKey: (
            { 魔矢: '魔矢', 炎撃: '火炎', 冷撃: '吹雪', 雷撃: '稲妻', 核撃: '核撃' } as Record<
              string,
              string
            >
          )[el[1]],
          spellName: (
            {
              魔矢: 'マジックアロー',
              炎撃: 'ファイヤーボール',
              冷撃: 'ブリザード',
              雷撃: 'サンダーボルト',
              核撃: 'ニュークリア',
            } as Record<string, string>
          )[el[1]],
        });
      }
    }
    const br = label.match(/ブレス増幅Lv(\d+)/);
    if (br) {
      const mult = ({ 1: 1.3, 2: 2, 3: 2.8, 5: 3, 10: 5, 20: 10 } as Record<
        number,
        number
      >)[Number(br[1])];
      if (mult) {
        amplifyEvents.push({
          turn: Number(br[1]),
          type: 'breath',
          mult,
          labelName: `ブレス増幅lv${br[1]}`,
        });
      }
    }
    const dmg = label.match(/\[-(\d+(?:\.\d+)?)%\]HPダメージ/);
    if (dmg) hpDamagePcts.push(Number(dmg[1]));
    const rec = label.match(/\[(\d+(?:\.\d+)?)%\]回復能力/);
    if (rec) turnEndHeals.push({ kind: 'rec', pct: Number(rec[1]) });
    const all = label.match(/\[(\d+(?:\.\d+)?)%\]全体回復/);
    if (all) turnEndHeals.push({ kind: 'all', pct: Number(all[1]) });
  }
  return { autoBarriers, amplifyEvents, hpDamagePcts, turnEndHeals };
}

function enemyCombatant(master: EnemyMasterRecord, position: number, suffix: string): Combatant {
  const lg = master.legendary;
  const skills = parseEnemySkills(master);
  const mage = parseSpellUses(master.spells, ALL_MAGE);
  const priest = parseSpellUses(master.spells, ALL_PRIEST);
  // 敵は敵マスターのブレス欄（例: 炎氷雷(3種)）で判定。空欄=ブレス系
  // スキルなしで通常ブレスは使えない（ブレス威力値だけでは使えない）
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
    additionalDamageBase: lg.additionalDamageBase ?? 0,
    counterResistPct: parseResistPct(master.resistances, '被反撃率') ?? 100,
    nitenStance: false,
    atkPower: lg.atkPower ?? 1,
    critPower: lg.critPower ?? 1,
    magPower: lg.magPower ?? 1,
    // 敵の呪文倍率上限はマスター表記（例: ニュークリア：1回、1.0倍）から。
    // 威力・耐性値は基本能力値ボーナス込みの詳細データのため追加しない
    spellMultCaps: Object.fromEntries(
      [...Object.keys(MAGE_SPELLS), 'ヒール', 'ヒールプラス', 'パーティヒール'].flatMap((spell) => {
        const m = master.spells.match(cachedRegExp(`${spell}：\\d+回、(\\d+(?:\\.\\d+)?)倍`));
        return m && Number(m[1]) !== 1 ? [[spell, Number(m[1])]] : [];
      })
    ),
    critMagic: skills.some((x) => x.includes('必殺魔法')),
    physResist: (lg.physResistPct ?? 100) / 100,
    pierceResist: (parseResistPct(master.resistances, '貫通耐性') ?? 100) / 100,
    critResist: (parseResistPct(master.resistances, '必殺耐性') ?? 100) / 100,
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
    // ブレス反撃用に、マスター値が無い敵は味方と同じ基本威力式で近似する
    breathPower:
      master.breathPower ??
      breathBasePower(lg.lv ?? 1) * Math.pow((master.baseStats.vit ?? 10) / 10, 2),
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
    swordMagic: skills.some((s) => s.includes('剣と魔法')),
    continuousCast: skills.some((s) => s.includes('連続詠唱')),
    destructionMaster: skills.some((s) => s.includes('破壊魔法'))
      ? skills.some((s) => s.includes('破壊魔法') && s.includes('マスター'))
      : null,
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
    healBarrierValue: skills.some((x) => x.includes('回復結界'))
      ? skills.some((x) => x.includes('回復結界') && x.includes('マスター'))
        ? 2.4
        : 2
      : 1,
    actionsLeft: 0,
    actedThisTurn: false,
    deadAtTurnStart: false,
    deathCounted: false,
    category: master.race,
    baseHits: Math.max(1, Math.round(lg.hits ?? 1)),
    accelHits: 0,
    buffZone: 0,
    buffGekkou: 0,
    buffTough: 0,
    buffAnger: 0,
    buffTrance: 0,
    gekitouPct: 0,
    awakened: false,
    roarActive: false,
    rabbitBoosts: 0,
    forcedReviveUsed: false,
    instantReviveDone: false,
    baseMaxHp: lg.hp ?? 1,
    ...parseSchedules(skills),
    skillCache: {},
    baseSkillCache: {},
    skillRateCache: {},
  };
}

function allyCombatant(input: BattleAllyInput, position: number): Combatant {
  const a = input.analysis;
  const s = a.stats;
  const skills = a.activeSkills.map((o) => o.label);
  // 職業スキルLv15/30/70は有効スキル一覧に無いため現職・Lvから導出する
  // （前職の職業スキルは継承されない。マスターは現職=前職のとき）
  const isMasterClass =
    input.mainClassId != null && input.mainClassId === input.subClassId;
  const jobSkill = (lv: number, normal: string, master: string) => {
    if (input.level >= lv) skills.push(isMasterClass ? master : normal);
  };
  // 後列軽減（鉄壁・保護・守護）・見破り・一撃必殺・連続攻撃・見切り・2回行動も
  // 現職・Lvから導出する（前職の職業スキルは継承されない）
  if (input.mainClassId === 'warrior') {
    jobSkill(15, '[戦士Lv15]鉄壁', '[戦士マスターLv15]鉄壁');
  } else if (input.mainClassId === 'priest') {
    jobSkill(15, '[僧侶Lv15]保護', '[僧侶マスターLv15]保護');
  } else if (input.mainClassId === 'lord') {
    jobSkill(15, '[君主Lv15]守護', '[君主マスターLv15]守護');
  } else if (input.mainClassId === 'hunter') {
    jobSkill(70, '[狩人Lv70]見破り', '[狩人マスターLv70]見破り');
  } else if (input.mainClassId === 'samurai') {
    jobSkill(15, '[侍Lv15]一撃必殺', '[侍マスターLv15]一撃必殺');
  } else if (input.mainClassId === 'kensei') {
    jobSkill(15, '[剣聖Lv15]連続攻撃', '[剣聖マスターLv15]連続攻撃');
    jobSkill(70, '[剣聖Lv70]見切り', '[剣聖マスターLv70]見切り');
  } else if (input.mainClassId === 'thief') {
    jobSkill(30, '[盗賊Lv30]2回行動', '[盗賊マスターLv30]2回行動');
  }
  if (input.mainClassId === 'swordsman') {
    jobSkill(15, '[剣士Lv15]打ち合い', '[剣士マスターLv15]打ち合い');
    jobSkill(30, '[剣士Lv30]魔法支援', '[剣士マスターLv30]魔法支援');
  } else if (input.mainClassId === 'hunter') {
    jobSkill(15, '[狩人Lv15]追撃', '[狩人マスターLv15]追撃');
  } else if (input.mainClassId === 'ninja') {
    jobSkill(30, '[忍者Lv30]達人', '[忍者マスターLv30]達人');
    jobSkill(70, '[忍者Lv70]必殺連撃', '[忍者マスターLv70]必殺連撃');
  } else if (input.mainClassId === 'thief') {
    jobSkill(70, '[盗賊Lv70]危機回避', '[盗賊マスターLv70]危機回避');
  }
  // 第4段: ブースト・激闘・不屈・指揮も現職・Lvから導出する
  if (input.mainClassId === 'spellsword') {
    jobSkill(15, '[秘法剣士Lv15]ブースト', '[秘法剣士マスターLv15]ブースト');
  } else if (input.mainClassId === 'swordsman') {
    jobSkill(70, '[剣士Lv70]激闘', '[剣士マスターLv70]激闘');
  } else if (input.mainClassId === 'samurai') {
    jobSkill(30, '[侍Lv30]不屈', '[侍マスターLv30]不屈');
  } else if (input.mainClassId === 'lord') {
    jobSkill(30, '[君主Lv30]指揮', '[君主マスターLv30]指揮');
  }
  // 確定式一式: 破壊魔法・魔力増幅・剣と魔法・連続詠唱も現職・Lvから導出
  if (input.mainClassId === 'mage') {
    jobSkill(15, '[魔法使いLv15]魔力増幅', '[魔法使いマスターLv15]魔力増幅');
    jobSkill(30, '[魔法使いLv30]魔力吸収', '[魔法使いマスターLv30]魔力吸収');
    jobSkill(70, '[魔法使いLv70]破壊魔法', '[魔法使いマスターLv70]破壊魔法');
  } else if (input.mainClassId === 'spellsword') {
    jobSkill(30, '[秘法剣士Lv30]剣と魔法', '[秘法剣士マスターLv30]剣と魔法');
  } else if (input.mainClassId === 'sage') {
    jobSkill(30, '[賢者Lv30]連続詠唱', '[賢者マスターLv30]連続詠唱');
  } else if (input.mainClassId === 'priest') {
    jobSkill(30, '[僧侶Lv30]祝福', '[僧侶マスターLv30]祝福');
  }
  // 種族Lv50/99スキル: RaceDef.raceSkills のうち処理済みのものだけを
  // Lv到達時に付与する（固有NPCは固定スキル側で持つため raceId 未指定）
  if (input.raceId) {
    const race = RACES.find((r) => r.id === input.raceId);
    for (const rs of race?.raceSkills ?? []) {
      if (input.level >= rs.level && !skills.includes(rs.label)) skills.push(rs.label);
    }
  }
  const { mageSpells, priestSpells, spellUses } = deriveSpells(skills, input.level);
  // ブレス攻撃は[戦術]ファイヤー/コールド/サンダーブレス所持時のみ可能
  // （Wiki戦闘データ「ブレス攻撃概要」）。ブレス威力・強化・増幅・結界・
  // 反撃・先制/アシッドブレス等だけでは通常ブレスは使えない。
  // 種類数=所持している3種のうち何種か（戦闘開始時の使用回数も各種1回）
  const breathKinds = BREATH_SKILL_NAMES.filter((name) =>
    skills.some((x) => x.includes(name))
  ).length;
  // ブレス威力: 本文の基本威力表（Lv別）× 体力倍率(体力/10)² × (1+ブレス威力%/100)
  // ブレス反撃でも使うため、ブレス所持の有無によらず威力を保持する
  const breathPower =
    breathBasePower(input.level) * Math.pow(s.vit / 10, 2) * (1 + a.breathAmpPct / 100);
  const cut = (needle: string) => {
    let pct = 0;
    for (const label of skills) {
      const m = label.match(cachedRegExp(`\\[-(\\d+(?:\\.\\d+)?)%\\]${needle}`));
      if (m) pct += Number(m[1]);
    }
    return Math.max(0.01, 1 - pct / 100);
  };
  // [◯/◯]◯◯に強い と [弱点]◯◯に弱い（×2）の集計。
  // 旧実装は [弱点]攻撃に強い を探していたため弱点が効いていなかった
  const strong = (needle: string, weakNeedle?: string) => {
    let mult = 1;
    for (const label of skills) {
      const m = label.match(cachedRegExp(`\\[(\\d+)\\/(\\d+)\\]${needle}`));
      if (m) mult *= Number(m[1]) / Number(m[2]);
      if (weakNeedle && label.includes(`[弱点]${weakNeedle}`)) mult *= 2;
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
      const m = label.match(cachedRegExp(`\\[(\\d+)\\/(\\d+)\\]${needle}`));
      if (m) pct *= Number(m[1]) / Number(m[2]);
      // [◯倍]◯◯に弱い（例: [2倍]眠りに弱い）は被付与率が◯倍
      const weak = label.match(cachedRegExp(`\\[(\\d+(?:\\.\\d+)?)倍\\]${needle}に弱い`));
      if (weak) pct *= Number(weak[1]);
    }
    return pct;
  };
  // 威力倍率（Wiki確定）: (1+[±◯%]威力の増減 合計/100)×[◯倍]威力の積
  // ×基本能力値ボーナス1.04^(値−20)。魔力増幅（魔法使いLv15: +Lv%/
  // マスター+Lv×1.2%）と賢者マスター連続詠唱+20%は[±◯%]側に加算する。
  // 侍Lv70剣豪の必殺威力+20%/マスター+30%も[±◯%]側
  const magExtraPct =
    (input.mainClassId === 'mage' && input.level >= 15
      ? input.level * (isMasterClass ? 1.2 : 1)
      : 0) +
    (input.mainClassId === 'sage' && isMasterClass && input.level >= 30 ? 20 : 0);
  const magPower =
    powerFromSkills(a.activeSkills, 'magAmp', '魔法威力', magExtraPct) *
    basePowerBonus(s.wis);
  const atkPower =
    powerFromSkills(a.activeSkills, 'atkAmp', '攻撃威力') * basePowerBonus(s.str);
  const critExtraPct =
    input.mainClassId === 'samurai' && input.level >= 70
      ? isMasterClass
        ? 30
        : 20
      : 0;
  const critPower =
    powerFromSkills(a.activeSkills, 'critAmp', '必殺威力', critExtraPct) *
    basePowerBonus(s.luk);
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
    additionalDamageBase: a.additionalDamage.base,
    counterResistPct: 100,
    nitenStance: false,
    atkPower,
    critPower,
    magPower,
    spellMultCaps: spellMultCapsFromSkills(skills),
    // [術者Lv99]必殺魔法はサイキックの種族Lv99スキル（ラベルがある場合も有効）
    critMagic:
      skills.some((x) => x.includes('必殺魔法')) ||
      (a.character.raceName === 'サイキック' && input.level >= 99),
    // 体力→攻撃に強い 0.96^(体力−20) を被補正へ
    physResist:
      Math.max(0.01, 1 - a.physCutPct / 100) *
      strong('攻撃に強い', '攻撃に弱い') *
      baseResistBonus(s.vit),
    pierceResist:
      strong('貫通防御') * (skills.some((x) => x.includes('[弱点]貫通に弱い')) ? 2 : 1),
    critResist: strong('クリティカル・ガード', '必殺に弱い'),
    // 精神→魔法に強い 0.96^(精神−20) を被補正へ
    magicResist: cut('魔法ダメージ軽減') * strong('魔法に強い', '魔法に弱い') * baseResistBonus(s.spr),
    breathResist: cut('ブレスダメージ軽減') * strong('ブレスに強い', 'ブレスに弱い'),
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
    // [盗賊Lv30]2回行動は職業スキルなので現職盗賊のみ（前職は継承なし。
    // mainClassId未指定の旧入力のみ職業名の先頭で判定する互換フォールバック）
    actionsPerTurn:
      skills.some((x) => x.includes('3回行動'))
        ? 3
        : skills.some((x) => x.includes('連続行動')) ||
            (input.level >= 30 &&
              (input.mainClassId === 'thief' ||
                (input.mainClassId == null &&
                  (input.classNames[0] ?? '').includes('盗賊'))))
          ? 2
          : 1,
    // 秘法剣士マスターLv30剣と魔法は速さ1.2倍。
    // 盗賊Lv30の2回行動は非マスターで速さ0.8倍（マスターは等倍）
    speedMult:
      speedMultFromSkills(skills) *
      (input.mainClassId === 'spellsword' && isMasterClass && input.level >= 30 ? 1.2 : 1) *
      (input.mainClassId === 'thief' && input.level >= 30 && !isMasterClass ? 0.8 : 1),
    ...attackMethodFlags(skills),
    meleeApt: skills.some((x) => x.includes('近距離攻撃適正')),
    rangedApt: skills.some((x) => x.includes('遠距離攻撃適正')),
    sleepAttack: skills.some((x) => x.includes('眠り攻撃')),
    mentalAttack: skills.some((x) => x.includes('精神攻撃')),
    swordMagic: skills.some((x) => x.includes('剣と魔法')),
    continuousCast: skills.some((x) => x.includes('連続詠唱')),
    destructionMaster: skills.some((x) => x.includes('破壊魔法'))
      ? skills.some((x) => x.includes('破壊魔法') && x.includes('マスター'))
      : null,
    // [僧侶Lv70]救出は職業スキルなので現職僧侶のみ（前職の職業スキルは
    // 継承されない）。前職僧侶で救出が発動すると行動回数を消費し、
    // 盗賊現職（2回行動）のリリーナが1ターン目にシールドバリアと
    // マジックバリアの両方を張れなくなる実機とのズレがあった。
    // 装備・固有スキルで救出ラベルを持つ場合はそちらで有効化する。
    // mainClassId未指定の旧入力のみ職業名で判定する互換フォールバック。
    rescue:
      skills.some((x) => x.includes('救出')) ||
      (input.level >= 70 &&
        (input.mainClassId === 'priest' ||
          (input.mainClassId == null &&
            input.classNames.some((c) => c.includes('僧侶'))))),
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
    // [賢者Lv70]回復結界も職業スキルなので現職賢者のみ（前職は継承なし。
    // マスターは現職=前職=賢者で2.4倍）。装備等のラベル分は2.0倍。
    healBarrierValue:
      input.level >= 70 && input.mainClassId === 'sage'
        ? input.subClassId === 'sage'
          ? 2.4
          : 2
        : skills.some((x) => x.includes('回復結界'))
          ? 2
          : 1,
    actionsLeft: 0,
    actedThisTurn: false,
    deadAtTurnStart: false,
    deathCounted: false,
    // 敵の種族特効を味方にも適用するため分類を持たせる。
    // raceId が無い固有NPC等は種族名で引く（引けなければ不明=等倍）
    category:
      (input.raceId ? RACE_CATEGORY[input.raceId] : undefined) ??
      RACE_NAME_CATEGORY[a.character.raceName] ??
      '',
    baseHits: Math.max(1, Math.round(s.hits)),
    accelHits: 0,
    buffZone: 0,
    buffGekkou: 0,
    buffTough: 0,
    buffAnger: 0,
    buffTrance: 0,
    gekitouPct: 0,
    awakened: false,
    roarActive: false,
    rabbitBoosts: 0,
    forcedReviveUsed: false,
    instantReviveDone: false,
    baseMaxHp: Math.max(1, Math.round(s.hp)),
    ...parseSchedules(skills),
    skillCache: {},
    baseSkillCache: {},
    skillRateCache: {},
  };
}

// ---------- 戦闘 ----------
interface BattleState {
  allies: Combatant[];
  enemies: Combatant[];
  barriers: Record<Side, Record<BarrierKind, number>>;
  /** 増幅バフ（発動済み・永続）: 魔法威力増幅T / 属性別◯◯増幅Lv / ブレス増幅Lv */
  amplify: Record<
    Side,
    { magic: number; element: Record<string, number>; breath: number }
  >;
  rng: () => number;
  log: string[] | null;
  /** 祝福の発動ログを出した所持者・倍率（重複表示防止） */
  blessingAnnounced: Record<Side, string>;
  /** 指揮・魔力結界等の発動ログを出した所持者（重複表示防止） */
  buffAnnounced: Record<string, string>;
  turn: number;
  /** 割り込み行動の再帰深さ（無限連携防止） */
  interruptDepth: number;
  /**
   * 1行動の計算中に発生したログ（救出・デスマーチ・食いしばり・状態異常等）の
   * 保留キュー。攻撃の見出し・対象別ダメージ行を出した後にまとめて出す。
   * 反応して行動した内容（救出・即時キュア・デスマーチ・食いしばり等）は
   * 次の行動としてインデントなし（外側）で出し、その詳細行だけ字下げする。
   * これが無いと、救出行がダメージ行より前に出て直前の行動（防御等）に
   * 付いて見えてしまう。null の時は通常どおり即時出力。
   */
  deferredLogs: string[] | null;
  /**
   * 1行動分の結界消費スコープ。結界は1行動につき各種1回だけ消費し、
   * その行動の全ヒット・全対象に1/3軽減が効く（Wiki「その攻撃で受ける
   * ダメージを1/3」＋実機知見）。active=軽減が効いている陣営:種類、
   * checked=この行動で判定済み（残り0で軽減なし）の陣営:種類。
   * 追撃・反撃等の割り込み行動は新しいスコープで判定する。
   */
  barrierAction: { active: Set<string>; checked: Set<string> } | null;
}

function alive(list: Combatant[]): Combatant[] {
  const out: Combatant[] = [];
  for (const c of list) if (c.hp > 0) out.push(c);
  return out;
}

function sideList(st: BattleState, side: Side): Combatant[] {
  return side === 'ally' ? st.allies : st.enemies;
}

function logLine(st: BattleState, text: string) {
  if (!st.log) return;
  if (st.deferredLogs) {
    st.deferredLogs.push(text);
    return;
  }
  if (st.log.length < 1000) st.log.push(text);
}

/** 保留中の行動内ログを出す（対象別ダメージ行の後） */
function flushDeferredLogs(st: BattleState) {
  const pending = st.deferredLogs;
  st.deferredLogs = null;
  if (!pending || !st.log) return;
  for (const line of pending) {
    if (st.log.length < 1000) st.log.push(line);
  }
}

/**
 * 対象別ダメージのログ（実機ログ形式）。
 * 見出し1行＋（結界・バリアの記述）＋対象ごとにダメージを1行ずつ出し、
 * 最後に保留中の行動内ログ（救出等）を出す。
 * 文法は対象の陣営で分ける: 敵対象は「◯◯にNダメージ」
 * （倒した時は「◯◯にNダメージを与えて倒した」）、味方対象は
 * 「◯◯はNダメージを受けた」（倒れた時は「◯◯はNダメージを受けて倒れた」）。
 * 同名敵は生成時にA/B等の接尾辞が付いているため区別できる。
 * 物理攻撃では対象ごとの攻撃回数・回避回数も併記する:
 *   全て回避: 「◯◯は全てかわした(N回)」（1回だけなら「◯◯はかわした」）
 *   一部回避: 「◯◯にNダメージ(M回中K回命中)」
 *   全て命中: 「◯◯にNダメージ(N回)」（1回だけなら回数表示なし）
 */
interface TargetHitStats {
  hits: number;
  evades: number;
}

function logDamageByTarget(
  st: BattleState,
  header: string,
  perTarget: Map<Combatant, number>,
  hitStats?: Map<Combatant, TargetHitStats>,
  opts: { fallen?: Set<Combatant>; barrierLog?: BarrierLog; evaded?: Combatant[] } = {}
) {
  // ログ収集は1戦目のみ。2戦目以降は対象別文字列の生成自体を省く
  if (!st.log) {
    st.deferredLogs = null;
    return;
  }
  // 行動中に保留したログ（救出等）は見出し・ダメージ行の後に出すため、
  // ここで保留を解除してから見出しを出す
  const pending = st.deferredLogs;
  st.deferredLogs = null;
  logLine(st, header);
  // 結界・バリアの記述は攻撃・詠唱の見出し直後に出す（対象別ダメージより前）
  if (opts.barrierLog) logBarrierEvents(st, opts.barrierLog);
  // 物理攻撃は攻撃した順（hitStatsの挿入順）で出す
  const targets = new Set<Combatant>([
    ...(hitStats?.keys() ?? []),
    ...perTarget.keys(),
  ]);
  for (const target of targets) {
    const stats = hitStats?.get(target);
    if (stats && stats.hits === 0 && stats.evades > 0) {
      logLine(
        st,
        stats.evades === 1
          ? `  ${target.name}はかわした`
          : `  ${target.name}は全てかわした(${stats.evades}回)`
      );
      continue;
    }
    const dmg = perTarget.get(target) ?? 0;
    // その攻撃で体力が0以下になった対象は、敵なら「ダメージを与えて倒した」、
    // 味方なら「ダメージを受けて倒れた」と出す
    // （救出・デスマーチで蘇生した場合も含む。蘇生行はこの後に出る）
    const fallen = opts.fallen?.has(target) ?? false;
    const damageText =
      target.side === 'enemy'
        ? `${target.name}に${dmg}ダメージ${fallen ? 'を与えて倒した' : ''}`
        : `${target.name}は${dmg}ダメージを${fallen ? '受けて倒れた' : '受けた'}`;
    if (!stats) {
      logLine(st, `  ${damageText}`);
    } else if (stats.evades > 0) {
      logLine(
        st,
        `  ${damageText}(${stats.hits + stats.evades}回中${stats.hits}回命中)`
      );
    } else if (stats.hits > 1) {
      logLine(st, `  ${damageText}(${stats.hits}回)`);
    } else {
      logLine(st, `  ${damageText}`);
    }
  }
  // ブレス回避も行動の内側（反応行動より前）に出す
  for (const target of opts.evaded ?? []) {
    logLine(st, `  ${target.name}はブレスを回避した`);
  }
  // 救出・デスマーチ・食いしばり・状態異常等の行動内ログはダメージ行の後
  if (pending && st.log) {
    for (const line of pending) {
      if (st.log.length < 1000) st.log.push(line);
    }
  }
}

const BARRIER_LABEL: Record<BarrierKind, string> = {
  phys: '物理結界',
  magic: '魔法結界',
  breath: 'ブレス結界',
};

/** 1行動分の結界・バリア効果の集計（対象別ダメージの後ろにまとめて出す） */
interface BarrierLogEntry {
  kind: BarrierKind;
  blocked: number;
  broken: number;
  remaining: number;
  shieldHalved: number;
  magicHalved: number;
}
type BarrierLog = Map<string, BarrierLogEntry>;

interface DealtInfo {
  /** 結界の1/3軽減が効いたか（同じ行動の2ヒット目以降も true） */
  barrierUsed: boolean;
  /** このヒットで結界を消費した回数（1行動につき各種最大1回） */
  barrierConsumed: number;
  barrierBroken: number;
  barrierRemaining: number;
  shieldBarrierUsed: boolean;
  magicBarrierUsed: boolean;
}

function recordBarrierLog(
  log: BarrierLog,
  target: Combatant,
  kind: BarrierKind,
  dealt: DealtInfo
) {
  if (
    dealt.barrierConsumed === 0 &&
    dealt.barrierBroken === 0 &&
    !dealt.shieldBarrierUsed &&
    !dealt.magicBarrierUsed
  ) {
    return;
  }
  const key = `${target.side}:${kind}`;
  let entry = log.get(key);
  if (!entry) {
    entry = {
      kind,
      blocked: 0,
      broken: 0,
      remaining: dealt.barrierRemaining,
      shieldHalved: 0,
      magicHalved: 0,
    };
    log.set(key, entry);
  }
  entry.blocked += dealt.barrierConsumed;
  entry.broken += dealt.barrierBroken;
  entry.remaining = dealt.barrierRemaining;
  if (dealt.shieldBarrierUsed) entry.shieldHalved += 1;
  if (dealt.magicBarrierUsed) entry.magicHalved += 1;
}

function logBarrierEvents(st: BattleState, log: BarrierLog) {
  for (const entry of log.values()) {
    if (entry.blocked > 0) {
      logLine(
        st,
        `  しかし、${BARRIER_LABEL[entry.kind]}に阻まれた(${entry.blocked}回、残り${entry.remaining}回)`
      );
    }
    if (entry.broken > 0) {
      logLine(
        st,
        `  ブーストで${BARRIER_LABEL[entry.kind]}を破壊した(${entry.broken}回分)`
      );
    }
    // シールド/マジックバリアは回数制限なし・戦闘中永続（Wiki防御系スキル・
    // 戦闘データ）。結界の消費回数のような表記にしないため回数は付けない
    if (entry.shieldHalved > 0) {
      logLine(st, '  シールドバリアでダメージが半減した');
    }
    if (entry.magicHalved > 0) {
      logLine(st, '  マジックバリアでダメージが半減した');
    }
  }
}

/** 狙われ率: 序数 i の重み 1/2^(i+1)、最後の2体は同率（Wiki隊列表） */
function pickTarget(st: BattleState, targets: Combatant[]): Combatant | null {
  const pool = alive(targets);
  // 通常は隊列順に並んでいるため、崩れている時だけ並び替える
  for (let i = 1; i < pool.length; i++) {
    if (pool[i].position < pool[i - 1].position) {
      pool.sort((a, b) => a.position - b.position);
      break;
    }
  }
  if (pool.length === 0) return null;
  const weights: number[] = [];
  let total = 0;
  for (let i = 0; i < pool.length; i++) {
    const exp = i === pool.length - 1 && pool.length > 1 ? i : i + 1;
    const w = 1 / Math.pow(2, exp);
    weights.push(w);
    total += w;
  }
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

/**
 * 1行動分の結界スコープを開始し、終了関数を返す。追撃・反撃等の
 * 割り込み行動は新しいスコープで判定し、終了時に元のスコープへ戻る。
 * reuse=true の時は既存スコープをそのまま使う（絶対零度の魔法＋眠り等、
 * 1行動を複数経路で処理する場合）。
 */
function beginBarrierAction(st: BattleState, reuse = false): () => void {
  if (reuse && st.barrierAction) return () => {};
  const prev = st.barrierAction;
  st.barrierAction = { active: new Set(), checked: new Set() };
  return () => {
    st.barrierAction = prev;
  };
}

/**
 * 結界の1/3軽減が効くか判定する。1行動につき各種1回だけ消費し、
 * 軽減はその行動の全ヒット・全対象に効く。スコープ外（単発処理）では
 * その場で1回消費する。
 */
function barrierReduction(
  st: BattleState,
  target: Combatant,
  kind: BarrierKind
): { active: boolean; consumed: number } {
  const store = st.barriers[target.side];
  const scope = st.barrierAction;
  if (!scope) {
    if (store[kind] > 0) {
      store[kind] -= 1;
      return { active: true, consumed: 1 };
    }
    return { active: false, consumed: 0 };
  }
  const key = `${target.side}:${kind}`;
  if (scope.active.has(key)) return { active: true, consumed: 0 };
  if (scope.checked.has(key)) return { active: false, consumed: 0 };
  scope.checked.add(key);
  if (store[kind] > 0) {
    store[kind] -= 1;
    scope.active.add(key);
    return { active: true, consumed: 1 };
  }
  return { active: false, consumed: 0 };
}

/**
 * 鉄壁（戦士Lv15・物理）・保護（僧侶Lv15・魔法）・守護（君主Lv15・ブレス）:
 * 所持者より後列の味方が受けるダメージを通常2/3・マスター1/2に軽減する
 * （職業スキル定義。複数所持時の重ね掛けは未確認のため最強の1件のみ）。
 */
function rearGuardMult(st: BattleState, target: Combatant, kind: BarrierKind): number {
  const skillName = kind === 'phys' ? '鉄壁' : kind === 'magic' ? '保護' : '守護';
  let mult = 1;
  for (const c of alive(sideList(st, target.side))) {
    if (c.position >= target.position) continue;
    if (hasBaseSkill(c, skillName)) {
      mult = Math.min(mult, isMasterSkill(c, skillName) ? 1 / 2 : 2 / 3);
    }
  }
  return mult;
}

function dealDamage(
  st: BattleState,
  target: Combatant,
  damage: number,
  kind: BarrierKind,
  opts: { barrierBreak?: boolean } = {}
): { dmg: number; fallen: boolean } & DealtInfo {
  // ブーストが乗った攻撃は対応結界を全て破壊し、軽減効果も発動しない
  const barrierBroken = opts.barrierBreak ? st.barriers[target.side][kind] : 0;
  if (opts.barrierBreak) st.barriers[target.side][kind] = 0;
  // 結界は1行動につき各種1回だけ消費し、軽減は行動全体に効く
  const barrier = opts.barrierBreak
    ? { active: false, consumed: 0 }
    : barrierReduction(st, target, kind);
  const barrierUsed = barrier.active;
  let dmg = barrierUsed ? damage / 3 : damage;
  if (target.defending) dmg /= 2;
  // シールドバリア: 攻撃・ブレスダメージ半減 / マジックバリア: 魔法ダメージ半減
  const shieldBarrierUsed =
    (kind === 'phys' || kind === 'breath') && target.shieldBarrier;
  const magicBarrierUsed = kind === 'magic' && target.magicBarrier;
  if (shieldBarrierUsed) dmg *= 0.5;
  if (magicBarrierUsed) dmg *= 0.5;
  dmg *= rearGuardMult(st, target, kind);
  dmg = Math.max(0, Math.floor(dmg));
  // 食いしばり: HP2以上から死亡するダメージを受けた時、確率でHP1残る
  // （[戦姫Lv100]最後の戦士は確定、[盗賊Lv70]危機回避は運×1.0%/マスター運×1.2%）
  if (target.hp >= 2 && dmg >= target.hp) {
    const rate = hasBaseSkill(target, '最後の戦士')
      ? 100
      : skillRate(target, '危機回避', (c) =>
          c.base.luk * (isMasterSkill(c, '危機回避') ? 1.2 : 1)
        );
    if (rate > 0 && st.rng() * 100 < rate) {
      dmg = target.hp - 1;
      logLine(st, `${target.name}は食いしばった（HP1）`);
    }
  }
  target.hp = Math.max(0, target.hp - dmg);
  let fallen = target.hp === 0;
  if (fallen) {
    // [不死Lv99]デスマーチは死亡した瞬間に蘇生し、死亡していない扱いになる
    // （救出より先。闘争心・怒りの一撃の「倒した」判定にも影響しない）
    if (tryDeathmarch(st, target)) fallen = false;
    else tryRescue(st, target);
  }
  return {
    dmg,
    barrierUsed,
    barrierConsumed: barrier.consumed,
    barrierBroken,
    barrierRemaining: st.barriers[target.side][kind],
    shieldBarrierUsed,
    magicBarrierUsed,
    fallen,
  };
}

/** 回復結界: 所持者が生存している間、全ての回復量が2.0倍（マスター2.4倍） */
function healBarrierMult(st: BattleState, side: Side): number {
  return Math.max(1, ...alive(sideList(st, side)).map((c) => c.healBarrierValue));
}

/** 即時蘇生の発動率%（体力x1.0%、[x2.0]即時蘇生で2倍、上限80%） */
function instantReviveRate(c: Combatant): number {
  let rate = c.base.vit;
  if (c.skills.some((s) => s.includes('[x2.0]即時蘇生'))) rate *= 2;
  // 幸せのウサギの発動率上昇も適用する（Wiki発動率一覧「ほぼ全て」）
  for (let i = 0; i < c.rabbitBoosts; i++) {
    rate += (100 - rate) * (rate < 10 ? 0.03 : 0.06);
  }
  return Math.min(80, rate);
}

/** 即時蘇生を持つか（[魔剣士Lv150]黒の王は自分以外の味方全員に付与） */
function hasInstantRevive(st: BattleState, c: Combatant): boolean {
  if (hasBaseSkill(c, '即時蘇生')) return true;
  return sideList(st, c.side).some((x) => x !== c && hasSkill(x, '黒の王'));
}

/**
 * [不死Lv99]デスマーチ: 死亡した瞬間、即時蘇生と同じ率（上限50%）で
 * 最大HP5%で蘇生する。[戦術]強制蘇生・活性蘇生の効果は無い。
 */
function tryDeathmarch(st: BattleState, fallen: Combatant): boolean {
  if (!hasBaseSkill(fallen, 'デスマーチ')) return false;
  const rate = Math.min(50, instantReviveRate(fallen));
  if (st.rng() * 100 >= rate) return false;
  fallen.hp = Math.max(1, Math.floor(fallen.maxHp * 0.05));
  fallen.asleep = false;
  fallen.confused = false;
  logLine(st, `${fallen.name}はデスマーチで蘇生した（HP${fallen.hp}）`);
  return true;
}

function tryRescue(st: BattleState, fallen: Combatant) {
  const rescuers = alive(sideList(st, fallen.side))
    .filter((c) => c !== fallen && c.rescue && !c.asleep && c.actionsLeft > 0)
    .sort((a, b) => a.position - b.position);
  for (const r of rescuers) {
    // [僧侶Lv70]救出は僧侶魔法使用率で発動判定、マスターは必ず発動
    if (!r.rescueGuaranteed && st.rng() * 100 >= r.rates.priestPct) continue;
    // 救出で使う回復魔法の選択順はWiki未明記。パーティヒール救出は
    // 複数の倒れた仲間をまとめて救出し、倒れなかった仲間も回復する
    // 全体効果のため、全体救出が成立するパーティヒール優先で近似する
    const healSpell = ['パーティヒール', 'フルヒール', 'ヒールプラス', 'ヒール'].find(
      (n) => r.priestSpells.includes(n) && (r.spellUses[n] ?? 0) > 0
    );
    if (!healSpell) continue;
    consumeSpell(st, r, healSpell);
    // [戦術]瞬間蘇生: 救出で行動回数が消費されない（残行動は必要）
    if (!hasSkill(r, '瞬間蘇生')) r.actionsLeft -= 1;
    const healAmount = () =>
      (r.heal + 50) *
      randA(st.rng, r.base.luk) *
      r.magPower *
      (healSpell === 'ヒールプラス' ? 2.5 : 1) *
      spellMultRoll(st, r, healSpell) *
      // 祝福・魔法威力増幅・魔力結界はいずれも「魔法威力」バフで、
      // 魔法威力は回復魔法の回復量にも掛かる（Wiki Glossary）
      blessingMult(st, r) *
      st.amplify[r.side].magic *
      magicBarrierMult(st, r) *
      healBarrierMult(st, r.side);
    if (healSpell === 'パーティヒール') {
      // 全体救出: 倒れている全員を蘇生し、生存者（使用者含む）も回復する。
      // 回復量は通常のパーティヒールと同じく対象ごとにロールする
      const revived: string[] = [];
      const healed: string[] = [];
      for (const c of sideList(st, r.side)) {
        const amount = Math.floor(healAmount());
        if (c.hp <= 0) {
          c.hp = Math.min(c.maxHp, Math.max(1, amount));
          revived.push(`${c.name}はHP${c.hp}回復して生き返った`);
        } else if (c.hp < c.maxHp) {
          const before = c.hp;
          c.hp = Math.min(c.maxHp, c.hp + amount);
          if (c.hp > before) healed.push(`${c.name}は${c.hp - before}回復した`);
        }
      }
      logLine(st, `${r.name}の救出！（パーティヒール）`);
      for (const line of revived) logLine(st, `  ${line}`);
      for (const line of healed) logLine(st, `  ${line}`);
      return;
    }
    const amount = healSpell === 'フルヒール' ? fallen.maxHp : healAmount();
    fallen.hp = Math.min(fallen.maxHp, Math.max(1, Math.floor(amount)));
    logLine(st, `${r.name}の救出！`);
    logLine(st, `  ${fallen.name}はHP${fallen.hp}回復して生き返った`);
    return;
  }
}

/**
 * キュアの全体効果（Wiki魔法一覧）: パーティ全員の状態異常を治す。
 * 治せるのは1人につき1つまでで、眠り・混乱の両方ならランダムに片方。
 * 治った対象と状態名の一覧を返す（ログ用）。
 */
function cureParty(st: BattleState, actor: Combatant): string[] {
  const cured: string[] = [];
  for (const c of alive(sideList(st, actor.side))) {
    if (!c.asleep && !c.confused) continue;
    let status: string;
    if (c.asleep && c.confused) {
      if (st.rng() < 0.5) {
        c.asleep = false;
        status = '眠り';
      } else {
        c.confused = false;
        status = '混乱';
      }
    } else if (c.asleep) {
      c.asleep = false;
      status = '眠り';
    } else {
      c.confused = false;
      status = '混乱';
    }
    cured.push(`${c.name}の${status}が治った`);
  }
  return cured;
}

/** 即時キュア: 味方が状態異常になった時、僧侶魔法使用率で即座にキュア（回数消費） */
function tryInstantCure(st: BattleState, target: Combatant) {
  if (target.hp <= 0 || (!target.asleep && !target.confused)) return;
  const curers = alive(sideList(st, target.side))
    .filter(
      (c) =>
        hasBaseSkill(c, '即時キュア') &&
        !c.asleep &&
        !c.confused &&
        c.priestSpells.includes('キュア') &&
        (c.spellUses['キュア'] ?? 0) > 0
    )
    .sort((a, b) => a.position - b.position);
  for (const curer of curers) {
    if (st.rng() * 100 >= curer.rates.priestPct) continue;
    consumeSpell(st, curer, 'キュア');
    // キュア自体は全体効果なので、即時キュアでも全員の状態異常を治す
    const cured = cureParty(st, curer);
    logLine(st, `${curer.name}の即時キュア`);
    for (const line of cured) logLine(st, `  ${line}`);
    return;
  }
}

/**
 * 結界が効いた攻撃は状態異常確率も1/3（Wiki結界）。ダメージ側で既に
 * 軽減が効いていればそのまま1/3。そうでなければ結界判定を行い、
 * 消費は1行動につき各種1回まで（スリープクラウドの全対象で共有）。
 */
function barrierStatusFactor(
  st: BattleState,
  target: Combatant,
  barrierKind?: BarrierKind,
  barrierAlreadyUsed = false
): number {
  if (!barrierKind) return 1;
  if (barrierAlreadyUsed) return 1 / 3;
  return barrierReduction(st, target, barrierKind).active ? 1 / 3 : 1;
}

/**
 * 眠り攻撃の付与率（確定式）: 10%×(行動側Lv/標的側Lv)×眠り耐性。
 * Lv比上限5（要検証）、下限有無は要調査。複数回攻撃時はヒットごとに
 * 判定し、(1−眠らない確率^Hit回数)と等価になる。
 */
function sleepAttackChance(
  st: BattleState,
  actor: Combatant,
  target: Combatant,
  barrierKind?: BarrierKind,
  barrierAlreadyUsed = false
): boolean {
  const levelRatio = Math.min(5, actor.level / Math.max(1, target.level));
  const pct =
    10 *
    levelRatio *
    (target.sleepResistPct / 100) *
    barrierStatusFactor(st, target, barrierKind, barrierAlreadyUsed);
  return st.rng() * 100 < Math.min(95, pct);
}

/**
 * スリープクラウドの付与率（確定式）:
 * 50%×(魔法攻撃力/魔法防御力)×眠り耐性−上限値補正、上限95%。
 * 上限値補正の詳細は未確認のため、上限95%のクランプのみ適用する。
 */
function sleepCloudChance(
  st: BattleState,
  actor: Combatant,
  target: Combatant
): boolean {
  const mdef = Math.max(1, degraded(target.mdef, target));
  const magEff = actor.mag * (1 + actor.buffTrance / 100);
  const pct =
    50 *
    (magEff / mdef) *
    (target.sleepResistPct / 100) *
    barrierStatusFactor(st, target, 'magic');
  return st.rng() * 100 < Math.min(95, pct);
}

/**
 * 混乱（精神依存スキル）の成功率（確定式）:
 * X=50+(使用者精神−対象精神)×6、成功率=(X+[±◯%](個性含む))×混乱耐性。
 * 個性補正は対象側の [−15%]混乱に強い（容姿端麗）・[+15%]混乱に弱い
 * （誘惑に弱い）等をラベルから集計する。結界効果はWiki不明のため未適用。
 */
function confusionChance(
  st: BattleState,
  actor: Combatant,
  target: Combatant
): boolean {
  let adjust = 0;
  for (const s of target.skills) {
    const strong = s.match(/\[([+-]?\d+(?:\.\d+)?)%\]混乱に強い/);
    if (strong) adjust += Number(strong[1]);
    const weak = s.match(/\[([+-]?\d+(?:\.\d+)?)%\]混乱に弱い/);
    if (weak) adjust += Number(weak[1]);
    if (s.includes('容姿端麗')) adjust -= 15;
    if (s.includes('誘惑に弱い')) adjust += 15;
  }
  const x = 50 + (actor.base.spr - target.base.spr) * 6;
  const pct = Math.max(0, (x + adjust) * (target.confusionResistPct / 100));
  return st.rng() * 100 < Math.min(100, pct);
}

/**
 * 呪文使用回数の消費。[戦術]信仰は魔法使用時、精神×1.0%の確率で
 * 残り回数を消費しない（確定仕様）。
 */
function consumeSpell(st: BattleState, actor: Combatant, spell: string) {
  if (hasSkill(actor, '信仰') && st.rng() * 100 < Math.min(100, actor.base.spr)) {
    logLine(st, `  ${actor.name}の信仰: ${spell}の回数を消費しなかった`);
    return;
  }
  actor.spellUses[spell] = Math.max(0, (actor.spellUses[spell] ?? 1) - 1);
}

/**
 * 回数回復の対象になる呪文（残り回数が上限未満のもの）。
 * アタックアップ・シールドバリア・マジックバリアは使用可能回数の
 * 概念が無いため対象外（Wiki防御系スキル・戦闘データ）。
 * 知の扉の+1は上限を増やさないため、1回使っただけでは対象にならない。
 */
const NO_COUNT_SPELLS = new Set(['アタックアップ', 'シールドバリア', 'マジックバリア']);
function recoverableSpells(c: Combatant): string[] {
  return Object.keys(c.spellUses).filter(
    (name) => !NO_COUNT_SPELLS.has(name) && c.spellUses[name] < (c.spellUseCaps[name] ?? 1)
  );
}

/** 敵マスター原文に併記された率（例: 祈り(12.5%)）があれば優先する */
function embeddedRate(c: Combatant, name: string, fallback: number): number {
  const label = baseSkillLabel(c, name) ?? '';
  const m = label.match(cachedRegExp(`${name}\\((\\d+(?:\\.\\d+)?)[%％]\\)`));
  return m ? Number(m[1]) : fallback;
}

/**
 * [信者Lv99]祈り（Wiki戦闘データ・Glossary）: 毎ターン開始時に発動し、
 * 味方全員の全ての魔法について、残り回数が減っている場合にそれぞれ
 * 精神×0.5%の確率で1回分回復する（魔法ごとに個別判定）。
 * 複数所持時の重複可否は未確認のため所持者ごとに判定する近似。
 */
function processPrayer(st: BattleState, side: Side) {
  const party = alive(sideList(st, side));
  for (const holder of party) {
    if (!hasBaseSkill(holder, '祈り')) continue;
    const rate = Math.min(100, embeddedRate(holder, '祈り', holder.base.spr * 0.5));
    let recovered = 0;
    for (const c of party) {
      for (const name of recoverableSpells(c)) {
        if (st.rng() * 100 < rate) {
          c.spellUses[name] += 1;
          recovered += 1;
        }
      }
    }
    if (recovered > 0) {
      logLine(st, `${holder.name}の祈り`);
      logLine(st, `  パーティメンバーの呪文回数が${recovered}回分回復した`);
    }
  }
}

/**
 * 物理攻撃が命中した時の呪文回数回復（Wiki戦闘データ・Glossary）。
 * - [魔法使いLv30]魔力吸収: 全ての魔法の使用可能回数を上限まで回復。
 *   アンチ・ヒーリングでも発動する（Wiki戦闘データ）。
 * - [戦術]吸精: 残り回数の減っている魔法からランダムに1種類を選び、
 *   精神×1.0%の確率で1回分回復。アンチ・ヒーリングでの発動は
 *   未確認のため物理攻撃のみとする。
 * 割り込み物理（追撃・反撃等）での発動可否は未確認のため、
 * 物理行動ごとに判定する近似。
 */
function processSpellRecoveryOnHit(
  st: BattleState,
  actor: Combatant,
  opts: { antiHealing?: boolean } = {}
) {
  if (actor.hp <= 0) return;
  if (hasBaseSkill(actor, '魔力吸収')) {
    let recovered = 0;
    for (const name of recoverableSpells(actor)) {
      recovered += (actor.spellUseCaps[name] ?? 1) - actor.spellUses[name];
      actor.spellUses[name] = actor.spellUseCaps[name] ?? 1;
    }
    if (recovered > 0) {
      logLine(st, `  ${actor.name}の魔力吸収: 呪文回数が上限まで回復した`);
    }
  }
  if (!opts.antiHealing && hasBaseSkill(actor, '吸精')) {
    const candidates = recoverableSpells(actor);
    if (candidates.length > 0) {
      const rate = Math.min(100, embeddedRate(actor, '吸精', actor.base.spr * 1.0));
      if (st.rng() * 100 < rate) {
        const name = candidates[Math.floor(st.rng() * candidates.length)];
        actor.spellUses[name] += 1;
        logLine(st, `  ${actor.name}の吸精: ${name}の回数が1回分回復した`);
      }
    }
  }
}

/** 物理攻撃1行動の結果（追撃・反撃・再攻撃の判定に使う） */
interface PhysResult {
  crit: boolean;
  hitCount: number;
  total: number;
  /** ヒットした相手 */
  hitTargets: Set<Combatant>;
  /** 回避された相手 */
  evadedBy: Set<Combatant>;
  /** この行動で倒れた相手（救出で蘇生した場合も含む） */
  fallen: Set<Combatant>;
  /** 最後のヒットで相手を倒したか（二天一流の構え条件） */
  lastHitKilled: boolean;
  /** パリィ・大盾で中断されたか */
  interrupted: boolean;
}

type InterruptKind = 'normal' | 'follow' | 'counter' | 'reattack' | 'niten';

interface PhysOptions {
  kind?: InterruptKind;
  label?: string;
  /** 攻撃力倍率（追撃60%/80%等） */
  atkMult?: number;
  /** 必殺率倍率（追撃50%・反撃50%/70%等） */
  critMult?: number;
  /** 命中精度倍率（群れ追う者50%・燕返し1.3倍・二天一流50%等） */
  hitMult?: number;
  /** 攻撃回数◯%: 2撃目以降がこの確率でしか発生しない（1撃目は確定） */
  hitsRatePct?: number;
  /** 標的固定（反撃・二天一流） */
  fixedTarget?: Combatant;
}

/** かばう: HP半分以下の味方が狙われた時、前列から順に60%で狙いを変える */
function applyKabau(st: BattleState, target: Combatant, ratePct: number): Combatant {
  if (target.hp > target.maxHp / 2) return target;
  const guardians = alive(sideList(st, target.side))
    .filter((c) => c !== target && !c.asleep && hasBaseSkill(c, 'かばう'))
    .sort((a, b) => a.position - b.position);
  for (const g of guardians) {
    if (st.rng() * 100 < ratePct) {
      logLine(st, `  ${g.name}が${target.name}をかばった`);
      return g;
    }
  }
  return target;
}

/**
 * パリィ・大盾の成功率%（Wikiスキル発動率一覧の表・式から再構成）。
 * パリィ基本値=10+成功率上昇%＋自身の追加ダメージ基本値×(0.25+上昇%×0.004)
 * （表の全行と一致。基本値の上限99.9%）、大盾基本値=30+成功率上昇%。
 * 最終成功率は基本値−攻撃側の追加ダメージ基本値×0.5、上限95%。
 * パリィは自身が[武器]近距離攻撃を持つことが必須（大盾は不要）。
 * 発動条件（近距離物理攻撃・受けた1HIT目・残り攻撃回数2回以上・
 * その1撃で死亡しない）は呼び出し側 physicalAttack で判定する。
 * 魔法・ブレス・特殊攻撃では発動しない（物理攻撃の経路でのみ判定）。
 */
function parryRate(target: Combatant, attacker: Combatant): number {
  const bonus = (needle: string) => {
    let sum = 0;
    for (const s of target.skills) {
      const m = s.match(cachedRegExp(`\\[\\+(\\d+(?:\\.\\d+)?)%\\]${needle}成功率上昇`));
      if (m) sum += Number(m[1]);
    }
    return sum;
  };
  let best = 0;
  // パリィは近距離攻撃武器の所持が必須（敵は武器スキルが無いことが多く発動しない）
  if (hasBaseSkill(target, 'パリィ') && target.melee) {
    const b = bonus('パリィ');
    const base = Math.min(
      99.9,
      10 + b + target.additionalDamageBase * (0.25 + b * 0.004)
    );
    best = Math.max(best, Math.min(95, base - attacker.additionalDamageBase * 0.5));
  }
  if (hasBaseSkill(target, '大盾')) {
    best = Math.max(
      best,
      Math.min(95, 30 + bonus('大盾') - attacker.additionalDamageBase * 0.5)
    );
  }
  return Math.max(0, best);
}

/**
 * 命中・回避判定（確定式）:
 * 命中率 = 命中精度×乱数A×攻撃回数補正 − 回避能力×乱数A×残りHP補正 ± 限界値補正
 * 残りHP補正 = 0.5×(1+残りHP/最大HP) は呼び出し側で evaEff に含める。
 * 乱数Aは攻撃側・標的側で別々に振る。差が大きいと上限/下限へ
 * 張り付くのが正しい処理（単位換算は入れない）。
 */
function hitChance(
  st: BattleState,
  actor: Combatant,
  target: Combatant,
  hitEff: number,
  evaEff: number
): boolean {
  let minHit = 5;
  if (hasSkill(actor, '命中スキル')) minHit *= 2;
  if (hasSkill(target, '回避スキル')) minHit *= 0.6;
  if (target.base.agi > 20) minHit *= Math.pow(0.88, target.base.agi - 20);
  let minEva = 5;
  if (hasSkill(target, '回避スキル')) minEva *= 0.6;
  if (target.base.agi > 20) minEva *= Math.pow(0.88, target.base.agi - 20);
  if (hasSkill(target, '見切り')) minEva = isMasterSkill(target, '見切り') ? 40 : 30;
  // 神獣の加護（発動ターンは味方全体の最低回避率50%）はスキルデータに無く未実装
  const rawRate =
    hitEff * randA(st.rng, actor.base.luk) - evaEff * randA(st.rng, target.base.luk);
  const rate = Math.min(100 - minEva, Math.max(minHit, rawRate));
  return st.rng() * 100 < rate;
}

function physicalAttack(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[],
  opts: PhysOptions = {}
): PhysResult {
  // 結界消費は1行動につき各種1回まで（全ヒットに軽減が効く）
  const endBarrierAction = beginBarrierAction(st);
  try {
    return physicalAttackInner(st, actor, foes, opts);
  } finally {
    endBarrierAction();
  }
}

function physicalAttackInner(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[],
  opts: PhysOptions = {}
): PhysResult {
  const kind = opts.kind ?? 'normal';
  const crit = st.rng() * 100 < actor.critPct * (opts.critMult ?? 1);
  const form = formationMult(actor, sideList(st, actor.side));
  // 第4段: ブースト（HP99%以上）・戦闘中補正（指揮/覚醒/不屈/激闘）・怒り・ゾーン・加速
  const boost = boostRoll(st, actor);
  const buffMult = battleBuffMult(st, actor, 'phys') * boost.mult;
  const atkEff = actor.atk * (1 + actor.buffAnger / 100);
  const hitsTotal = effectiveHits(actor);
  let total = 0;
  let hitCount = 0;
  const hitsOnTarget = new Map<Combatant, number>();
  const result: PhysResult = {
    crit,
    hitCount: 0,
    total: 0,
    hitTargets: new Set(),
    evadedBy: new Set(),
    fallen: new Set(),
    lastHitKilled: false,
    interrupted: false,
  };
  const doubleSword = hasSkill(actor, '双剣');
  // 遠距離攻撃のみ（遠距離武器だけ）の攻撃にはパリィ・大盾は発動しない。
  // 遠近混合（近距離＋遠距離）は遠近両用の有無に関わらず発動する。
  // どちらも持たない場合（格闘・敵の武器スキルなし）は近距離扱い
  const rangedOnly = actor.ranged && !actor.melee;
  const perTargetDamage = new Map<Combatant, number>();
  const perTargetStats = new Map<Combatant, TargetHitStats>();
  const barrierLog: BarrierLog = new Map();
  // 行動内の救出・状態異常等のログは見出し・ダメージ行の後に出す
  st.deferredLogs = [];
  const statsOf = (target: Combatant): TargetHitStats => {
    let s = perTargetStats.get(target);
    if (!s) {
      s = { hits: 0, evades: 0 };
      perTargetStats.set(target, s);
    }
    return s;
  };
  for (let i = 0; i < hitsTotal; i++) {
    // 攻撃回数◯%制限: 1撃目は確定、以降は確率で発生（失敗した撃にも命中減衰がかかる）
    if (i > 0 && opts.hitsRatePct != null && st.rng() * 100 >= opts.hitsRatePct) continue;
    let target =
      opts.fixedTarget && opts.fixedTarget.hp > 0 ? opts.fixedTarget : pickTarget(st, foes);
    if (!target) break;
    // かばうは通常の物理攻撃のみ（反撃行動はかばえない。Wikiかばう）
    if (kind === 'normal' && !opts.fixedTarget) target = applyKabau(st, target, 60);
    // 命中精度減衰: 2撃目60%、以降×0.9（双剣は1撃遅れ）
    const decayIndex = doubleSword ? Math.max(0, i - 1) : i;
    const hitDecay = decayIndex === 0 ? 1 : 0.6 * Math.pow(0.9, decayIndex - 1);
    const evaEff =
      degraded(target.eva * (1 + target.buffZone / 100), target) *
      (target.asleep ? 1 / 3 : 1) *
      (0.5 + 0.5 * (target.hp / target.maxHp));
    const hitEff =
      actor.hit *
      (1 + actor.buffZone / 100) *
      accelHitMult(actor) *
      partyHitMult(st, actor) *
      hitDecay *
      (opts.hitMult ?? 1);
    if (!hitChance(st, actor, target, hitEff, evaEff)) {
      result.evadedBy.add(target);
      statsOf(target).evades += 1;
      continue;
    }
    statsOf(target).hits += 1;
    hitCount += 1;
    result.hitTargets.add(target);
    const nthOnTarget = (hitsOnTarget.get(target) ?? 0) + 1;
    hitsOnTarget.set(target, nthOnTarget);
    // ダメージ減衰はヒット数基準: 2ヒット目まで等倍、3ヒット目から×0.9（連続攻撃で無効）
    const dmgDecay =
      hasSkill(actor, '連続攻撃') || hitCount <= 2 ? 1 : Math.pow(0.9, hitCount - 2);
    // 物理ダメージ計算式（Wiki画像式をユーザーが色情報付きで提供した確定式。
    // 赤=行動側、青=標的側、橙=必殺発動時）:
    //   [{赤:攻撃力×赤:乱数A − 青:防御力×(青:乱数A − 橙:0.5)}×初撃ボーナス
    //     + 赤:追加ダメージ×青:貫通耐性スキル×追加ダメージボーナス]
    //     × 赤:与ダメージ補正 × 青:(貫通耐性以外の)被ダメージ補正
    // 乱数Aは攻撃側・防御側で別々に振り、それぞれの運で振れ幅が決まる。
    const atkRoll = atkEff * (opts.atkMult ?? 1) * randA(st.rng, actor.base.luk);
    const defNow = degraded(target.def * (1 + target.buffAnger / 100), target);
    // 必殺時は防御側の乱数Aから0.5を引く。Wiki本文例（運35:25〜50%、
    // 運10以下:0〜50%）どおり下限は0で止める（負にはならない）
    const defRand = randA(st.rng, target.base.luk);
    const defRoll = defNow * (crit ? Math.max(0, defRand - 0.5) : defRand);
    // 初撃ボーナスは{}内（攻撃−防御部分）にのみ掛かる。1撃目のみで、
    // Wiki本文「防御力を上回った威力部分」の増幅のため、{}内が正の時だけ
    // 適用する（負の部分を増幅しない）。判定は乱数前・劣化/怒り補正込みの
    // 攻防で、追撃等の攻撃力低下は判定に無関係
    let atkPart = atkRoll - defRoll;
    if (i === 0 && atkPart > 0) atkPart *= firstStrikeBonus(atkEff, defNow);
    // 追加ダメージ部分: 貫通耐性スキルと追加ダメージボーナス（同じ敵への
    // 11ヒット目以降）が掛かる。加速は追加ダメージ基本値がヒットごとに
    // +0.25（実数値比率で換算）
    const accelAdd =
      hasBaseSkill(actor, '加速') && actor.additionalDamageBase > 0
        ? 0.25 * actor.accelHits * (actor.additionalDamage / actor.additionalDamageBase)
        : 0;
    const addPart =
      (actor.additionalDamage + accelAdd) *
      target.pierceResist *
      additionalDamageBonus(actor.hit, degraded(target.eva, target), nthOnTarget);
    // 与ダメージ補正（赤）: 攻撃威力・アタックアップ・隊列補正・
    // ダメージ減衰（ヒット数）・種族特効・戦闘中補正（指揮/覚醒/激闘/
    // ブースト等）。必殺時は必殺威力（隠れ身+30%含む）もここに含める
    // [侍Lv15]一撃必殺: 攻撃回数1回の時、攻撃力2.0倍（マスター2.4倍）
    // ＋Lvごとに攻撃威力+0.4%（マスター+0.6%）。加算位置は未確認のため
    // 与ダメージ補正へ乗算する近似
    const ichigekiMult =
      hitsTotal === 1 && hasBaseSkill(actor, '一撃必殺')
        ? (isMasterSkill(actor, '一撃必殺') ? 2.4 : 2) *
          (1 + actor.level * (isMasterSkill(actor, '一撃必殺') ? 0.006 : 0.004))
        : 1;
    // [剣聖Lv15]連続攻撃: 減衰なしの代わりにダメージ30%減少（マスター10%減少）
    const continuousLabel = baseSkillLabel(actor, '連続攻撃');
    const continuousDmgMult =
      continuousLabel?.includes('剣聖') ? (continuousLabel.includes('マスター') ? 0.9 : 0.7) : 1;
    const giveMult =
      actor.atkPower *
      ichigekiMult *
      continuousDmgMult *
      (actor.attackUp ? 1.6 : 1) *
      form *
      dmgDecay *
      tokkoMult(actor, target) *
      buffMult *
      (crit ? actor.critPower * (hasBaseSkill(actor, '隠れ身') ? 1.3 : 1) : 1);
    // 被ダメージ補正（青、貫通耐性以外）: 物理耐性（物理ダメージ軽減・
    // 攻撃に強い/弱い）。必殺時は必殺耐性もここに含める。
    // 結界1/3・防御行動1/2・シールドバリア半減は dealDamage 側で
    // この後に適用する（被ダメージ補正相当として整理）
    const takeMult = target.physResist * (crit ? target.critResist : 1);
    const dmg = (atkPart + addPart) * giveMult * takeMult;
    const dealt = dealDamage(st, target, dmg, 'phys', { barrierBreak: boost.active });
    recordBarrierLog(barrierLog, target, 'phys', dealt);
    if (hasBaseSkill(actor, '加速')) actor.accelHits += 1;
    // [戦術]毒の刃: 最初にヒットした1撃のみ、確率で毒（即死）。
    // 対象が人型か魔物の敵に対して発動する（不死のエルダー(盗)が
    // 所持していることからも使用者分類ではなく対象分類の条件）。
    // 率は(全能力値合計-75)x0.2%、即死耐性で減衰（Wiki毒・発動率一覧）
    if (
      nthOnTarget === 1 &&
      target.hp > 0 &&
      hasBaseSkill(actor, '毒の刃') &&
      (target.category === '' || target.category === '人型' || target.category === '魔物')
    ) {
      const embedded = (baseSkillLabel(actor, '毒の刃') ?? '').match(/毒の刃\((\d+(?:\.\d+)?)[%％]\)/);
      const poisonRate =
        (embedded ? Number(embedded[1]) : bigRiseRate((baseSum(actor) - 75) * 0.2)) *
        (target.instantDeathResistPct / 100);
      if (st.rng() * 100 < poisonRate) {
        target.hp = 0;
        logLine(st, `  ${target.name}は毒の刃で倒れた`);
        if (!tryDeathmarch(st, target)) {
          tryRescue(st, target);
          result.fallen.add(target);
        }
      }
    }
    total += dealt.dmg;
    perTargetDamage.set(target, (perTargetDamage.get(target) ?? 0) + dealt.dmg);
    if (dealt.fallen) result.fallen.add(target);
    result.lastHitKilled = dealt.fallen && target.hp <= 0;
    applyPhysicalDegradation(target);
    if (target.hp > 0 && actor.sleepAttack && !target.asleep) {
      if (sleepAttackChance(st, actor, target, 'phys', dealt.barrierUsed)) {
        target.asleep = true;
        logLine(st, `  ${target.name}は眠ってしまった`);
        tryInstantCure(st, target);
      }
    }
    // [魔法使いマスターLv30]魔力吸収: 物理攻撃を当てた時に確率で眠り
    // （1HIT毎判定）。基本値=(攻撃側Lv/防御側Lv)×(魔法攻撃力/魔法防御力)
    // ×10%に眠り耐性と結界1/3を掛ける近似（Wiki攻撃系スキル）
    if (
      target.hp > 0 &&
      !target.asleep &&
      isMasterSkill(actor, '魔力吸収')
    ) {
      const pct =
        10 *
        (actor.level / Math.max(1, target.level)) *
        (actor.mag / Math.max(1, degraded(target.mdef, target))) *
        (target.sleepResistPct / 100) *
        barrierStatusFactor(st, target, 'phys', dealt.barrierUsed);
      if (st.rng() * 100 < Math.min(95, pct)) {
        target.asleep = true;
        logLine(st, `  ${target.name}は眠ってしまった`);
        tryInstantCure(st, target);
      }
    }
    if (target.hp > 0 && actor.mentalAttack && !target.confused) {
      if (confusionChance(st, actor, target)) {
        target.confused = true;
        logLine(st, `  ${target.name}は混乱した`);
        tryInstantCure(st, target);
      }
    }
    // パリィ・大盾（Wiki戦闘データ・Glossary）:
    // - 近距離の物理攻撃を受けた時のみ（遠距離攻撃には発動しない。
    //   遠近混合は遠近両用の有無に関わらず発動。魔法・ブレス・
    //   特殊攻撃の経路では判定自体を行わない）
    // - 残り攻撃回数が2回以上（攻撃を受ける前であれば3回以上）
    // - 発動タイミングはスキル所持者が受けた1HIT目のみ
    // - その1撃で死亡した場合は発動しない（救出で蘇生した場合も含む）
    // 成功時は相手の連続攻撃を強制中断し、追撃系・再攻撃系
    // （闘争心を除く）は続かない（processReattacks / 追撃判定側で処理）
    if (
      nthOnTarget === 1 &&
      target.hp > 0 &&
      !dealt.fallen &&
      !rangedOnly &&
      hitsTotal - i - 1 >= 2
    ) {
      const pr = parryRate(target, actor);
      if (pr > 0 && st.rng() * 100 < pr) {
        result.interrupted = true;
        logLine(
          st,
          `  ${target.name}が${actor.name}の${opts.label ?? '物理攻撃'}を受け止めた（パリィ・大盾）`
        );
        break;
      }
    }
  }
  result.hitCount = hitCount;
  result.total = total;
  // 吸収能力: 与えたダメージの割合で回復（割合は合計、上限は最高Lv分）
  if (total > 0 && actor.hp > 0) {
    let pct = 0;
    let maxLv = 0;
    for (const s of actor.skills) {
      const m = s.match(/\[(\d+(?:\.\d+)?)%\]吸収能力Lv(\d+)/);
      if (m) {
        pct += Number(m[1]);
        maxLv = Math.max(maxLv, Number(m[2]));
      }
    }
    if (pct > 0) {
      const cap = (actor.maxHp * (20 + 4 * maxLv)) / 100;
      const heal = Math.min(cap, (total * pct) / 100) * healBarrierMult(st, actor.side);
      actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(heal));
    }
  }
  // 魔力吸収・吸精: 物理攻撃が1回以上命中したら呪文回数を回復
  if (hitCount > 0) processSpellRecoveryOnHit(st, actor);
  logDamageByTarget(
    st,
    `${actor.name}の${opts.label ?? '物理攻撃'}${crit ? '（必殺）' : ''}: ${hitCount}/${hitsTotal}ヒット`,
    perTargetDamage,
    perTargetStats,
    { fallen: result.fallen, barrierLog }
  );
  return result;
}

/** 魔法/ブレス1行動の結果（魔法支援・勇猛果敢・怒りの一撃の判定に使う） */
interface MagicResult {
  total: number;
  /** 効果が及んだ相手（ダメージ>0、または眠らせた相手） */
  effected: Set<Combatant>;
  fallen: Set<Combatant>;
}

function magicAttack(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[],
  spell: string,
  opts: {
    fixedTarget?: Combatant;
    arrowCount?: number;
    consume?: boolean;
    label?: string;
    /** 威力倍率（ターン指定魔法の2.5倍等） */
    powerMult?: number;
    /** 対象数を上書き（招雷の全体・6〜12体近似等） */
    targetCount?: number;
    /** 対象を明示（核爆弾の敵味方全体等） */
    explicitTargets?: Combatant[];
    /** 既存の結界スコープを共有する（絶対零度の魔法＋眠り判定） */
    reuseBarrierAction?: boolean;
  } = {}
): MagicResult {
  // 結界消費は1行動につき各種1回まで（全対象に軽減が効く）
  const endBarrierAction = beginBarrierAction(st, opts.reuseBarrierAction);
  try {
    return magicAttackInner(st, actor, foes, spell, opts);
  } finally {
    endBarrierAction();
  }
}

function magicAttackInner(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[],
  spell: string,
  opts: {
    fixedTarget?: Combatant;
    arrowCount?: number;
    consume?: boolean;
    label?: string;
    powerMult?: number;
    targetCount?: number;
    explicitTargets?: Combatant[];
    reuseBarrierAction?: boolean;
  } = {}
): MagicResult {
  const result: MagicResult = { total: 0, effected: new Set(), fallen: new Set() };
  announceBlessing(st, actor.side);
  // 行動内の救出・信仰等のログは見出し・ダメージ行の後に出す
  st.deferredLogs = [];
  if (opts.consume !== false) consumeSpell(st, actor, spell);
  if (spell === 'スリープクラウド') {
    const range = Math.floor(12 + actor.level / 6);
    const targets = alive(foes).sort((a, b) => a.position - b.position).slice(0, range);
    const barrierBefore = { ...st.barriers[foes[0]?.side ?? 'enemy'] };
    let slept = 0;
    for (const target of targets) {
      if (!target.asleep && sleepCloudChance(st, actor, target)) {
        target.asleep = true;
        slept += 1;
        result.effected.add(target);
        tryInstantCure(st, target);
      }
    }
    const pending = st.deferredLogs;
    st.deferredLogs = null;
    logLine(st, `${actor.name}の${opts.label ?? 'スリープクラウド'}: ${slept}体が眠った`);
    const barrierSide = foes[0]?.side ?? 'enemy';
    const blocked = barrierBefore.magic - st.barriers[barrierSide].magic;
    if (blocked > 0) {
      logLine(
        st,
        `  しかし、魔法結界に阻まれた(${blocked}回、残り${st.barriers[barrierSide].magic}回)`
      );
    }
    if (pending && st.log) {
      for (const line of pending) {
        if (st.log.length < 1000) st.log.push(line);
      }
    }
    return result;
  }
  const def = MAGE_SPELLS[spell];
  if (!def) {
    flushDeferredLogs(st);
    return result;
  }
  const range = opts.targetCount ?? def.range(actor.level);
  let targets: Combatant[];
  if (opts.explicitTargets) {
    targets = opts.explicitTargets.filter((x) => x.hp > 0);
  } else if (opts.fixedTarget) {
    targets = Array.from({ length: opts.arrowCount ?? 1 }, () => opts.fixedTarget!);
  } else if (spell === 'マジックアロー') {
    targets = [0, 1, 2].map(() => pickTarget(st, foes)).filter((x): x is Combatant => !!x);
  } else if (spell === 'サンダーボルト') {
    const target = pickTarget(st, foes);
    targets = target ? [target] : [];
  } else {
    targets = alive(foes).sort((a, b) => a.position - b.position).slice(0, range);
  }
  const baseVal = typeof def.base === 'function' ? def.base(actor.level) : def.base;
  const addDmg = baseVal * (1 + actor.level / 20);
  // ブースト・トランス（魔法攻撃力上昇）・戦闘中補正（覚醒/不屈/激闘。指揮系は物理のみ）
  const boost = boostRoll(st, actor);
  const magEff = actor.mag * (1 + actor.buffTrance / 100);
  // 必殺魔法: [術者Lv99]所持時のみ通常の必殺率で判定（詠唱ごとに1回、
  // 全対象に適用。実機ログの「必殺魔法(3.0倍)」表示に対応）
  const critMagic = actor.critMagic && st.rng() * 100 < actor.critPct;
  // 祝福・増幅（魔法威力増幅T・属性別◯◯増幅Lv）のPT全体倍率
  const partyMagMult =
    blessingMult(st, actor) *
    magicBarrierMult(st, actor) *
    st.amplify[actor.side].magic *
    (st.amplify[actor.side].element[def.element] ?? 1);
  let total = 0;
  const perTargetDamage = new Map<Combatant, number>();
  const barrierLog: BarrierLog = new Map();
  for (let target of targets) {
    if (target.hp <= 0) continue;
    // マジックアロー/サンダーボルトは低確率（5%以下・詳細不明）でかばえる
    if (!opts.fixedTarget && (spell === 'マジックアロー' || spell === 'サンダーボルト')) {
      target = applyKabau(st, target, 5);
    }
    // 魔法ダメージ計算式（確定式、赤=行動側・青=標的側・緑=ニュークリア時）:
    // [{赤:魔法攻撃力×赤:乱数A×呪文係数 − 青:魔法防御力×青:乱数A×緑:0.5
    //   + 呪文基本値×(1+赤:Lv/20)}×赤:Lv制限
    //  + {赤:魔法攻撃力×0.1 + 呪文基本値×(1+赤:Lv/20)×0.2}×赤:乱数B×緑:1.5]
    //  × 赤:与ダメージ補正 × 青:被ダメージ補正
    // 乱数Aは攻撃側・防御側で別々に振り、それぞれの運で振れ幅が決まる。
    const nuclear = spell === 'ニュークリア';
    // 必殺時は魔法防御力を無視する効果（形は未確認。物理必殺と同型の
    // 魔法防御力×max(0,乱数A−0.5)×(ニュークリア時0.5)で近似）
    const defRand = randA(st.rng, target.base.luk);
    const body =
      magEff * randA(st.rng, actor.base.luk) * def.coef -
      degraded(target.mdef, target) *
        (critMagic ? Math.max(0, defRand - 0.5) : defRand) *
        (nuclear ? 0.5 : 1) +
      addDmg;
    const pierce =
      (magEff * 0.1 + addDmg * 0.2) * randB(st.rng, actor.base.luk) * (nuclear ? 1.5 : 1);
    // 与ダメージ補正: 魔法の威力（magPower）・呪文倍率ロール（対象ごと）・
    // 祝福・増幅・戦闘中補正・ブースト・ターン指定倍率・必殺威力。
    // 被ダメージ補正: 魔法耐性・個別魔法耐性・必殺耐性（必殺時）。
    // 結界/防御/マジックバリアは dealDamage 側でこの後に適用する
    const dmg =
      (body * lvLimit(actor.level) + pierce) *
      actor.magPower *
      spellMultRoll(st, actor, spell) *
      partyMagMult *
      battleBuffMult(st, actor, 'magic') *
      (critMagic
        ? actor.critPower * (hasBaseSkill(actor, '隠れ身') ? 1.3 : 1)
        : 1) *
      target.magicResist *
      (target.spellResist[def.element] ?? 1) *
      (critMagic ? target.critResist : 1) *
      (opts.powerMult ?? 1) *
      boost.mult;
    const dealt = dealDamage(st, target, Math.max(0, dmg), 'magic', {
      barrierBreak: boost.active,
    });
    recordBarrierLog(barrierLog, target, 'magic', dealt);
    total += dealt.dmg;
    perTargetDamage.set(target, (perTargetDamage.get(target) ?? 0) + dealt.dmg);
    if (dealt.dmg > 0) result.effected.add(target);
    if (dealt.fallen) result.fallen.add(target);
    // 破壊魔法の劣化（確定式）: 劣化後=100−(100−劣化量)×(100−係数)/100。
    // 係数はマジックアロー1HitあたりLv70=3/マスター=5、それ以外6/10。
    // 魔法使いLv70未満（destructionMaster=null）は劣化なし
    if (actor.destructionMaster != null) {
      const coef =
        spell === 'マジックアロー'
          ? actor.destructionMaster
            ? 5
            : 3
          : actor.destructionMaster
            ? 10
            : 6;
      applyArmorBreak(target, coef);
    }
  }
  result.total = total;
  // 実機ログ形式: 必殺魔法は倍率を見出しに、ダメージは対象ごとに1行
  logDamageByTarget(
    st,
    `${actor.name}の${opts.label ?? spell}${
      critMagic ? `（必殺魔法${actor.critPower.toFixed(1)}倍）` : ''
    }`,
    perTargetDamage,
    undefined,
    { fallen: result.fallen, barrierLog }
  );
  return result;
}

function breathAttack(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[],
  opts: {
    consume?: boolean;
    count?: number;
    label?: string;
    /** 強烈なブレスにならない（先制ブレス・熱風・アシッドブレス） */
    noStrong?: boolean;
    /** 残装甲の◯%を劣化させる（アシッドブレス5%） */
    armorBreakPct?: number;
  } = {}
): MagicResult {
  const result: MagicResult = { total: 0, effected: new Set(), fallen: new Set() };
  if (opts.consume !== false) actor.breathUses = Math.max(0, actor.breathUses - 1);
  const range = Math.max(1, Math.floor((actor.base.vit + 1) / 2));
  let total = 0;
  for (let n = 0; n < (opts.count ?? 1); n++) {
    // ブレス1回分が1行動。結界消費は1回までで全対象に軽減が効く
    // （ブレス反撃の2回分はそれぞれ別行動として判定する）
    const endBarrierAction = beginBarrierAction(st);
    const targets = alive(foes).sort((a, b) => a.position - b.position).slice(0, range);
    const strong = !opts.noStrong && actor.hp / actor.maxHp >= 0.99 && st.rng() < 0.5;
    const perTargetDamage = new Map<Combatant, number>();
    const barrierLog: BarrierLog = new Map();
    const evaded: Combatant[] = [];
    st.deferredLogs = [];
    for (const target of targets) {
      // ブレス回避率: (敏捷-20)×3%＋隠れ身30%（敵マスター254件のブレス回避率と全件一致）
      const evadePct =
        Math.max(0, target.base.agi - 20) * 3 +
        (hasBaseSkill(target, '隠れ身') ? 30 : 0);
      if (st.rng() * 100 < evadePct) {
        evaded.push(target);
        continue;
      }
      // ブレスダメージ計算式（確定式）:
      // 基本威力×ブレス威力倍率((体力²/100)×ブレス威力スキル)×乱数B
      // ×与ダメージ補正×被ダメージ補正。breathPowerに基本威力×体力倍率×
      // ブレス威力スキルを集計済み（敵はマスター値）。HP割合低下で威力低下、
      // HP99%以上で50%強烈なブレス1.8倍（先制ブレスは対象外）。
      // 与補正は戦闘中補正（覚醒/不屈/激闘。指揮系は物理のみ）、被補正はブレス耐性
      const dmg =
        actor.breathPower *
        randB(st.rng, actor.base.luk) *
        (actor.hp / actor.maxHp) *
        (strong ? 1.8 : 1) *
        battleBuffMult(st, actor, 'breath') *
        st.amplify[actor.side].breath *
        target.breathResist;
      const dealt = dealDamage(st, target, dmg, 'breath');
      recordBarrierLog(barrierLog, target, 'breath', dealt);
      total += dealt.dmg;
      perTargetDamage.set(target, (perTargetDamage.get(target) ?? 0) + dealt.dmg);
      if (dealt.dmg > 0) result.effected.add(target);
      if (dealt.fallen) result.fallen.add(target);
      if (opts.armorBreakPct) applyArmorBreak(target, opts.armorBreakPct);
    }
    logDamageByTarget(
      st,
      `${actor.name}の${opts.label ?? (strong ? '強烈なブレス' : 'ブレス')}`,
      perTargetDamage,
      undefined,
      { fallen: result.fallen, barrierLog, evaded }
    );
    endBarrierAction();
  }
  result.total = total;
  return result;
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
  const healAmount = (mult: number, spell: string) =>
    Math.floor(
      (actor.heal + 50) *
        randA(st.rng, actor.base.luk) *
        actor.magPower *
        mult *
        spellMultRoll(st, actor, spell) *
        // 祝福・魔法威力増幅・魔力結界はいずれも「魔法威力」バフで、
        // 魔法威力は回復魔法の回復量にも掛かる（Wiki Glossary）
        blessingMult(st, actor) *
        st.amplify[actor.side].magic *
        magicBarrierMult(st, actor) *
        healBarrierMult(st, actor.side)
    );
  switch (plan.spell) {
    case 'キュア': {
      consumeSpell(st, actor, 'キュア');
      // パーティ全員の状態異常を治す（1人1つまで、Wiki魔法一覧）
      const cured = cureParty(st, actor);
      logLine(st, `${actor.name}のキュア`);
      for (const line of cured) logLine(st, `  ${line}`);
      return;
    }
    case 'パーティヒール': {
      consumeSpell(st, actor, 'パーティヒール');
      logLine(st, `${actor.name}のパーティヒール`);
      for (const c of friends) {
        const before = c.hp;
        c.hp = Math.min(c.maxHp, c.hp + healAmount(1, 'パーティヒール'));
        if (c.hp > before) logLine(st, `  ${c.name}を${c.hp - before}回復`);
      }
      return;
    }
    case 'フルヒール': {
      consumeSpell(st, actor, 'フルヒール');
      plan.target.hp = plan.target.maxHp;
      logLine(st, `${actor.name}のフルヒール: ${plan.target.name}全回復`);
      return;
    }
    case 'ヒールプラス':
    case 'ヒール': {
      consumeSpell(st, actor, plan.spell);
      plan.target.hp = Math.min(
        plan.target.maxHp,
        plan.target.hp + healAmount(plan.spell === 'ヒールプラス' ? 2.5 : 1, plan.spell)
      );
      logLine(st, `${actor.name}の${plan.spell}: ${plan.target.name}を回復`);
      return;
    }
    case 'シールドバリア': {
      // 回数制限なし・戦闘中永続（Wiki防御系スキル・戦闘データ）。
      // 使用者が倒れても消えないため陣営全員にフラグを持たせる
      for (const c of sideList(st, actor.side)) c.shieldBarrier = true;
      logLine(st, `${actor.name}のシールドバリア`);
      logLine(
        st,
        '  パーティメンバー全員の物理・ブレスダメージが半減する（戦闘中永続）'
      );
      return;
    }
    case 'マジックバリア': {
      for (const c of sideList(st, actor.side)) c.magicBarrier = true;
      logLine(st, `${actor.name}のマジックバリア`);
      logLine(
        st,
        '  パーティメンバー全員の魔法ダメージが半減する（戦闘中永続）'
      );
      return;
    }
  }
}

/** 防御行動: 被ダメージ1/2＋ブレス/魔法回数回復・防御結界・劣化修復（Wiki防御行動） */
function defendAction(st: BattleState, actor: Combatant) {
  // [魔獣使いLv100]エレナの娘: 防御行動の代わりに死亡した味方をHP1で蘇生
  if (hasSkill(actor, 'エレナの娘')) {
    const dead = sideList(st, actor.side)
      .filter((c) => c.hp <= 0)
      .sort((a, b) => a.position - b.position)[0];
    if (dead) {
      dead.hp = 1;
      dead.asleep = false;
      dead.confused = false;
      logLine(st, `${actor.name}のエレナの娘: ${dead.name}がHP1で蘇生`);
      return;
    }
  }
  actor.defending = true;
  if (actor.breathKinds > 0) actor.breathUses += 1; // 1種類・1回分（上限なし）
  if (hasSkill(actor, '防御回復')) {
    const recoverable = recoverableSpells(actor);
    if (recoverable.length > 0) {
      const name = recoverable[Math.floor(st.rng() * recoverable.length)];
      actor.spellUses[name] += 1;
    }
  }
  const raisedBarriers: BarrierKind[] = [];
  for (const [needle, kind] of [
    ['防御結界(物理)', 'phys'],
    ['防御結界(魔法)', 'magic'],
    ['防御結界(ブレス)', 'breath'],
  ] as [string, BarrierKind][]) {
    if (hasSkill(actor, needle)) {
      st.barriers[actor.side][kind] += 1; // 加算ルール
      raisedBarriers.push(kind);
    }
  }
  repairDegradation(st, actor);
  logLine(st, `${actor.name}は防御した`);
  for (const kind of raisedBarriers) {
    logLine(
      st,
      `  ${BARRIER_LABEL[kind]}を張った（残り${st.barriers[actor.side][kind]}回）`
    );
  }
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

/** 使用可能な魔法使い魔法（魔法Lv順、アタックアップ使用済み除外） */
function usableMageSpells(st: BattleState, actor: Combatant): string[] {
  const partyAttackUp = sideList(st, actor.side).some((c) => c.attackUp);
  return MAGE_SPELL_ORDER.filter(
    (n) =>
      actor.mageSpells.includes(n) &&
      (actor.spellUses[n] ?? 0) > 0 &&
      !(n === 'アタックアップ' && (partyAttackUp || actor.confused))
  );
}

/** 魔法使い魔法を重み1:3:5:…で選ぶ */
function pickMageSpell(st: BattleState, usable: string[]): string {
  const weights = usable.map((_, i) => 2 * i + 1);
  let r = st.rng() * weights.reduce((x, y) => x + y, 0);
  for (let i = 0; i < usable.length; i++) {
    r -= weights[i];
    if (r <= 0) return usable[i];
  }
  return usable[usable.length - 1];
}

/**
 * 魔法行動の選択（連続行動用）。僧侶魔法は使用条件＋僧侶魔法使用率、
 * 魔法使い魔法は mageGate='rate' なら魔法使用率で判定し、
 * 'always' なら回数があれば必ず使う（剣と魔法の魔法側）。
 */
function magicChoice(
  st: BattleState,
  actor: Combatant,
  opts: { priestAllowed: boolean; mageGate: 'rate' | 'always' }
): ActionChoice | null {
  if (opts.priestAllowed && !actor.confused && actor.priestSpells.length > 0) {
    const plan = planPriest(st, actor);
    if (plan && st.rng() * 100 < actor.rates.priestPct) return { kind: 'priest', plan };
  }
  const usable = usableMageSpells(st, actor);
  if (usable.length > 0 && (opts.mageGate === 'always' || st.rng() * 100 < actor.rates.magePct)) {
    return { kind: 'mage', spell: pickMageSpell(st, usable) };
  }
  return null;
}

/** 選択した行動1回分の実行（追撃・反撃・二天一流の反応含む） */
function executeChoice(st: BattleState, actor: Combatant, choice: ActionChoice, foes: Combatant[]) {
  if (actor.hp <= 0) return;
  if (choice.kind === 'defend') {
    defendAction(st, actor);
  } else if (choice.kind === 'breath') {
    const breathResult = breathAttack(st, actor, foes);
    processCounters(st, actor, 'magic', new Set(), new Set(), breathResult.fallen);
    processNitenReaction(st, actor);
  } else if (choice.kind === 'priest') {
    priestAction(st, actor, choice.plan);
  } else if (choice.kind === 'mage' && choice.spell === 'アタックアップ') {
    consumeSpell(st, actor, 'アタックアップ');
    // PT全体の物理ダメージ1.6倍・戦闘中永続（使用者が倒れても継続）
    for (const c of sideList(st, actor.side)) c.attackUp = true;
    logLine(st, `${actor.name}のアタックアップ`);
  } else if (choice.kind === 'mage') {
    const targets = actor.confused ? sideList(st, actor.side) : foes;
    const magicResult = magicAttack(st, actor, targets, choice.spell);
    // 魔法支援・群れ追う者は効果が及んだ場合のみ、相手の追撃が反撃より先
    processMagicFollows(st, actor, magicResult);
    processCounters(st, actor, 'magic', magicResult.effected, new Set(), magicResult.fallen);
    processNitenReaction(st, actor);
  } else {
    performPhysical(st, actor, foes);
  }
}

/**
 * 行動回数1回分の実行。連続詠唱・剣と魔法は「連続行動」分類で、
 * 行動回数1回分に対して連続した2回の行動を行う（行動回数3回なら
 * 魔法使用回数があれば実質6回行動）。
 * - 剣と魔法: 魔法使用率=魔法を先に使用する確率。
 *   ①攻撃100%・魔法0%: 物理→魔法（魔法使い魔法のみ。僧侶魔法は
 *     魔法使用率0%だと一切使用しない）
 *   ②攻撃100%・魔法100%: 魔法→物理（魔法使い/僧侶魔法共通）
 *   ③攻撃0%・魔法100%: 魔法のみ（連続2回とも魔法）
 * - 連続詠唱: 魔法を2回唱える。唱える魔法が無ければ通常行動1回に落とす。
 * ブレスが選ばれた場合は単独行動とする近似。
 */
function executeActorAction(st: BattleState, actor: Combatant, foes: Combatant[]) {
  if (!actor.swordMagic && !actor.continuousCast) {
    executeChoice(st, actor, chooseAction(st, actor), foes);
    return;
  }
  if (
    actor.breathKinds > 0 &&
    actor.breathUses > 0 &&
    st.rng() * 100 < actor.rates.breathPct
  ) {
    executeChoice(st, actor, { kind: 'breath' }, foes);
    return;
  }
  if (actor.swordMagic) {
    const doMagic = () => {
      const choice = magicChoice(st, actor, {
        priestAllowed: actor.rates.magePct > 0,
        mageGate: 'always',
      });
      if (choice) executeChoice(st, actor, choice, foes);
    };
    const doPhysical = () => {
      if (actor.hp <= 0) return;
      if (st.rng() * 100 < actor.rates.attackPct) {
        executeChoice(st, actor, { kind: 'physical' }, foes);
      } else {
        executeChoice(st, actor, { kind: 'defend' }, foes);
      }
    };
    if (actor.rates.attackPct <= 0) {
      doMagic();
      doMagic();
    } else if (st.rng() * 100 < actor.rates.magePct) {
      doMagic();
      doPhysical();
    } else {
      doPhysical();
      doMagic();
    }
    return;
  }
  // 連続詠唱
  const first = magicChoice(st, actor, { priestAllowed: true, mageGate: 'rate' });
  if (!first) {
    // 唱える魔法が無い/使用率で外れた場合は通常行動1回分に落とす近似
    executeChoice(
      st,
      actor,
      st.rng() * 100 < actor.rates.attackPct ? { kind: 'physical' } : { kind: 'defend' },
      foes
    );
    return;
  }
  executeChoice(st, actor, first, foes);
  const second = magicChoice(st, actor, { priestAllowed: true, mageGate: 'rate' });
  if (second) executeChoice(st, actor, second, foes);
}


// ---------- 先制行動・特殊攻撃（第4段） ----------

/**
 * 魔法回復量を用いる特殊攻撃1ヒット（光の斬撃・アンチ・ヒーリング、確定式）。
 * 緑=呪文攻撃との相違部分、青緑=アンチ・ヒーリングのみ、黄土=光の斬撃のみ:
 * [{緑:魔法回復量×乱数A×緑:スキル係数
 *   − 魔法防御力×(乱数A−青緑:0.5※)
 *   + 緑:スキル基本値×(1+Lv/20)×黄土:追加ダメージボーナス}
 *  ×黄土:0.5※×Lv制限×青緑:初撃ボーナス
 *  + (緑:魔法回復量×0.1 + 緑:スキル基本値×(1+Lv/20)×0.2)×乱数B]
 *  × 与ダメージ補正 × 被ダメージ補正
 * ※通常攻撃と同じ必殺率で必殺が発動し、必殺関連補正が加わり追撃可能。
 * アンチ・ヒーリングは魔法回復量に応じた本体威力ボーナス（表）を本体部分へ。
 * 初撃ボーナス判定は魔法回復量−魔法防御力×3で近似する。
 */
function healMagicHit(
  st: BattleState,
  actor: Combatant,
  target: Combatant,
  kind: 'light' | 'anti',
  opts: { crit?: boolean; nthHitOnTarget?: number } = {}
): { dmg: number; fallen: boolean } & DealtInfo {
  announceBlessing(st, actor.side);
  const coef = kind === 'light' ? 0.6 : 0.3;
  const baseVal = kind === 'light' ? 100 : 50;
  const addDmg = baseVal * (1 + actor.level / 20);
  const mdef = degraded(target.mdef, target);
  const defRand = randA(st.rng, target.base.luk);
  const body =
    actor.heal * randA(st.rng, actor.base.luk) * coef -
    mdef * (kind === 'anti' && opts.crit ? Math.max(0, defRand - 0.5) : defRand) +
    addDmg *
      (kind === 'light'
        ? additionalDamageBonus(actor.hit, degraded(target.eva, target), opts.nthHitOnTarget ?? 1)
        : 1);
  const bodyAdjusted =
    body *
    (kind === 'anti' ? antiHealingBonus(actor.heal) : 1) *
    (kind === 'light' ? 0.5 : 1) *
    lvLimit(actor.level) *
    (kind === 'anti' && body > 0 ? firstStrikeBonus(actor.heal, mdef) : 1);
  const pierce = (actor.heal * 0.1 + addDmg * 0.2) * randB(st.rng, actor.base.luk);
  // 与ダメージ補正: 魔法威力・戦闘中補正・種族特効（光の斬撃）・必殺威力。
  // 被ダメージ補正: 魔法耐性・必殺耐性（必殺時）
  let dmg =
    (bodyAdjusted + pierce) *
    actor.magPower *
    blessingMult(st, actor) *
    magicBarrierMult(st, actor) *
    st.amplify[actor.side].magic *
    battleBuffMult(st, actor, 'magic') *
    target.magicResist;
  if (kind === 'light') dmg *= tokkoMult(actor, target);
  if (opts.crit) {
    dmg *=
      actor.critPower *
      (hasBaseSkill(actor, '隠れ身') ? 1.3 : 1) *
      target.critResist;
  }
  const dealt = dealDamage(st, target, Math.max(0, dmg), 'magic');
  return { ...dealt };
}

/**
 * [戦術]光の斬撃: 先制行動で精神x1.5%発動。係数0.60・基本値100。
 * 攻撃回数は ceil(通常攻撃回数/3)+1（上限99）、必中・減衰なし。
 * 必殺は通常攻撃と同じ必殺率でヒットごとに判定し、追撃も可能。
 * 種族特効が効く。倒した数x5%の激闘が付与される。
 */
function lightSlash(st: BattleState, actor: Combatant) {
  const endBarrierAction = beginBarrierAction(st);
  try {
    lightSlashInner(st, actor);
  } finally {
    endBarrierAction();
  }
}

function lightSlashInner(st: BattleState, actor: Combatant) {
  const foes = foesOf(st, actor);
  const hits = Math.min(99, Math.ceil(effectiveHits(actor) / 3) + 1);
  const hitsOnTarget = new Map<Combatant, number>();
  const perTargetDamage = new Map<Combatant, number>();
  const perTargetStats = new Map<Combatant, TargetHitStats>();
  const barrierLog: BarrierLog = new Map();
  const fallen = new Set<Combatant>();
  announceBlessing(st, actor.side);
  st.deferredLogs = [];
  let total = 0;
  let kills = 0;
  let anyCrit = false;
  let attempted = 0;
  for (let i = 0; i < hits; i++) {
    const target = pickTarget(st, foes);
    if (!target) break;
    attempted += 1;
    const nth = (hitsOnTarget.get(target) ?? 0) + 1;
    hitsOnTarget.set(target, nth);
    const stats = perTargetStats.get(target) ?? { hits: 0, evades: 0 };
    stats.hits += 1;
    perTargetStats.set(target, stats);
    const crit = st.rng() * 100 < actor.critPct;
    if (crit) anyCrit = true;
    const hit = healMagicHit(st, actor, target, 'light', { crit, nthHitOnTarget: nth });
    recordBarrierLog(barrierLog, target, 'magic', hit);
    total += hit.dmg;
    perTargetDamage.set(target, (perTargetDamage.get(target) ?? 0) + hit.dmg);
    if (hit.fallen) fallen.add(target);
    if (hit.fallen && target.hp <= 0) kills += 1;
  }
  if (kills > 0) actor.gekitouPct += kills * 5;
  logDamageByTarget(
    st,
    `${actor.name}の光の斬撃${anyCrit ? '（必殺）' : ''}(${attempted}回)`,
    perTargetDamage,
    perTargetStats,
    { fallen, barrierLog }
  );
  // 必殺が発動していれば味方の追撃が可能（確定仕様）
  if (anyCrit && total > 0) processCritFollows(st, actor);
}

/** アンチ・ヒーリングの魔法回復量ボーナス（Wiki表） */
function antiHealingBonus(heal: number): number {
  const table: [number, number][] = [
    [64000, 6.5], [48000, 5.4], [32000, 4.5], [16000, 3.75],
    [8000, 2.85], [4000, 2.2], [2000, 1.7], [1000, 1.3],
  ];
  for (const [threshold, mult] of table) if (heal >= threshold) return mult;
  return 1;
}

/**
 * [戦術]アンチ・ヒーリング: 通常攻撃が魔法回復量依存の魔法攻撃に変化。
 * 係数0.30・基本値50、攻撃回数1回固定、命中判定・必殺あり、劣化が進む。
 * 種族特効・隊列補正は無効。再攻撃は繋がらず、追撃は両方着火可能。
 */
function antiHealingAttack(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[]
): PhysResult {
  const endBarrierAction = beginBarrierAction(st);
  try {
    return antiHealingAttackInner(st, actor, foes);
  } finally {
    endBarrierAction();
  }
}

function antiHealingAttackInner(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[]
): PhysResult {
  const crit = st.rng() * 100 < actor.critPct;
  const result: PhysResult = {
    crit,
    hitCount: 0,
    total: 0,
    hitTargets: new Set(),
    evadedBy: new Set(),
    fallen: new Set(),
    lastHitKilled: false,
    interrupted: false,
  };
  announceBlessing(st, actor.side);
  st.deferredLogs = [];
  let target = pickTarget(st, foes);
  if (!target) {
    flushDeferredLogs(st);
    return result;
  }
  target = applyKabau(st, target, 60);
  const evaEff =
    degraded(target.eva * (1 + target.buffZone / 100), target) *
    (target.asleep ? 1 / 3 : 1) *
    (0.5 + 0.5 * (target.hp / target.maxHp));
  const hitEff = actor.hit * (1 + actor.buffZone / 100) * accelHitMult(actor);
  if (!hitChance(st, actor, target, hitEff, evaEff)) {
    result.evadedBy.add(target);
    logDamageByTarget(
      st,
      `${actor.name}のアンチ・ヒーリング${crit ? '（必殺）' : ''}`,
      new Map(),
      new Map([[target, { hits: 0, evades: 1 }]])
    );
    return result;
  }
  result.hitCount = 1;
  result.hitTargets.add(target);
  const hit = healMagicHit(st, actor, target, 'anti', { crit });
  result.total = hit.dmg;
  if (hit.fallen) result.fallen.add(target);
  result.lastHitKilled = hit.fallen && target.hp <= 0;
  applyPhysicalDegradation(target);
  if (hasBaseSkill(actor, '加速')) actor.accelHits += 1;
  if (target.hp > 0 && actor.sleepAttack && !target.asleep) {
    if (sleepAttackChance(st, actor, target, 'magic', hit.barrierUsed)) {
      target.asleep = true;
      logLine(st, `  ${target.name}は眠ってしまった`);
      tryInstantCure(st, target);
    }
  }
  // 吸収能力も有効（Wikiアンチ・ヒーリング）
  if (hit.dmg > 0 && actor.hp > 0) {
    let pct = 0;
    let maxLv = 0;
    for (const s of actor.skills) {
      const m = s.match(/\[(\d+(?:\.\d+)?)%\]吸収能力Lv(\d+)/);
      if (m) {
        pct += Number(m[1]);
        maxLv = Math.max(maxLv, Number(m[2]));
      }
    }
    if (pct > 0) {
      const cap = (actor.maxHp * (20 + 4 * maxLv)) / 100;
      const heal = Math.min(cap, (hit.dmg * pct) / 100) * healBarrierMult(st, actor.side);
      actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(heal));
    }
  }
  // 魔力吸収はアンチ・ヒーリングでも発動する（Wiki戦闘データ）。
  // 吸精の発動可否は未確認のため対象外
  processSpellRecoveryOnHit(st, actor, { antiHealing: true });
  const barrierLog: BarrierLog = new Map();
  recordBarrierLog(barrierLog, target, 'magic', hit);
  logDamageByTarget(
    st,
    `${actor.name}のアンチ・ヒーリング${crit ? '（必殺）' : ''}`,
    new Map([[target, hit.dmg]]),
    new Map([[target, { hits: 1, evades: 0 }]]),
    { fallen: result.fallen, barrierLog }
  );
  return result;
}

/**
 * 先制行動（ターン開始時）。発動順は敏捷順で近似し、
 * 先制攻撃への追撃・反撃は繋げない近似とする。
 */
function processPreemptive(st: BattleState) {
  const actors = [...st.allies, ...st.enemies]
    .filter((c) => c.hp > 0 && !c.asleep)
    .sort((a, b) => b.base.agi - a.base.agi || a.position - b.position);
  for (const actor of actors) {
    if (actor.hp <= 0) continue;
    if (alive(foesOf(st, actor)).length === 0) break;
    const foes = foesOf(st, actor);
    // 光の斬撃（精神x1.5%）
    if (hasBaseSkill(actor, '光の斬撃')) {
      const rate = skillRate(actor, '光の斬撃', (c) => c.base.spr * 1.5);
      if (roll(st, rate)) lightSlash(st, actor);
    }
    // 招雷: [戦術]は毎ターン確定で敵全体、[雷鳥Lv99]は敏捷x1.0%で6〜12体（9体近似）
    if (actor.hp > 0 && hasBaseSkill(actor, '招雷')) {
      const isTactics = (baseSkillLabel(actor, '招雷') ?? '').includes('戦術');
      const rate = isTactics ? 100 : skillRate(actor, '招雷', (c) => c.base.agi);
      if (roll(st, rate)) {
        const thunderCutter = alive(foes).find((c) => hasSkill(c, '雷切り'));
        if (thunderCutter) {
          // 雷切り: 招雷の全攻撃が集中し、(全能力値合計-120)%で無効化
          const count = alive(foes).length;
          const nullifyRate = Math.max(0, baseSum(thunderCutter) - 120);
          let landed = 0;
          for (let i = 0; i < count; i++) {
            if (st.rng() * 100 >= nullifyRate) landed += 1;
          }
          for (let i = 0; i < landed && thunderCutter.hp > 0; i++) {
            magicAttack(st, actor, foes, 'サンダーボルト', {
              fixedTarget: thunderCutter,
              consume: false,
              label: '招雷',
            });
          }
          logLine(st, `${thunderCutter.name}の雷切り: ${count - landed}発を無効化`);
        } else {
          magicAttack(st, actor, foes, 'サンダーボルト', {
            consume: false,
            label: '招雷',
            targetCount: isTactics ? alive(foes).length : 9,
          });
        }
      }
    }
    // 絶対零度: 毎ターン確定、ブリザード対応＋スリープクラウド効果。
    // 眠った相手は1/2で即死する
    if (actor.hp > 0 && hasBaseSkill(actor, '絶対零度')) {
      // 魔法ダメージと眠り判定は同じ1行動として結界消費を共有する
      const endBarrierAction = beginBarrierAction(st);
      const result = magicAttack(st, actor, foes, 'ブリザード', {
        consume: false,
        label: '絶対零度',
        reuseBarrierAction: true,
      });
      for (const target of alive(foes).sort((a, b) => a.position - b.position)) {
        if (result.effected.size > 0 && !target.asleep) {
          if (sleepCloudChance(st, actor, target)) {
            target.asleep = true;
            logLine(st, `  ${target.name}は凍りついて眠った`);
            if (st.rng() < 0.5) {
              target.hp = 0;
              logLine(st, `  ${target.name}は絶対零度で即死した`);
              if (!tryDeathmarch(st, target)) tryRescue(st, target);
            } else {
              tryInstantCure(st, target);
            }
          }
        }
      }
      endBarrierAction();
    }
    // ターン指定魔法（敵6〜12体=9体近似、対応呪文の倍率）
    const turnSpells: [string, number, string, number][] = [
      ['フロストノヴァ', 4, 'ブリザード', 2.5],
      ['メギドフレイム', 8, 'ファイヤーボール', 3],
      ['サンダーストーム', 12, 'サンダーボルト', 2],
      ['マジックレーザー', 16, 'マジックアロー', 3],
    ];
    for (const [name, turn, spell, mult] of turnSpells) {
      if (actor.hp > 0 && st.turn === turn && hasBaseSkill(actor, name)) {
        magicAttack(st, actor, foes, spell, {
          consume: false,
          label: name,
          powerMult: mult,
          targetCount: 9,
        });
      }
    }
    // 核爆弾: 20ターン目開始時、自身を含む敵味方全体にニュークリア
    if (actor.hp > 0 && st.turn === 20 && hasBaseSkill(actor, '核爆弾')) {
      magicAttack(st, actor, foes, 'ニュークリア', {
        consume: false,
        label: '核爆弾',
        explicitTargets: [...st.allies, ...st.enemies],
      });
    }
    // 熱風: [戦術]は毎ターン確定、[火鳥Lv99]は敏捷x1.0%。ブレス扱いで近似
    if (actor.hp > 0 && hasBaseSkill(actor, '熱風')) {
      const isTactics = (baseSkillLabel(actor, '熱風') ?? '').includes('戦術');
      const rate = isTactics ? 100 : skillRate(actor, '熱風', (c) => c.base.agi);
      if (roll(st, rate)) {
        breathAttack(st, actor, foes, { consume: false, noStrong: true, label: '熱風' });
      }
    }
    // アシッドブレス: (全能力値合計-107.5)x0.4%、残装甲5%劣化
    if (actor.hp > 0 && hasBaseSkill(actor, 'アシッドブレス')) {
      const rate = skillRate(actor, 'アシッドブレス', (c) =>
        bigRiseRate((baseSum(c) - 107.5) * 0.4)
      );
      if (roll(st, rate)) {
        breathAttack(st, actor, foes, {
          consume: false,
          noStrong: true,
          armorBreakPct: 5,
          label: 'アシッドブレス',
        });
      }
    }
    // 先制ブレス: 体力x1.0%。ブレス回数は減らず、強烈なブレスにならない。
    // 回数が残っていない状態で発動すると1回分増える
    if (actor.hp > 0 && hasBaseSkill(actor, '先制ブレス')) {
      const rate = skillRate(actor, '先制ブレス', (c) => c.base.vit);
      if (roll(st, rate)) {
        const wasEmpty = actor.breathUses <= 0;
        breathAttack(st, actor, foes, {
          consume: false,
          noStrong: true,
          label: '先制ブレス',
        });
        if (wasEmpty && actor.breathKinds > 0) actor.breathUses += 1;
      }
    }
  }
}

// ---------- 割り込み行動（追撃・反撃・再攻撃・二天一流） ----------
// 連携可否表は記号が画像で読めないため、表の下の詳細文章から復元した
// 組み合わせで実装する（反撃の必殺→追撃、二天一流→無双連撃/[戦術]再攻撃、
// 魔法反撃→魔法支援/群れ追う者、パリィ中断後は闘争心以外の再攻撃不可）。
// 反撃→反撃・魔剣術等は本文に手がかりが少なく近似として繋げない。
// 順序は近似: 元行動 → 追撃 → 反撃 → 再攻撃 → 二天一流の反応。

function foesOf(st: BattleState, c: Combatant): Combatant[] {
  return sideList(st, c.side === 'ally' ? 'enemy' : 'ally');
}

/** 反撃率への補正: 反撃回避・被反撃率・反撃無効・反撃適正 */
function counterRate(defender: Combatant, attacker: Combatant, baseRate: number): number {
  if (hasSkill(attacker, '反撃無効')) return 0;
  let rate = baseRate * (attacker.counterResistPct / 100);
  for (const s of attacker.skills) {
    const m = s.match(/\[(\d+)\/(\d+)\]反撃回避/);
    if (m) rate *= Number(m[1]) / Number(m[2]);
  }
  for (const s of defender.skills) {
    const m = s.match(/\[(?:x)?(\d+(?:\.\d+)?)倍\]反撃適正/);
    if (m) rate *= Number(m[1]);
  }
  return Math.min(95, rate);
}

function roll(st: BattleState, ratePct: number): boolean {
  return ratePct > 0 && st.rng() * 100 < ratePct;
}

/** 反撃の物理攻撃（必殺率50%・攻撃回数30%、マスター職業スキルは70%・40%） */
function counterPhysical(st: BattleState, defender: Combatant, attacker: Combatant, name: string) {
  const masterJob = isMasterSkill(defender, name);
  performPhysical(st, defender, foesOf(st, defender), {
    kind: 'counter',
    label: `反撃[${name}]`,
    critMult: masterJob ? 0.7 : 0.5,
    hitsRatePct: masterJob ? 40 : 30,
    fixedTarget: attacker,
  });
}

/**
 * 反撃判定。attackKind='phys' は打ち合い/反骨精神/達人/鉄拳制裁/守護獣/
 * 魔法反撃/ブレス反撃、'magic' は勇猛果敢。怒りの一撃は両方で判定する。
 */
function processCounters(
  st: BattleState,
  actor: Combatant,
  attackKind: 'phys' | 'magic',
  hitTargets: Set<Combatant>,
  evadedBy: Set<Combatant>,
  fallen: Set<Combatant>
) {
  if (st.interruptDepth > 30) return;
  const defenders = sideList(st, actor.side === 'ally' ? 'enemy' : 'ally')
    // 魔法反撃だけは攻撃行動率0%でも発動する（Wiki追撃・反撃・再攻撃）
    .filter((c) => c.hp > 0 && !c.asleep && (c.rates.attackPct > 0 || hasBaseSkill(c, '魔法反撃')))
    .sort((a, b) => a.position - b.position);
  for (const defender of defenders) {
    if (actor.hp <= 0) break;
    const wasHit = hitTargets.has(defender);
    const wasEvaded = evadedBy.has(defender);
    const canPhys = canInterrupt(defender);
    if (attackKind === 'phys') {
      // 打ち合い（力×0.9%/マスター力×1.2%）→ 失敗したら反骨精神15%
      let countered = false;
      if (canPhys && wasHit && hasBaseSkill(defender, '打ち合い')) {
        const rate = skillRate(defender, '打ち合い', (c) =>
          c.base.str * (isMasterSkill(c, '打ち合い') ? 1.2 : 0.9)
        );
        if (roll(st, counterRate(defender, actor, rate))) {
          counterPhysical(st, defender, actor, '打ち合い');
          countered = true;
        }
      }
      if (canPhys && !countered && wasHit && hasBaseSkill(defender, '反骨精神')) {
        const rate = skillRate(defender, '反骨精神', () => 15);
        if (roll(st, counterRate(defender, actor, rate))) {
          counterPhysical(st, defender, actor, '反骨精神');
        }
      }
      // 達人（敏捷×0.8%/マスター敏捷×1.0%）: かわした時に反撃
      if (canPhys && actor.hp > 0 && wasEvaded && hasBaseSkill(defender, '達人')) {
        const rate = skillRate(defender, '達人', (c) =>
          c.base.agi * (isMasterSkill(c, '達人') ? 1 : 0.8)
        );
        if (roll(st, counterRate(defender, actor, rate))) {
          counterPhysical(st, defender, actor, '達人');
        }
      }
      // 鉄拳制裁15%: 格闘時（近距離武器なしを近似）に、かわした時に反撃
      if (canPhys && actor.hp > 0 && wasEvaded && !defender.melee && hasBaseSkill(defender, '鉄拳制裁')) {
        if (roll(st, counterRate(defender, actor, 15))) {
          counterPhysical(st, defender, actor, '鉄拳制裁');
        }
      }
      // 守護獣（体力×0.8%）: 自身と後列の味方が物理攻撃を受けた時に反撃
      if (canPhys && actor.hp > 0 && wasHit && hasBaseSkill(defender, '守護獣')) {
        const backHit = [...hitTargets].some(
          (x) => x.side === defender.side && x.position > defender.position
        );
        if (backHit) {
          const rate = skillRate(defender, '守護獣', (c) => c.base.vit * 0.8);
          if (roll(st, counterRate(defender, actor, rate))) {
            counterPhysical(st, defender, actor, '守護獣');
          }
        }
      }
      // 魔法反撃15%: マジックアローで反撃（攻撃回数20%: 1回64%/2回32%/3回4%）。
      // 呪文使用率0%・攻撃行動率0%でも発動する。
      if (actor.hp > 0 && wasHit && hasBaseSkill(defender, '魔法反撃')) {
        const rate = skillRate(defender, '魔法反撃', () => 15);
        if (roll(st, counterRate(defender, actor, rate))) {
          const r = st.rng();
          const arrows = r < 0.64 ? 1 : r < 0.96 ? 2 : 3;
          const counterResult = magicAttack(st, defender, foesOf(st, defender), 'マジックアロー', {
            fixedTarget: actor,
            arrowCount: arrows,
            consume: false,
            label: '魔法反撃',
          });
          // 連携表復元: 魔法反撃は魔法攻撃のため、味方の魔法支援・
          // 群れ追う者が繋がる（本文推定）
          processMagicFollows(st, defender, counterResult);
        }
      }
      // ブレス反撃15%: ブレスで反撃（Lv80以上で2回、強烈なブレスも可能）
      if (canPhys && actor.hp > 0 && wasHit && hasBaseSkill(defender, 'ブレス反撃')) {
        const rate = skillRate(defender, 'ブレス反撃', () => 15);
        if (roll(st, counterRate(defender, actor, rate))) {
          breathAttack(st, defender, foesOf(st, defender), {
            consume: false,
            count: defender.level >= 80 ? 2 : 1,
            label: 'ブレス反撃',
          });
        }
      }
    } else {
      // 勇猛果敢15%: 魔法攻撃を受けた時に反撃
      if (canPhys && wasHit && hasBaseSkill(defender, '勇猛果敢')) {
        const rate = skillRate(defender, '勇猛果敢', () => 15);
        if (roll(st, counterRate(defender, actor, rate))) {
          counterPhysical(st, defender, actor, '勇猛果敢');
        }
      }
    }
    // 怒りの一撃50%: PTメンバーが倒された時に反撃（自身が倒れて救出された場合も可）
    if (canPhys && actor.hp > 0 && fallen.size > 0 && hasBaseSkill(defender, '怒りの一撃')) {
      const allyFallen = [...fallen].some((x) => x.side === defender.side);
      if (allyFallen && roll(st, counterRate(defender, actor, 50))) {
        counterPhysical(st, defender, actor, '怒りの一撃');
      }
    }
  }
}

/** 味方の魔法に追撃する魔法支援・群れ追う者（効果が及んだ場合のみ） */
function processMagicFollows(st: BattleState, actor: Combatant, result: MagicResult) {
  if (result.effected.size === 0 || st.interruptDepth > 30) return;
  const followers = alive(sideList(st, actor.side))
    .filter((c) => c !== actor && canInterrupt(c))
    .sort((a, b) => a.position - b.position);
  for (const follower of followers) {
    if (alive(foesOf(st, follower)).length === 0) break;
    if (hasBaseSkill(follower, '魔法支援')) {
      // 10+敏捷×1.0%（マスター20+敏捷×1.2%）。攻撃力60%（マスター80%）、必殺率・攻撃回数50%
      const rate = skillRate(follower, '魔法支援', (c) =>
        isMasterSkill(c, '魔法支援') ? 20 + c.base.agi * 1.2 : 10 + c.base.agi
      );
      if (roll(st, rate)) {
        performPhysical(st, follower, foesOf(st, follower), {
          kind: 'follow',
          label: '追撃[魔法支援]',
          atkMult: isMasterSkill(follower, '魔法支援') ? 0.8 : 0.6,
          critMult: 0.5,
          hitsRatePct: 50,
        });
      }
    }
    if (hasBaseSkill(follower, '群れ追う者')) {
      // 知恵×1.0%。必殺率・攻撃回数・命中率50%低下
      const rate = skillRate(follower, '群れ追う者', (c) => c.base.wis);
      if (roll(st, rate)) {
        performPhysical(st, follower, foesOf(st, follower), {
          kind: 'follow',
          label: '追撃[群れ追う者]',
          critMult: 0.5,
          hitsRatePct: 50,
          hitMult: 0.5,
        });
      }
    }
  }
}

/** 味方の必殺攻撃に追撃する狩人の追撃（再攻撃系・必殺魔法・追撃自体には繋がらない） */
function processCritFollows(st: BattleState, actor: Combatant) {
  if (st.interruptDepth > 30) return;
  const followers = alive(sideList(st, actor.side))
    .filter((c) => c !== actor && canInterrupt(c) && hasBaseSkill(c, '追撃'))
    .sort((a, b) => a.position - b.position);
  for (const follower of followers) {
    if (alive(foesOf(st, follower)).length === 0) break;
    // 8+敏捷×0.5%（マスター16+敏捷×0.6%）。攻撃力60%（マスター80%）、必殺率・攻撃回数50%
    const rate = skillRate(follower, '追撃', (c) =>
      isMasterSkill(c, '追撃') ? 16 + c.base.agi * 0.6 : 8 + c.base.agi * 0.5
    );
    if (roll(st, rate)) {
      performPhysical(st, follower, foesOf(st, follower), {
        kind: 'follow',
        label: '追撃',
        atkMult: isMasterSkill(follower, '追撃') ? 0.8 : 0.6,
        critMult: 0.5,
        hitsRatePct: 50,
      });
    }
  }
}

/** 再攻撃判定（能力低下なし。再攻撃から追撃・再攻撃へは繋がらない） */
function processReattacks(
  st: BattleState,
  actor: Combatant,
  result: PhysResult,
  origin: InterruptKind
) {
  if (!canInterrupt(actor) || st.interruptDepth > 30) return;
  const killed = [...result.fallen].some((x) => x.hp <= 0);
  // パリィ・大盾で中断された攻撃からは、闘争心以外の再攻撃は続かない
  // （連携表復元、本文明記）
  const interrupted = result.interrupted;
  const again = (label: string, hitMult?: number) => {
    if (alive(foesOf(st, actor)).length === 0) return;
    performPhysical(st, actor, foesOf(st, actor), { kind: 'reattack', label, hitMult });
  };
  if (origin === 'normal' || origin === 'niten') {
    // 必殺連撃（敏捷×1.0%/マスター敏捷×1.1%）: 必殺攻撃の後に再攻撃
    if (!interrupted && result.crit && hasBaseSkill(actor, '必殺連撃')) {
      const rate = skillRate(actor, '必殺連撃', (c) =>
        c.base.agi * (isMasterSkill(c, '必殺連撃') ? 1.1 : 1)
      );
      if (roll(st, rate)) again('再攻撃[必殺連撃]');
    }
    // 殺意（敏捷×1.0%）: 敵を倒せた時に再攻撃（二天一流からは発動しない）
    if (!interrupted && origin === 'normal' && killed && hasBaseSkill(actor, '殺意')) {
      const rate = skillRate(actor, '殺意', (c) => c.base.agi);
      if (roll(st, rate)) again('再攻撃[殺意]');
    }
    // [戦術]再攻撃30%: 条件なし（二天一流からも繋がる。連携表復元）
    if (!interrupted && hasBaseSkill(actor, '再攻撃')) {
      if (roll(st, 30)) again('再攻撃');
    }
    // 無双連撃（剣器25%/[戦術]30%）: 再攻撃し続ける（暴走防止に10回まで。
    // 二天一流からも繋がる。連携表復元）
    if (!interrupted && hasBaseSkill(actor, '無双連撃')) {
      const rate = (baseSkillLabel(actor, '無双連撃') ?? '').includes('戦術') ? 30 : 25;
      for (let i = 0; i < 10 && actor.hp > 0 && roll(st, rate); i++) {
        again('再攻撃[無双連撃]');
      }
    }
  }
  if (origin === 'normal' || origin === 'follow' || origin === 'niten') {
    // 闘争心（力×1.0%）: 敵を1体も倒せなかった時に再攻撃（追撃系からは発動する）
    if (!killed && hasBaseSkill(actor, '闘争心')) {
      const rate = skillRate(actor, '闘争心', (c) => c.base.str);
      if (roll(st, rate)) again('再攻撃[闘争心]');
    }
    // 燕返し（敏捷×1.0%）: 攻撃を回避された時に再攻撃（命中精度約1.3倍）
    if (!interrupted && result.evadedBy.size > 0 && hasBaseSkill(actor, '燕返し')) {
      const rate = skillRate(actor, '燕返し', (c) => c.base.agi);
      if (roll(st, rate)) again('再攻撃[燕返し]', 1.3);
    }
  }
}

/** 二天一流の反応: 構えた者が、敵の通常行動に対して30%で攻撃（命中精度半減） */
function processNitenReaction(st: BattleState, actor: Combatant) {
  if (st.interruptDepth > 30 || actor.hp <= 0) return;
  const holders = alive(foesOf(st, actor))
    .filter((c) => c.nitenStance && canInterrupt(c))
    .sort((a, b) => a.position - b.position);
  for (const holder of holders) {
    if (actor.hp <= 0) break;
    const rate = Math.min(95, 30 * (hasSkill(holder, '再攻撃適正') ? 1.5 : 1));
    if (roll(st, rate)) {
      performPhysical(st, holder, foesOf(st, holder), {
        kind: 'niten',
        label: '二天一流',
        hitMult: 0.5,
        fixedTarget: actor,
      });
    }
  }
}

/**
 * 物理攻撃＋割り込み連携の実行。
 * 二天一流の構え: 物理攻撃で敵を倒すと構え直す（攻撃回数2回以上は最後の1回で
 * 倒す必要がある）。構えた後に倒せなかった物理行動で構えは解除される。
 */
function performPhysical(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[],
  opts: PhysOptions = {}
): PhysResult {
  const kind = opts.kind ?? 'normal';
  st.interruptDepth += 1;
  try {
    // アンチ・ヒーリング: 通常攻撃のみ変化（割り込みは物理のまま）。
    // 自身の再攻撃は繋がらず、追撃・反撃（物理/魔法両方）は着火する
    if (kind === 'normal' && hasBaseSkill(actor, 'アンチ・ヒーリング')) {
      const result = antiHealingAttack(st, actor, foes);
      if (result.crit && result.hitCount > 0) processCritFollows(st, actor);
      processCounters(st, actor, 'phys', result.hitTargets, result.evadedBy, result.fallen);
      processCounters(st, actor, 'magic', result.hitTargets, new Set(), result.fallen);
      processNitenReaction(st, actor);
      return result;
    }
    const result = physicalAttack(st, actor, foes, opts);
    const killed = [...result.fallen].some((x) => x.hp <= 0);
    // [剣士Lv70]激闘: 物理攻撃のたびに激闘値+5%（マスター+6%）。
    // [+◯%]激闘は1回あたりの加算に上乗せする近似
    if (kind === 'normal' && hasBaseSkill(actor, '激闘')) {
      let add = isMasterSkill(actor, '激闘') ? 6 : 5;
      for (const s of actor.skills) {
        const m = s.match(/^\[\+(\d+(?:\.\d+)?)%\]激闘$/);
        if (m) add += Number(m[1]);
      }
      actor.gekitouPct += add;
    }
    if (hasBaseSkill(actor, '二天一流')) {
      if (killed && (effectiveHits(actor) <= 1 || result.lastHitKilled)) {
        if (!actor.nitenStance) logLine(st, `  ${actor.name}は構え直した（二天一流）`);
        actor.nitenStance = true;
      } else if (actor.nitenStance && kind !== 'niten') {
        actor.nitenStance = false;
      } else if (kind === 'niten' && !killed) {
        actor.nitenStance = false;
      }
    }
    // 連携表復元: 反撃の必殺からも味方の追撃が繋がる（本文推定。
    // 追撃の除外は再攻撃系・必殺魔法・追撃自体のみ）
    if (
      (kind === 'normal' || kind === 'niten' || kind === 'counter') &&
      result.crit &&
      result.hitCount > 0 &&
      !result.interrupted
    ) {
      processCritFollows(st, actor);
    }
    if (kind !== 'counter') {
      processCounters(st, actor, 'phys', result.hitTargets, result.evadedBy, result.fallen);
    }
    if (kind === 'normal' || kind === 'follow' || kind === 'niten') {
      processReattacks(st, actor, result, kind);
    }
    if (kind === 'normal') processNitenReaction(st, actor);
    return result;
  } finally {
    st.interruptDepth -= 1;
  }
}


/**
 * ターン終了時のステータス上昇（Wiki戦闘データ表）。
 * 毎ターン上昇幅の範囲で上昇し、大幅上昇率で当たると同じ幅を
 * もう一度加算する近似（大幅時の上昇量はWiki未確認）。
 * 累計上限は99%（トランス系は無制限）。
 */
function turnEndBuffs(st: BattleState) {
  const rise = (
    c: Combatant,
    name: string,
    lo: number,
    hi: number,
    bigRate: number
  ): number => {
    let amount = lo + st.rng() * (hi - lo);
    const rate = skillRate(c, name, () => bigRiseRate(bigRate));
    if (roll(st, rate)) amount += lo + st.rng() * (hi - lo);
    return amount;
  };
  for (const c of [...st.allies, ...st.enemies]) {
    if (c.hp <= 0) continue;
    const total = baseSum(c);
    // ゾーン（命中・回避 3〜5%）: (合計-113)x0.3%
    if (hasBaseSkill(c, 'ゾーン')) {
      c.buffZone = Math.min(
        99,
        c.buffZone + rise(c, 'ゾーン', 3, 5, (total - 113) * 0.3)
      );
    }
    // 激昂（攻撃回数・行動速度 3〜5%）:
    // ((力+体力+敏捷)x3+(知恵+精神+運)x2-289)x0.1%
    if (hasBaseSkill(c, '激昂')) {
      const b = c.base;
      const weighted = (b.str + b.vit + b.agi) * 3 + (b.wis + b.spr + b.luk) * 2;
      c.buffGekkou = Math.min(
        99,
        c.buffGekkou + rise(c, '激昂', 3, 5, (weighted - 289) * 0.1)
      );
    }
    // 怒り（攻撃・防御 3〜5%）: (合計+力-135)x0.2%。怒りの一撃とは別
    if (c.skills.some((s) => /怒り(\(|$)/.test(s) && !s.includes('怒りの一撃'))) {
      c.buffAnger = Math.min(
        99,
        c.buffAnger + rise(c, '怒り', 3, 5, (total + c.base.str - 135) * 0.2)
      );
    }
    // タフネス（最大HP 1〜3%）: (合計+体力-135)x0.2%。回復能力より後に発動
    if (hasBaseSkill(c, 'タフネス')) {
      c.buffTough = Math.min(
        99,
        c.buffTough + rise(c, 'タフネス', 1, 3, (total + c.base.vit - 135) * 0.2)
      );
      c.maxHp = Math.round(c.baseMaxHp * (1 + c.buffTough / 100));
    }
    // トランス系（魔法攻撃・行動速度、上限なし）:
    // 大賢者1〜12% > ディープトランス4〜9% > トランス3〜6%（優先順位）
    const tranceRate = (total + c.base.wis - 131) * 0.2;
    if (hasBaseSkill(c, '大賢者')) {
      c.buffTrance += rise(c, '大賢者', 1, 12, tranceRate);
    } else if (hasBaseSkill(c, 'ディープトランス')) {
      c.buffTrance += rise(c, 'ディープトランス', 4, 9, tranceRate);
    } else if (hasBaseSkill(c, 'トランス')) {
      c.buffTrance += rise(c, 'トランス', 3, 6, tranceRate);
    }
  }
}

/** 蘇生時のHP（即時蘇生: 魔法回復量、ただし最大HP5%未満なら5%） */
function reviveHp(c: Combatant): number {
  return Math.min(
    c.maxHp,
    Math.max(1, Math.floor(Math.max(c.heal, c.maxHp * 0.05)))
  );
}

/**
 * ターン終了時の蘇生（最後に発動し、他のスキルの効果を受けない）。
 * 順序はネクロマンサー→リザレクション→即時蘇生の近似。
 */
function turnEndRevives(st: BattleState) {
  // [戦術]ネクロマンサー: 2ターン目から3ターン毎、即時蘇生持ちの味方全員を蘇生。
  // 活性蘇生は発動しない
  if (st.turn >= 2 && (st.turn - 2) % 3 === 0) {
    for (const party of [st.allies, st.enemies]) {
      if (!party.some((c) => c.hp > 0 && hasSkill(c, 'ネクロマンサー'))) continue;
      for (const c of party) {
        if (c.hp <= 0 && hasInstantRevive(st, c)) {
          c.hp = reviveHp(c);
          c.asleep = false;
          c.confused = false;
          logLine(st, `ネクロマンサー: ${c.name}が蘇生した（HP${c.hp}）`);
        }
      }
    }
  }
  // リザレクション: Lv1=9T、Lv2=7/14T、Lv3=5/10/15Tの終了時に
  // 最前列の死亡した味方1人を、そのキャラの魔法回復量で蘇生
  const resurrectionTurns: Record<number, number[]> = {
    1: [9],
    2: [7, 14],
    3: [5, 10, 15],
  };
  for (const holder of [...st.allies, ...st.enemies]) {
    if (holder.hp <= 0) continue;
    for (const s of holder.skills) {
      const m = s.match(/リザレクションLv(\d+)/);
      if (!m) continue;
      if (!(resurrectionTurns[Number(m[1])] ?? []).includes(st.turn)) continue;
      const dead = sideList(st, holder.side)
        .filter((c) => c.hp <= 0)
        .sort((a, b) => a.position - b.position)[0];
      if (dead) {
        dead.hp = Math.min(dead.maxHp, Math.max(1, Math.floor(dead.heal)));
        dead.asleep = false;
        dead.confused = false;
        logLine(st, `${holder.name}のリザレクション: ${dead.name}が蘇生した（HP${dead.hp}）`);
      }
    }
  }
  // [不死Lv50]即時蘇生: 体力x1.0%（[x2.0]で2倍、上限80%）。
  // [戦術]強制蘇生は戦闘中1回目の蘇生が100%。
  // [戦術]活性蘇生は最初の即時蘇生で確実に思い出しHP全快する
  for (const c of [...st.allies, ...st.enemies]) {
    if (c.hp > 0 || !hasInstantRevive(st, c)) continue;
    let rate = instantReviveRate(c);
    if (hasSkill(c, '強制蘇生') && !c.forcedReviveUsed) rate = 100;
    if (st.rng() * 100 >= rate) continue;
    if (hasSkill(c, '強制蘇生')) c.forcedReviveUsed = true;
    const active = hasSkill(c, '活性蘇生') && !c.instantReviveDone;
    c.instantReviveDone = true;
    c.hp = active ? c.maxHp : reviveHp(c);
    c.asleep = false;
    c.confused = false;
    logLine(
      st,
      `${c.name}は即時蘇生した（HP${c.hp}）${active ? ' 活性蘇生で全快' : ''}`
    );
  }
}

/** ターン開始時の全員HP状況（前処理区切りの前に出す） */
function logTurnStartHp(st: BattleState, turn: number) {
  if (!st.log) return;
  logLine(st, `── ${turn}ターン目 開始時HP ──`);
  for (const [label, party] of [
    ['味方', st.allies],
    ['敵', st.enemies],
  ] as [string, Combatant[]][]) {
    logLine(st, `${label}:`);
    for (const c of party) {
      const hp = Math.max(0, Math.floor(c.hp));
      logLine(
        st,
        `  (${hp}/${c.maxHp}) ${c.name}${hp <= 0 ? '（倒れている）' : ''}`
      );
    }
  }
}

/**
 * 戦闘員テンプレートの複製（1試行分）。
 * スキル解析（正規表現・ラベル走査）はテンプレート生成時に1回だけ行い、
 * 試行ごとに再解析しない。可変なのはスカラー値と spellUses だけなので、
 * skills・各種耐性表・判定キャッシュ等の不変データは共有する。
 */
function cloneCombatant(template: Combatant): Combatant {
  return { ...template, spellUses: { ...template.spellUses } };
}

function runBattle(
  allyTemplates: Combatant[],
  enemyTemplates: Combatant[],
  rng: () => number,
  maxTurns: number,
  collectLog: boolean
): { outcome: 'win' | 'lose' | 'draw'; turns: number; allies: Combatant[]; log: string[] } {
  const allies = allyTemplates.map(cloneCombatant);
  const enemies = enemyTemplates.map(cloneCombatant);
  const all = [...allies, ...enemies];
  const st: BattleState = {
    allies,
    enemies,
    barriers: {
      ally: { phys: 0, magic: 0, breath: 0 },
      enemy: { phys: 0, magic: 0, breath: 0 },
    },
    amplify: {
      ally: { magic: 1, element: {}, breath: 1 },
      enemy: { magic: 1, element: {}, breath: 1 },
    },
    rng,
    log: collectLog ? [] : null,
    blessingAnnounced: { ally: '', enemy: '' },
    buffAnnounced: {},
    turn: 0,
    interruptDepth: 0,
    deferredLogs: null,
    barrierAction: null,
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
    // ログは開始時HP／前処理（バフ・結界・増幅・先制行動）／本処理
    // （通常行動）／終了処理（全体回復・蘇生等）に区切る。先制行動は
    // 実機ログでもターン前処理の並び（増幅の後・通常行動の前）に出る
    // ため前処理側。HP状況は前処理の前に出す
    logTurnStartHp(st, turn);
    logLine(st, `── ${turn}ターン目 前処理 ──`);
    // ターン前処理は味方→敵の順に、各陣営の中で実機の並び
    // （指揮→祝福→魔力結界→回復結界→単騎突撃→知の扉→
    // フィールド/結界→増幅）で処理する。敵の祝福が味方の前処理に
    // 混ざらないように陣営ごとに分ける（46F実機ログ準拠）
    // 10ターン目に呪文使用回数+1回復（回数概念の無い呪文は対象外）
    if (turn === 10) {
      for (const c of all) {
        for (const name of recoverableSpells(c)) {
          c.spellUses[name] += 1;
        }
      }
    }
    for (const [side, party] of [
      ['ally', allies],
      ['enemy', enemies],
    ] as [Side, Combatant[]][]) {
      // [信者Lv99]祈り: 毎ターン開始時に味方全員の呪文回数を回復判定
      processPrayer(st, side);
      announceCommand(st, side);
      announceBlessing(st, side);
      announcePartyBuffs(st, side);
      if (turn === 1) {
        const holder = pickBuffHolder(
          party.filter((c) => c.hp > 0 && hasSkill(c, '知の扉'))
        );
        if (holder) {
          logLine(st, `${holder.name}の知の扉`);
          logLine(st, '  パーティメンバー全員の呪文回数が1回増えた');
        }
      }
      // フィールド系（Wiki防御系スキル）: 1ターン目開始時に結界10回分。
      // 結界Lv◯と同じく、残り回数が張る回数より多い場合は発動しない上書き
      if (turn === 1) {
        for (const c of party) {
          if (c.hp <= 0) continue;
          for (const [needle, kind] of [
            ['マテリアル・フィールド', 'phys'],
            ['アストラル・フィールド', 'magic'],
            ['ドラゴン・フィールド', 'breath'],
          ] as [string, BarrierKind][]) {
            if (hasSkill(c, needle) && st.barriers[c.side][kind] < 10) {
              st.barriers[c.side][kind] = 10;
              logLine(st, `${c.name}の${needle}`);
              logLine(
                st,
                `  パーティメンバーは${BARRIER_LABEL[kind]}で保護された(10回)`
              );
            }
          }
        }
      }
      // 自動結界Lv◯: ◯ターン目に◯枚（Wiki準拠。残り回数が多い場合は発動しない）
      for (const c of party) {
        if (c.hp <= 0) continue;
        for (const ev of c.autoBarriers) {
          if (ev.turn !== turn) continue;
          const store = st.barriers[c.side];
          if (store[ev.kind] < ev.turn) {
            store[ev.kind] = ev.turn;
            logLine(st, `${c.name}の${BARRIER_LABEL[ev.kind]}lv${ev.turn}`);
            logLine(
              st,
              `  パーティメンバーは${BARRIER_LABEL[ev.kind]}で保護された(${store[ev.kind]}回)`
            );
          }
        }
      }
      // 増幅バフ: 数字のターン開始時に発動しPT全体・永続・上位で上書き。
      // 発動後は所持者が倒れても消えない（Wiki Glossary）。
      // 魔法威力増幅T5=1.6/T10=2.0/T15=3.0/T20=5.0、
      // ◯◯増幅Lv1=1.3/Lv2=2.0/Lv3=2.8（属性別）、
      // ブレス増幅Lv1=1.3/Lv2=2.0/Lv3=2.8/Lv5=3.0/Lv10=5.0/Lv20=10.0。
      // 所持者が発動ターン開始時に生存している場合のみ発動する近似
      // （倍率表・属性キー変換は parseSchedules で事前解析済み）
      for (const c of party) {
        if (c.hp <= 0) continue;
        const amp = st.amplify[c.side];
        for (const ev of c.amplifyEvents) {
          if (ev.turn !== turn) continue;
          if (ev.type === 'magic' && ev.mult > amp.magic) {
            amp.magic = ev.mult;
            logLine(st, `${c.name}の${ev.labelName}`);
            logLine(st, `  パーティメンバーの魔法威力が${ev.mult}倍になった`);
          } else if (
            ev.type === 'element' &&
            ev.elementKey &&
            ev.mult > (amp.element[ev.elementKey] ?? 1)
          ) {
            amp.element[ev.elementKey] = ev.mult;
            logLine(st, `${c.name}の${ev.labelName}`);
            logLine(st, `  パーティメンバーの${ev.spellName}の威力が${ev.mult}倍になった`);
          } else if (ev.type === 'breath' && ev.mult > amp.breath) {
            amp.breath = ev.mult;
            logLine(st, `${c.name}の${ev.labelName}`);
            logLine(st, `  パーティメンバーのブレス威力が${ev.mult}倍になった`);
          }
        }
      }
    }
    // 幸せのウサギ所持者数（陣営ごとに生存者で数える）
    const rabbitCount: Record<Side, number> = {
      ally: allies.filter((x) => x.hp > 0 && hasSkill(x, '幸せのウサギ')).length,
      enemy: enemies.filter((x) => x.hp > 0 && hasSkill(x, '幸せのウサギ')).length,
    };
    for (const c of all) {
      c.nitenStance = false;
      c.defending = false;
      c.actedThisTurn = false;
      c.deadAtTurnStart = c.hp <= 0;
      // 幸せのウサギ: 自分以外の生存PTメンバーが所持している数
      c.rabbitBoosts =
        rabbitCount[c.side] - (c.hp > 0 && hasSkill(c, '幸せのウサギ') ? 1 : 0);
      // 覚醒（(全能力値合計-98)x0.3%）・王者の咆哮（敏捷x0.5%）は毎ターン判定
      c.awakened =
        c.hp > 0 &&
        hasBaseSkill(c, '覚醒') &&
        roll(st, skillRate(c, '覚醒', (x) => bigRiseRate((baseSum(x) - 98) * 0.3)));
      c.roarActive =
        c.hp > 0 &&
        hasBaseSkill(c, '王者の咆哮') &&
        roll(st, skillRate(c, '王者の咆哮', (x) => x.base.agi * 0.5));
      let actions = c.actionsPerTurn;
      // [機械Lv99]シフトアップ: 10ターン目以降行動+1
      if (turn >= 10 && hasBaseSkill(c, 'シフトアップ')) actions += 1;
      // [天妖Lv99]疾風迅雷: 1ターン目のみ行動+1
      if (turn === 1 && hasBaseSkill(c, '疾風迅雷')) actions += 1;
      if (hasSkill(c, '重装') && !hasSkill(c, '重装無効') && turn % 2 === 0) actions = 0;
      if (hasSkill(c, 'まどろみ') && turn % 3 !== 0) actions = 0;
      c.actionsLeft = c.hp > 0 ? actions : 0;
    }

    // 先制行動（光の斬撃・招雷・熱風等）。全滅したら通常行動へ進まない
    processPreemptive(st);
    if (alive(enemies).length === 0) return { outcome: 'win', turns: turn, allies, log: st.log ?? [] };
    if (alive(allies).length === 0) return { outcome: 'lose', turns: turn, allies, log: st.log ?? [] };

    logLine(st, `── ${turn}ターン目 本処理 ──`);
    // 行動順決定: 行動ごとに速度を振る
    interface Queued {
      actor: Combatant;
      speed: number;
    }
    const queue: Queued[] = [];
    for (const c of all) {
      for (let i = 0; i < c.actionsLeft; i++) {
        queue.push({
          actor: c,
          // 激昂・トランスの行動速度上昇を反映
          // 行動速度 = 敏捷²×乱数B×補正（敵マスター254件の行動速度値範囲と全件一致）
          speed:
            c.base.agi *
            c.base.agi *
            randB(rng, c.base.luk) *
            c.speedMult *
            (1 + c.buffGekkou / 100) *
            (1 + c.buffTrance / 100),
        });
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
        ? all
        : actor.side === 'ally'
          ? enemies
          : allies;
      executeActorAction(st, actor, foes);
    }

    logLine(st, `── ${turn}ターン目 終了処理 ──`);
    // ターン終了時の発動順（Wiki）: HPダメージ→回復→タフネス等の
    // ステータス上昇→蘇生（最後）
    // 1. HPダメージスキル（[-◯%]HPダメージLv◯）: 回復より先に発動し、
    //    食いしばりは可能。救出・結界・防御は適用しない近似
    for (const c of all) {
      if (c.hp <= 0) continue;
      for (const pct of c.hpDamagePcts) {
        let dmg = Math.floor((c.maxHp * pct) / 100);
        if (c.hp >= 2 && dmg >= c.hp) {
          const rate = hasBaseSkill(c, '最後の戦士')
            ? 100
            : skillRate(c, '危機回避', (x) =>
                x.base.luk * (isMasterSkill(x, '危機回避') ? 1.2 : 1)
              );
          if (rate > 0 && rng() * 100 < rate) dmg = c.hp - 1;
        }
        c.hp = Math.max(0, c.hp - dmg);
        if (c.hp === 0 && !tryDeathmarch(st, c)) {
          logLine(st, `${c.name}はHPダメージで倒れた`);
        }
      }
    }
    // 2. 回復能力・全体回復
    for (const c of all) {
      if (c.hp <= 0) continue;
      for (const ev of c.turnEndHeals) {
        if (ev.kind === 'rec') {
          c.hp = Math.min(
            c.maxHp,
            c.hp + Math.floor(((c.maxHp * ev.pct) / 100) * healBarrierMult(st, c.side))
          );
        } else {
          for (const f of alive(sideList(st, c.side))) {
            f.hp = Math.min(
              f.maxHp,
              f.hp + Math.floor(((c.heal * ev.pct) / 100) * healBarrierMult(st, c.side))
            );
          }
        }
      }
      if (hasSkill(c, '自動劣化修復')) repairDegradation(st, c);
      if (c.confused && rng() < 0.5) c.confused = false;
    }
    // 3. ステータス上昇（タフネスは回復能力より後）
    turnEndBuffs(st);
    // 4. 蘇生は最後
    turnEndRevives(st);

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

/**
 * モンテカルロ試行の分割実行器。
 * 味方・敵の戦闘員テンプレート（スキル解析済み）を1回だけ作り、
 * 試行ごとに複製して使う。step() で少しずつ進められるため、
 * UI側で描画を挟みながら実行して画面を固まらせない。
 * 乱数の消費順は一括実行と同一なので、同じシードで結果は変わらない。
 */
export interface BattleMonteCarloRunner {
  readonly totalTrials: number;
  readonly doneTrials: number;
  /** 最大 maxTrials 回分進める。全試行が終わったら true */
  step: (maxTrials: number) => boolean;
  /** 現在までの集計結果（途中でも呼べる。trials は完了分） */
  result: () => BattleSimResult;
}

export function createBattleMonteCarlo(
  allyInputs: BattleAllyInput[],
  options: BattleSimOptions
): BattleMonteCarloRunner {
  const trials = Math.max(1, Math.min(10000, Math.floor(options.trials)));
  const maxTurns = options.maxTurns ?? 20;
  const enemyMasters = babelFloorEnemies(options.floor);
  const allyTemplates = allyInputs.map((input, i) => allyCombatant(input, i));
  const enemyTemplates: Combatant[] = [];
  {
    let pos = 0;
    // 同名敵はスロットをまたいでもA/B/C…で区別する（対象別ログ用）
    const nameTotals = new Map<string, number>();
    for (const { master, count } of enemyMasters) {
      nameTotals.set(master.name, (nameTotals.get(master.name) ?? 0) + count);
    }
    const nameSeen = new Map<string, number>();
    for (const { master, count } of enemyMasters) {
      for (let i = 0; i < count; i++) {
        const seen = nameSeen.get(master.name) ?? 0;
        nameSeen.set(master.name, seen + 1);
        const suffix =
          (nameTotals.get(master.name) ?? 0) > 1 ? String.fromCharCode(65 + seen) : '';
        enemyTemplates.push(enemyCombatant(master, pos++, suffix));
      }
    }
  }
  const rng = mulberry32(options.seed);
  let done = 0;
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

  return {
    totalTrials: trials,
    get doneTrials() {
      return done;
    },
    step(maxTrials: number): boolean {
      const until = Math.min(trials, done + Math.max(1, Math.floor(maxTrials)));
      while (done < until) {
        const result = runBattle(
          allyTemplates,
          enemyTemplates,
          rng,
          maxTurns,
          Boolean(options.collectLog) && done === 0
        );
        if (done === 0) log = result.log;
        done += 1;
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
      return done >= trials;
    },
    result(): BattleSimResult {
      const n = Math.max(1, done);
      const winRate = wins / n;
      return {
        floor: options.floor,
        trials: done,
        seed: options.seed,
        wins,
        losses,
        draws,
        winRate,
        winRateStdErrPct: Math.sqrt((winRate * (1 - winRate)) / n) * 100,
        avgTurns: turnSum / n,
        deathRatePct: allyInputs.map((input, i) => ({
          name: input.name,
          pct: (deathCounts[i] / n) * 100,
        })),
        remainingHpBuckets: buckets.map((b) => ({ ...b })),
        avgRemainingHpPct: remainingSum / n,
        enemyNames: enemyMasters.map(({ master, count }) => `${master.name}×${count}`),
        log,
        approximations: BATTLE_SIM_APPROXIMATIONS,
        unimplemented: BATTLE_SIM_UNIMPLEMENTED,
      };
    },
  };
}

export function runBattleMonteCarlo(
  allyInputs: BattleAllyInput[],
  options: BattleSimOptions
): BattleSimResult {
  const runner = createBattleMonteCarlo(allyInputs, options);
  runner.step(runner.totalTrials);
  return runner.result();
}
