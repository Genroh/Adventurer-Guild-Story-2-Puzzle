import { Check, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SUPER_RARE_MAP, SUPER_RARE_TITLES } from '../data/catalog';

interface SuperRarePickerProps {
  value: string | null;
  onChange: (nextId: string | null) => void;
  /** Optional visible prefix text (used in compact inline layout) */
  ariaLabel?: string;
  /** Button title tooltip */
  title?: string;
  /** 'inline' for compact slot rows / char config, 'field' for full-width forms */
  variant?: 'inline' | 'field';
}

function matchesSuperRareQuery(
  sr: (typeof SUPER_RARE_TITLES)[number],
  rawQuery: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  // Allow catalog number searches like "1", "01", "no.1", "no1", "#12"
  const numCandidate = q.replace(/^(no\.?|#)/, '').trim();
  if (/^\d+$/.test(numCandidate)) {
    const numStr = String(sr.no);
    if (numStr === String(Number(numCandidate)) || numStr.includes(numCandidate)) {
      return true;
    }
  }

  if (sr.name.toLowerCase().includes(q)) return true;
  if (`no.${sr.no}`.includes(q)) return true;
  if (sr.skills.some((s) => s.label.toLowerCase().includes(q))) return true;
  return false;
}

export function SuperRarePicker({
  value,
  onChange,
  ariaLabel = '超レア称号を選択',
  title,
  variant = 'inline',
}: SuperRarePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selected = value ? SUPER_RARE_MAP[value] ?? null : null;

  const filtered = useMemo(() => {
    return SUPER_RARE_TITLES.filter((sr) => matchesSuperRareQuery(sr, query));
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const t = window.setTimeout(() => {
      // Focus search input cleanly on open for fast keyboard filtering
      inputRef.current?.focus();
    }, 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  function handleSelect(nextId: string | null) {
    onChange(nextId);
    setIsOpen(false);
  }

  const triggerText = selected ? `No.${selected.no} ${selected.name}` : 'なし';

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={`${ariaLabel}（現在: ${triggerText}）`}
        title={title ?? `現在: ${triggerText}（クリックで検索・選択）`}
        className={
          variant === 'field'
            ? `flex w-full cursor-pointer items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-left text-xs transition-colors ${
                selected
                  ? 'border-[#D99B26]/55 bg-[#0E1319] text-[#FDE68A] hover:border-[#D99B26]/80'
                  : 'border-white/15 bg-[#0E1319] text-[#CBD5E1] hover:border-[#D99B26]/55 hover:text-[#FDE68A]'
              }`
            : `inline-flex max-w-[220px] cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-left text-xs transition-colors ${
                selected
                  ? 'border-[#D99B26]/55 bg-[#0E1319] text-[#FDE68A] hover:border-[#D99B26]/80'
                  : 'border-[#D99B26]/35 bg-[#0E1319] text-[#CBD5E1] hover:border-[#D99B26]/65 hover:text-[#FDE68A]'
              }`
        }
      >
        <Sparkles
          className={`h-3 w-3 shrink-0 ${selected ? 'text-[#E5AA38]' : 'text-[#94A3B8]'}`}
        />
        <span className="min-w-0 truncate">{triggerText}</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpen(false);
          }}
        >
          <div className="flex max-h-[85dvh] w-full flex-col rounded-t-2xl border border-[#D99B26]/35 bg-[#151C25] shadow-2xl sm:max-h-[80dvh] sm:max-w-lg sm:rounded-xl">
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                  超レア称号を選択（全{SUPER_RARE_TITLES.length}種）
                </h3>
                <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                  名称・図鑑番号（例: 12 / No.12）・スキル名で絞り込めます
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="閉じる"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/10 text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Current selection banner (always visible while filtering) */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/5 bg-[#10161E] px-4 py-2 text-xs sm:px-5">
              <div className="min-w-0 flex-1 truncate">
                <span className="text-[#94A3B8]">現在の選択: </span>
                <span className={selected ? 'font-semibold text-[#FDE68A]' : 'text-[#CBD5E1]'}>
                  {triggerText}
                </span>
              </div>
              {selected && (
                <button
                  type="button"
                  onClick={() => handleSelect(null)}
                  className="cursor-pointer whitespace-nowrap rounded border border-white/15 bg-[#1B2430] px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:border-rose-400/50 hover:text-rose-200"
                >
                  解除（なし）
                </button>
              )}
            </div>

            {/* Search input */}
            <div className="shrink-0 px-4 pt-3 pb-2 sm:px-5">
              <label className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#64748B]" />
                <input
                  ref={inputRef}
                  type="search"
                  inputMode="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="例: 世界 / 幸福 / 12 / 獲得"
                  className="w-full rounded-lg border border-white/15 bg-[#0E1319] py-2 pl-9 pr-9 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#D99B26]/70 focus:outline-none sm:text-xs"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      inputRef.current?.focus();
                    }}
                    aria-label="検索文字をクリア"
                    className="absolute right-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#64748B] hover:text-[#F8FAFC]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </label>
              <p className="mt-1.5 text-[11px] text-[#64748B]">
                {filtered.length}件を表示中（全{SUPER_RARE_TITLES.length}種）
              </p>
            </div>

            {/* Candidate list */}
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-4 pb-4 sm:px-5">
              {/* "None" option always available when query is empty */}
              {query.trim() === '' && (
                <button
                  type="button"
                  onClick={() => handleSelect(null)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                    !selected
                      ? 'border-[#D99B26]/65 bg-[#D99B26]/12 text-[#FDE68A]'
                      : 'border-white/10 bg-[#18202B] text-[#CBD5E1] hover:border-white/25'
                  }`}
                >
                  <span className="font-medium">なし（超レア称号を外す）</span>
                  {!selected && <Check className="h-4 w-4 shrink-0 text-[#E5AA38]" />}
                </button>
              )}

              {filtered.map((sr) => {
                const isSelected = sr.id === value;
                return (
                  <button
                    key={sr.id}
                    type="button"
                    onClick={() => handleSelect(sr.id)}
                    className={`flex w-full cursor-pointer items-start justify-between gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#D99B26]/70 bg-[#D99B26]/14'
                        : 'border-white/10 bg-[#18202B] hover:border-[#D99B26]/45 hover:bg-[#1E2836]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold ${
                          isSelected ? 'text-[#FDE68A]' : 'text-[#F8FAFC]'
                        }`}
                      >
                        <span className="font-mono-num mr-1.5 text-xs font-normal text-[#94A3B8]">
                          No.{sr.no}
                        </span>
                        {sr.name}
                      </p>
                      {sr.skills.length > 0 && (
                        <p className="font-mono-num mt-0.5 text-[11px] leading-relaxed text-[#E5AA38]/90">
                          {sr.skills.map((s) => s.label).join(' · ')}
                        </p>
                      )}
                    </div>
                    {isSelected && <Check className="mt-1 h-4 w-4 shrink-0 text-[#E5AA38]" />}
                  </button>
                );
              })}

              {filtered.length === 0 && (
                <div className="rounded-lg border border-dashed border-white/15 py-8 text-center text-xs text-[#94A3B8]">
                  「{query}」に一致する超レア称号がありません。
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
