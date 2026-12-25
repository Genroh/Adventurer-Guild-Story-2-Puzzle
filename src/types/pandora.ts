/**
 * パンドラボックス（全体設定）の型定義。
 *
 * ゲーム内仕様: 最大5種まで装備を登録でき、装備・通常称号・超レア称号・
 * 宝石改造まで完全一致した装備の戦闘能力値が1.5倍になる（マイナス補正・
 * 必殺率も1.5倍、攻撃回数は小手のみ、基本能力値6種は対象外）。
 * 登録には同名装備がもう1つ必要（箱に入れる分）。
 * 一致した装備はゲーム内で名前の前に「†」が付く。
 *
 * キャラ/PT転送（bokugiru2-transfer v1）には含めない全体設定として扱う。
 */

/** パンドラボックス登録枠の上限 */
export const PANDORA_CAPACITY = 5;

/** パンドラボックスの倍率 */
export const PANDORA_MULTIPLIER = 1.5;

/** パンドラ対象装備の識別子（完全一致判定に使う4要素） */
export interface PandoraEntry {
  /** 既存カタログの EquipmentItem.id */
  itemId: string;
  /** 既存カタログの NormalTitle.id */
  normalTitleId: string;
  /** 既存カタログの SuperRareTitle.id（なしなら null） */
  superRareId: string | null;
  /** 宝石改造に使う Gem EquipmentItem.id（なしなら null） */
  gemModId: string | null;
}

export interface PandoraStore {
  version: 1;
  /** 登録済み装備（最大 PANDORA_CAPACITY 件、シグネチャ重複なし） */
  entries: PandoraEntry[];
}
