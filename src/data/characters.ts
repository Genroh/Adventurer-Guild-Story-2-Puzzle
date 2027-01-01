// 種族・職業・個性その2のデータ（冒険者ギルド物語2 Wiki* 2026-12-25 照合）
// 正本:
// - 種族データ https://wikiwiki.jp/guildmono2/%E7%A8%AE%E6%97%8F%E3%83%87%E3%83%BC%E3%82%BF
// - 職業データ https://wikiwiki.jp/guildmono2/%E8%81%B7%E6%A5%AD%E3%83%87%E3%83%BC%E3%82%BF
// - ステータスについて（職業係数） https://wikiwiki.jp/guildmono2/%E3%82%B9%E3%83%86%E3%83%BC%E3%82%BF%E3%82%B9%E3%81%AB%E3%81%A4%E3%81%84%E3%81%A6
// - 基本能力値一覧（個性その2） https://wikiwiki.jp/guildmono2/%E5%9F%BA%E6%9C%AC%E8%83%BD%E5%8A%9B%E5%80%A4%E4%B8%80%E8%A6%A7
//
// パッシブスキルはWiki掲載分をそのまま取り込む。種族スキル（Lv50/99等）と
// 職業スキル（Lv15/30/70）はパッシブとは別枠で、職業スキルは ClassDef.jobSkills
// に持たせ、ステータス計算へ直接効くものだけ calculator 側で反映する。

import type {
  BasicStatKey,
  CharacterSex,
  ClassDef,
  ClassJobSkill,
  CombatStatKey,
  Personality2Def,
  RaceDef,
  SkillEntry,
  SkillGroup,
} from '../types';

const s = (label: string, group: SkillGroup = 'other', value?: number): SkillEntry =>
  value === undefined ? { label, group } : { label, group, value };

const base = (
  str: number,
  wis: number,
  spr: number,
  vit: number,
  agi: number,
  luk: number
): Record<BasicStatKey, number> => ({ str, wis, spr, vit, agi, luk });

interface RaceSeed {
  id: string;
  name: string;
  maxLv: number;
  maxLvVerified?: boolean;
  slotBonus: number;
  sexes: CharacterSex[];
  baseStats: RaceDef['baseStats'];
  skills: SkillEntry[];
  note: string;
}

const RACE_SEEDS: RaceSeed[] = [
  {
    id: 'human',
    name: '人間',
    maxLv: 200,
    maxLvVerified: true,
    slotBonus: 0,
    sexes: ['male', 'female'],
    baseStats: { male: base(7, 7, 8, 7, 7, 7), female: base(6, 6, 7, 8, 8, 8) },
    skills: [
      s('[弱点]ニュークリア', 'resist'),
      s('[1.3倍]刀装備'),
      s('[+70%]獲得経験値+', 'expAdd', 70),
      s('[+50%]取得GP+', 'gpAdd', 50),
    ],
    note: '最大Lv200。男女で基本能力値と専用装備が異なる。Lv80以降は素の伸びが緩やか。',
  },
  {
    id: 'pygmy',
    name: 'ピグミーチャム',
    maxLv: 135,
    maxLvVerified: true,
    slotBonus: 1,
    sexes: ['male'],
    baseStats: { male: base(7, 9, 7, 6, 12, 15) },
    skills: [
      s('[個性]ギャンブル好き'),
      s('[個性+]交渉上手'),
      s('[+13]追加ダメージ'),
      s('[+3]攻撃回数アップ'),
      s('[弱点]ブリザード', 'resist'),
      s('[1/2]反撃回避'),
      s('[才能]回避能力'),
      s('[才能]罠解除能力'),
      s('[+1]アイテム装備可能数'),
      s('[1.3倍]細剣装備'),
      s('[+20%]アイテム獲得+', 'lootAdd', 20),
    ],
    note: '最大Lv135。敏捷・運が高くトレハン向き。固有[+1]アイテム装備可能数。',
  },
  {
    id: 'gnome',
    name: 'ノーム',
    maxLv: 140,
    maxLvVerified: true,
    slotBonus: 0,
    sexes: ['male'],
    baseStats: { male: base(8, 10, 12, 9, 5, 9) },
    skills: [
      s('[個性+]正直者'),
      s('[1.6倍]不死に特効', 'slayer'),
      s('[1.6倍]魔物に特効', 'slayer'),
      s('[Lv3]僧侶魔法'),
      s('[3回]ヒール'),
      s('[戦術]信仰'),
      s('[才能]命中精度'),
      s('[才能]魔法攻撃力'),
      s('[才能]魔法回復量'),
      s('[1.3倍]ワンド装備'),
      s('[1.3倍]ロッド装備'),
      s('[1.30]称号付与', 'titleAdd'),
    ],
    note: '最大Lv140。精神が高く僧侶・回復向き。命中・魔攻・回復に才能。',
  },
  {
    id: 'dwarf',
    name: 'ドワーフ',
    maxLv: 140,
    maxLvVerified: true,
    slotBonus: 1,
    sexes: ['male'],
    baseStats: { male: base(12, 6, 8, 12, 6, 9) },
    skills: [
      s('[個性]武具に興味がある'),
      s('[戦術]近距離攻撃適正'),
      s('[2/3]攻撃に強い', 'guard'),
      s('[戦術]劣化修復機能Lv5'),
      s('[才能]最大HP'),
      s('[才能]攻撃力'),
      s('[才能]防御力'),
      s('[1.4倍]重鎧装備'),
      s('[+1]アイテム装備可能数'),
      s('[+40%]取得GP+', 'gpAdd', 40),
    ],
    note: '最大Lv140。力・体力が高く物理壁向き。最大HP・攻撃力・防御力に才能。',
  },
  {
    id: 'darkelf',
    name: 'ダークエルフ',
    maxLv: 150,
    maxLvVerified: true,
    slotBonus: 0,
    sexes: ['male'],
    baseStats: { male: base(9, 12, 5, 8, 10, 7) },
    skills: [
      s('[個性]好戦的'),
      s('[+25%]攻撃威力の増減(%)', 'atkAmp', 25),
      s('[1.2倍]魔法威力', 'magAmp'),
      s('[戦術]毒の刃'),
      s('[+2]攻撃回数アップ'),
      s('[1/2]眠り抵抗', 'resist'),
      s('[1/2]混乱耐性', 'resist'),
      s('[才能]攻撃力'),
      s('[10%]魔法攻撃力→攻撃力', 'convert'),
      s('[仲間]森の民'),
    ],
    note: '最大Lv150。攻撃威力+25%と攻撃力才能を持つ攻撃的種族。',
  },
  {
    id: 'vampire',
    name: '吸血鬼',
    maxLv: 130,
    maxLvVerified: true,
    slotBonus: 1,
    sexes: ['male'],
    baseStats: { male: base(12, 10, 6, 11, 9, 10) },
    skills: [
      s('[個性+]容姿端麗'),
      s('[1.6倍]人型に特効', 'slayer'),
      s('[+15]追加ダメージ'),
      s('[Lv3]魔法使い魔法'),
      s('[3回]マジックアロー'),
      s('[戦術]吸精'),
      s('[吸血]吸血衝動'),
      s('[2/3]攻撃に強い', 'guard'),
      s('[2/3]魔法に強い', 'guard'),
      s('[弱点]ブレスに弱い', 'guard'),
      s('[12%]吸収能力Lv3'),
      s('[10%]回復能力Lv2'),
      s('[成長1.5倍]先天資質', 'growth', 1.5),
      s('[無能]最大HP'),
      s('[20%]魔法攻撃力→命中精度', 'convert'),
      s('[+1]アイテム装備可能数'),
      s('[1.3倍]法衣装備'),
      s('[0.66]獲得経験値', 'expMult', 0.66),
    ],
    note: '最大Lv130。成長1.5倍の万能種族。最大HP無能とブレス弱点が代償。',
  },
  {
    id: 'elf',
    name: 'エルフ',
    maxLv: 150,
    maxLvVerified: true,
    slotBonus: 0,
    sexes: ['female'],
    baseStats: { female: base(6, 10, 13, 7, 11, 12) },
    skills: [
      s('[個性+]自然が好き'),
      s('[個性+]博愛主義'),
      s('[1.6倍]不死に特効', 'slayer'),
      s('[3回]キュア'),
      s('[1/2]眠り抵抗', 'resist'),
      s('[1/2]混乱耐性', 'resist'),
      s('[6%]全体回復Lv2'),
      s('[才能]命中精度'),
      s('[+2]攻撃回数アップ'),
      s('[20%]魔法回復量→魔法防御力', 'convert'),
      s('[1.3倍]弓装備'),
      s('[仲間]森の民'),
    ],
    note: '最大Lv150。全種族最高の精神13。回復・状態異常対策向き。',
  },
  {
    id: 'psychic',
    name: 'サイキック',
    maxLv: 140,
    maxLvVerified: true,
    slotBonus: 0,
    sexes: ['female'],
    baseStats: { female: base(5, 15, 10, 6, 7, 8) },
    skills: [
      s('[個性+]魔術に詳しい'),
      s('[1.6倍]人型に特効', 'slayer'),
      s('[戦術]魔法威力増幅T10'),
      s('[Lv3]魔法使い魔法'),
      s('[3回]ニュークリア'),
      s('[10%]回復能力Lv2'),
      s('[才能]魔法防御力'),
      s('[戦術]ディープトランス'),
      s('[20%]魔法回復量→攻撃力', 'convert'),
      s('[20%]魔法攻撃力→HP', 'convert'),
      s('[1.15倍]ワンド装備'),
      s('[1.4倍]法衣装備'),
      s('[1.3倍]宝石装備'),
    ],
    note: '最大Lv140。全種族最高の知恵15。魔法攻撃特化。',
  },
  {
    id: 'werecat',
    name: 'ワーキャット',
    maxLv: 135,
    maxLvVerified: true,
    slotBonus: 0,
    sexes: ['female'],
    baseStats: { female: base(9, 6, 6, 9, 11, 11) },
    skills: [
      s('[個性]好奇心が強い'),
      s('[個性]誘惑に弱い'),
      s('[追加]眠り攻撃'),
      s('[1.6倍]魔物に特効', 'slayer'),
      s('[最大70]必殺率最大値'),
      s('[1.2倍]必殺威力', 'critAmp'),
      s('[2倍]眠りに弱い', 'resist'),
      s('[1/2]石化抵抗', 'resist'),
      s('[才能]最大HP'),
      s('[才能]回避能力'),
      s('[戦術]先制攻撃'),
      s('[+3]攻撃回数アップ'),
    ],
    note: '最大Lv135。必殺率上限70と必殺威力1.2倍を持つ物理アタッカー。',
  },
  {
    id: 'dragonnewt',
    name: 'ドラゴニュート',
    maxLv: 135,
    maxLvVerified: true,
    slotBonus: 1,
    sexes: ['female'],
    baseStats: { female: base(11, 7, 6, 12, 7, 9) },
    skills: [
      s('[個性]自然に興味がない'),
      s('[+25]必殺率アップ'),
      s('[最大+15]必殺率最大値上昇'),
      s('[戦術]ファイヤーブレス'),
      s('[1.1倍]ブレス強化', 'breathAmp'),
      s('[弱点]サンダーボルト', 'resist'),
      s('[-99%]ブレスダメージ軽減(%)', 'guard'),
      s('[-25%]混乱に強い', 'resist'),
      s('[成長1.1倍]優良種', 'growth', 1.1),
      s('[1.2倍]格闘1.2倍'),
      s('[才能]防御力'),
      s('[才能]魔法防御力'),
      s('[+1]アイテム装備可能数'),
      s('[1.5倍]アイテム防御力'),
      s('[1.4倍]鎧装備'),
    ],
    note: '最大Lv135。ブレス攻防と耐久に優れる。成長1.1倍。',
  },
  {
    id: 'amazoness',
    name: 'アマゾネス',
    maxLv: 135,
    maxLvVerified: true,
    slotBonus: 1,
    sexes: ['female'],
    baseStats: { female: base(11, 8, 7, 10, 10, 8) },
    skills: [
      s('[個性]魔術を知らない'),
      s('[+16]必殺率アップ'),
      s('[+1]攻撃回数アップ'),
      s('[+5]追加ダメージ'),
      s('[戦術]パリィ'),
      s('[才能]攻撃力'),
      s('[才能]回避能力'),
      s('[才能]罠解除能力'),
      s('[10%]魔法回復量→攻撃力', 'convert'),
      s('[仲間]同性親和'),
      s('[仲間]異性支配'),
      s('[+1]アイテム装備可能数'),
      s('[1.3倍]剣装備'),
    ],
    note: '最大Lv135。攻撃力・回避・罠解除に才能を持つ前衛向き種族。',
  },
  {
    id: 'homunculus',
    name: '魔造生物',
    maxLv: 99,
    maxLvVerified: true,
    slotBonus: 0,
    sexes: ['unknown'],
    baseStats: { unknown: base(5, 5, 5, 5, 5, 5) },
    skills: [
      s('[弱点]魔法に弱い', 'guard'),
      s('[+25%]混乱に弱い', 'resist'),
      s('[成長1.4倍]魔造生物', 'growth', 1.4),
      s('[+40%]格闘+40(%)'),
    ],
    note: '最大Lv99。基本能力値ALL5・成長1.4倍。Lv99完成体でLv依存式1.2倍。核はハッピーラビット／オメガ対応（他核は未対応）。個性その1は付けられない。',
  },
  {
    id: 'undeadman',
    name: 'アンデッドマン',
    maxLv: 140,
    maxLvVerified: true,
    slotBonus: 2,
    sexes: ['unknown'],
    baseStats: { unknown: base(8, 8, 8, 16, 8, 8) },
    skills: [
      s('[1/2]クリティカル・ガード', 'guard'),
      s('[2/3]魔法に強い', 'guard'),
      s('[抵抗]ブリザード', 'resist'),
      s('[抵抗]ニュークリア', 'resist'),
      s('[弱点]ファイヤーボール', 'resist'),
      s('[無効]眠り無効', 'resist'),
      s('[20%]回復能力Lv4'),
      s('[不死]アンデッド'),
      s('[半減]最大HP'),
      s('[+2]アイテム装備可能数'),
      s('[1.3倍]小手装備'),
      s('[1.4倍]鎧装備'),
    ],
    note: '最大Lv140。体力16と装備枠+2。最大HP半減が代償。',
  },
  {
    id: 'giant',
    name: '巨人',
    maxLv: 130,
    maxLvVerified: true,
    slotBonus: 3,
    sexes: ['unknown'],
    baseStats: { unknown: base(13, 5, 9, 15, 5, 6) },
    skills: [
      s('[個性]知識が乏しい'),
      s('[1.6倍]竜族に特効', 'slayer'),
      s('[-25%]混乱に強い', 'resist'),
      s('[1/3]石化耐性', 'resist'),
      s('[成長1.3倍]超人', 'growth', 1.3),
      s('[才能]最大HP'),
      s('[戦術]待機攻撃'),
      s('[+3]アイテム装備可能数'),
      s('[0.66]獲得経験値', 'expMult', 0.66),
    ],
    note: '最大Lv130。体力15・成長1.3倍・装備枠+3の壁役。',
  },
  {
    id: 'tengu',
    name: '天狗',
    maxLv: 130,
    maxLvVerified: true,
    slotBonus: 0,
    sexes: ['unknown'],
    baseStats: { unknown: base(8, 11, 8, 7, 13, 7) },
    skills: [
      s('[個性+]博識'),
      s('[戦術]遠距離攻撃適正'),
      s('[3回]サンダーボルト'),
      s('[1/10]反撃回避'),
      s('[弱点]マジックアロー', 'resist'),
      s('[1/2]混乱耐性', 'resist'),
      s('[戦術]高速行動'),
      s('[才能]攻撃回数'),
      s('[1.3倍]盾装備'),
      s('[2.0倍]アイテム魔法攻撃力'),
      s('[2.0倍]アイテム魔法回復量'),
      s('[0.66]獲得経験値', 'expMult', 0.66),
    ],
    note: '最大Lv130。敏捷13とアイテム魔攻・回復2.0倍の高速魔法職向き。',
  },
  {
    id: 'oni',
    name: '鬼',
    maxLv: 130,
    maxLvVerified: true,
    slotBonus: 1,
    sexes: ['unknown'],
    baseStats: { unknown: base(15, 6, 9, 10, 7, 8) },
    skills: [
      s('[個性+]力持ち'),
      s('[個性]食欲旺盛'),
      s('[1.6倍]人型に特効', 'slayer'),
      s('[1/2]貫通防御', 'guard'),
      s('[1/2]混乱耐性', 'resist'),
      s('[才能]攻撃力'),
      s('[才能]魔法防御力'),
      s('[無能]攻撃回数'),
      s('[+1]アイテム装備可能数'),
      s('[0.66]獲得経験値', 'expMult', 0.66),
    ],
    note: '最大Lv130。全種族最高の力15。攻撃回数無能が代償。',
  },
  {
    id: 'cyborg',
    name: 'サイボーグ',
    maxLv: 130,
    maxLvVerified: true,
    slotBonus: 1,
    sexes: ['unknown'],
    baseStats: { unknown: base(8, 7, 6, 7, 15, 10) },
    skills: [
      s('[弱点]攻撃に弱い', 'guard'),
      s('[1/10]貫通防御', 'guard'),
      s('[2/3]魔法に強い', 'guard'),
      s('[弱点]サンダーボルト', 'resist'),
      s('[2/3]ブレスに強い', 'guard'),
      s('[10%]回復能力Lv2'),
      s('[戦術]劣化修復機能Lv1'),
      s('[戦術]自動劣化修復'),
      s('[2.0倍]攻撃回数'),
      s('[無能]最大HP'),
      s('[2.0倍]アイテム防御力'),
      s('[+1]アイテム装備可能数'),
      s('[0.66]獲得経験値', 'expMult', 0.66),
      s('[0.66]取得GP', 'gpMult', 0.66),
    ],
    note: '最大Lv130。敏捷15・攻撃回数2.0倍。最大HP無能と弱点2種が代償。専用装備「常在戦場」を装備可能。',
  },
  {
    id: 'humanoid',
    name: 'ヒューマノイド',
    // WikiにLv上限の掲載なし（NPC専用種族）。計算上の上限として99を置く。
    maxLv: 99,
    maxLvVerified: false,
    slotBonus: 1,
    sexes: ['male', 'female'],
    baseStats: { male: base(6, 7, 6, 7, 6, 4), female: base(4, 11, 12, 4, 8, 3) },
    skills: [
      s('[才能]回避能力'),
      s('[才能]罠解除能力'),
      s('[+1]攻撃回数アップ'),
      s('[+1]アイテム装備可能数'),
    ],
    note: 'NPC専用種族（ヘリウス／リリィ）。男女で基本能力値が大きく異なる。Lv上限はWiki未掲載のため99として扱う。',
  },
];

/**
 * 種族スキル（Wiki「種族データ」2026-12-28照合）。
 * 戦闘シミュレーターで処理済みのものだけを付与する。効果が未確認・
 * 未実装のもの（学習能力・君臨・応援・集中詠唱・祈り・体当たり・
 * 反射回復・魔力分解・弱者狙い・先手必勝・飛翔・精神感応・完成体・
 * 突然変異・到達者）は付与しない（推測で確定させない）。
 */
const RACE_SKILL_SEEDS: Record<string, { level: number; label: string }[]> = {
  human: [{ level: 150, label: '[人間Lv150]ゾーン' }],
  pygmy: [{ level: 50, label: '[小人Lv50]隠れ身' }],
  gnome: [{ level: 99, label: '[信者Lv99]祈り' }],
  dwarf: [{ level: 50, label: '[地族Lv50]反骨精神' }],
  darkelf: [
    { level: 50, label: '[黒精Lv50]殺意' },
    { level: 99, label: '[黒精Lv99]群れ追う者' },
  ],
  vampire: [
    { level: 50, label: '[魔族Lv50]魔法反撃' },
    { level: 99, label: '[魔族Lv99]覚醒' },
  ],
  elf: [{ level: 99, label: '[妖精Lv99]即時キュア' }],
  psychic: [{ level: 99, label: '[術者Lv99]必殺魔法' }],
  dragonnewt: [
    { level: 50, label: '[竜族Lv50]ブレス反撃' },
    { level: 99, label: '[竜族Lv99]先制ブレス' },
  ],
  amazoness: [
    { level: 50, label: '[女傑Lv50]勇猛果敢' },
    { level: 99, label: '[女傑Lv99]激昂' },
  ],
  undeadman: [
    { level: 50, label: '[不死Lv50]即時蘇生' },
    { level: 99, label: '[不死Lv99]デスマーチ' },
  ],
  giant: [
    { level: 50, label: '[巨人Lv50]かばう' },
    { level: 99, label: '[巨人Lv99]タフネス' },
  ],
  tengu: [{ level: 99, label: '[天妖Lv99]疾風迅雷' }],
  oni: [
    { level: 50, label: '[鬼神Lv50]闘争心' },
    { level: 99, label: '[鬼神Lv99]怒り' },
  ],
  cyborg: [
    { level: 50, label: '[機械Lv50]加速' },
    { level: 99, label: '[機械Lv99]シフトアップ' },
  ],
};

export const RACES: RaceDef[] = RACE_SEEDS.map((r) => ({
  ...r,
  raceSkills: RACE_SKILL_SEEDS[r.id] ?? [],
}));

// ---------------------------------------------------------------------------
// 職業（14系統 × 通常／マスター）
// 職業係数は Wiki「ステータスについて」の能力値別分布表から転記。
// マスター職はパッシブスキル・職業係数とも通常職と同一で、職業スキルだけ強化される。
// 転職は一度だけ可能で、同じ職業へ転職した時（現職と前職が同系統の時）だけ
// マスター職になる（Wiki「職業データ」）。そのため現職・前職の選択肢には
// 通常職だけを出し、マスターかどうかは現職・前職の組み合わせから導出する。
// ---------------------------------------------------------------------------

type Coeff = Record<CombatStatKey, number>;
const coeff = (
  hp: number,
  atk: number,
  hitPct: number,
  hits: number,
  def: number,
  eva: number,
  mag: number,
  heal: number,
  mdef: number,
  trap: number,
  critPct: number
): Coeff => ({ hp, atk, hitPct, hits, def, eva, mag, heal, mdef, trap, critPct });

interface ClassSeed {
  lineId: string;
  name: string;
  masterName: string;
  slotBonus: number;
  hasSlotTalent?: boolean;
  coefficients: Coeff;
  skills: SkillEntry[];
  jobSkills: ClassJobSkill[];
  note: string;
}

const job = (
  level: 15 | 30 | 70,
  name: string,
  note: string,
  masterNote: string
): ClassJobSkill => ({ level, name, note, masterNote });

const CLASS_SEEDS: ClassSeed[] = [
  {
    lineId: 'warrior',
    name: '戦士',
    masterName: '戦士マスター',
    slotBonus: 1,
    hasSlotTalent: true,
    coefficients: coeff(1.2, 1.0, 0.75, 0.72, 1.4, 0.4, 0.6, 0.85, 0.8, 0.2, 0),
    skills: [
      s('[才能]防御力'),
      s('[才能]アイテム装備可能数'),
      s('[+1]アイテム装備可能数'),
      s('[+15%]攻撃威力の増減(%)', 'atkAmp', 15),
      s('[1.20]称号付与', 'titleAdd'),
      s('[1.3倍]鎧装備'),
    ],
    jobSkills: [
      job(15, '鉄壁', '後列が受ける通常攻撃ダメージ2/3', '後列が受ける通常攻撃ダメージ1/2'),
      job(30, '不死身', '防御力の数値分、最大HPが増大', '防御力と回避能力の数値分、最大HPが増大'),
      job(70, '完全武装', '盾・法衣の性能1.3倍', '盾・法衣の性能1.4倍'),
    ],
    note: '[才能]アイテム装備可能数＋[+1]枠を持つ物理壁。前職としても優秀。',
  },
  {
    lineId: 'swordsman',
    name: '剣士',
    masterName: '剣士マスター',
    slotBonus: 0,
    coefficients: coeff(1.0, 1.1, 1.25, 0.9, 1.2, 0.8, 0.6, 0.75, 0.4, 0.2, 0),
    skills: [
      s('[才能]攻撃回数'),
      s('[+1]攻撃回数アップ'),
      s('[+20]必殺率アップ'),
      s('[最大60]必殺率最大値'),
      s('[30%]攻防戦術'),
      s('[1.4倍]剣装備'),
    ],
    jobSkills: [
      job(15, '打ち合い', '被攻撃時に反撃', '被攻撃時に反撃（強化）'),
      job(30, '魔法支援', '味方の魔法攻撃後に追撃', '味方の魔法攻撃後に追撃（強化）'),
      job(70, '激闘', '鎧の性能1.3倍・攻撃のたびダメージ+5%', '鎧の性能1.4倍・攻撃のたびダメージ+6%'),
    ],
    note: '攻撃回数才能と必殺率上限60を持つ多段アタッカー。',
  },
  {
    lineId: 'thief',
    name: '盗賊',
    masterName: '盗賊マスター',
    slotBonus: 1,
    coefficients: coeff(0.75, 0.8, 1.0, 0.9, 0.6, 1.2, 0.6, 0.75, 0.4, 2.0, 0.75),
    skills: [
      s('[2.0倍]アイテム罠解除能力'),
      s('[才能]罠解除能力'),
      s('[戦術]先制攻撃'),
      s('[+1]アイテム装備可能数'),
      s('[-20%]攻撃威力の増減(%)', 'atkAmp', -20),
      s('[+18]必殺率アップ'),
      s('[最大70]必殺率最大値'),
      s('[1.4倍]細剣装備'),
      s('[戦術]双剣'),
      s('[+5%]修復機能強化'),
    ],
    jobSkills: [
      job(15, '幸運', 'レアアイテムドロップ率1.2倍', 'レアアイテムドロップ率1.3倍'),
      job(30, '2回行動', '1ターンに2回行動（速さ0.8倍）', '1ターンに2回行動'),
      job(70, '危機回避', '小手の性能1.3倍・即死回避', '小手の性能1.4倍・即死回避（強化）'),
    ],
    note: '罠解除とレア率の専門家。攻撃威力-20%が代償。',
  },
  {
    lineId: 'priest',
    name: '僧侶',
    masterName: '僧侶マスター',
    slotBonus: 0,
    coefficients: coeff(0.65, 0.7, 0.25, 0.72, 0.8, 0.4, 0.9, 2.0, 1.2, 0.2, 0),
    skills: [
      s('[Lv7]僧侶魔法'),
      s('[2.0倍]アイテム魔法回復量'),
      s('[才能]最大HP'),
      s('[才能]魔法防御力'),
      s('[1.6倍]不死に特効', 'slayer'),
      s('[9%]全体回復Lv3'),
      s('[1.10]称号付与', 'titleAdd'),
      s('[1.4倍]魔道書装備'),
      s('[1/2]石化抵抗', 'resist'),
    ],
    jobSkills: [
      job(15, '保護', '後列が受ける魔法ダメージ2/3', '後列が受ける魔法ダメージ1/2'),
      job(30, '祝福', 'パーティ全員の魔法威力1.5倍', 'パーティ全員の魔法威力1.6倍'),
      job(70, '救出', 'ロッドの性能1.3倍・倒れた仲間を即時蘇生', 'ロッドの性能1.4倍・救出が必ず発動'),
    ],
    note: '回復魔法のスペシャリスト。魔法回復量の職業係数2.0。',
  },
  {
    lineId: 'mage',
    name: '魔法使い',
    masterName: '魔法使いマスター',
    slotBonus: 0,
    coefficients: coeff(0.6, 0.3, 0.5, 0.6, 0.2, 0.8, 1.5, 0.85, 0.8, 0.2, 0),
    skills: [
      s('[Lv7]魔法使い魔法'),
      s('[2.0倍]アイテム魔法攻撃力'),
      s('[20%]魔法攻撃力→攻撃力', 'convert'),
      s('[10%]魔法攻撃力→命中精度', 'convert'),
      s('[+20%]魔法威力の増減(%)', 'magAmp', 20),
      s('[1.3倍]ワンド装備'),
      s('[2/3]魔法に強い', 'guard'),
    ],
    jobSkills: [
      job(15, '魔力増幅(%)', '攻撃魔法ダメージ+Lv×1.0%', '攻撃魔法ダメージ+Lv×1.2%'),
      job(30, '魔力吸収', '通常攻撃で使用済み魔法が再使用可能', '魔力吸収＋眠り攻撃'),
      job(70, '破壊魔法', 'ワンドの性能1.3倍・装甲劣化6%', 'ワンドの性能1.4倍・装甲劣化10%'),
    ],
    note: '攻撃魔法の主力。魔法攻撃力の職業係数1.5。',
  },
  {
    lineId: 'hunter',
    name: '狩人',
    masterName: '狩人マスター',
    slotBonus: 2,
    coefficients: coeff(0.9, 1.0, 0.5, 1.2, 0.8, 0.8, 0.8, 0.75, 0.4, 0.6, 1.0),
    skills: [
      s('[才能]命中精度'),
      s('[最大50]必殺率最大値'),
      s('[+2]アイテム装備可能数'),
      s('[+15]追加ダメージ'),
      s('[1.4倍]弓装備'),
      s('[1/2]反撃回避'),
    ],
    jobSkills: [
      job(15, '追撃', '味方の必殺攻撃後に追撃', '味方の必殺攻撃後に追撃（強化）'),
      job(30, '精神集中', '魔法回復量の25%を命中精度に加算', '魔法回復量の35%を命中精度に加算'),
      job(70, '見破り', '弓の性能1.3倍・パーティ全員の命中精度1.3倍', '弓の性能1.4倍・パーティ全員の命中精度1.4倍'),
    ],
    note: '遠距離アタッカー。装備枠+2、必殺率がLvで伸びる。',
  },
  {
    lineId: 'monk',
    name: '修道者',
    masterName: '修道者マスター',
    slotBonus: 2,
    coefficients: coeff(0.85, 0.8, 0.5, 0.72, 1.0, 0.8, 1.0, 1.0, 0.8, 0.2, 0),
    skills: [
      s('[才能]最大HP'),
      s('[2/3]攻撃に強い', 'guard'),
      s('[+25%]アイテム獲得+', 'lootAdd', 25),
      s('[+2]アイテム装備可能数'),
      s('[+80%]獲得経験値+', 'expAdd', 80),
      s('[1.4倍]法衣装備'),
      s('[1.4倍]その他装備'),
      s('[無効]反撃無効'),
    ],
    jobSkills: [
      job(15, '不殺', '攻撃力が半分になる', '攻撃力が1になる'),
      job(30, '人徳', 'パーティ全員の取得経験値1.3倍', 'パーティ全員の取得経験値1.4倍'),
      job(70, '修行', 'その他の性能1.8倍・取得経験値1.7倍', 'その他の性能2.0倍・取得経験値1.8倍'),
    ],
    note: '育成・トレハン支援職。装備枠+2・アイテム獲得+25%。',
  },
  {
    lineId: 'samurai',
    name: '侍',
    masterName: '侍マスター',
    slotBonus: 0,
    coefficients: coeff(0.9, 2.0, 0.75, 0.24, 0.8, 0.6, 0.7, 0.8, 0.4, 0.2, 0),
    skills: [
      s('[2.0倍]アイテム攻撃力'),
      s('[半減]攻撃回数'),
      s('[-2]攻撃回数ダウン'),
      s('[1.4倍]刀装備'),
      s('[0.66]獲得経験値', 'expMult', 0.66),
    ],
    jobSkills: [
      job(15, '一撃必殺', '攻撃回数1回の時、攻撃力2.0倍＋Lvごとに攻撃威力+0.4%', '攻撃回数1回の時、攻撃力2.4倍＋Lvごとに攻撃威力+0.6%'),
      job(30, '不屈', 'HP減少時に与ダメージ増大（最大2.5倍）', 'HP減少時に与ダメージ増大（最大3.0倍）'),
      job(70, '剣豪', '刀の性能1.2倍・必殺威力1.2倍', '刀の性能1.3倍・必殺威力1.3倍'),
    ],
    note: '攻撃力の職業係数2.0の一撃特化。攻撃回数半減・-2が代償。',
  },
  {
    lineId: 'kensei',
    name: '剣聖',
    masterName: '剣聖マスター',
    slotBonus: 1,
    coefficients: coeff(1.0, 0.9, 1.4, 0.9, 1.2, 1.0, 0.7, 0.75, 0.4, 0.2, 0),
    skills: [
      s('[2.0倍]アイテム命中精度'),
      s('[才能]回避能力'),
      s('[+2]攻撃回数アップ'),
      s('[+1]アイテム装備可能数'),
      s('[0.66]獲得経験値', 'expMult', 0.66),
      s('[1.4倍]小手装備'),
    ],
    jobSkills: [
      job(15, '連続攻撃(%)', '連続攻撃の減衰なし・ダメージ30%減少', '連続攻撃の減衰なし・ダメージ10%減少'),
      job(30, '心眼', '命中精度が攻撃力の2倍超なら命中精度2倍', '命中精度が攻撃力の2倍超なら命中精度2.4倍'),
      job(70, '見切り', '細剣の性能1.3倍・30%で攻撃回避', '細剣の性能1.4倍・40%で攻撃回避'),
    ],
    note: '命中精度の職業係数1.4。アイテム命中精度2.0倍。',
  },
  {
    lineId: 'spellsword',
    name: '秘法剣士',
    masterName: '秘法剣士マスター',
    slotBonus: 1,
    coefficients: coeff(1.0, 1.0, 0.95, 0.72, 1.2, 0.8, 1.2, 1.25, 0.8, 0.2, 0),
    skills: [
      s('[Lv5]魔法使い魔法'),
      s('[才能]最大HP'),
      s('[才能]魔法攻撃力'),
      s('[+1]攻撃回数アップ'),
      s('[+1]アイテム装備可能数'),
      s('[戦術]先制攻撃'),
      s('[25%]魔法攻撃力→攻撃力', 'convert'),
      s('[無効]反撃無効'),
      s('[2.00]獲得経験値', 'expMult', 2.0),
      s('[0.50]獲得経験値', 'expMult', 0.5),
      s('[1.2倍]剣装備'),
      s('[1.2倍]ワンド装備'),
    ],
    jobSkills: [
      job(15, 'ブースト', 'HP最大時、魔法と攻撃のダメージ50〜200%変動', 'HP最大時、魔法と攻撃のダメージ60〜240%変動'),
      job(30, '剣と魔法', '攻撃と魔法を連続で行う', '剣と魔法＋速さ1.2倍'),
      job(70, '魔人', '剣の性能1.3倍・攻撃力の1/3を最大HPに加算', '剣の性能1.4倍・攻撃力の1/3を最大HPに加算'),
    ],
    note: '物理と魔法の両立職。最大HP・魔法攻撃力に才能。',
  },
  {
    lineId: 'sage',
    name: '賢者',
    masterName: '賢者マスター',
    slotBonus: 3,
    coefficients: coeff(0.85, 0.8, 0.65, 0.72, 1.0, 0.6, 1.4, 1.5, 1.2, 1.2, 0),
    skills: [
      s('[Lv7]魔法使い魔法'),
      s('[Lv7]僧侶魔法'),
      s('[2.0倍]アイテム魔法防御力'),
      s('[+3]アイテム装備可能数'),
      s('[20%]魔法回復量→魔法攻撃力', 'convert'),
      s('[1.40]称号付与', 'titleAdd'),
      s('[0.50]獲得経験値', 'expMult', 0.5),
      s('[1.4倍]盾装備'),
      s('[+2%]修復機能強化'),
    ],
    jobSkills: [
      job(15, '魔道書装備', '魔道書の性能がLv×0.8%増大', '魔道書の性能がLv×1.0%増大'),
      job(30, '連続詠唱(%)', '魔法を二回唱える', '連続詠唱＋魔法威力20%増大'),
      job(70, '回復結界', '魔道書の性能1.2倍・パーティのHP回復量2倍', '魔道書の性能1.3倍・パーティのHP回復量2.4倍'),
    ],
    note: '全魔法と装備枠+3。経験値半減が代償。',
  },
  {
    lineId: 'ninja',
    name: '忍者',
    masterName: '忍者マスター',
    slotBonus: 2,
    coefficients: coeff(0.8, 1.0, 1.1, 0.9, 1.0, 1.4, 0.9, 0.75, 0.8, 1.2, 1.25),
    skills: [
      s('[2.0倍]アイテム必殺率'),
      s('[2.0倍]アイテム回避能力'),
      s('[1.5倍]アイテム罠解除能力'),
      s('[+3]攻撃回数アップ'),
      s('[+2]アイテム装備可能数'),
      s('[1.2倍]格闘1.2倍'),
      s('[+30%]格闘+30(%)'),
      s('[最大90]必殺率最大値'),
      s('[0.50]獲得経験値', 'expMult', 0.5),
      s('[0.66]獲得経験値', 'expMult', 0.66),
    ],
    jobSkills: [
      job(15, '隠密', '探索時間4/5', '探索時間3/4'),
      job(30, '達人', '攻撃をかわした時に反撃', '攻撃をかわした時に反撃（強化）'),
      job(70, '必殺連撃', '必殺威力1.3倍・必殺後に再攻撃', '必殺威力1.4倍・必殺後に再攻撃（強化）'),
    ],
    note: '必殺率上限90・回避の職業係数1.4。装備枠+2。',
  },
  {
    lineId: 'lord',
    name: '君主',
    masterName: '君主マスター',
    slotBonus: 2,
    coefficients: coeff(1.1, 1.0, 0.75, 0.6, 1.6, 0.4, 0.5, 1.25, 0.8, 0.2, 0),
    skills: [
      s('[Lv6]僧侶魔法'),
      s('[2/3]ブレスに強い', 'guard'),
      s('[才能]攻撃力'),
      s('[2.0倍]アイテム最大HP'),
      s('[+2]アイテム装備可能数'),
      s('[15%]魔法回復量→攻撃力', 'convert'),
      s('[0.50]獲得経験値', 'expMult', 0.5),
      s('[0.50]取得GP', 'gpMult', 0.5),
      s('[1.15]称号付与', 'titleAdd'),
      s('[1.3倍]重鎧装備'),
      s('[戦術]劣化修復機能Lv3'),
    ],
    jobSkills: [
      job(15, '守護', '後列が受けるブレスダメージ2/3', '後列が受けるブレスダメージ1/2'),
      job(30, '指揮', 'パーティ全員の攻撃ダメージ1.4倍', 'パーティ全員の攻撃ダメージ1.5倍'),
      job(70, '貫通', '重鎧の性能1.3倍・追加ダメージ1.8倍', '重鎧の性能1.4倍・追加ダメージ2.2倍'),
    ],
    note: '防御力の職業係数1.6とアイテム最大HP2.0倍の鉄壁職。装備枠+2。',
  },
  {
    lineId: 'royal',
    name: 'ロイヤルライン',
    masterName: 'ロイヤルマスター',
    slotBonus: 1,
    coefficients: coeff(0.85, 0.8, 0.5, 1.2, 1.0, 0.8, 1.0, 1.0, 0.8, 0.2, 0),
    skills: [
      s('[+100%]獲得経験値+', 'expAdd', 100),
      s('[+100%]取得GP+', 'gpAdd', 100),
      s('[才能]最大HP'),
      s('[才能]攻撃力'),
      s('[才能]命中精度'),
      s('[才能]必殺率'),
      s('[才能]回避能力'),
      s('[才能]魔法攻撃力'),
      s('[才能]魔法回復量'),
      s('[才能]防御力'),
      s('[才能]魔法防御力'),
      s('[+1]アイテム装備可能数'),
      s('[1.4倍]ロッド装備'),
      s('[1.4倍]宝石装備'),
      s('[戦術]近距離攻撃適正'),
      s('[戦術]遠距離攻撃適正'),
      s('[1/3]石化耐性', 'resist'),
    ],
    jobSkills: [
      job(15, '賠償', 'ダメージを受けるとGPが減る', '賠償額1.5倍'),
      job(30, '栄華', 'パーティの取得GP1.3倍', 'パーティの取得GP1.4倍'),
      job(70, '搾取', '宝石の性能1.8倍・取得GP1.8倍', '宝石の性能2.0倍・取得GP2.0倍'),
    ],
    note: '全戦闘能力値に才能。前職として総合強化、現職はGP稼ぎ役。',
  },
];

export const CLASSES: ClassDef[] = [
  {
    id: 'none',
    name: 'なし（未設定）',
    lineId: 'none',
    slotBonus: 0,
    coefficients: {},
    jobSkills: [],
    skills: [],
    note: '前職なし等の場合',
  },
  ...CLASS_SEEDS.flatMap((seed): ClassDef[] => [
    {
      id: seed.lineId,
      name: seed.name,
      lineId: seed.lineId,
      slotBonus: seed.slotBonus,
      hasSlotTalent: seed.hasSlotTalent,
      coefficients: seed.coefficients,
      jobSkills: seed.jobSkills,
      skills: seed.skills,
      note: seed.note,
    },
    {
      id: `${seed.lineId}_master`,
      name: seed.masterName,
      lineId: seed.lineId,
      isMaster: true,
      slotBonus: seed.slotBonus,
      hasSlotTalent: seed.hasSlotTalent,
      coefficients: seed.coefficients,
      jobSkills: seed.jobSkills,
      skills: seed.skills,
      note: `${seed.note}（マスター職: 職業スキル強化）`,
    },
  ]),
];

/**
 * 旧データの `*_master` 形式の職業IDを系統ID（通常職）へ正規化する。
 * マスターかどうかはID単体では決まらず、現職・前職の組み合わせで決まる。
 */
export function normalizeClassId(id: string): string {
  return id.replace(/_master$/, '');
}

/** 現職と前職が同系統（同職転職）の時だけマスター職になる。 */
export function isMasterPair(mainClassId: string, subClassId: string): boolean {
  const main = normalizeClassId(mainClassId);
  return main !== 'none' && main === normalizeClassId(subClassId);
}

/** 実際に適用する現職の職業ID（同職転職ならマスター職、それ以外は通常職）。 */
export function effectiveMainClassId(mainClassId: string, subClassId: string): string {
  const main = normalizeClassId(mainClassId);
  return isMasterPair(mainClassId, subClassId) ? `${main}_master` : main;
}

/** 個性その2（基本能力値+2/+2の組み合わせ15種） */
export const PERSONALITIES2: Personality2Def[] = [
  { id: 'none', name: '標準（なし）', bonus: {} },
  { id: 'tactician', name: '戦術家', bonus: { str: 2, wis: 2 } },
  { id: 'chivalry', name: '騎士道', bonus: { str: 2, spr: 2 } },
  { id: 'martial', name: '武人', bonus: { str: 2, vit: 2 } },
  { id: 'fighter', name: '格闘家', bonus: { str: 2, agi: 2 } },
  { id: 'winner', name: '勝利者', bonus: { str: 2, luk: 2 } },
  { id: 'religious', name: '宗教家', bonus: { wis: 2, spr: 2 } },
  { id: 'scholar', name: '学者', bonus: { wis: 2, vit: 2 } },
  { id: 'magician2', name: '手品師', bonus: { wis: 2, agi: 2 } },
  { id: 'gambler', name: '博打打ち', bonus: { wis: 2, luk: 2 } },
  { id: 'physical', name: '肉体派', bonus: { spr: 2, vit: 2 } },
  { id: 'missionary', name: '宣教師', bonus: { spr: 2, agi: 2 } },
  { id: 'thinker', name: '思想家', bonus: { spr: 2, luk: 2 } },
  { id: 'swiftfoot', name: '健脚', bonus: { vit: 2, agi: 2 } },
  { id: 'leader', name: '頭領', bonus: { vit: 2, luk: 2 } },
  { id: 'popular', name: '人気者', bonus: { agi: 2, luk: 2 } },
];

export const PERSONALITY2_MAP: Record<string, Personality2Def> = Object.fromEntries(
  PERSONALITIES2.map((p) => [p.id, p])
);
