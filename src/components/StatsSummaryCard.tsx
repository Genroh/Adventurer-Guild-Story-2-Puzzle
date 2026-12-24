import { ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { VERIFIED_STAT_LABELS } from '../data/catalog';
import type { StatBreakdownEntry, VerifiedStats } from '../types';

interface StatsSummaryCardProps {
  computedStats: Record<keyof VerifiedStats, StatBreakdownEntry>;
  baseStats: VerifiedStats;
  unappliedStatNotes: string[];
  onChangeBaseStats: (next: VerifiedStats) => void;
}

const STAT_GROUPS: { title: string; keys: (keyof VerifiedStats)[] }[] = [
  { title: '攻撃系', keys: ['atk', 'hitPct', 'critPct', 'hits'] },
  { title: '防御・生存系', keys: ['hp', 'def', 'eva', 'mdef'] },
  { title: '魔法・補助系', keys: ['mag', 'heal', 'trap'] },
  { title: '基礎能力値', keys: ['str', 'wis', 'spr', 'vit', 'agi', 'luk'] },
];

const ALL_INPUT_KEYS: (keyof VerifiedStats)[] = [
  'hp',
  'atk',
  'def',
  'hitPct',
  'eva',
  'critPct',
  'hits',
  'mag',
  'heal',
  'mdef',
  'trap',
  'str',
  'wis',
  'spr',
  'vit',
  'agi',
  'luk',
];

function formatValue(val: number, unit: string, showPlus: boolean): string {
  const formatted = Number.isInteger(val)
    ? val.toLocaleString('ja-JP')
    : val.toLocaleString('ja-JP', { maximumFractionDigits: 1 });
  if (showPlus && val > 0) return `+${formatted}${unit}`;
  return `${formatted}${unit}`;
}

export function StatsSummaryCard({
  computedStats,
  baseStats,
  unappliedStatNotes,
  onChangeBaseStats,
}: StatsSummaryCardProps) {
  const [showBaseInputs, setShowBaseInputs] = useState(false);
  const [selectedKey, setSelectedKey] = useState<keyof VerifiedStats | null>(null);

  const hasAnyBaseInput = ALL_INPUT_KEYS.some((k) => (baseStats[k] ?? 0) !== 0);
  const selectedEntry = selectedKey ? computedStats[selectedKey] : null;
  const selectedMeta = selectedKey ? VERIFIED_STAT_LABELS[selectedKey] : null;

  function handleBaseInput(key: keyof VerifiedStats, raw: string) {
    if (raw.trim() === '') {
      const next = { ...baseStats };
      delete next[key];
      onChangeBaseStats(next);
      return;
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    onChangeBaseStats({ ...baseStats, [key]: Math.max(0, num) });
  }

  return (
    <section className="rounded-xl border border-white/10 bg-[#151C25] p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
          ステータス計算
        </h2>
        <button
          type="button"
          onClick={() => setShowBaseInputs((prev) => !prev)}
          className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
            showBaseInputs || hasAnyBaseInput
              ? 'border-[#D99B26]/55 bg-[#D99B26]/15 text-[#FDE68A]'
              : 'border-white/15 bg-[#1B2430] text-[#CBD5E1] hover:border-[#D99B26]/50 hover:text-[#FDE68A]'
          }`}
        >
          <SlidersHorizontal className="h-3 w-3 shrink-0" />
          <span>素の値{hasAnyBaseInput ? ' (入力中)' : ''}</span>
          {showBaseInputs ? (
            <ChevronUp className="h-3 w-3 shrink-0" />
          ) : (
            <ChevronDown className="h-3 w-3 shrink-0" />
          )}
        </button>
      </div>

      <p className="mb-3 text-[11px] leading-relaxed text-[#94A3B8]">
        {hasAnyBaseInput
          ? '素の値（才能×1.5 / 半減×0.5）＋装備・重複除外後スキルを合算中。各項目クリックで内訳表示。'
          : '装備・重複除外後スキルの合計補正です。実測値には「素の値」でキャラ素能力を入力できます。'}
      </p>

      {/* Collapsible Optional Naked Base Stats Input */}
      {showBaseInputs && (
        <div className="mb-4 rounded-lg border border-[#D99B26]/25 bg-[#10161E] p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-medium text-[#FDE68A]">
              装備前の素のステータス（任意）
            </p>
            {hasAnyBaseInput && (
              <button
                type="button"
                onClick={() => onChangeBaseStats({})}
                className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                <span>リセット</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {ALL_INPUT_KEYS.map((k) => {
              const meta = VERIFIED_STAT_LABELS[k];
              const val = baseStats[k];
              return (
                <label key={k} className="flex flex-col gap-0.5 text-[10px] text-[#94A3B8]">
                  <span className="truncate">{meta.short}</span>
                  <input
                    type="number"
                    min={0}
                    step={k === 'hitPct' || k === 'critPct' || k === 'hits' || k === 'mdef' ? 0.1 : 1}
                    value={val ?? ''}
                    placeholder="0"
                    onChange={(e) => handleBaseInput(k, e.target.value)}
                    className="font-mono-num w-full rounded border border-white/10 bg-[#0E1319] px-1.5 py-1 text-[11px] text-[#F1F5F9] placeholder:text-[#475569] focus:border-[#D99B26]/60 focus:outline-none"
                  />
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-[#64748B]">
            ※種族・職業・Lv別の成長係数は未収録のため、[才能]×1.5・[半減/無能]×0.5はこの入力値へ適用されます。
          </p>
        </div>
      )}

      {/* Grouped Calculated Stat Ledger */}
      <div className="space-y-3">
        {STAT_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 text-[10px] font-medium tracking-wide text-[#64748B]">
              {group.title}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {group.keys.map((k) => {
                const entry = computedStats[k];
                const meta = VERIFIED_STAT_LABELS[k];
                const isSelected = selectedKey === k;
                const hasMod =
                  entry.flatSkillBonus !== 0 ||
                  entry.convertBonus !== 0 ||
                  entry.equipMultBonus !== 0 ||
                  entry.pctSkillAdd !== 0 ||
                  entry.totalMult !== 1;
                const tagText =
                  entry.hasTalent && entry.hasHalf
                    ? '相殺'
                    : entry.hasTalent
                      ? '才能'
                      : entry.hasHalf
                        ? '半減'
                        : entry.convertBonus > 0
                          ? '変換'
                          : entry.totalMult !== 1
                            ? `×${entry.totalMult}`
                            : entry.pctSkillAdd > 0
                              ? `+${entry.pctSkillAdd}%`
                              : null;

                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedKey(isSelected ? null : k)}
                    title={`${meta.label}の内訳を表示`}
                    className={`flex cursor-pointer items-center justify-between gap-1.5 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#D99B26]/70 bg-[#1B2430]'
                        : 'border-white/5 bg-[#0E1319] hover:border-white/20'
                    }`}
                  >
                    <span className="min-w-0 truncate text-[11px] text-[#94A3B8]">
                      {meta.short}
                      {tagText && (
                        <span
                          className={`ml-1 text-[9px] font-medium ${
                            tagText === '半減'
                              ? 'text-rose-300'
                              : tagText === '才能'
                                ? 'text-[#E5AA38]'
                                : 'text-[#34D399]'
                          }`}
                        >
                          {tagText}
                        </span>
                      )}
                    </span>
                    <span
                      className={`font-mono-num shrink-0 text-xs font-semibold ${
                        entry.final < 0
                          ? 'text-rose-300'
                          : entry.final === 0
                            ? 'text-[#475569]'
                            : hasMod
                              ? 'text-[#FDE68A]'
                              : 'text-[#F1F5F9]'
                      }`}
                    >
                      {formatValue(entry.final, meta.unit, !hasAnyBaseInput)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Selected Stat Detailed Breakdown */}
      {selectedEntry && selectedMeta && (
        <div className="mt-3 rounded-lg border border-[#D99B26]/30 bg-[#10161E] p-3 text-[11px]">
          <div className="mb-2 flex items-baseline justify-between border-b border-white/10 pb-1.5">
            <span className="font-semibold text-[#F8FAFC]">{selectedMeta.label}の内訳</span>
            <span className="font-mono-num text-xs font-semibold text-[#E5AA38]">
              {formatValue(selectedEntry.final, selectedMeta.unit, !hasAnyBaseInput)}
            </span>
          </div>
          <dl className="space-y-1 text-[#CBD5E1]">
            {(selectedEntry.baseInput !== 0 || selectedEntry.baseMult !== 1) && (
              <div className="flex justify-between">
                <dt className="text-[#94A3B8]">
                  素の値{selectedEntry.baseMult !== 1 ? ` (×${selectedEntry.baseMult})` : ''}
                </dt>
                <dd className="font-mono-num">
                  {formatValue(selectedEntry.baseAdjusted, selectedMeta.unit, false)}
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#94A3B8]">装備合計（称号・宝石込）</dt>
              <dd className="font-mono-num">
                {formatValue(selectedEntry.equipRaw, selectedMeta.unit, true)}
              </dd>
            </div>
            {selectedEntry.equipMultBonus !== 0 && (
              <div className="flex justify-between">
                <dt className="text-[#94A3B8]">装備・アイテム倍率補正</dt>
                <dd className="font-mono-num text-[#34D399]">
                  {formatValue(selectedEntry.equipMultBonus, selectedMeta.unit, true)}
                </dd>
              </div>
            )}
            {selectedEntry.flatSkillBonus !== 0 && (
              <div className="flex justify-between">
                <dt className="text-[#94A3B8]">スキル固定加算</dt>
                <dd className="font-mono-num text-[#34D399]">
                  {formatValue(selectedEntry.flatSkillBonus, selectedMeta.unit, true)}
                </dd>
              </div>
            )}
            {selectedEntry.convertBonus !== 0 && (
              <div className="flex justify-between">
                <dt className="text-[#94A3B8]">変換スキル加算</dt>
                <dd className="font-mono-num text-[#34D399]">
                  {formatValue(selectedEntry.convertBonus, selectedMeta.unit, true)}
                </dd>
              </div>
            )}
            {selectedEntry.pctSkillAdd !== 0 && (
              <div className="flex justify-between">
                <dt className="text-[#94A3B8]">割合上昇</dt>
                <dd className="font-mono-num text-[#E5AA38]">+{selectedEntry.pctSkillAdd}%</dd>
              </div>
            )}
            {selectedEntry.totalMult !== 1 && (
              <div className="flex justify-between">
                <dt className="text-[#94A3B8]">全体倍率</dt>
                <dd className="font-mono-num text-[#E5AA38]">×{selectedEntry.totalMult}</dd>
              </div>
            )}
          </dl>

          {selectedEntry.modifiers.length > 0 && (
            <div className="mt-2 border-t border-white/10 pt-2">
              <p className="mb-1 text-[10px] text-[#64748B]">適用スキル（重複除外後）</p>
              <ul className="space-y-0.5 text-[10px]">
                {selectedEntry.modifiers.map((m, idx) => (
                  <li key={`${m.label}_${idx}`} className="flex justify-between gap-2">
                    <span className="font-mono-num truncate text-[#E5AA38]">{m.label}</span>
                    {m.kind === 'convert' && m.amount !== undefined && (
                      <span className="font-mono-num shrink-0 text-[#34D399]">
                        +{m.amount}
                        {selectedMeta.unit}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {selectedEntry.capNote && (
            <p className="mt-2 text-[10px] text-[#94A3B8]">上限補正: {selectedEntry.capNote}</p>
          )}
        </div>
      )}

      {unappliedStatNotes.length > 0 && (
        <div className="mt-3 border-t border-white/5 pt-2.5 text-[10px] leading-relaxed text-[#64748B]">
          {unappliedStatNotes.map((n, i) => (
            <p key={i}>※ {n}</p>
          ))}
        </div>
      )}
    </section>
  );
}
