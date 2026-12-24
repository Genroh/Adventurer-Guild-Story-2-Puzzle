import type {
  ClassDef,
  EquipmentItem,
  ItemCategory,
  LoadoutTemplate,
  NormalTitle,
  PersonalityDef,
  RaceDef,
  SuperRareTitle,
  VerifiedStats,
} from '../types';
import {
  CLASSES,
  PERSONALITIES2,
  PERSONALITY2_MAP,
  RACES,
  effectiveMainClassId,
  isMasterPair,
  normalizeClassId,
} from './characters';

export {
  CLASSES,
  PERSONALITIES2,
  PERSONALITY2_MAP,
  RACES,
  effectiveMainClassId,
  isMasterPair,
  normalizeClassId,
};
import { WEAPON_ITEMS } from './itemsWeapons';
import { ARMOR_ITEMS } from './itemsArmor';
import { MAGIC_ITEMS } from './itemsMagic';
import { GEM_CATALOG_ITEMS } from './itemsGems';
import { OTHER_ITEMS } from './itemsOther';
import { MATERIAL_ITEMS } from './itemsMaterials';
import { SUPER_RARE_TITLES } from './superRares';

export const ITEM_CATEGORIES: ItemCategory[] = [
  '刀',
  '剣',
  '細剣',
  '槍・斧・槌',
  '弓',
  '小手',
  '鎧',
  '重鎧',
  '盾',
  '法衣',
  'ワンド・ロッド・杖',
  '魔道書',
  '宝石',
  'その他',
];

export const VERIFIED_STAT_LABELS: Record<keyof VerifiedStats, { label: string; short: string; unit: string }> = {
  atk: { label: '攻撃力', short: '攻', unit: '' },
  hitPct: { label: '命中精度', short: '命', unit: '%' },
  critPct: { label: '必殺率', short: '必', unit: '%' },
  hits: { label: '攻撃回数', short: '回', unit: '' },
  def: { label: '防御力', short: '防', unit: '' },
  eva: { label: '回避能力', short: '避', unit: '' },
  mag: { label: '魔法攻撃力', short: '魔攻', unit: '' },
  heal: { label: '魔法回復量', short: '回復', unit: '' },
  mdef: { label: '魔法防御力', short: '魔防', unit: '' },
  hp: { label: '最大HP', short: 'HP', unit: '' },
  trap: { label: '罠解除', short: '罠', unit: '' },
  str: { label: '力', short: '力', unit: '' },
  wis: { label: '知恵', short: '知', unit: '' },
  spr: { label: '精神', short: '精', unit: '' },
  vit: { label: '体力', short: '体', unit: '' },
  agi: { label: '敏捷', short: '敏', unit: '' },
  luk: { label: '運', short: '運', unit: '' },
};

/**
 * 通常称号（冒険者ギルド物語2 atwiki / wikiwiki 確認値）
 * 最上位は「壊れた」（×5.00 / マイナス補正×0.20 / 価格×125.00）
 */
export const NORMAL_TITLES: NormalTitle[] = [
  { id: 'lowest', name: '最低な', plusMult: 0.5, minusMult: 2.0, priceMult: 0.5, note: 'マイナス称号（弱点2倍）' },
  { id: 'smelly', name: '臭い', plusMult: 0.8, minusMult: 1.25, priceMult: 0.8, note: 'マイナス称号' },
  { id: 'none', name: '無称号', plusMult: 1.0, minusMult: 1.0, priceMult: 1.0, note: '標準性能' },
  { id: 'master', name: '名工の', plusMult: 1.33, minusMult: 0.75, priceMult: 2.0, note: 'プラス1.33倍 / マイナス0.75倍' },
  { id: 'magic', name: '魔性の', plusMult: 1.58, minusMult: 0.63, priceMult: 3.0, note: 'プラス1.58倍 / マイナス0.63倍' },
  { id: 'possessed', name: '宿った', plusMult: 2.1, minusMult: 0.48, priceMult: 9.0, note: 'プラス2.10倍 / マイナス0.48倍' },
  { id: 'legend', name: '伝説の', plusMult: 2.75, minusMult: 0.36, priceMult: 20.0, note: 'プラス2.75倍 / マイナス0.36倍' },
  { id: 'dreadful', name: '恐ろしい', plusMult: 3.5, minusMult: 0.29, priceMult: 42.0, note: 'プラス3.50倍 / マイナス0.29倍' },
  { id: 'broken', name: '壊れた', plusMult: 5.0, minusMult: 0.2, priceMult: 125.0, note: '最高峰称号（プラス5.00倍 / マイナス0.20倍）' },
];

/**
 * 超レア称号 全80種（図鑑番号順）は ./superRares.ts に分離した。
 * 正本は Wiki「称号付きアイテム」の図鑑番号順一覧と効果表。
 */
export { SUPER_RARE_TITLES };

/**
 * 装備品一覧（冒険者ギルド物語2 Wiki*「アイテム一覧」2024-04-14更新版で2026-12-25に全件照合）
 * 分類別ファイルから集約する。Wiki未確認・重複は削除し、不足分を追加済み。
 */
export const EQUIPMENT_ITEMS: EquipmentItem[] = [
  ...WEAPON_ITEMS,
  ...ARMOR_ITEMS,
  ...MAGIC_ITEMS,
  ...GEM_CATALOG_ITEMS,
  ...OTHER_ITEMS,
  ...MATERIAL_ITEMS,
];

export const PERSONALITIES: PersonalityDef[] = [
  { id: 'none', name: '標準（なし）', slotBonus: 0, skills: [], note: '補正なし' },
  {
    id: 'elite',
    name: 'エリート',
    slotBonus: 0,
    skills: [
      { label: '追加ダメージ8', group: 'other' },
      { label: '[1.30]獲得経験値', group: 'expMult', value: 1.3 },
      { label: '[1.30]取得GP', group: 'gpMult', value: 1.3 },
      { label: '[+35%]アイテム獲得+', group: 'lootAdd', value: 35 },
      { label: '[1.2倍]宝石装備', group: 'other' },
      { label: '[1/2]眠り抵抗', group: 'resist' },
      { label: '[1/2]混乱耐性', group: 'resist' },
      { label: '[1/2]石化抵抗', group: 'resist' },
    ],
    note: '育成効率・トレハン加算+35%・宝石装備1.2倍。',
  },
  {
    id: 'angel_blessed',
    name: '天使に祝福されし者',
    slotBonus: 0,
    skills: [
      { label: '[3/4]魔法に強い', group: 'guard' },
      { label: '[3%]全体回復Lv1', group: 'other' },
      { label: '[15%]魔法回復量→HP', group: 'convert' },
      { label: '[15%]魔法回復量→攻撃力', group: 'convert' },
      { label: '[1.2倍]魔法威力', group: 'magAmp' },
      { label: '[1.35]称号付与', group: 'titleAdd' },
      { label: '[1/3]石化耐性', group: 'resist' },
    ],
    note: '回復変換・魔法耐性・称号付与1.35倍。',
  },
  {
    id: 'dragon_raised',
    name: '竜に育てられし者',
    slotBonus: 0,
    skills: [
      { label: '[3/4]ブレスに強い', group: 'guard' },
      { label: '[+30%]攻撃威力', group: 'atkAmp', value: 30 },
      { label: '[成長1.2倍]才能と努力', group: 'growth', value: 1.2 },
      { label: '[1.3倍]ブレス強化', group: 'breathAmp' },
    ],
    note: '攻撃威力+30%・成長1.2倍・ブレス耐性。',
  },
  {
    id: 'orphan',
    name: '捨て子',
    slotBonus: 0,
    skills: [
      { label: '[3/4]攻撃に強い', group: 'guard' },
      { label: '[5%]回復能力Lv1', group: 'other' },
      { label: '[+30%]アイテム獲得+', group: 'lootAdd', value: 30 },
    ],
    note: '耐久とトレハン加算+30%を両立。',
  },
  {
    id: 'demon_child',
    name: '魔人の申し子',
    slotBonus: 0,
    skills: [
      { label: '[才能]最大HP', group: 'other' },
      { label: '[20%]魔法回復量→HP', group: 'convert' },
      { label: '[20%]魔法攻撃力→HP', group: 'convert' },
      { label: '[10%]回復能力Lv2', group: 'other' },
      { label: '[習得]フルヒール', group: 'other' },
      { label: '[無効]石化無効', group: 'resist' },
    ],
    note: 'HP変換2種・最大HP才能・石化無効。',
  },
  {
    id: 'ancient_martial',
    name: '古武術習得',
    slotBonus: 0,
    skills: [
      { label: '[1.1倍]格闘1.1倍', group: 'other' },
      { label: '[+20%]格闘+20(%)', group: 'other' },
      { label: '[10%]命中スキルLv1', group: 'other' },
      { label: '[97%]回避スキルLv1', group: 'other' },
      { label: '[1.3倍]必殺威力', group: 'critAmp' },
    ],
    note: '格闘・命中・回避・必殺威力1.3倍。',
  },
  {
    id: 'hermit_knowledge',
    name: '隠遁者の知識',
    slotBonus: 2,
    skills: [
      { label: '[+2]アイテム装備可能数', group: 'other' },
      { label: '[+2]攻撃回数アップ', group: 'other' },
      { label: '[無効]反撃無効', group: 'other' },
    ],
    note: '装備枠+2・貴重な反撃無効を持つ。',
  },
  {
    id: 'familiar',
    name: '使い魔所有',
    slotBonus: 3,
    skills: [
      { label: '[+3]アイテム装備可能数', group: 'other' },
      { label: '[無能]最大HP', group: 'other' },
    ],
    note: '最大の装備枠+3（最大HP無能のデメリットあり）。',
  },
  {
    id: 'sage_lineage',
    name: '賢聖の家系',
    slotBonus: 0,
    skills: [
      { label: '[2.0倍]アイテム魔法攻撃力', group: 'other' },
      { label: '[2.0倍]アイテム魔法回復量', group: 'other' },
      { label: '[+25%]魔法威力', group: 'magAmp', value: 25 },
      { label: '[+60%]称号付与+', group: 'titleAdd', value: 60 },
    ],
    note: '魔法攻撃・回復のアイテム倍率2.0倍と称号付与+60%。',
  },
  {
    id: 'samurai_family',
    name: '武家の出',
    slotBonus: 1,
    skills: [
      { label: '[1.2倍]刀装備', group: 'other' },
      { label: '[1.2倍]重鎧装備', group: 'other' },
      { label: '[1.2倍]法衣装備', group: 'other' },
      { label: '[+1]アイテム装備可能数', group: 'other' },
      { label: '[+4%]修復機能強化', group: 'other' },
    ],
    note: '刀・重鎧・法衣1.2倍と装備枠+1。',
  },
  {
    id: 'mercenary',
    name: '傭兵経験',
    slotBonus: 1,
    skills: [
      { label: '[1.2倍]剣装備', group: 'other' },
      { label: '[1.2倍]鎧装備', group: 'other' },
      { label: '[1.2倍]ワンド装備', group: 'other' },
      { label: '[+1]アイテム装備可能数', group: 'other' },
      { label: '[+4%]修復機能強化', group: 'other' },
    ],
    note: '剣・鎧・ワンド1.2倍と装備枠+1。',
  },
  {
    id: 'knight_family',
    name: '騎士の家系',
    slotBonus: 1,
    skills: [
      { label: '[1.2倍]細剣装備', group: 'other' },
      { label: '[1.2倍]盾装備', group: 'other' },
      { label: '[1.2倍]ロッド装備', group: 'other' },
      { label: '[+1]アイテム装備可能数', group: 'other' },
      { label: '[+4%]修復機能強化', group: 'other' },
    ],
    note: '細剣・盾・ロッド1.2倍と装備枠+1。',
  },
  {
    id: 'hawk_eye',
    name: '鷹の目',
    slotBonus: 1,
    skills: [
      { label: '[1.2倍]弓装備', group: 'other' },
      { label: '[1.2倍]小手装備', group: 'other' },
      { label: '[1.2倍]その他装備', group: 'other' },
      { label: '[+1]アイテム装備可能数', group: 'other' },
    ],
    note: '弓・小手・その他1.2倍と装備枠+1。',
  },
  {
    id: 'magic_knowledge',
    name: '魔法の知識',
    slotBonus: 0,
    skills: [
      { label: '[1.6倍]マジックアロー', group: 'other' },
      { label: '[抵抗]マジックアロー', group: 'resist' },
      { label: '[1.4倍]人型に特効', group: 'slayer' },
      { label: '[1.2倍]魔道書装備', group: 'other' },
      { label: '[15%]魔法攻撃力→命中精度', group: 'convert' },
      { label: '[10%]魔法回復量→魔法防御力', group: 'convert' },
    ],
    note: '魔矢強化・人型特効・魔道書1.2倍。',
  },
  {
    id: 'fire_knowledge',
    name: '火炎の知識',
    slotBonus: 0,
    skills: [
      { label: '[1.6倍]ファイヤーボール', group: 'other' },
      { label: '[抵抗]ファイヤーボール', group: 'resist' },
      { label: '[1.4倍]不死に特効', group: 'slayer' },
      { label: '[1.2倍]魔道書装備', group: 'other' },
      { label: '[15%]魔法攻撃力→命中精度', group: 'convert' },
      { label: '[10%]魔法回復量→攻撃力', group: 'convert' },
    ],
    note: '火球強化・不死特効・魔道書1.2倍。',
  },
  {
    id: 'ice_knowledge',
    name: '冷気の知識',
    slotBonus: 0,
    skills: [
      { label: '[1.6倍]ブリザード', group: 'other' },
      { label: '[抵抗]ブリザード', group: 'resist' },
      { label: '[1.4倍]魔物に特効', group: 'slayer' },
      { label: '[1.2倍]魔道書装備', group: 'other' },
      { label: '[15%]魔法攻撃力→攻撃力', group: 'convert' },
      { label: '[10%]魔法回復量→攻撃力', group: 'convert' },
    ],
    note: '吹雪強化・魔物特効・魔攻/回復→攻撃力変換。',
  },
  {
    id: 'thunder_knowledge',
    name: '稲妻の知識',
    slotBonus: 0,
    skills: [
      { label: '[1.6倍]サンダーボルト', group: 'other' },
      { label: '[抵抗]サンダーボルト', group: 'resist' },
      { label: '[1.4倍]竜族に特効', group: 'slayer' },
      { label: '[1.2倍]魔道書装備', group: 'other' },
      { label: '[15%]魔法攻撃力→命中精度', group: 'convert' },
      { label: '[10%]魔法回復量→魔法防御力', group: 'convert' },
    ],
    note: '雷撃強化・竜族特効・魔道書1.2倍。',
  },
];

export const LOADOUT_TEMPLATES: LoadoutTemplate[] = [
  {
    id: 'tpl_armor_cut',
    name: '物理ダメージ軽減（重複回避）構成例',
    summary: '異なる％のアーマー（-8%〜-13%）を重ねて加算値を最大化する鉄板パズル。',
    raceId: 'dwarf',
    mainClassId: 'warrior',
    subClassId: 'lord',
    personalityId: 'orphan',
    level: 140,
    slotOffset: 0,
    equipped: [
      { itemId: 'ar_royal', normalTitleId: 'legend', superRareId: null, gemModId: null },
      { itemId: 'ar_kaiser', normalTitleId: 'legend', superRareId: null, gemModId: null },
      { itemId: 'ar_ancient', normalTitleId: 'legend', superRareId: null, gemModId: null },
      { itemId: 'ar_dragon', normalTitleId: 'legend', superRareId: null, gemModId: null },
      { itemId: 'ar_adamant', normalTitleId: 'dreadful', superRareId: null, gemModId: null },
      { itemId: 'ar_shinma', normalTitleId: 'broken', superRareId: null, gemModId: null },
      { itemId: 'hv_full_metal', normalTitleId: 'legend', superRareId: null, gemModId: null },
      { itemId: 'sh_god', normalTitleId: 'legend', superRareId: null, gemModId: null },
    ],
  },
  {
    id: 'tpl_treasure',
    name: 'トレハン倍率・重複チェック構成例',
    summary: 'アイテム獲得+（加算）とアイテム獲得倍増（乗算）の重複を確認しやすい参考構成。',
    raceId: 'pygmy',
    mainClassId: 'thief',
    subClassId: 'monk',
    personalityId: 'elite',
    level: 135,
    slotOffset: 0,
    equipped: [
      { itemId: 'hv_wedding', normalTitleId: 'legend', superRareId: 'sr_bring_luck', gemModId: null },
      { itemId: 'sw_balmung', normalTitleId: 'magic', superRareId: 'sr_transcend', gemModId: null },
      { itemId: 'ot_manekineko', normalTitleId: 'legend', superRareId: 'sr_impossible', gemModId: null },
      { itemId: 'ar_hero', normalTitleId: 'magic', superRareId: null, gemModId: null },
      { itemId: 'gl_genji', normalTitleId: 'magic', superRareId: null, gemModId: 'gm_diamond' },
      { itemId: 'sh_genji', normalTitleId: 'magic', superRareId: null, gemModId: null },
      { itemId: 'ar_gold', normalTitleId: 'legend', superRareId: null, gemModId: null },
    ],
  },
  {
    id: 'tpl_samurai',
    name: '侍・刀＆攻撃威力積み構成例',
    summary: '七支刀・龍王の剣・超レアで攻撃威力(%)と成長倍率を重ねたアタッカー構成例。',
    raceId: 'darkelf',
    mainClassId: 'samurai',
    subClassId: 'warrior',
    personalityId: 'samurai_family',
    level: 130,
    slotOffset: 0,
    equipped: [
      { itemId: 'kt_shichishitou', normalTitleId: 'broken', superRareId: 'sr_conquer_world', gemModId: 'gm_sapphire' },
      { itemId: 'kt_raikiri', normalTitleId: 'dreadful', superRareId: 'sr_unreadable', gemModId: null },
      { itemId: 'kt_muramasa', normalTitleId: 'broken', superRareId: 'sr_guide_world', gemModId: null },
      { itemId: 'sw_ryuuou', normalTitleId: 'legend', superRareId: 'sr_unknown', gemModId: null },
      { itemId: 'ot_kunikuzushi', normalTitleId: 'legend', superRareId: null, gemModId: null },
      { itemId: 'gl_silver', normalTitleId: 'broken', superRareId: null, gemModId: 'gm_sapphire' },
    ],
  },
];

export const ITEM_MAP: Record<string, EquipmentItem> = Object.fromEntries(
  EQUIPMENT_ITEMS.map((i) => [i.id, i])
);
export const NORMAL_TITLE_MAP: Record<string, NormalTitle> = Object.fromEntries(
  NORMAL_TITLES.map((t) => [t.id, t])
);
export const SUPER_RARE_MAP: Record<string, SuperRareTitle> = Object.fromEntries(
  SUPER_RARE_TITLES.map((t) => [t.id, t])
);
export const RACE_MAP: Record<string, RaceDef> = Object.fromEntries(
  RACES.map((r) => [r.id, r])
);
export const CLASS_MAP: Record<string, ClassDef> = Object.fromEntries(
  CLASSES.map((c) => [c.id, c])
);
export const PERSONALITY_MAP: Record<string, PersonalityDef> = Object.fromEntries(
  PERSONALITIES.map((p) => [p.id, p])
);
export const GEM_ITEMS = EQUIPMENT_ITEMS.filter((i) => i.isGem);
