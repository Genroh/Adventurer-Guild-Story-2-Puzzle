// 魔造生物の核データ（冒険者ギルド物語2 Wiki* 2026-12-26 照合）
// 正本:
// - 魔造生物データ https://wikiwiki.jp/guildmono2/%E9%AD%94%E9%80%A0%E7%94%9F%E7%89%A9%E3%83%87%E3%83%BC%E3%82%BF
// - ハッピーラビット https://wikiwiki.jp/guildmono2/%E3%83%8F%E3%83%83%E3%83%94%E3%83%BC%E3%83%A9%E3%83%93%E3%83%83%E3%83%88
//
// 先行対応はハッピーラビットとオメガの2種のみ。他の核は未対応
// （未選択時は従来どおり種族共通スキル・基本能力値ALL5のみで計算する）。
// 核は将来全核へ広げられるよう、補正・固定個性・スキル・注記を
// データとして持つ形にしてある。スキルはWiki掲載分をそのまま取り込み、
// 数値未確認・戦闘中効果は未反映として注記する（推測で埋めない）。
//
// 共通仕様（Wiki「魔造生物データ」）:
// - 個性その1は付けられない（個性その2は可）。代わりに核ごとの固定個性・スキルを持つ
// - Lv上限99。Lv99完成体でLv120相当のステータス・装備可能数に補われる
// - 核アイテムには称号・超レア称号が付き、宝石改造も可能（装備枠は消費しない+1枠）
//   通常称号は宝石改造の効果にのみ影響し、超レアはスキル追加＋宝石改造2倍
// - 同一核間で称号継承が可能（表示・注記のみ。継承操作自体は未実装）
// - ゴリアテ・タロス・タイタン・オメガはゴーレム（ゴーレム改造は未対応）

import type { CoreDef, SkillEntry, SkillGroup } from '../types';

const s = (label: string, group: SkillGroup = 'other', value?: number): SkillEntry =>
  value === undefined ? { label, group } : { label, group, value };

export const CORES: CoreDef[] = [
  {
    id: 'happy_rabbit',
    name: 'ハッピーラビット',
    baseCorrection: { str: 0, wis: 0, spr: 0, vit: 0, agi: 10, luk: 10 },
    personalities: ['好奇心が強い', '誘惑に弱い', '食欲旺盛'],
    skills: [
      s('[個性]好奇心が強い'),
      s('[個性]誘惑に弱い'),
      s('[個性]食欲旺盛'),
      s('[+15]追加ダメージ'),
      s('[戦術]毒の刃'),
      s('[3回]フルヒール'),
      s('[3/4]攻撃に強い', 'guard'),
      s('[3/4]魔法に強い', 'guard'),
      s('[3/4]ブレスに強い', 'guard'),
      s('[3%]全体回復Lv1'),
      s('[才能]回避能力'),
      s('[半減]アイテム装備可能数'),
      s('[+4]アイテム装備可能数'),
      s('[2.0倍]アイテム必殺率'),
      s('[2.0倍]アイテム回避能力'),
      s('[Lv倍]宝石装備'),
      s('[0.75]獲得経験値', 'expMult', 0.75),
      s('[+60%]取得GP+', 'gpAdd', 60),
      s('[+15%]アイテム獲得+', 'lootAdd', 15),
      s('[戦術]脱兎'),
      s('[修道者Lv30]人徳(経験1.3倍)'),
      s('[小人Lv50]隠れ身(%)'),
      s('[機械Lv50]加速'),
      s('[月兎Lv99]幸せのウサギ'),
    ],
    timeShortenFactor: 0.75,
    note:
      '敏捷・運+10。[戦術]脱兎で探索時間3/4（忍者隠密と併用可）。GP+60%・アイテム獲得+15%・人徳で経験値1.3倍。Lv99幸せのウサギの味方全体バフ、隠れ身・加速・毒の刃は戦闘中効果のため未反映（有効スキルには表示）。',
    sourceUrl:
      'https://wikiwiki.jp/guildmono2/%E3%83%8F%E3%83%83%E3%83%94%E3%83%BC%E3%83%A9%E3%83%93%E3%83%83%E3%83%88',
  },
  {
    id: 'omega',
    name: 'オメガ',
    baseCorrection: { str: -5, wis: -5, spr: -5, vit: -5, agi: -5, luk: -5 },
    personalities: [],
    skills: [
      s('[+25]追加ダメージ'),
      s('[-30%]攻撃威力の増減(%)', 'atkAmp', -30),
      s('[-30%]魔法威力の増減(%)', 'magAmp', -30),
      s('[1/10]貫通防御', 'guard'),
      s('[弱点]攻撃に弱い', 'guard'),
      s('[弱点]サンダーボルト', 'resist'),
      s('[10%]回復能力Lv2'),
      s('[2/3]最大HP'),
      s('[半減]魔法防御力'),
      s('[2.0倍]アイテム装備可能数'),
      s('[+4]アイテム装備可能数'),
      s('[1.5倍]アイテム防御力'),
      s('[1.5倍]アイテム魔法回復量'),
      s('[0.25]獲得経験値', 'expMult', 0.25),
      s('[0.66]取得GP', 'gpMult', 0.66),
      s('[機械Lv50]加速'),
      s('[機械Lv99]シフトアップ'),
    ],
    isGolem: true,
    note:
      'ゴーレム（ゴーレム改造は未対応）。基本能力値ALL-5の代わりに装備可能数2.0倍+[+4]。加速・シフトアップ（10ターン目以降行動+1）は戦闘中効果のため未反映（有効スキルには表示）。',
    sourceUrl:
      'https://wikiwiki.jp/guildmono2/%E9%AD%94%E9%80%A0%E7%94%9F%E7%89%A9%E3%83%87%E3%83%BC%E3%82%BF',
  },
];

export const CORE_MAP: Record<string, CoreDef> = Object.fromEntries(
  CORES.map((c) => [c.id, c])
);

export function resolveCore(coreId: string | null | undefined): CoreDef | undefined {
  if (!coreId) return undefined;
  return CORE_MAP[coreId];
}
