import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { NORMAL_TITLES, SUPER_RARE_TITLES } from '../data/catalog';
import type { SkillGroup } from '../types';

const GROUP_FILTERS: { id: 'all' | SkillGroup; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'growth', label: '成長倍率' },
  { id: 'atkAmp', label: '攻撃威力' },
  { id: 'magAmp', label: '魔法威力' },
  { id: 'critAmp', label: '必殺威力' },
  { id: 'lootAdd', label: 'トレハン' },
  { id: 'guard', label: '軽減・耐性' },
  { id: 'convert', label: '変換' },
  { id: 'slayer', label: '特効' },
];

export function TitlesView() {
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | SkillGroup>('all');

  const filteredSuperRares = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SUPER_RARE_TITLES.filter((sr) => {
      if (groupFilter !== 'all') {
        const match =
          groupFilter === 'guard'
            ? sr.skills.some((s) => s.group === 'guard' || s.group === 'physCut' || s.group === 'resist')
            : groupFilter === 'lootAdd'
              ? sr.skills.some((s) => s.group === 'lootAdd' || s.group === 'titleAdd' || s.group === 'expAdd')
              : sr.skills.some((s) => s.group === groupFilter);
        if (!match) return false;
      }
      if (!q) return true;
      return (
        String(sr.no) === q ||
        `no.${sr.no}`.includes(q) ||
        sr.name.toLowerCase().includes(q) ||
        sr.note.toLowerCase().includes(q) ||
        (sr.artifactExchange ?? '').toLowerCase().includes(q) ||
        sr.skills.some((s) => s.label.toLowerCase().includes(q))
      );
    });
  }, [query, groupFilter]);

  return (
    <main className="animate-panel-enter mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 border-b border-white/10 pb-6">
        <h1 className="font-display text-3xl font-semibold text-[#F8FAFC]">
          通常称号・超レア称号一覧
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#94A3B8]">
          冒険者ギルド物語2の攻略Wiki（atwiki / WIKIWIKI）で確認された実在データです。
          通常称号の最上位は「壊れた」（プラス×5.00 / マイナス×0.20）で、高称号になるほどデメリット補正が小さくなります。称号倍率は戦闘能力値にかかりますが、力・知恵などの基本能力値と必殺率は変化せず、攻撃回数は小手だけ影響を受けます。超レア称号は同じ例外で対象の戦闘能力値を2倍します。
        </p>
      </div>

      {/* Normal Titles Table */}
      <section className="mb-12">
        <h2 className="font-display mb-4 text-xl font-semibold text-[#F8FAFC]">
          通常称号（全9段階）
        </h2>
        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#151C25]">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#94A3B8]">
                <th className="px-5 py-3.5 font-medium">称号名</th>
                <th className="px-4 py-3.5 font-medium text-right">プラス性能補正</th>
                <th className="px-4 py-3.5 font-medium text-right">マイナス性能補正</th>
                <th className="px-4 py-3.5 font-medium text-right">価格倍率</th>
                <th className="px-5 py-3.5 font-medium">備考</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {NORMAL_TITLES.map((t) => {
                const isTop = t.id === 'broken';
                const isMinus = t.plusMult < 1;
                return (
                  <tr
                    key={t.id}
                    className={`transition-colors hover:bg-[#1B2430] ${
                      isTop ? 'bg-[#D99B26]/10' : ''
                    }`}
                  >
                    <td
                      className={`whitespace-nowrap px-5 py-3 font-semibold ${
                        isTop
                          ? 'text-[#FDE68A]'
                          : isMinus
                            ? 'text-rose-300'
                            : 'text-[#F8FAFC]'
                      }`}
                    >
                      {t.name}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-[#E5AA38]">
                      ×{t.plusMult.toFixed(2)}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-[#CBD5E1]">
                      ×{t.minusMult.toFixed(2)}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-[#94A3B8]">
                      ×{t.priceMult.toFixed(2)}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#94A3B8]">{t.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Super Rare Titles */}
      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F8FAFC]">
              超レア称号（全{SUPER_RARE_TITLES.length}種・図鑑番号順）
            </h2>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Wiki「称号付きアイテム」の図鑑番号1〜80と効果表から、固有スキルを全件掲載しています。威力・軽減・獲得系・成長・変換・固定加算・攻防戦術などは編成の集計とステータス計算へ反映されます。戦闘行動・回復・吸収など数値集計の対象外スキルも保持し、重複判定の対象になりますが、数値集計には未反映です。
            </p>
          </div>

          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#64748B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="図鑑番号・称号名・スキル・神器名で検索"
              className="w-64 rounded-md border border-white/10 bg-[#151C25] py-2 pl-9 pr-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#D99B26]"
            />
          </label>
        </div>

        <div className="mb-5 flex flex-wrap gap-1.5">
          {GROUP_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setGroupFilter(f.id)}
              className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                groupFilter === f.id
                  ? 'bg-[#D99B26] text-[#0E1319]'
                  : 'border border-white/10 bg-[#151C25] text-[#94A3B8] hover:text-[#E2E8F0]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <p className="mb-3 text-xs text-[#64748B]" aria-live="polite">
          {filteredSuperRares.length}種を表示中（全{SUPER_RARE_TITLES.length}種）
        </p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredSuperRares.map((sr) => (
            <article
              key={sr.id}
              className="rounded-lg border border-white/10 bg-[#151C25] p-5 transition-colors hover:border-[#D99B26]/40"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-[#FDE68A]">
                  <span className="font-mono-num mr-2 text-sm text-[#D99B26]">No.{sr.no}</span>
                  {sr.name}
                </h3>
                {sr.artifactExchange && (
                  <span className="text-[11px] text-[#D99B26]">神器交換あり</span>
                )}
              </div>

              <ul className="mt-2.5 space-y-1 text-xs text-[#E2E8F0]">
                {sr.skills.map((sk, idx) => (
                  <li key={idx} className="font-mono-num">
                    {sk.label}
                  </li>
                ))}
              </ul>

              <p className="mt-3 text-xs leading-relaxed text-[#94A3B8]">{sr.note}</p>
              {sr.artifactExchange && (
                <p className="mt-1.5 text-[11px] text-[#CBD5E1]">
                  神器交換: {sr.artifactExchange}
                </p>
              )}
            </article>
          ))}
        </div>

        {filteredSuperRares.length === 0 && (
          <p className="py-12 text-center text-sm text-[#94A3B8]">
            条件に一致する超レア称号がありません。
          </p>
        )}
      </section>
    </main>
  );
}
