/**
 * 所持資産インベントリ試作用の追加専用型定義。
 * 既存の `src/types.ts` の保存形式・計算コア・`bokugiru2-transfer v1` には未接続。
 * データ契約は今後 Muse 側で確定・接続予定。
 */

export interface InventoryItemRecord {
  id: string;
  /** 既存カタログの EquipmentItem.id */
  itemId: string;
  /** 既存カタログの NormalTitle.id */
  normalTitleId: string;
  /** 既存カタログの SuperRareTitle.id（なしなら null） */
  superRareId: string | null;
  /** 宝石改造に使う Gem EquipmentItem.id（なしなら null） */
  gemModId: string | null;
  /** 所持個数（1以上） */
  quantity: number;
  /** 排他ロック（自動編成や誤削除から保護する想定） */
  locked: boolean;
  /** 予約先PT名（空文字なら未予約） */
  reservedParty: string;
  /** 自由メモ */
  note: string;
  updatedAt: number;
}

export interface InventoryCharacterRecord {
  id: string;
  /** 表示名（例: 前衛壁ドワーフ1） */
  name: string;
  /** 既存カタログの RaceDef.id */
  raceId: string;
  /** 既存カタログの ClassDef.id（通常職ID） */
  mainClassId: string;
  /** 既存カタログの ClassDef.id（なしなら 'none'） */
  subClassId: string;
  /** 既存カタログの PersonalityDef.id */
  personalityId: string;
  level: number;
  /** 役割ラベル（例: 壁 / 物理 / 回復 / トレハン） */
  roleTag: string;
  /** 排他ロック */
  locked: boolean;
  /** 予約先PT名（空文字なら未予約） */
  reservedParty: string;
  /** 保存済みビルドIDへの任意参照（読み取り専用リンク想定） */
  sourceBuildId?: string;
  note: string;
  updatedAt: number;
}

export interface InventoryStore {
  version: 1;
  items: InventoryItemRecord[];
  characters: InventoryCharacterRecord[];
  /** サンプルデータのままかどうか（UI表示用） */
  isSampleLoaded?: boolean;
}
