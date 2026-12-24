import { AlertTriangle, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NORMAL_TITLE_MAP, VERIFIED_STAT_LABELS } from '../data/catalog';
import type { EquipmentItem, GemGrade, ItemCategory, VerifiedStats } from '../types';
import { BASE_STAT_KEYS, computeGemModContribution } from '../utils/calculator';
import { useItemRegistry } from '../utils/itemRegistry';

interface GemPickerModalProps {
  isOpen: boolean;
  targetName: string;
  normalTitleId: string;
  superRareId?: string | null;
  targetCategory?: ItemCategory;
  currentGemId: string | null;
  onSelect: (gemId: string | null) => void;
  onClose: () => void;
}

const GRADES: ('すべて' | GemGrade)[] = ['すべて', '最高級', '高級', '中級', '下級', '最下級'];

type BaseStatFilter = 'all' | 'str' | 'wis' | 'spr' | 'vit' | 'agi' | 'luk';

const BASE_STAT_FILTERS: { id: BaseStatFilter; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'str', label: '力+' },
  { id: 'wis', label: '知恵+' },
  { id: 'spr', label: '精神+' },
  { id: 'vit', label: '体力+' },
  { id: 'agi', label: '敏捷+' },
  { id: 'luk', label: '運+' },
];

type EffectFilter = 'all' | 'hits' | 'eva' | 'heal' | 'trap' | 'def' | 'mag' | 'crit' | 'resist';

const EFFECT_FILTERS: { id: EffectFilter; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'hits', label: '攻撃回数' },
  { id: 'crit', label: '必殺率' },
  { id: 'eva', label: '回避' },
  { id: 'def', label: '防御/HP' },
  { id: 'mag', label: '魔攻/魔防' },
  { id: 'heal', label: '回復' },
  { id: 'trap', label: '罠解除' },
  { id: 'resist', label: '元スキル持ち' },
];

const DISPLAY_ORDER: (keyof VerifiedStats)[] = [
  'str',
  'wis',
  'spr',
  'vit',
  'agi',
  'luk',
  'atk',
  'hitPct',
  'critPct',
  'hits',
  'def',
  'eva',
  'mag',
  'heal',
  'mdef',
  'hp',
  'trap',
];

function formatStatsLine(stats: VerifiedStats): string {
  return DISPLAY_ORDER.map((k) => {
    const v = stats[k];
    if (v === undefined || v === 0) return null;
    const meta = VERIFIED_STAT_LABELS[k];
    const shown = Number.isInteger(v) ? String(v) : v.toFixed(1);
    return `${meta.short}${v > 0 ? '+' : ''}${shown}${meta.unit}`;
  })
    .filter(Boolean)
    .join(' ');
}

function matchesEffect(gem: EquipmentItem, effect: EffectFilter): boolean {
  switch (effect) {
    case 'all':
      return true;
    case 'hits':
      return (gem.stats.hits ?? 0) > 0;
    case 'crit':
      return (gem.stats.critPct ?? 0) > 0;
    case 'eva':
      return (gem.stats.eva ?? 0) > 0;
    case 'def':
      return (gem.stats.def ?? 0) > 0 || (gem.stats.hp ?? 0) > 0;
    case 'mag':
      return (gem.stats.mag ?? 0) > 0 || (gem.stats.mdef ?? 0) > 0;
    case 'heal':
      return (gem.stats.heal ?? 0) > 0;
    case 'trap':
      return (gem.stats.trap ?? 0) > 0;
    case 'resist':
      return gem.skills.length > 0;
  }
}

export function GemPickerModal({
  isOpen,
  targetName,
  normalTitleId,
  superRareId,
  targetCategory,
  currentGemId,
  onSelect,
  onClose,
}: GemPickerModalProps) {
  const { gemItems } = useItemRegistry();
  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState<'すべて' | GemGrade>('すべて');
  const [baseStat, setBaseStat] = useState<BaseStatFilter>('all');
  const [effect, setEffect] = useState<EffectFilter>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const titleMeta = NORMAL_TITLE_MAP[normalTitleId] ?? NORMAL_TITLE_MAP.none ?? {
    id: 'none',
    name: '無称号',
    plusMult: 1,
    minusMult: 1,
    priceMult: 1,
    note: '',
  };

  const filteredGems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return gemItems.filter((gem) => {
      if (grade !== 'すべて' && gem.gemGrade !== grade) return false;
      if (baseStat !== 'all' && !(gem.stats[baseStat] && gem.stats[baseStat]! > 0)) return false;
      if (!matchesEffect(gem, effect)) return false;
      if (!q) return true;
      return (
        gem.name.toLowerCase().includes(q) ||
        (gem.gemGrade ?? '').includes(q) ||
        (gem.note ?? '').toLowerCase().includes(q) ||
        gem.skills.some((s) => s.label.toLowerCase().includes(q))
      );
    });
  }, [gemItems, query, grade, baseStat, effect]);

  const hasActiveFilter =
    query.trim() !== '' || grade !== 'すべて' || baseStat !== 'all' || effect !== 'all';

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/75 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gem-picker-title"
      onClick={onClose}
    >
      <div
        className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#151C25] shadow-2xl sm:max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="gem-picker-title"
              className="font-display flex items-center gap-2 text-lg font-semibold text-[#F8FAFC]"
            >
              <Sparkles className="h-4 w-4 text-[#E5AA38]" />
              <span>宝石改造を選択</span>
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
              対象: <span className="text-[#E2E8F0]">{targetName}</span>
              {titleMeta.id !== 'none' && (
                <span className="font-mono-num ml-2 text-[#E5AA38]">
                  （通常称号倍率: +{titleMeta.plusMult.toFixed(2)}倍）
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/10 text-[#94A3B8] transition-colors hover:border-white/25 hover:text-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-[#D99B26]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter Controls */}
        <div className="space-y-2.5 border-b border-white/10 bg-[#11171F] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative flex min-w-[200px] flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#64748B]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="宝石名・メモで絞り込み（例: サファイア / 罠 / 回避）"
                className="w-full rounded-md border border-white/15 bg-[#0E1319] py-1.5 pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus-visible:border-[#D99B26] focus-visible:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                onClose();
              }}
              className={`cursor-pointer whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                currentGemId === null
                  ? 'border-[#D99B26] bg-[#D99B26]/20 text-[#FDE68A]'
                  : 'border-white/15 bg-[#1B2430] text-[#CBD5E1] hover:border-white/30'
              }`}
            >
              改造なしに戻す
            </button>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setGrade('すべて');
                  setBaseStat('all');
                  setEffect('all');
                }}
                className="cursor-pointer whitespace-nowrap px-2 py-1.5 text-xs text-[#94A3B8] underline underline-offset-2 hover:text-[#F8FAFC]"
              >
                条件クリア
              </button>
            )}
          </div>

          {/* Grade Filter */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="mr-1 shrink-0 text-[#94A3B8]">等級:</span>
            {GRADES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGrade(g)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2 py-1 transition-colors ${
                  grade === g
                    ? 'bg-[#D99B26] font-semibold text-[#0E1319]'
                    : 'bg-[#1B2430] text-[#CBD5E1] hover:bg-[#243040]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          {/* Base Stat Filter */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="mr-1 shrink-0 text-[#94A3B8]">基礎ステ:</span>
            {BASE_STAT_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setBaseStat(f.id)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2 py-1 transition-colors ${
                  baseStat === f.id
                    ? 'bg-[#D99B26] font-semibold text-[#0E1319]'
                    : 'bg-[#1B2430] text-[#CBD5E1] hover:bg-[#243040]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Effect Filter */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="mr-1 shrink-0 text-[#94A3B8]">補正:</span>
            {EFFECT_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setEffect(f.id)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2 py-1 transition-colors ${
                  effect === f.id
                    ? 'bg-[#D99B26] font-semibold text-[#0E1319]'
                    : 'bg-[#1B2430] text-[#CBD5E1] hover:bg-[#243040]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Rule Notice */}
        <div className="flex items-start gap-2 border-b border-white/10 bg-[#1B1710] px-5 py-2.5 text-[11px] leading-relaxed text-[#FDE68A]/90">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5AA38]" />
          <p>
            改造の引き継ぎ目安：基礎能力値は<strong className="font-semibold">等倍</strong>、魔法防御力は
            <strong className="font-semibold">1/4</strong>、その他数値は
            <strong className="font-semibold">1/2</strong>で加算されます。改造先の通常称号・超レア倍率は戦闘能力値だけにかかり、基礎能力値と必殺率は変化しません。攻撃回数は小手だけ称号倍率を受けます。
            宝石が持つスキル・抵抗・才能・超レア称号は改造では引き継がれず消滅します。
          </p>
        </div>

        {/* Count Line */}
        <div className="flex items-center justify-between px-5 pt-3 pb-1 text-[11px] text-[#94A3B8]">
          <span>
            候補: <strong className="font-mono-num text-[#E2E8F0]">{filteredGems.length}</strong> /{' '}
            {gemItems.length} 種
          </span>
          {currentGemId && (
            <span>
              現在の選択:{' '}
              <strong className="text-[#E5AA38]">
                {gemItems.find((g) => g.id === currentGemId)?.name ?? '不明'}
              </strong>
            </span>
          )}
        </div>

        {/* Results Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {filteredGems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/15 py-10 text-center text-xs text-[#94A3B8]">
              条件に一致する宝石が見つかりません。フィルタを緩めてお試しください。
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {filteredGems.map((gem) => {
                const isSelected = gem.id === currentGemId;
                const rawLine = formatStatsLine(gem.stats);
                const contrib = computeGemModContribution(gem);
                const contribLine = formatStatsLine(contrib);

                const scaledContrib: VerifiedStats = {};
                const hasTitleScaling = titleMeta.id !== 'none' || Boolean(superRareId);
                if (hasTitleScaling) {
                  for (const k of DISPLAY_ORDER) {
                    const v = contrib[k];
                    if (v === undefined || v === 0) continue;
                    const titleApplies =
                      !BASE_STAT_KEYS.includes(k) &&
                      k !== 'critPct' &&
                      (k !== 'hits' || targetCategory === '小手');
                    let scaled = v;
                    if (titleApplies) {
                      scaled *= v >= 0 ? titleMeta.plusMult : 1 / titleMeta.plusMult;
                      if (superRareId) scaled *= 2;
                    }
                    scaledContrib[k] = scaled;
                  }
                }
                const scaledLine = hasTitleScaling ? formatStatsLine(scaledContrib) : '';

                return (
                  <button
                    key={gem.id}
                    type="button"
                    onClick={() => {
                      onSelect(gem.id);
                      onClose();
                    }}
                    className={`flex cursor-pointer flex-col rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#D99B26] ${
                      isSelected
                        ? 'border-[#D99B26] bg-[#1F2730]'
                        : 'border-white/10 bg-[#18202B] hover:border-[#D99B26]/55 hover:bg-[#1E2836]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-[#F8FAFC]">
                        {gem.name}
                      </p>
                      <span className="shrink-0 text-[11px] font-medium text-[#94A3B8]">
                        {gem.gemGrade ?? '宝石'}
                        {isSelected ? ' · 選択中' : ''}
                      </span>
                    </div>

                    <p className="font-mono-num mt-1.5 text-[11px] text-[#34D399]">
                      付与目安: {contribLine || '—'}
                    </p>
                    {scaledLine && (
                      <p className="font-mono-num mt-0.5 text-[11px] text-[#FDE68A]">
                        称号込({titleMeta.name}{superRareId ? '・超レア' : ''}): {scaledLine}
                      </p>
                    )}
                    <p className="font-mono-num mt-0.5 text-[11px] text-[#94A3B8]">
                      元の値: {rawLine || '—'}
                      {gem.partialStats ? '（確認分）' : ''}
                    </p>

                    {gem.skills.length > 0 && (
                      <p className="mt-1 text-[10px] leading-relaxed text-[#64748B]">
                        ※元スキル（改造では非継承）: {gem.skills.map((s) => s.label).join(' · ')}
                      </p>
                    )}
                    {gem.note && (
                      <p className="mt-1 text-[11px] leading-relaxed text-[#CBD5E1]/80">
                        {gem.note}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
