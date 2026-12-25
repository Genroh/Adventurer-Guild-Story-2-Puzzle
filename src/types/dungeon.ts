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
  /** Wiki固定敵表の記号（star=他迷宮ボス系のみ / diamond=回数制限ボス系のみ） */
  marker?: 'star' | 'diamond' | null;
  /** 表記上の称号接頭辞（例: 45Fエルダーの「宿った」「伝説の」） */
  titlePrefix?: string;
  /** 対象称号時のLv（未確認なら未設定） */
  lv?: number | null;
  /** 攻撃回数 */
  hits?: number | null;
  /** 必殺率（%） */
  critPct?: number | null;
  /** 魔法回復量 */
  heal?: number | null;
  /** 攻撃威力倍率 */
  atkPower?: number | null;
  /** 魔法威力倍率 */
  magPower?: number | null;
  /** 使用魔法・ブレスの原文メモ */
  spells?: string;
  breath?: string;
  /** 敵マスター名（公式カタログ参照キー） */
  masterName?: string;
}

/** 称号ごとの進行時間（秒）。estimated はWiki推定値のキー一覧 */
export interface DungeonTitleTime {
  title: string;
  recommendedLv: number | null;
  clearLv: number | null;
  progressSeconds: Record<string, number>;
  estimated?: string[];
  note?: string;
}

/** 敵マスター（Wiki個別ページ照合。normal=無称号基礎値、legendary=伝説列の値） */
export interface EnemyMasterStats {
  lv: number | null;
  hp: number | null;
  atk: number | null;
  hit: number | null;
  hits: number | null;
  critPct: number | null;
  mag: number | null;
  heal: number | null;
  def: number | null;
  eva: number | null;
  mdef: number | null;
  /** 追加ダメージ基本値（敵個別ページ「追加 基本値」。未抽出はnull/undefined） */
  additionalDamageBase?: number | null;
  /** 追加ダメージ実数値（敵個別ページ「追加 実数値」。未抽出はnull/undefined） */
  additionalDamage?: number | null;
  atkPower?: number | null;
  critPower?: number | null;
  magPower?: number | null;
  physResistPct?: number | null;
  magicResistPct?: number | null;
}

export interface EnemyMasterRecord {
  name: string;
  race: string;
  className: string;
  baseStats: {
    str: number | null;
    wis: number | null;
    spr: number | null;
    vit: number | null;
    agi: number | null;
    luk: number | null;
  };
  specialSkills: string;
  normal: EnemyMasterStats;
  legendary: EnemyMasterStats;
  spells: string;
  breath: string;
  breathPower: number | null;
  resistances: string;
  agilityNote: string;
  sourceUrl: string;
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
  /** 公式カタログ由来の場合の出典URL */
  sourceUrl?: string;
  /** 照合日（YYYY-MM-DD） */
  verifiedAt?: string;
  /** 称号ごとの進行時間表 */
  titleTimes?: DungeonTitleTime[];
  /** 未確認項目の明示リスト */
  unverifiedNotes?: string[];
}

export interface DungeonStore {
  version: 1;
  dungeons: DungeonRecord[];
  isSampleLoaded?: boolean;
}
