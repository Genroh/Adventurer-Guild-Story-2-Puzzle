import { ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { VERIFIED_STAT_LABELS } from '../data/catalog';
import type { AdditionalDamageInfo, BasicStatKey, CharacterBaseInfo, StatBreakdownEntry, VerifiedStats } from '../types';

interface StatsSummaryCardProps {
  character: CharacterBaseInfo;
  computedStats: Record<keyof VerifiedStats, StatBreakdownEntry>;
  additionalDamage: AdditionalDamageInfo;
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

const BASIC_ORDER: { key: BasicStatKey; label: string }[] = [
  { key: 'str', label: '力' },
  { key: 'wis', label: '知恵' },
  { key: 'spr', label: '精神' },
  { key: 'vit', label: '体力' },
  { key: 'agi', label: '敏捷' },
  { key: 'luk', label: '運' },
];

const SEX_LABEL: Record<CharacterBaseInfo['sex'], string> = {
  male: '男性',
  female: '女性',
  unknown: '',
};

export function StatsSummaryCard({
  character,
  computedStats,
  additionalDamage,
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
          <span>素の値上書き{hasAnyBaseInput ? ' (入力中)' : ''}</span>
          {showBaseInputs ? (
            <ChevronUp className="h-3 w-3 shrink-0" />
          ) : (
            <ChevronDown className="h-3 w-3 shrink-0" />
          )}
        </button>
      </div>

      <p className="mb-3 text-[11px] leading-relaxed text-[#94A3B8]">
        {character.raceName}
        {SEX_LABEL[character.sex] ? `（${SEX_LABEL[character.sex]}）` : ''} Lv{character.level}
        {' / 現職:'}
        {character.mainClassName}
        {' / 前職:'}
        {character.subClassName}
        <br />
        素の値は種族基本能力値・Lv・現職の職業係数から自動算出（Lv依存式 {character.lvFactor}
        {character.growthMult !== 1 ? ` / 成長合成×${character.growthMult}` : ''}）。
        実キャラと違う場合は「素の値上書き」で合わせられます。各項目クリックで内訳表示。
      </p>

      {/* 基本能力値: 種族値 → Lv成長後 → 補正 → 有効値 */}
      <div className="mb-3 rounded-lg border border-white/8 bg-[#10161E] px-2.5 py-2">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-left text-[#64748B]">
              <th className="py-0.5 pr-2 font-medium">基本能力値</th>
              {BASIC_ORDER.map((b) => (
                <th key={b.key} className="py-0.5 text-right font-medium">
                  {b.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono-num text-[#CBD5E1]">
            <tr>
              <td className="py-0.5 pr-2 font-sans text-[#94A3B8]">種族値</td>
              {BASIC_ORDER.map((b) => (
                <td key={b.key} className="py-0.5 text-right">
                  {character.raceBase[b.key]}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-0.5 pr-2 font-sans text-[#94A3B8]">Lv成長後（+10）</td>
              {BASIC_ORDER.map((b) => (
                <td key={b.key} className="py-0.5 text-right">
                  {character.grownBase[b.key]}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-0.5 pr-2 font-sans text-[#94A3B8]">補正（±10上限）</td>
              {BASIC_ORDER.map((b) => (
                <td
                  key={b.key}
                  className={`py-0.5 text-right ${
                    character.correctionRaw[b.key] !== character.correction[b.key]
                      ? 'text-[#FDE68A]'
                      : ''
                  }`}
                  title={
                    character.correctionRaw[b.key] !== character.correction[b.key]
                      ? `上限適用前 ${character.correctionRaw[b.key] > 0 ? '+' : ''}${character.correctionRaw[b.key]}`
                      : undefined
                  }
                >
                  {character.correction[b.key] > 0 ? '+' : ''}
                  {character.correction[b.key]}
                </td>
              ))}
            </tr>
            <tr className="border-t border-white/10 font-semibold text-[#F8FAFC]">
              <td className="py-0.5 pr-2 font-sans">有効値</td>
              {BASIC_ORDER.map((b) => (
                <td key={b.key} className="py-0.5 text-right">
                  {character.effectiveBase[b.key]}
                  {computedStats[b.key].baseSource === 'manual' && (
                    <span className="ml-0.5 font-sans text-[9px] font-medium text-sky-300">上書</span>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Collapsible Optional Naked Base Stats Input */}
      {showBaseInputs && (
        <div className="mb-4 rounded-lg border border-[#D99B26]/25 bg-[#10161E] p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-medium text-[#FDE68A]">
              素の値の上書き（任意・空欄は自動値）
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
                    placeholder={`自動 ${formatValue(computedStats[k].autoBase, '', false)}`}
                    onChange={(e) => handleBaseInput(k, e.target.value)}
                    className="font-mono-num w-full rounded border border-white/10 bg-[#0E1319] px-1.5 py-1 text-[11px] text-[#F1F5F9] placeholder:text-[#475569] focus:border-[#D99B26]/60 focus:outline-none"
                  />
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-[#64748B]">
            ※プレースホルダが自動算出値です。数値を入れるとその能力値だけ上書きとして使います（0・空欄は自動値）。戦闘能力値の上書きには[才能][無能]を再適用しません。基本能力値を上書きすると戦闘能力値の自動算出へ反映されます。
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
                  entry.baseSource === 'manual'
                    ? '上書き'
                    : entry.hasTalent && entry.hasHalf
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
                              : tagText === '上書き'
                                ? 'text-sky-300'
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
                      {formatValue(entry.final, meta.unit, false)}
                    </span>
                  </button>
                );
              })}
              {group.title === '攻撃系' && (
                <div
                  className="col-span-2 flex items-center justify-between gap-1.5 rounded-md border border-white/5 bg-[#0E1319] px-2.5 py-1.5"
                  title={
                    additionalDamage.labels.length > 0
                      ? additionalDamage.labels.join(' / ')
                      : '追加ダメージの基本値スキルなし'
                  }
                >
                  <span className="min-w-0 truncate text-[11px] text-[#94A3B8]">
                    追加ダメージ
                    <span className="font-mono-num ml-1 text-[9px] text-[#64748B]">
                      (+{additionalDamage.base} × {additionalDamage.multiplier.toFixed(1)}倍)
                    </span>
                  </span>
                  <span className="font-mono-num shrink-0 text-xs font-semibold text-[#FDE68A]">
                    {additionalDamage.final.toLocaleString('ja-JP')}
                  </span>
                </div>
              )}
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
              {formatValue(selectedEntry.final, selectedMeta.unit, false)}
            </span>
          </div>
          <dl className="space-y-1 text-[#CBD5E1]">
            {selectedEntry.basicFormulaValue !== undefined && (
              <div className="flex justify-between gap-2">
                <dt className="text-[#94A3B8]">基本能力式 / 係数</dt>
                <dd className="font-mono-num text-right">
                  {selectedEntry.basicFormulaValue} × (1 + Lv依存
                  {selectedKey === 'hits' ? character.hitsLvFactor : character.lvFactor} ×{' '}
                  {selectedEntry.statCoefficient} × 職業{selectedEntry.classCoefficient}
                  {selectedKey !== 'hits' && character.growthMult !== 1
                    ? ` × 成長${character.growthMult}`
                    : ''}
                  )
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#94A3B8]">素の値（自動算出）</dt>
              <dd className="font-mono-num">
                {formatValue(selectedEntry.autoBase, selectedMeta.unit, false)}
                {selectedEntry.baseMult !== 1 && (
                  <span className="ml-1 text-[10px] text-[#64748B]">
                    才能/無能×{selectedEntry.baseMult}込
                  </span>
                )}
              </dd>
            </div>
            {selectedEntry.baseSource === 'manual' && (
              <div className="flex justify-between">
                <dt className="text-sky-300">素の値（手入力上書き・採用）</dt>
                <dd className="font-mono-num text-sky-200">
                  {formatValue(selectedEntry.baseAdjusted, selectedMeta.unit, false)}
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#94A3B8]">装備合計（通常称号・超レア・宝石込）</dt>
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

      {character.jobSkillNotes.length > 0 && (
        <div className="mt-3 border-t border-white/5 pt-2.5 text-[10px] leading-relaxed">
          <p className="mb-1 font-medium text-[#94A3B8]">職業スキル（現職・Lv到達分）</p>
          {character.jobSkillNotes.map((n, i) => (
            <p key={i} className={n.applied ? 'text-[#CBD5E1]' : 'text-[#64748B]'}>
              {n.applied ? '反映' : '未反映'}: {n.label} — {n.note}
            </p>
          ))}
        </div>
      )}

      {character.notes.length > 0 && (
        <div className="mt-3 border-t border-white/5 pt-2.5 text-[10px] leading-relaxed text-[#64748B]">
          {character.notes.map((n, i) => (
            <p key={i}>※ {n}</p>
          ))}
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
