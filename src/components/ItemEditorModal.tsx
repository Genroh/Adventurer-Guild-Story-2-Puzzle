import { AlertCircle, Check, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ITEM_CATEGORIES, VERIFIED_STAT_LABELS } from '../data/catalog';
import type {
  EquipmentItem,
  GemGrade,
  ItemCategory,
  SkillEntry,
  SkillGroup,
  VerifiedStats,
} from '../types';
import { STAT_KEYS } from '../utils/calculator';

const GEM_GRADES: GemGrade[] = ['最高級', '高級', '中級', '下級', '最下級'];

const SKILL_GROUP_OPTIONS: { value: SkillGroup; label: string }[] = [
  { value: 'physCut', label: '物理軽減 (-%)' },
  { value: 'atkAmp', label: '攻撃威力 (+%)' },
  { value: 'magAmp', label: '魔法威力 (+%)' },
  { value: 'critAmp', label: '必殺威力 (+%)' },
  { value: 'breathAmp', label: 'ブレス威力 (+%)' },
  { value: 'lootAdd', label: 'アイテム獲得 (+%)' },
  { value: 'lootMult', label: 'アイテム倍増 (×)' },
  { value: 'titleAdd', label: '称号付与 (+%)' },
  { value: 'expAdd', label: '取得EXP (+%)' },
  { value: 'expMult', label: 'EXP倍増 (×)' },
  { value: 'gpMult', label: '取得GP (×)' },
  { value: 'growth', label: '成長倍率 (×)' },
  { value: 'guard', label: '耐性・結界・弱点' },
  { value: 'slayer', label: '特効' },
  { value: 'resist', label: '属性/状態異常耐性' },
  { value: 'convert', label: '能力値変換' },
  { value: 'other', label: 'その他' },
];

interface SkillRow {
  uid: string;
  label: string;
  group: SkillGroup;
  value: string;
}

let rowUid = 1;
const makeRowUid = () => `sr_${++rowUid}`;

interface ItemEditorModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialItem?: EquipmentItem | null;
  defaultCategory?: ItemCategory;
  isBuiltIn?: boolean;
  isOverridden?: boolean;
  isCustom?: boolean;
  onSave: (item: EquipmentItem | Omit<EquipmentItem, 'id'>, isNew: boolean) => void;
  onReset?: (id: string) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}

function buildInitialStatStrings(stats?: VerifiedStats): Record<keyof VerifiedStats, string> {
  const out = {} as Record<keyof VerifiedStats, string>;
  for (const k of STAT_KEYS) {
    const val = stats?.[k];
    out[k] = val === undefined ? '' : String(val);
  }
  return out;
}

function buildInitialSkillRows(skills?: SkillEntry[]): SkillRow[] {
  if (!skills || skills.length === 0) return [];
  return skills.map((s) => ({
    uid: makeRowUid(),
    label: s.label,
    group: s.group,
    value: s.value === undefined ? '' : String(s.value),
  }));
}

export function ItemEditorModal({
  isOpen,
  mode,
  initialItem,
  defaultCategory = '剣',
  isBuiltIn = false,
  isOverridden = false,
  isCustom = false,
  onSave,
  onReset,
  onDelete,
  onClose,
}: ItemEditorModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ItemCategory>(defaultCategory);
  const [sourceNote, setSourceNote] = useState('');
  const [note, setNote] = useState('');
  const [gemGrade, setGemGrade] = useState<GemGrade>('中級');
  const [markConfirmed, setMarkConfirmed] = useState(true);
  const [statStrings, setStatStrings] = useState<Record<keyof VerifiedStats, string>>(() =>
    buildInitialStatStrings()
  );
  const [skillRows, setSkillRows] = useState<SkillRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && initialItem) {
      setName(initialItem.name);
      setCategory(initialItem.category);
      setSourceNote(initialItem.sourceNote);
      setNote(initialItem.note ?? '');
      setGemGrade(initialItem.gemGrade ?? '中級');
      setMarkConfirmed(true);
      setStatStrings(buildInitialStatStrings(initialItem.stats));
      setSkillRows(buildInitialSkillRows(initialItem.skills));
    } else {
      setName('');
      setCategory(defaultCategory);
      setSourceNote('ユーザー追加');
      setNote('');
      setGemGrade('中級');
      setMarkConfirmed(true);
      setStatStrings(buildInitialStatStrings());
      setSkillRows([]);
    }
    setError(null);
  }, [isOpen, mode, initialItem, defaultCategory]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleAddSkillRow() {
    setSkillRows((prev) => [
      ...prev,
      { uid: makeRowUid(), label: '', group: 'other', value: '' },
    ]);
  }

  function handleUpdateSkillRow(uid: string, patch: Partial<SkillRow>) {
    setSkillRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
  }

  function handleRemoveSkillRow(uid: string) {
    setSkillRows((prev) => prev.filter((r) => r.uid !== uid));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('装備名を入力してください。');
      return;
    }

    const parsedStats: VerifiedStats = {};
    for (const k of STAT_KEYS) {
      const raw = statStrings[k].trim();
      if (raw === '') continue;
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        setError(`「${VERIFIED_STAT_LABELS[k].label}」は数値で入力してください。`);
        return;
      }
      parsedStats[k] = num;
    }

    const parsedSkills: SkillEntry[] = [];
    for (const row of skillRows) {
      const label = row.label.trim();
      if (!label) continue;
      const rawVal = row.value.trim();
      let numVal: number | undefined;
      if (rawVal !== '') {
        const n = Number(rawVal);
        if (!Number.isFinite(n)) {
          setError(`スキル「${label}」の計算用数値が不正です。`);
          return;
        }
        numVal = n;
      }
      parsedSkills.push({
        label,
        group: row.group,
        ...(numVal !== undefined ? { value: numVal } : {}),
      });
    }

    const payloadBase: Omit<EquipmentItem, 'id'> = {
      name: trimmedName,
      category,
      sourceNote: sourceNote.trim() || (mode === 'create' ? 'ユーザー追加' : '編集済み'),
      stats: parsedStats,
      partialStats: markConfirmed ? false : Boolean(initialItem?.partialStats),
      isEstimated: markConfirmed ? false : Boolean(initialItem?.isEstimated),
      skills: parsedSkills,
      isGem: category === '宝石' ? true : undefined,
      gemGrade: category === '宝石' ? gemGrade : undefined,
      note: note.trim() ? note.trim() : undefined,
    };

    if (mode === 'edit' && initialItem) {
      onSave({ ...payloadBase, id: initialItem.id }, false);
    } else {
      onSave(payloadBase, true);
    }
    onClose();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/75 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-editor-title"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#151C25] shadow-2xl sm:max-h-[90dvh]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="item-editor-title"
              className="font-display text-lg font-semibold text-[#F8FAFC]"
            >
              {mode === 'create' ? '新しい装備を追加' : `装備データを編集：${initialItem?.name}`}
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              保存した内容はブラウザに記録され、装備パズル・宝石改造・図鑑のすべてに即座に反映されます。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/10 text-[#94A3B8] transition-colors hover:border-white/25 hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Basic Info */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs text-[#94A3B8]">
                装備名 <span className="text-rose-400">*</span>
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例: ドラゴンメイル"
                className="w-full rounded-md border border-white/15 bg-[#0E1319] px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#D99B26] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs text-[#94A3B8]">分類</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full cursor-pointer rounded-md border border-white/15 bg-[#0E1319] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#D99B26] focus:outline-none"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs text-[#94A3B8]">区分・入手先メモ</span>
              <input
                type="text"
                value={sourceNote}
                onChange={(e) => setSourceNote(e.target.value)}
                placeholder="例: レア2（迷宮名 等）"
                className="w-full rounded-md border border-white/15 bg-[#0E1319] px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#D99B26] focus:outline-none"
              />
            </label>

            {category === '宝石' ? (
              <label className="block">
                <span className="mb-1 block text-xs text-[#94A3B8]">宝石等級</span>
                <select
                  value={gemGrade}
                  onChange={(e) => setGemGrade(e.target.value as GemGrade)}
                  className="w-full cursor-pointer rounded-md border border-white/15 bg-[#0E1319] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#D99B26] focus:outline-none"
                >
                  {GEM_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="block">
                <span className="mb-1 block text-xs text-[#94A3B8]">備考・メモ</span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="例: 装備制限・合成素材・価格など"
                  className="w-full rounded-md border border-white/15 bg-[#0E1319] px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#D99B26] focus:outline-none"
                />
              </label>
            )}
          </div>

          {category === '宝石' && (
            <label className="block">
              <span className="mb-1 block text-xs text-[#94A3B8]">備考・メモ</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例: 宝石改造での使い所・入手先など"
                className="w-full rounded-md border border-white/15 bg-[#0E1319] px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#D99B26] focus:outline-none"
              />
            </label>
          )}

          {/* Confirmed Toggle */}
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-white/10 bg-[#11171F] px-3.5 py-2.5 text-xs text-[#CBD5E1]">
            <input
              type="checkbox"
              checked={markConfirmed}
              onChange={(e) => setMarkConfirmed(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-[#D99B26]"
            />
            <span>
              確認済みデータとして保存する（<strong className="text-[#FDE68A]">暫定・抜粋</strong>{' '}
              マークを解除）
            </span>
          </label>

          {/* Numeric Stats */}
          <section>
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold text-[#F8FAFC]">数値パラメータ</h3>
              <span className="text-[11px] text-[#64748B]">空欄の項目は未設定（計算対象外）</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {STAT_KEYS.map((key) => {
                const meta = VERIFIED_STAT_LABELS[key];
                return (
                  <label
                    key={key}
                    className="flex flex-col rounded-md border border-white/10 bg-[#11171F] px-2.5 py-1.5"
                  >
                    <span className="text-[10px] text-[#94A3B8]">
                      {meta.label}
                      {meta.unit ? ` (${meta.unit})` : ''}
                    </span>
                    <input
                      type="number"
                      step="any"
                      value={statStrings[key]}
                      onChange={(e) =>
                        setStatStrings((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      placeholder="—"
                      className="font-mono-num mt-0.5 w-full bg-transparent text-sm text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none"
                    />
                  </label>
                );
              })}
            </div>
          </section>

          {/* Skills */}
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-[#F8FAFC]">付与スキル</h3>
                <p className="text-[11px] text-[#64748B]">
                  同名スキルは装備パズル側で自動的に重複無効化されます。集計対象（威力/軽減/獲得など）は右欄に数値を入力してください。
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddSkillRow}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#D99B26]/50 bg-[#D99B26]/15 px-2.5 py-1.5 text-xs font-medium text-[#FDE68A] hover:bg-[#D99B26]/25"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>スキル追加</span>
              </button>
            </div>

            {skillRows.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/15 py-4 text-center text-xs text-[#64748B]">
                登録スキルはありません。「スキル追加」から追加できます。
              </div>
            ) : (
              <div className="space-y-2">
                {skillRows.map((row) => (
                  <div
                    key={row.uid}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-white/10 bg-[#11171F] p-2.5 sm:grid-cols-[1fr_165px_86px_32px] sm:items-center"
                  >
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) => handleUpdateSkillRow(row.uid, { label: e.target.value })}
                      placeholder="スキル名（例: [+15%]攻撃威力）"
                      className="rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#D99B26] focus:outline-none"
                    />
                    <select
                      value={row.group}
                      onChange={(e) =>
                        handleUpdateSkillRow(row.uid, { group: e.target.value as SkillGroup })
                      }
                      className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#E2E8F0] focus:border-[#D99B26] focus:outline-none"
                    >
                      {SKILL_GROUP_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="any"
                      value={row.value}
                      onChange={(e) => handleUpdateSkillRow(row.uid, { value: e.target.value })}
                      placeholder="数値"
                      className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#D99B26] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveSkillRow(row.uid)}
                      aria-label="スキルを削除"
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:border-rose-400/50 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#11171F] px-5 py-3.5">
          <div className="flex items-center gap-2">
            {mode === 'edit' && initialItem && isBuiltIn && isOverridden && onReset && (
              <button
                type="button"
                onClick={() => {
                  onReset(initialItem.id);
                  onClose();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-amber-400/50 hover:text-[#FDE68A]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>初期値に戻す</span>
              </button>
            )}
            {mode === 'edit' && initialItem && isCustom && onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(initialItem.id);
                  onClose();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-400/35 bg-rose-950/30 px-3 py-1.5 text-xs text-rose-200 hover:border-rose-400/70"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>追加装備を削除</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-md border border-white/15 px-3.5 py-1.5 text-xs text-[#CBD5E1] hover:bg-white/5"
            >
              キャンセル
            </button>
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#D99B26] px-4 py-1.5 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
            >
              {mode === 'create' ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              <span>{mode === 'create' ? '追加して登録' : '保存して反映'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
}
