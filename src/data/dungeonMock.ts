import type { DungeonStore } from '../types/dungeon';

/**
 * 試作UI確認用のテンプレートデータ。
 * 敵能力値・探索時間・詳細階層データはすべて未照合（null / 要入力）のプレースホルダーです。
 * 実機／Wikiの正式値は Muse 側で照合して差し替える前提です。
 */
export function createDungeonSampleStore(): DungeonStore {
  const now = Date.now();
  return {
    version: 1,
    isSampleLoaded: true,
    dungeons: [
      {
        id: 'dg_babel_49',
        name: '伝説のバベルの塔',
        kind: 'babel',
        totalFloors: 49,
        targetTitle: '伝説',
        baseMinutes: null,
        speedNote: '未入力（忍者隠密・ラビット・チケット等を反映予定）',
        returnCondition: '7PT分割攻略（担当階層到達／完走）',
        requirementTags: ['7PT分割', '物理耐久', '魔法耐久', 'ブレス対策', '状態異常対策'],
        isUnverified: true,
        note: '試作枠のみ用意。全49階層の敵編成・実数値はWiki／実機照合待ち。',
        updatedAt: now,
        floors: [
          {
            id: 'fl_babel_10',
            floor: 10,
            title: '10F（未照合枠）',
            note: '敵編成・数値は未入力',
            enemies: [
              {
                id: 'en_babel_10_1',
                name: 'ボス枠（未照合）',
                role: 'boss',
                hp: null,
                atk: null,
                hitPct: null,
                def: null,
                eva: null,
                mag: null,
                mdef: null,
                traits: '',
              },
            ],
          },
          {
            id: 'fl_babel_30',
            floor: 30,
            title: '30F（未照合枠）',
            note: '敵編成・数値は未入力',
            enemies: [
              {
                id: 'en_babel_30_1',
                name: 'ボス枠（未照合）',
                role: 'boss',
                hp: null,
                atk: null,
                hitPct: null,
                def: null,
                eva: null,
                mag: null,
                mdef: null,
                traits: '',
              },
            ],
          },
          {
            id: 'fl_babel_49',
            floor: 49,
            title: '49F（未照合枠）',
            note: '最上階プレースホルダー',
            enemies: [
              {
                id: 'en_babel_49_1',
                name: 'ボス枠（未照合）',
                role: 'boss',
                hp: null,
                atk: null,
                hitPct: null,
                def: null,
                eva: null,
                mag: null,
                mdef: null,
                traits: '',
              },
            ],
          },
        ],
      },
      {
        id: 'dg_shinma_sample_a',
        name: '神魔ダンジョン枠 A（名称未登録）',
        kind: 'shinma',
        totalFloors: 1,
        targetTitle: '未設定',
        baseMinutes: null,
        speedNote: '未入力',
        returnCondition: '完走／全滅前帰還',
        requirementTags: ['神魔周回', 'クリア率評価対象'],
        isUnverified: true,
        note: '対象神魔ダンジョン名・探索時間・敵編成を入力またはJSON取込で追加する試作枠。',
        updatedAt: now,
        floors: [
          {
            id: 'fl_shinma_a_1',
            floor: 1,
            title: 'ボス戦枠（未照合）',
            note: '敵構成未入力',
            enemies: [
              {
                id: 'en_shinma_a_1',
                name: '神魔ボス枠（未照合）',
                role: 'boss',
                hp: null,
                atk: null,
                hitPct: null,
                def: null,
                eva: null,
                mag: null,
                mdef: null,
                traits: '',
              },
            ],
          },
        ],
      },
      {
        id: 'dg_shinma_sample_b',
        name: '神魔ダンジョン枠 B（名称未登録）',
        kind: 'shinma',
        totalFloors: 1,
        targetTitle: '未設定',
        baseMinutes: null,
        speedNote: '未入力',
        returnCondition: '完走／全滅前帰還',
        requirementTags: ['神魔周回'],
        isUnverified: true,
        note: '周回対象を追加していくためのプレースホルダー。',
        updatedAt: now,
        floors: [],
      },
    ],
  };
}
