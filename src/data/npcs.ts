// 固有NPC 全13人のデータ（冒険者ギルド物語2 Wiki*「NPCデータ」2026-12-25 照合）
// 正本: https://wikiwiki.jp/guildmono2/NPC%E3%83%87%E3%83%BC%E3%82%BF
// 補助: https://wikiwiki.jp/guildmono2/%E7%A8%AE%E6%97%8F%E3%83%BB%E8%81%B7%E6%A5%AD%E3%82%B9%E3%82%AD%E3%83%AB
//       （[暗黒卿Lv100]再び願う者=獲得経験値3倍、[王道Lv100]先導者=PT経験値1.2倍）
//       https://wikiwiki.jp/guildmono2/%E3%82%B9%E3%83%86%E3%83%BC%E3%82%BF%E3%82%B9%E9%96%A2%E9%80%A3%E3%82%B9%E3%82%AD%E3%83%AB
//       （[Lv倍]◯◯装備=(1+Lv×0.01)倍、[半減]アイテム装備可能数は基本枠のみ半減）
//
// 固有装備の能力値はWiki表記の基礎値（括弧内の値）を採用する。括弧外の値は
// アイテム能力値倍率・称号倍率を適用した表示値のため、計算側で再適用する。
// ストーリー進行で追加される固有装備は最終構成に含め、消失するものは除く。
// ヘリウスは種族・職業・固有装備が大きく変わるため初期／再加入後の2形態を持つ。

import type { NpcDef, NpcFormDef, SkillEntry, SkillGroup } from '../types';

const s = (label: string, group: SkillGroup = 'other', value?: number): SkillEntry =>
  value === undefined ? { label, group } : { label, group, value };

export const NPCS: NpcDef[] = [
  {
    id: 'lordleon',
    name: 'ロードレオン',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'human',
        sex: 'male',
        maxLv: 200,
        mainClassId: 'lord',
        subClassId: 'royal',
        note: 'ストーリー追加分（ドラゴンスレイヤー・伝説のエクスカリバー）を含む最終構成。形見の鎧の[敵対]対吸血鬼は第二章クリア時に消失するため除外。[王道Lv100]先導者はPT全体の取得経験値1.2倍、[王道Lv200]騎士王はPT全体の最大HP上昇のため個人ステータス・経験値集計へは未反映。',
        fixedItems: [
          {
            name: 'ロードレオン',
            stats: { str: 2, vit: 2 },
            skills: [
              s('[個性+]正直者'),
              s('[個性]武具に興味がある'),
              s('[+2]攻撃回数アップ'),
              s('[Lv倍]剣装備'),
              s('[30%]攻防戦術'),
              s('[1.05]アイテム獲得倍増', 'lootMult', 1.05),
              s('[王道Lv100]先導者'),
              s('[王道Lv200]騎士王'),
            ],
          },
          {
            name: '形見の鎧',
            stats: {},
            skills: [s('[1.3倍]鎧装備'), s('[1.6倍]不死に特効', 'slayer')],
            note: '[敵対]対吸血鬼は第二章クリア時に消失',
          },
          {
            name: 'ドラゴンスレイヤー',
            stats: {},
            skills: [
              s('[1.2倍]重鎧装備'),
              s('[1.6倍]竜族に特効', 'slayer'),
              s('[+20%]攻撃威力の増減(%)', 'atkAmp', 20),
            ],
            note: '第三章クリア時に追加',
          },
          {
            name: '伝説のエクスカリバー',
            category: '剣',
            stats: { atk: 704, hitPct: 264, critPct: 5, hits: 1.5, def: 198, str: 2, wis: 1, spr: 1, luk: 2 },
            skills: [
              s('[+5]攻撃回数アップ'),
              s('[9%]防御力→HP', 'convert'),
              s('[耐性]ニュークリア', 'resist'),
              s('[Lv倍]神魔に特効', 'slayer'),
              s('[武器]近距離攻撃'),
              s('[戦術]光の斬撃'),
              s('[剣士Lv15]打ち合い'),
              s('[剣士Lv70]激闘'),
            ],
            note: '第六章クリア時に追加。伝説称号込みの数値で、剣装備倍率の対象',
          },
        ],
      },
    ],
  },
  {
    id: 'helius',
    name: 'ヘリウス',
    forms: [
      {
        id: 'early',
        label: '初期（ヒューマノイド）',
        raceId: 'humanoid',
        sex: 'male',
        maxLv: 99,
        mainClassId: 'mage',
        subClassId: 'monk',
        note: '第四章【命の選択】クリア時に離脱するまでの初期形態。',
        fixedItems: [
          {
            name: 'ヘリウス',
            stats: { wis: 2, agi: 2 },
            skills: [
              s('[個性]嘘つき'),
              s('[個性+]機械の知識がある'),
              s('[個性+]魔術に詳しい'),
              s('[1.3倍]魔道書装備'),
              s('[2.0倍]アイテム罠解除能力'),
              s('[1.15]アイテム獲得倍増', 'lootMult', 1.15),
            ],
          },
          {
            name: '失われた知識',
            stats: {},
            skills: [
              s('[1.6倍]ニュークリア'),
              s('[抵抗]ニュークリア', 'resist'),
              s('[1.4倍]神魔に特効', 'slayer'),
              s('[1.2倍]魔道書装備'),
              s('[15%]魔法攻撃力→攻撃力', 'convert'),
              s('[10%]魔法回復量→魔法防御力', 'convert'),
            ],
          },
        ],
      },
      {
        id: 'late',
        label: '再加入後（アンデッドマン）',
        raceId: 'undeadman',
        sex: 'male',
        maxLv: 140,
        mainClassId: 'sage',
        subClassId: 'monk',
        note: '第四章【変質の因子】クリア時の再加入形態。活性蘇生時にランダムで思い出すスキルと、解除される[半減]最大HP・[弱点]ファイヤーボールは未反映（通常時の値で計算）。',
        fixedItems: [
          {
            name: 'ヘリウス',
            stats: { wis: 2, agi: 2 },
            skills: [
              s('[個性]嘘つき'),
              s('[個性+]機械の知識がある'),
              s('[個性+]魔術に詳しい'),
              s('[1.3倍]魔道書装備'),
              s('[2.0倍]アイテム罠解除能力'),
              s('[1.15]アイテム獲得倍増', 'lootMult', 1.15),
              s('[生者Lv100]少女の教え'),
              s('[生者Lv140]大賢者'),
            ],
          },
          {
            name: '失われた知識',
            stats: {},
            skills: [
              s('[1.6倍]ニュークリア'),
              s('[抵抗]ニュークリア', 'resist'),
              s('[1.4倍]神魔に特効', 'slayer'),
              s('[1.2倍]魔道書装備'),
              s('[15%]魔法攻撃力→攻撃力', 'convert'),
              s('[10%]魔法回復量→魔法防御力', 'convert'),
            ],
          },
          {
            name: '亜種の因子',
            stats: { vit: 2 },
            skills: [s('[戦術]活性蘇生')],
          },
          {
            name: 'リリィの書',
            stats: { wis: 2, spr: 2 },
            skills: [
              s('[2.0倍]アイテム魔法攻撃力'),
              s('[2.0倍]アイテム魔法回復量'),
              s('[1.4倍]魔法威力', 'magAmp'),
              s('[術者Lv50]魔力分解'),
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'liliana',
    name: 'リリーナ',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'cyborg',
        sex: 'female',
        maxLv: 130,
        mainClassId: 'thief',
        subClassId: 'none',
        note: '第三章追加の生命維持装置を含む最終構成。サイボーグだが女性のため女性専用装備が可能で、性別不明専用装備は不可。',
        fixedItems: [
          {
            name: 'リリーナ',
            stats: { luk: 3 },
            skills: [
              s('[個性+]交渉上手'),
              s('[個性+]食が細い'),
              s('[個性]灯台下暗し'),
              s('[戦術]遠距離攻撃適正'),
              s('[+10]追加ダメージ'),
              s('[2倍]石化に弱い', 'resist'),
              s('[1.3倍]ワンド装備'),
              s('[1.10]アイテム獲得倍増', 'lootMult', 1.1),
              s('[魔獣使いLv100]エレナの娘'),
              s('[魔獣使いLv130]魔女を名乗る者'),
            ],
          },
          {
            name: '薬の知識',
            stats: { wis: 3 },
            skills: [
              s('[1.3倍]その他装備'),
              s('[2.0倍]アイテム魔法回復量'),
              s('[15%]魔法回復量→HP', 'convert'),
            ],
          },
          {
            name: 'テイマー機能',
            stats: {},
            skills: [s('[戦術]特殊指揮(魔造生物)')],
          },
          {
            name: '生命維持装置',
            stats: { hp: 250 },
            skills: [s('[15%]回復能力Lv3'), s('[才能]最大HP')],
            note: '第三章クリア時に追加',
          },
        ],
      },
    ],
  },
  {
    id: 'cerberus',
    name: 'ケルベロス',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'homunculus',
        sex: 'unknown',
        maxLv: 130,
        mainClassId: 'swordsman',
        subClassId: 'none',
        note: '第三章追加の三頭四肢を含む最終構成。魔造生物だが上限Lv130。[半減]アイテム装備可能数はLv基本枠のみ半減し、[+5][+3]はその後に加算する。',
        fixedItems: [
          {
            name: '☆ケルベロス',
            stats: { str: 6, vit: 4, agi: 5, luk: 2 },
            skills: [
              s('[個性+]武具に無関心'),
              s('[個性+]忍び足'),
              s('[個性]好奇心が強い'),
              s('[個性]食欲旺盛'),
              s('[個性]知識が乏しい'),
              s('[半減]アイテム装備可能数'),
              s('[+5]アイテム装備可能数'),
              s('[戦術]ファイヤーブレス'),
              s('[1.3倍]ブレス強化', 'breathAmp'),
              s('[成長1.2倍]才能と努力', 'growth', 1.2),
              s('[+50%]格闘+50(%)'),
              s('[才能]攻撃力'),
              s('[+15]追加ダメージ'),
              s('[1/2]混乱耐性', 'resist'),
              s('[Lv倍]鎧装備'),
              s('[1.05]アイテム獲得倍増', 'lootMult', 1.05),
              s('[竜族Lv50]ブレス反撃'),
              s('[魔獣Lv50]獣王'),
              s('[鬼神Lv99]怒り'),
              s('[魔獣Lv99]守護獣'),
            ],
          },
          {
            name: '三頭四肢',
            stats: { spr: -2, vit: -2 },
            skills: [
              s('[戦術]連続行動'),
              s('[-10%]HPダメージLv2'),
              s('[+3]アイテム装備可能数'),
            ],
            note: '第三章クリア時に追加',
          },
        ],
      },
    ],
  },
  {
    id: 'lily',
    name: 'リリィ',
    forms: [
      {
        id: 'final',
        label: '初期構成',
        raceId: 'humanoid',
        sex: 'female',
        maxLv: 99,
        mainClassId: 'monk',
        subClassId: 'thief',
        note: '第二章クリア時に離脱するまでの構成。[抑制]Lv制限『ヘリウス』によりLvが上がっても強くなりにくい点は数値計算へ未反映。',
        fixedItems: [
          {
            name: 'リリィ',
            stats: {},
            skills: [
              s('[個性+]賭け事は嫌い'),
              s('[個性]非力'),
              s('[成長1.5倍]先天資質', 'growth', 1.5),
              s('[35%]回復能力Lv7'),
              s('[半減]最大HP'),
              s('[弱点]ファイヤーボール', 'resist'),
              s('[1.10]アイテム獲得倍増', 'lootMult', 1.1),
            ],
          },
          {
            name: '魔法の天才',
            stats: { wis: 8, spr: 8 },
            skills: [
              s('[2.0倍]アイテム魔法攻撃力'),
              s('[2.0倍]アイテム魔法回復量'),
              s('[才能]魔法攻撃力'),
              s('[才能]魔法回復量'),
              s('[1.7倍]魔法威力', 'magAmp'),
            ],
          },
          {
            name: 'ひかえめ',
            stats: {},
            skills: [
              s('[抑制]Lv制限『ヘリウス』'),
              s('[半減]アイテム装備可能数'),
              s('[1/2]アイテム魔法攻撃力'),
              s('[1/2]アイテム魔法回復量'),
              s('[半減]魔法攻撃力'),
              s('[半減]魔法回復量'),
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'setta',
    name: 'セッタ',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'oni',
        sex: 'unknown',
        maxLv: 200,
        mainClassId: 'priest',
        subClassId: 'samurai',
        note: '第二章追加の銘酒ドラゴンダッシュを含む最終構成。鬼だが上限Lv200・性別不明。金棒・銘酒の攻撃力は基礎値（前職侍の[2.0倍]アイテム攻撃力でWiki表示値になる）。',
        fixedItems: [
          {
            name: '鬼神セッタ',
            stats: { hp: 1000, str: 5, vit: 4, agi: 3 },
            skills: [
              s('[個性+]力持ち'),
              s('[個性]食欲旺盛'),
              s('[個性]足音が大きい'),
              s('[1.2倍]刀装備'),
              s('[25%]魔法回復量→攻撃力', 'convert'),
              s('[+50%]攻撃威力の増減(%)', 'atkAmp', 50),
              s('[1.8倍]必殺威力', 'critAmp'),
              s('[忘却]ヒールプラス'),
              s('[忘却]マジックバリア'),
              s('[忘却]フルヒール'),
              s('[魔法使いLv30]魔力吸収'),
              s('[不死]アンデッド'),
              s('[1.10]アイテム獲得倍増', 'lootMult', 1.1),
              s('[豪鬼Lv100]山崩し'),
              s('[豪鬼Lv150]覚醒'),
              s('[豪鬼Lv200]天轟雷鳴剣'),
            ],
          },
          {
            name: '金棒',
            stats: { atk: 800, hitPct: -400, hits: -20 },
            skills: [],
            note: '基礎値。Wiki表示は攻撃力1600',
          },
          {
            name: '銘酒ドラゴンダッシュ',
            stats: { atk: 500, critPct: 30, hits: -10 },
            skills: [s('[最大60]必殺率最大値'), s('[戦術]ファイヤーブレス')],
            note: '第二章クリア時に追加。基礎値。Wiki表示は攻撃力1000',
          },
        ],
      },
    ],
  },
  {
    id: 'nekomata',
    name: 'ネコマタ',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'werecat',
        sex: 'female',
        maxLv: 135,
        mainClassId: 'ninja',
        subClassId: 'none',
        note: 'ストーリー追加の宝石4種を含む最終構成。宝石は通常の最高級宝石と同じ性能で、宝石装備倍率の対象。装備重複チェックでは固定枠として扱い通常装備の重複に数えない。',
        fixedItems: [
          {
            name: 'ネコマタ',
            stats: {},
            skills: [
              s('[個性]嘘つき'),
              s('[個性+]忍び足'),
              s('[-2]アイテム装備可能数'),
              s('[+4]アイテム装備可能数'),
              s('[+2]攻撃回数アップ'),
              s('[+10]追加ダメージ'),
              s('[0.9倍]攻撃威力', 'atkAmp'),
              s('[1.3倍]細剣装備'),
              s('[1.3倍]その他装備'),
              s('[1.15]アイテム獲得倍増', 'lootMult', 1.15),
              s('[猫神Lv100]吉祥'),
            ],
          },
          {
            name: '[宝石]サファイア',
            category: '宝石',
            subcategory: '宝石（最高級）',
            stats: { hitPct: 80, critPct: 12, hits: 2, eva: 40, mdef: 200, hp: 80, agi: 3 },
            skills: [s('[耐性]サンダーボルト', 'resist'), s('[+22%]魔法威力の増減(%)', 'magAmp', 22)],
            note: '第二章クリア時に追加',
          },
          {
            name: '[宝石]ラピスラズリ',
            category: '宝石',
            subcategory: '宝石（最高級）',
            stats: { def: 100, mdef: 200, hp: 80, vit: 3 },
            skills: [s('[耐性]ブリザード', 'resist'), s('[+21%]魔法威力の増減(%)', 'magAmp', 21)],
            note: '第五章クリア時に追加',
          },
          {
            name: '[宝石]エメラルド',
            category: '宝石',
            subcategory: '宝石（最高級）',
            stats: { heal: 300, mdef: 200, hp: 80, spr: 3 },
            skills: [s('[耐性]ファイヤーボール', 'resist'), s('[+20%]魔法威力の増減(%)', 'magAmp', 20)],
            note: '第五章クリア時に追加',
          },
          {
            name: '[宝石]ムーンストーン',
            category: '宝石',
            subcategory: '宝石（最高級）',
            stats: { mag: 120, mdef: 200, hp: 80, wis: 3 },
            skills: [s('[耐性]マジックアロー', 'resist'), s('[+19%]魔法威力の増減(%)', 'magAmp', 19)],
            note: '第五章クリア時に追加',
          },
        ],
      },
    ],
  },
  {
    id: 'georg',
    name: 'ゲオルグ',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'darkelf',
        sex: 'male',
        maxLv: 150,
        mainClassId: 'spellsword',
        subClassId: 'kensei',
        note: '第二章追加の魔剣ダーインスレイヴを含む最終構成。ダーインスレイヴの命中精度・魔法攻撃力は基礎値（アイテム倍率でWiki表示値になる）。',
        fixedItems: [
          {
            name: 'ゲオルグ',
            stats: {},
            skills: [
              s('[個性]好戦的'),
              s('[個性]交渉は苦手'),
              s('[+3]アイテム装備可能数'),
              s('[1.4倍]剣装備'),
              s('[1.05]アイテム獲得倍増', 'lootMult', 1.05),
              s('[魔剣士Lv100]魔剣術'),
              s('[魔剣士Lv150]黒の王'),
            ],
          },
          {
            name: '対人間',
            stats: {},
            skills: [s('[敵対]対人間')],
          },
          {
            name: 'ネクロノミコン',
            stats: { wis: 2 },
            skills: [
              s('[Lv7]魔法使い魔法'),
              s('[2.0倍]アイテム魔法攻撃力'),
              s('[2/3]攻撃に強い', 'guard'),
              s('[0.50]獲得経験値', 'expMult', 0.5),
              s('[0.66]獲得経験値', 'expMult', 0.66),
              s('[支配]ソロモンの鍵'),
            ],
          },
          {
            name: '魔剣ダーインスレイヴ',
            stats: { atk: 150, hitPct: 75, critPct: 15, mag: 75 },
            skills: [
              s('[8%]吸収能力Lv2'),
              s('[魔法使いLv30]魔力吸収'),
              s('[魔剣Lv99]孤立'),
            ],
            note: '第二章クリア時に追加。基礎値。Wiki表示は命中精度150・魔法攻撃力150',
          },
        ],
      },
    ],
  },
  {
    id: 'faria',
    name: 'ファリア',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'elf',
        sex: 'female',
        maxLv: 150,
        mainClassId: 'royal',
        subClassId: 'none',
        note: '第二章追加の森と剣の指輪を含む最終構成。',
        fixedItems: [
          {
            name: 'ファリア',
            stats: {},
            skills: [
              s('[1.3倍]ロッド装備'),
              s('[1.15]アイテム獲得倍増', 'lootMult', 1.15),
              s('[聖母Lv100]リザレクションLv3'),
            ],
          },
          {
            name: '森と剣の指輪',
            stats: {
              atk: 100, hitPct: 100, critPct: 10, hits: 2, def: 100, eva: 100,
              mag: 100, heal: 100, mdef: 100, spr: 2, vit: 2,
            },
            skills: [
              s('[1/2]クリティカル・ガード', 'guard'),
              s('[1/2]貫通防御', 'guard'),
              s('[無効]石化無効', 'resist'),
            ],
            note: '第二章クリア時に追加',
          },
        ],
      },
    ],
  },
  {
    id: 'faust',
    name: 'ファウスト',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'vampire',
        sex: 'male',
        maxLv: 200,
        mainClassId: 'warrior',
        subClassId: 'royal',
        note: '保護2種と☆リヴァイアサンを含む最終構成。孤高は第三章開始時に消失するため除外。活性蘇生時のランダムスキルとデメリット解除は未反映（通常時の値で計算）。[皆無]罠解除能力は罠解除能力を1に固定する。[暗黒卿Lv100]再び願う者は獲得経験値3倍として集計へ反映。',
        fixedItems: [
          {
            name: '暗黒卿ファウスト',
            stats: { atk: 1000, def: 1000, mag: 500, mdef: 500, str: 9, wis: 9, spr: 8, vit: 8, agi: 7, luk: 8 },
            skills: [
              s('[個性+]博識'),
              s('[個性+]容姿端麗'),
              s('[個性+]魔術に詳しい'),
              s('[個性]好戦的'),
              s('[2.0倍]アイテム攻撃力'),
              s('[2.0倍]アイテム防御力'),
              s('[2.0倍]アイテム魔法攻撃力'),
              s('[2.0倍]アイテム魔法防御力'),
              s('[1.3倍]魔法威力', 'magAmp'),
              s('[-25%]混乱に強い', 'resist'),
              s('[不死]アンデッド'),
              s('[不死Lv50]即時蘇生'),
              s('[皆無]罠解除能力'),
              s('[1.50]アイテム獲得倍増', 'lootMult', 1.5),
              s('[暗黒卿Lv100]再び願う者'),
              s('[暗黒卿Lv150]君臨'),
              s('[暗黒卿Lv200]到達者'),
            ],
            note: '基礎値。Wiki表示は攻撃力2000・防御力2000・魔法攻撃力1000・魔法防御力1000',
          },
          {
            name: '血の誓い',
            stats: {},
            skills: [
              s('[吸血]吸血抑制'),
              s('[半減]最大HP'),
              s('[0.10]獲得経験値', 'expMult', 0.1),
              s('[半減]アイテム装備可能数'),
              s('[戦術]鈍足行動'),
              s('[戦術]まどろみ'),
            ],
          },
          {
            name: 'ファウストのマント',
            stats: {},
            skills: [s('[1/2]ブレスに強い', 'guard')],
          },
          {
            name: 'リネージュ・ハザード',
            stats: {},
            skills: [s('[敵対]全てを攻撃')],
          },
          {
            name: '保護：リリーナ',
            stats: {},
            skills: [s('[保護]リリーナ保護'), s('[保護]魔造生物保護')],
            note: '第二章開始時に追加',
          },
          {
            name: '保護：ゲオルグ',
            stats: {},
            skills: [s('[保護]ゲオルグ保護'), s('[保護]ファリア保護')],
            note: '第二章開始時に追加',
          },
          {
            name: '☆リヴァイアサン',
            stats: {},
            skills: [
              s('[+2]アイテム装備可能数'),
              s('[戦術]強制蘇生'),
              s('[戦術]活性蘇生'),
            ],
            note: '第三章開始時に追加',
          },
        ],
      },
    ],
  },
  {
    id: 'marie',
    name: 'マリー',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'amazoness',
        sex: 'female',
        maxLv: 135,
        mainClassId: 'hunter',
        subClassId: 'none',
        note: '[+60%]称号付与+は称号付与集計へ反映。',
        fixedItems: [
          {
            name: 'マリー・マーズウォルフ',
            stats: { vit: 3, agi: 3 },
            skills: [
              s('[個性]好奇心が強い'),
              s('[個性]武具に興味がある'),
              s('[個性]知識が乏しい'),
              s('[個性]機械は苦手'),
              s('[個性]食欲旺盛'),
              s('[個性]交渉は苦手'),
              s('[1.2倍]細剣装備'),
              s('[1.2倍]剣装備'),
              s('[1.2倍]刀装備'),
              s('[1.2倍]弓装備'),
              s('[成長1.5倍]先天資質', 'growth', 1.5),
              s('[剣士Lv30]魔法支援'),
              s('[戦術]先制攻撃'),
              s('[0.33]獲得経験値', 'expMult', 0.33),
              s('[+60%]称号付与+', 'titleAdd', 60),
              s('[戦姫Lv100]最後の戦士'),
            ],
          },
          {
            name: '吸魔の首飾り',
            stats: { spr: 2 },
            skills: [s('[魔法使いLv30]魔力吸収')],
          },
        ],
      },
    ],
  },
  {
    id: 'kurama',
    name: 'クラマ',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'tengu',
        sex: 'male',
        maxLv: 130,
        mainClassId: 'samurai',
        subClassId: 'none',
        note: '天狗だが男性のため男性専用装備が可能。サスケの刀の攻撃力は基礎値（現職侍の[2.0倍]アイテム攻撃力でWiki表示値になる）。',
        fixedItems: [
          {
            name: 'クラマ',
            stats: { spr: 2 },
            skills: [
              s('[才能]最大HP'),
              s('[無能]最大HP'),
              s('[+2]アイテム装備可能数'),
              s('[成長1.2倍]才能と努力', 'growth', 1.2),
              s('[+25%]混乱に弱い', 'resist'),
              s('[2倍]石化に弱い', 'resist'),
              s('[+35%]アイテム獲得+', 'lootAdd', 35),
              s('[忍道Lv100]継承者'),
            ],
          },
          {
            name: 'サスケの刀',
            stats: { atk: 99, hitPct: 99, critPct: 15, hits: 3, eva: 99, agi: 2 },
            skills: [
              s('[+16]追加ダメージ'),
              s('[戦術]双剣'),
              s('[戦術]シフトチェンジ'),
              s('[武器]近距離攻撃'),
            ],
            note: '基礎値。Wiki表示は攻撃力198',
          },
          {
            name: '忍術',
            stats: { wis: 2 },
            skills: [
              s('[秘法剣士Lv30]剣と魔法'),
              s('[剣聖Lv15]連続攻撃(%)'),
              s('[1.6倍]格闘1.6倍'),
              s('[+25%]必殺威力の増減(%)', 'critAmp', 25),
              s('[+15]追加ダメージ'),
              s('[1.4倍]その他装備'),
              s('[戦術]雷撃増幅Lv1'),
              s('[戦術]炎撃増幅Lv2'),
              s('[戦術]冷撃増幅Lv3'),
            ],
          },
          {
            name: '不断の努力(侍)',
            stats: { str: 2, vit: 2 },
            skills: [
              s('[1.2倍]刀装備'),
              s('[Lv倍]重鎧装備'),
              s('[+14]追加ダメージ'),
              s('[半減]罠解除能力'),
              s('[0.8倍]細剣装備'),
              s('[0.8倍]剣装備'),
              s('[0.8倍]盾装備'),
              s('[0.8倍]魔法威力', 'magAmp'),
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'daniel',
    name: 'ダニエル',
    forms: [
      {
        id: 'final',
        label: '最終構成',
        raceId: 'human',
        sex: 'male',
        maxLv: 200,
        mainClassId: 'royal',
        subClassId: 'royal',
        note: '加入時点でロイヤルマスター（現職・前職ともロイヤルライン）。[内政官Lv150]鑑識の称号付与率上昇は数値がWikiで確認できないため集計へ未反映。星降る腕輪は称号継承可能だが、ここでは無称号の基礎値で固定する。',
        fixedItems: [
          {
            name: 'ダニエル',
            stats: { spr: 2, agi: 2 },
            skills: [
              s('[個性+]博識'),
              s('[個性+]交渉上手'),
              s('[個性+]博愛主義'),
              s('[成長1.2倍]才能と努力', 'growth', 1.2),
              s('[+3]アイテム装備可能数'),
              s('[0.8倍]細剣装備'),
              s('[Lv倍]細剣装備'),
              s('[15%]魔法回復量→HP', 'convert'),
              s('[25%]魔法攻撃力→HP', 'convert'),
              s('[内政官Lv100]交渉術'),
              s('[内政官Lv150]鑑識'),
              s('[内政官Lv200]攪乱論法'),
            ],
          },
          {
            name: '元帝国貴族',
            stats: { luk: 2 },
            skills: [s('[1.2倍]魔道書装備'), s('[1.3倍]宝石装備')],
          },
          {
            name: 'エリート',
            stats: {},
            skills: [
              s('[+8]追加ダメージ'),
              s('[1.30]獲得経験値', 'expMult', 1.3),
              s('[1.30]取得GP', 'gpMult', 1.3),
              s('[+35%]アイテム獲得+', 'lootAdd', 35),
              s('[1.2倍]宝石装備'),
              s('[1/2]眠り抵抗', 'resist'),
              s('[1/2]混乱耐性', 'resist'),
              s('[1/2]石化抵抗', 'resist'),
            ],
          },
          {
            name: '星降る腕輪',
            category: '小手',
            subcategory: '小手（腕輪）',
            stats: { hits: 1.2, eva: 44, mdef: 44 },
            skills: [s('[x40]攻撃回数→回避性能', 'convert')],
          },
        ],
      },
    ],
  },
];

export const NPC_MAP: Record<string, NpcDef> = Object.fromEntries(
  NPCS.map((npc) => [npc.id, npc])
);

/** NPCと形態を解決する。形態IDが無い・不正な場合は先頭形態。 */
export function resolveNpc(
  npcId: string | null | undefined,
  formId: string | null | undefined
): { npc: NpcDef; form: NpcFormDef } | null {
  if (!npcId) return null;
  const npc = NPC_MAP[npcId];
  if (!npc) return null;
  const form = npc.forms.find((f) => f.id === formId) ?? npc.forms[0];
  if (!form) return null;
  return { npc, form };
}

/** Lv依存スキルの必要Lv（[王道Lv100]先導者 → 100）。Lv依存でなければ undefined。 */
export function skillRequiredLv(label: string): number | undefined {
  const m = label.match(/^\[[^\]]*?Lv(\d+)\]/);
  if (!m) return undefined;
  const lv = Number(m[1]);
  return Number.isFinite(lv) ? lv : undefined;
}
