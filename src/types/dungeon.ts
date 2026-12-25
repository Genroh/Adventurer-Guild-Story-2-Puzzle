/**
 * ダンジョンカタログ試作用の追加専用型定義。
 * 既存の `src/types.ts` の保存形式・計算コア・`bokugiru2-transfer v1` には未接続。
 * Wiki照合・最終スキーマ確定は今後 Muse 側で担当予定。
 */

export type DungeonKind = 'babel' | 'shinma' | 'other';

export interface DungeonEnemySlot {
  id: string;
  name: string;
  role: 'boss' | 'guard' | 'mob';
  /** 以下はすべて未照合の試作入力欄（null = 未入力） */
  hp: number | null;
  atk: number | null;
  hitPct: number | null;
  def: number | null;
  eva: number | null;
  mag: number | null;
  mdef: number | null;
  /** 個体数（未確認なら未設定） */
  count?: number | null;
  /** 種族・分類（未確認なら空/未設定） */
  race?: string;
  /** 職業（未確認なら空/未設定） */
  className?: string;
  /** 物理・魔法・ブレス等の耐性メモ */
  resistances?: string;
  /** 状態異常・即死・混乱等のメモ */
  statusEffects?: string;
  /** 特殊行動・先制・反撃等のメモ */
  specialActions?: string;
  /** 称号による倍率・変化のメモ（推測値を確定値として入れない） */
  titleMultiplierNote?: string;
  traits: string;
}

export interface DungeonFloorEntry {
  id: string;
  floor: number;
  title: string;
  enemies: DungeonEnemySlot[];
  note: string;
}

export interface DungeonRecord {
  id: string;
  name: string;
  kind: DungeonKind;
  /** 階層数（バベルは49F想定） */
  totalFloors: number;
  /** 対象称号の目安（例: 通常 / 伝説 / 宿った / 魔性） */
  targetTitle: string;
  /** 基本探索時間（分、null = 未照合/未入力） */
  baseMinutes: number | null;
  /** 時短適用時のメモ（例: 隠密4/5・ラビット・チケット） */
  speedNote: string;
  /** 帰還条件メモ（例: 全滅前帰還 / 指定階層撤退 / 完走） */
  returnCondition: string;
  /** 推奨対策タグ（例: 物理耐久 / ブレス耐性 / 必殺対策） */
  requirementTags: string[];
  /** true = 試作サンプルまたは未Wiki照合データ */
  isUnverified: boolean;
  floors: DungeonFloorEntry[];
  note: string;
  updatedAt: number;
}

export interface DungeonStore {
  version: 1;
  dungeons: DungeonRecord[];
  isSampleLoaded?: boolean;
}
