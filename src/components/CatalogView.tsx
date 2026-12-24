import { Download, Pencil, Plus, RotateCcw, Search, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ITEM_CATEGORIES, VERIFIED_STAT_LABELS } from '../data/catalog';
import type { EquipmentItem, ItemCategory, VerifiedStats } from '../types';
import { useItemRegistry } from '../utils/itemRegistry';
import { playTitleSound } from '../utils/sound';
import { ItemEditorModal } from './ItemEditorModal';

type StatusFilter = 'all' | 'review' | 'edited';

function formatVerifiedStats(stats: VerifiedStats): string {
  const keys = Object.keys(stats) as (keyof VerifiedStats)[];
  if (keys.length === 0) return '—';
  return keys
    .map((k) => {
      const v = stats[k];
      if (v === undefined) return null;
      const meta = VERIFIED_STAT_LABELS[k];
      return `${meta.short}${v}${meta.unit}`;
    })
    .filter(Boolean)
    .join(' / ');
}

export function CatalogView() {
  const {
    items,
    overrideIds,
    customIds,
    overrideCount,
    customCount,
    saveOverride,
    addCustomItem,
    resetItem,
    resetAllOverrides,
    deleteCustomItem,
    exportRegistryJson,
    importRegistryJson,
  } = useItemRegistry();

  const [category, setCategory] = useState<'すべて' | ItemCategory>('すべて');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [editorState, setEditorState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    item: EquipmentItem | null;
  }>({ isOpen: false, mode: 'create', item: null });

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);

  const reviewCount = useMemo(
    () => items.filter((i) => i.isEstimated || i.partialStats).length,
    [items]
  );

  const editedOrCustomCount = overrideCount + customCount;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== 'すべて' && item.category !== category) return false;
      if (statusFilter === 'review' && !(item.isEstimated || item.partialStats)) return false;
      if (
        statusFilter === 'edited' &&
        !overrideIds.has(item.id) &&
        !customIds.has(item.id)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.includes(q) ||
        item.sourceNote.toLowerCase().includes(q) ||
        (item.note ?? '').toLowerCase().includes(q) ||
        item.skills.some((s) => s.label.toLowerCase().includes(q))
      );
    });
  }, [items, category, statusFilter, query, overrideIds, customIds]);

  function handleExportJson() {
    const json = exportRegistryJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bokugiru2_items_custom_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    playTitleSound();
    setNotice(`修正 ${overrideCount}件・追加 ${customCount}件 をJSONで書き出しました。`);
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = importRegistryJson(String(reader.result ?? ''));
      setNotice(result.message);
      if (result.ok) playTitleSound();
    };
    reader.readAsText(file);
  }

  return (
    <main className="animate-panel-enter mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#F8FAFC]">
            装備品一覧・データ編集
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#94A3B8]">
            全 <strong className="font-mono-num text-[#E2E8F0]">{items.length}</strong> 件収録（うち{' '}
            <strong className="font-mono-num text-[#FDE68A]">暫定・抜粋 {reviewCount}件</strong> /
            編集済 {overrideCount}件 / 追加 {customCount}件）。
            実数値と差異がある装備や未収録装備は、その場で編集・追加して装備パズルに反映できます。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditorState({ isOpen: true, mode: 'create', item: null })}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#D99B26] px-3.5 py-2 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>装備を追加</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-[#151C25] px-3 py-2 text-xs text-[#CBD5E1] hover:border-[#D99B26]/50 hover:text-[#F8FAFC]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON書出</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-[#151C25] px-3 py-2 text-xs text-[#CBD5E1] hover:border-[#D99B26]/50 hover:text-[#F8FAFC]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>JSON読込</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          {overrideCount > 0 && (
            <button
              type="button"
              onClick={() => {
                resetAllOverrides();
                setNotice('内蔵装備の編集内容をすべて初期値に戻しました。');
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-[#151C25] px-3 py-2 text-xs text-[#94A3B8] hover:border-amber-400/50 hover:text-[#FDE68A]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>編集を全リセット</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="mb-4 rounded-lg border border-[#D99B26]/40 bg-[#1B1710] px-4 py-2 text-xs text-[#FDE68A]">
          {notice}
        </div>
      )}

      {/* Search + Status Filters */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="mr-1 text-[#94A3B8]">状態:</span>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 font-medium transition-colors ${
              statusFilter === 'all'
                ? 'bg-[#D99B26] text-[#0E1319]'
                : 'border border-white/10 bg-[#151C25] text-[#94A3B8] hover:text-[#E2E8F0]'
            }`}
          >
            すべて ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('review')}
            className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 font-medium transition-colors ${
              statusFilter === 'review'
                ? 'bg-[#D99B26] text-[#0E1319]'
                : 'border border-white/10 bg-[#151C25] text-[#FDE68A]/90 hover:text-[#FDE68A]'
            }`}
          >
            要確認（暫定・抜粋） ({reviewCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('edited')}
            className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 font-medium transition-colors ${
              statusFilter === 'edited'
                ? 'bg-[#D99B26] text-[#0E1319]'
                : 'border border-white/10 bg-[#151C25] text-[#6EE7B7]/90 hover:text-[#6EE7B7]'
            }`}
          >
            編集済・追加 ({editedOrCustomCount})
          </button>
        </div>

        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="装備名・スキル（例: 攻撃威力）"
            className="w-64 rounded-md border border-white/10 bg-[#151C25] py-2 pl-9 pr-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#D99B26]"
          />
        </label>
      </div>

      {/* Category Filter */}
      <div className="mb-5 flex flex-wrap gap-1.5">
        {(['すべて', ...ITEM_CATEGORIES] as const).map((cat) => {
          const count =
            cat === 'すべて'
              ? items.length
              : items.filter((i) => i.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                category === cat
                  ? 'bg-[#D99B26] text-[#0E1319]'
                  : 'border border-white/10 bg-[#151C25] text-[#94A3B8] hover:text-[#E2E8F0]'
              }`}
            >
              {cat}
              <span className="font-mono-num ml-1 opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#151C25]">
        <table className="w-full min-w-[920px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-[#94A3B8]">
              <th className="px-4 py-3 font-medium">装備名</th>
              <th className="px-3 py-3 font-medium">分類</th>
              <th className="px-3 py-3 font-medium">区分・入手</th>
              <th className="px-3 py-3 font-medium">数値</th>
              <th className="px-3 py-3 font-medium">主要スキル</th>
              <th className="px-3 py-3 font-medium">メモ</th>
              <th className="px-3 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {filtered.map((item) => {
              const isOverridden = overrideIds.has(item.id);
              const isCustom = customIds.has(item.id);
              return (
                <tr
                  key={item.id}
                  className="transition-colors [content-visibility:auto] hover:bg-[#1B2430]"
                >
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-[#F8FAFC]">
                    <span>{item.name}</span>
                    {isCustom && (
                      <span className="ml-2 text-[10px] font-semibold text-sky-300">追加</span>
                    )}
                    {!isCustom && isOverridden && (
                      <span className="ml-2 text-[10px] font-semibold text-[#34D399]">編集済</span>
                    )}
                    {!isCustom && !isOverridden && item.isEstimated && (
                      <span className="ml-2 text-[10px] font-semibold text-[#FDE68A]">暫定</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs text-[#94A3B8]">
                    {item.category}
                  </td>
                  <td className="max-w-[340px] px-3 py-3 text-xs leading-relaxed text-[#CBD5E1]">
                    {item.sourceNote}
                  </td>
                  <td className="font-mono-num max-w-[220px] px-3 py-3 text-xs leading-relaxed text-[#CBD5E1]">
                    {formatVerifiedStats(item.stats)}
                    {item.partialStats && !item.isEstimated && Object.keys(item.stats).length > 0 && (
                      <span className="ml-1 font-sans text-[11px] text-[#64748B]">(抜粋)</span>
                    )}
                  </td>
                  <td className="font-mono-num max-w-[300px] px-3 py-3 text-xs leading-relaxed text-[#E5AA38]">
                    {item.skills.length > 0
                      ? item.skills.map((s) => s.label).join(' / ')
                      : '—'}
                  </td>
                  <td className="px-3 py-3 text-xs text-[#94A3B8]">{item.note ?? '—'}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setEditorState({ isOpen: true, mode: 'edit', item })
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/15 bg-[#0E1319] px-2.5 py-1 text-xs text-[#CBD5E1] transition-colors hover:border-[#D99B26]/60 hover:text-[#FDE68A]"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>編集</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && (
        <p className="py-12 text-center text-sm text-[#94A3B8]">
          該当する装備がありません。右上の「装備を追加」から登録することもできます。
        </p>
      )}

      <ItemEditorModal
        isOpen={editorState.isOpen}
        mode={editorState.mode}
        initialItem={editorState.item}
        defaultCategory={category === 'すべて' ? '剣' : category}
        isBuiltIn={editorState.item ? !customIds.has(editorState.item.id) : false}
        isOverridden={editorState.item ? overrideIds.has(editorState.item.id) : false}
        isCustom={editorState.item ? customIds.has(editorState.item.id) : false}
        onSave={(payload, isNew) => {
          if (isNew) {
            const created = addCustomItem(payload as Omit<EquipmentItem, 'id'>);
            playTitleSound();
            setNotice(`新しい装備「${created.name}」を追加しました。`);
          } else {
            saveOverride(payload as EquipmentItem);
            playTitleSound();
            setNotice(`「${payload.name}」の変更を保存し、編成計算へ反映しました。`);
          }
        }}
        onReset={(id) => {
          resetItem(id);
          setNotice('装備データを初期値に戻しました。');
        }}
        onDelete={(id) => {
          deleteCustomItem(id);
          setNotice('追加装備を削除しました。');
        }}
        onClose={() => setEditorState((prev) => ({ ...prev, isOpen: false }))}
      />
    </main>
  );
}
