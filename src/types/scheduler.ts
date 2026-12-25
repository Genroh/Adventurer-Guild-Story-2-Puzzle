/**
 * 周回スケジューラ試作用の追加専用型定義。
 * 既存の `src/types.ts` の保存形式・計算コア・`bokugiru2-transfer v1` には未接続。
 * 時短係数・失敗時短縮の厳密式と最適化ロジックは今後 Muse 側で検証・確定予定。
 */

export interface ScheduleSlotRecord {
  id: string;
  /** 表示用PT名（例: 第1PT） */
  partyName: string;
  /** 将来のPT編成接続用。SavedParty.id（未接続なら未設定） */
  partyId?: string | null;
  /** 対象ダンジョン名（自由入力またはカタログ名） */
  dungeonName: string;
  /** 将来のダンジョンカタログ接続用。DungeonRecord.id（未接続なら未設定） */
  dungeonId?: string | null;
  /** 基本探索時間（分、未確定時は 0 以上の試算入力） */
  baseMinutes: number;
  /** 開始時刻ずらし（分、基準時刻からのオフセット） */
  startOffsetMinutes: number;
  /** 忍者隠密等の乗算時短倍率（1.0 = なし、0.8 = 4/5、0.75 = 3/4 の試算欄） */
  timeMult: number;
  /** ラビット・チケット等の固定短縮（分、試算入力） */
  flatReduceMinutes: number;
  /** 帰還条件メモ */
  returnCondition: string;
  /** 失敗時の想定探索割合（0.1〜1.0、試算入力） */
  failReturnRatio: number;
  /** 有効/無効 */
  enabled: boolean;
  /** 試算・未照合データフラグ */
  isEstimate: boolean;
  note: string;
  updatedAt: number;
}

export interface SchedulerStore {
  version: 1;
  /** 基準開始時刻 "HH:MM" */
  baseStartTime: string;
  /** 7PT分の周回スケジュール */
  slots: ScheduleSlotRecord[];
  isSampleLoaded?: boolean;
}
