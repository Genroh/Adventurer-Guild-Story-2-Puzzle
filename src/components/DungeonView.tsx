import {
  Copy,
  Download,
  Map as MapIcon,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BABEL_CATALOG_ID, createBabelCatalogRecord } from '../data/babelCatalog';
import { createDungeonSampleStore } from '../data/dungeonMock';
import type {
  DungeonEnemySlot,
  DungeonFloorEntry,
  DungeonKind,
  DungeonRecord,
  DungeonStore,
} from '../types/dungeon';
import {
  emptyDungeonStore,
  loadDungeonStore,
  normalizeDungeonStore,
  saveDungeonStore,
} from '../utils/dungeonStorage';

const KIND_LABELS: Record<DungeonKind, string> = {
  babel: 'バベル',
  shinma: '神魔',
  other: 'その他',
};

const ROLE_LABELS: Record<DungeonEnemySlot['role'], string> = {
  boss: 'ボス',
  guard: '護衛',
  mob: '取り巻き',
};

let dgSeq = 1;
const makeId = (prefix: string) => `${prefix}_${Date.now()}_${++dgSeq}`;

function parseNullableNumber(raw: string): number | null {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function DungeonView() {
  const [store, setStore] = useState<DungeonStore>(() => loadDungeonStore() ?? emptyDungeonStore());
  const [selectedId, setSelectedId] = useState<string | null>(() => store.dungeons[0]?.id ?? null);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | DungeonKind>('all');
  const [notice, setNotice] = useState<string | null>(null);
  const [showJson, setShowJson] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [newTagText, setNewTagText] = useState('');

  const skipFirstSave = useRef(true);
  useEffect(() => {
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    saveDungeonStore(store);
  }, [store]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  const filteredDungeons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.dungeons.filter((d) => {
      if (kindFilter !== 'all' && d.kind !== kindFilter) return false;
      if (!q) return true;
      const hay = `${d.name} ${d.targetTitle} ${d.requirementTags.join(' ')} ${d.note}`.toLowerCase();
      return hay.includes(q);
    });
  }, [store.dungeons, query, kindFilter]);

  const selected = useMemo(
    () => store.dungeons.find((d) => d.id === selectedId) ?? null,
    [store.dungeons, selectedId]
  );

  function updateDungeon(id: string, updater: (d: DungeonRecord) => DungeonRecord) {
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      dungeons: prev.dungeons.map((d) =>
        d.id === id ? { ...updater(d), updatedAt: Date.now() } : d
      ),
    }));
  }

  function handleAddDungeon() {
    const rec: DungeonRecord = {
      id: makeId('dg'),
      name: '新規ダンジョン（未照合）',
      kind: 'shinma',
      totalFloors: 1,
      targetTitle: '未設定',
      baseMinutes: null,
      speedNote: '',
      returnCondition: '',
      requirementTags: [],
      isUnverified: true,
      floors: [],
      note: '',
      updatedAt: Date.now(),
    };
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      dungeons: [rec, ...prev.dungeons],
    }));
    setSelectedId(rec.id);
    setNotice('新規ダンジョン枠を追加しました');
  }

  function handleDeleteDungeon(id: string) {
    setStore((prev) => {
      const nextList = prev.dungeons.filter((d) => d.id !== id);
      if (selectedId === id) {
        setSelectedId(nextList[0]?.id ?? null);
      }
      return { ...prev, isSampleLoaded: false, dungeons: nextList };
    });
    setNotice('ダンジョンを削除しました');
  }

  function handleAddFloor(dungeon: DungeonRecord) {
    const nextFloorNum =
      dungeon.floors.length > 0
        ? Math.min(dungeon.totalFloors, Math.max(...dungeon.floors.map((f) => f.floor)) + 1)
        : 1;
    const floor: DungeonFloorEntry = {
      id: makeId('fl'),
      floor: Math.max(1, nextFloorNum),
      title: `${nextFloorNum}F`,
      enemies: [],
      note: '',
    };
    updateDungeon(dungeon.id, (d) => ({
      ...d,
      floors: [...d.floors, floor].sort((a, b) => a.floor - b.floor),
    }));
  }

  function handleGenerateFloors(dungeon: DungeonRecord) {
    const total = Math.max(1, dungeon.totalFloors);
    if (!window.confirm(`${total}階層分の空枠を生成しますか？既存の階層データは残し、不足分だけ追加します。実データは入りません。`)) return;
    updateDungeon(dungeon.id, (d) => {
      const existing = new Set(d.floors.map((f) => f.floor));
      const added: DungeonFloorEntry[] = [];
      for (let floor = 1; floor <= total; floor += 1) {
        if (!existing.has(floor)) {
          added.push({ id: makeId('fl'), floor, title: `${floor}F（未照合）`, enemies: [], note: '' });
        }
      }
      return { ...d, floors: [...d.floors, ...added].sort((a, b) => a.floor - b.floor) };
    });
    setNotice(`${total}階層分の枠を用意しました（敵データは未入力です）`);
  }

  function handleAddEnemy(dungeonId: string, floorId: string) {
    const enemy: DungeonEnemySlot = {
      id: makeId('en'),
      name: '敵枠（未照合）',
      role: 'boss',
      hp: null,
      atk: null,
      hitPct: null,
      def: null,
      eva: null,
      mag: null,
      mdef: null,
      count: null,
      race: '',
      className: '',
      resistances: '',
      statusEffects: '',
      specialActions: '',
      titleMultiplierNote: '',
      traits: '',
    };
    updateDungeon(dungeonId, (d) => ({
      ...d,
      floors: d.floors.map((f) =>
        f.id === floorId ? { ...f, enemies: [...f.enemies, enemy] } : f
      ),
    }));
  }

  function handleExportJson() {
    const out = JSON.stringify(store, null, 2);
    setJsonText(out);
    setShowJson(true);
    navigator.clipboard?.writeText(out).catch(() => {});
    setNotice('ダンジョンJSONを表示しました（コピー試行済）');
  }

  function handleImportJson() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setNotice('JSONの解析に失敗しました。既存データは変更していません');
      return;
    }
    const result = normalizeDungeonStore(parsed);
    if (!result) {
      setNotice('JSON形式が不正です（dungeons 配列が必要です）。既存データは変更していません');
      return;
    }
    const next = { ...result.store, isSampleLoaded: false };
    const warn = result.warnings.length > 0 ? `\n注意: ${result.warnings.join(' / ')}` : '';
    if (!window.confirm(`ダンジョン${next.dungeons.length}件で現在のカタログを上書きしますか？${warn}`)) return;
    setStore(next);
    setSelectedId(next.dungeons[0]?.id ?? null);
    setShowJson(false);
    setNotice(`取り込み完了（${next.dungeons.length}件）`);
  }

  function handleAddTag(dungeon: DungeonRecord) {
    const tag = newTagText.trim();
    if (!tag || dungeon.requirementTags.includes(tag)) return;
    updateDungeon(dungeon.id, (d) => ({
      ...d,
      requirementTags: [...d.requirementTags, tag],
    }));
    setNewTagText('');
  }

  return (
    <main className="animate-panel-enter mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <section className="mb-5 rounded-xl border border-white/10 bg-[#151C25] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-semibold text-[#F8FAFC]">
                ダンジョンカタログ
              </h1>
              <span className="rounded border border-[#D99B26]/40 bg-[#D99B26]/10 px-2 py-0.5 text-[11px] font-medium text-[#FDE68A]">
                試作UI
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              伝説のバベルの塔49階層および対象神魔ダンジョンの階層・敵編成・称号・探索時間・帰還条件を構造化する画面です。
              「公式カタログ: 伝説バベル読込」でWiki照合済みの全49階層（敵数値は伝説列、未確認は明示）を既存データを保持したまま追加できます。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#E2E8F0] hover:border-[#D99B26]/55"
            >
              <Download className="h-3.5 w-3.5" />
              <span>JSON入出力</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const exists = store.dungeons.some((d) => d.id === BABEL_CATALOG_ID);
                if (
                  exists &&
                  !window.confirm(
                    '公式カタログ「伝説のバベルの塔」を再読み込みしますか？このダンジョンへの編集は上書きされます（他のダンジョンは保持されます）。'
                  )
                )
                  return;
                const rec = createBabelCatalogRecord();
                setStore((prev) => ({
                  ...prev,
                  isSampleLoaded: false,
                  dungeons: exists
                    ? prev.dungeons.map((d) => (d.id === BABEL_CATALOG_ID ? rec : d))
                    : [rec, ...prev.dungeons],
                }));
                setSelectedId(BABEL_CATALOG_ID);
                setNotice('公式カタログ「伝説のバベルの塔」全49階層を読み込みました（Wiki照合・敵数値は伝説列）');
              }}
              className="cursor-pointer whitespace-nowrap rounded-md border border-[#D99B26]/55 bg-[#D99B26]/15 px-3 py-1.5 text-xs font-medium text-[#FDE68A] hover:bg-[#D99B26]/25"
            >
              公式カタログ: 伝説バベル読込
            </button>
            <button
              type="button"
              onClick={() => {
                if (store.dungeons.length > 0 && !window.confirm('現在のカタログを試作テンプレートで上書きしますか？')) return;
                const sample = createDungeonSampleStore();
                setStore(sample);
                setSelectedId(sample.dungeons[0]?.id ?? null);
                setNotice('試作枠テンプレートを読み込みました（実データではありません）');
              }}
              className="cursor-pointer whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:text-[#F8FAFC]"
            >
              テンプレート読込
            </button>
            <button
              type="button"
              onClick={() => {
                if (!window.confirm('ダンジョン一覧を空にしますか？')) return;
                setStore(emptyDungeonStore());
                setSelectedId(null);
                setNotice('ダンジョン一覧を空にしました');
              }}
              className="cursor-pointer whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-rose-400/50 hover:text-rose-300"
            >
              全消去
            </button>
          </div>
        </div>
      </section>

      {store.isSampleLoaded && (
        <p className="mb-4 rounded-md border border-[#D99B26]/40 bg-[#1B2430] px-4 py-2 text-xs text-[#FDE68A]">
          ※テンプレート（サンプル）です。実データを入れる前に「全消去」してください。
        </p>
      )}

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-md border border-[#D99B26]/40 bg-[#1B2430] px-4 py-2 text-xs text-[#FDE68A]"
        >
          {notice}
        </div>
      )}

      {showJson && (
        <section className="mb-5 rounded-xl border border-[#D99B26]/35 bg-[#151C25] p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">ダンジョンJSON入出力（試作 v1）</h2>
            <button
              type="button"
              onClick={() => setShowJson(false)}
              className="cursor-pointer text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              閉じる
            </button>
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            rows={7}
            className="font-mono-num w-full rounded-md border border-white/15 bg-[#0E1319] p-3 text-xs text-[#E2E8F0]"
          />
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(jsonText).then(
                  () => setNotice('コピーしました'),
                  () => setNotice('コピーに失敗しました')
                );
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#E2E8F0]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>コピー</span>
            </button>
            <button
              type="button"
              onClick={handleImportJson}
              className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#D99B26] px-3 py-1.5 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>JSONを取り込む</span>
            </button>
          </div>
        </section>
      )}

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Left: Dungeon List */}
        <aside className="rounded-xl border border-white/10 bg-[#151C25] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              登録一覧 ({filteredDungeons.length})
            </h2>
            <button
              type="button"
              onClick={handleAddDungeon}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#D99B26] px-2.5 py-1 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>追加</span>
            </button>
          </div>

          <label className="relative mb-2.5 flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ダンジョン名・対策タグ"
              className="w-full rounded-md border border-white/10 bg-[#0E1319] py-1.5 pl-8 pr-2.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B]"
            />
          </label>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {(['all', 'babel', 'shinma', 'other'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`cursor-pointer rounded px-2.5 py-1 text-[11px] font-medium ${
                  kindFilter === k
                    ? 'bg-[#D99B26] text-[#0E1319]'
                    : 'bg-[#1B2430] text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                {k === 'all' ? 'すべて' : KIND_LABELS[k]}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filteredDungeons.map((d) => {
              const active = d.id === selectedId;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedId(d.id)}
                  className={`w-full cursor-pointer rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-[#D99B26]/65 bg-[#1B2430]'
                      : 'border-white/10 bg-[#18202B] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] text-[#94A3B8]">
                    <span>
                      {KIND_LABELS[d.kind]} · {d.totalFloors}階層
                    </span>
                    <span className={d.isUnverified ? 'text-[#FDE68A]' : 'text-[#34D399]'}>
                      {d.isUnverified ? '未照合' : '照合済'}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm font-semibold text-[#F8FAFC]">{d.name}</p>
                  <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                    登録階層: {d.floors.length} · 時間:{' '}
                    {d.baseMinutes !== null ? `${d.baseMinutes}分` : '未入力'}
                  </p>
                </button>
              );
            })}

            {filteredDungeons.length === 0 && (
              <p className="rounded-lg border border-dashed border-white/15 py-8 text-center text-xs text-[#94A3B8]">
                ダンジョンがありません
              </p>
            )}
          </div>
        </aside>

        {/* Right: Detail & Floor Editor */}
        <section className="rounded-xl border border-white/10 bg-[#151C25] p-5">
          {!selected ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-xs text-[#94A3B8]">
              <MapIcon className="mb-2 h-8 w-8 text-[#475569]" />
              <p>左の一覧からダンジョンを選択するか、「追加」で新規枠を作成してください。</p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Metadata Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    type="text"
                    value={selected.name}
                    onChange={(e) =>
                      updateDungeon(selected.id, (d) => ({ ...d, name: e.target.value }))
                    }
                    className="font-display w-full rounded border border-white/15 bg-[#0E1319] px-3 py-1.5 text-lg font-semibold text-[#F8FAFC]"
                  />
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="flex cursor-pointer items-center gap-1.5 text-[#CBD5E1]">
                      <input
                        type="checkbox"
                        checked={!selected.isUnverified}
                        onChange={(e) =>
                          updateDungeon(selected.id, (d) => ({
                            ...d,
                            isUnverified: !e.target.checked,
                          }))
                        }
                        className="accent-[#34D399]"
                      />
                      <span>Wiki／実機照合済み</span>
                    </label>
                    <span
                      className={`text-[11px] font-medium ${
                        selected.isUnverified ? 'text-[#FDE68A]' : 'text-[#34D399]'
                      }`}
                    >
                      {selected.isUnverified
                        ? '現在は未照合の試作データです'
                        : '照合済みとしてマーク中'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteDungeon(selected.id)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/15 px-2.5 py-1.5 text-xs text-[#94A3B8] hover:border-rose-400/50 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>削除</span>
                </button>
              </div>

              {/* Structured Info Fields */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                  <span>種別</span>
                  <select
                    value={selected.kind}
                    onChange={(e) =>
                      updateDungeon(selected.id, (d) => ({
                        ...d,
                        kind: e.target.value as DungeonKind,
                      }))
                    }
                    className="rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                  >
                    <option value="babel">バベル</option>
                    <option value="shinma">神魔</option>
                    <option value="other">その他</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                  <span>総階層数</span>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={selected.totalFloors}
                    onChange={(e) =>
                      updateDungeon(selected.id, (d) => ({
                        ...d,
                        totalFloors: Math.max(1, Math.trunc(Number(e.target.value) || 1)),
                      }))
                    }
                    className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                  <span>対象称号</span>
                  <input
                    type="text"
                    value={selected.targetTitle}
                    onChange={(e) =>
                      updateDungeon(selected.id, (d) => ({ ...d, targetTitle: e.target.value }))
                    }
                    placeholder="例: 伝説 / 宿った"
                    className="rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                  <span>基本探索時間（分・未入力可）</span>
                  <input
                    type="number"
                    min={0}
                    value={selected.baseMinutes ?? ''}
                    placeholder="未照合"
                    onChange={(e) =>
                      updateDungeon(selected.id, (d) => ({
                        ...d,
                        baseMinutes: parseNullableNumber(e.target.value),
                      }))
                    }
                    className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9] placeholder:text-[#475569]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8] sm:col-span-2">
                  <span>時短条件メモ</span>
                  <input
                    type="text"
                    value={selected.speedNote}
                    onChange={(e) =>
                      updateDungeon(selected.id, (d) => ({ ...d, speedNote: e.target.value }))
                    }
                    placeholder="例: 隠密4/5・ラビット・チケット"
                    className="rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8] sm:col-span-2">
                  <span>帰還条件</span>
                  <input
                    type="text"
                    value={selected.returnCondition}
                    onChange={(e) =>
                      updateDungeon(selected.id, (d) => ({
                        ...d,
                        returnCondition: e.target.value,
                      }))
                    }
                    placeholder="例: 全滅前帰還 / 指定階層で撤退"
                    className="rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                  />
                </label>
              </div>

              {/* Requirement Tags */}
              <div>
                <p className="mb-1.5 text-[11px] text-[#94A3B8]">推奨対策タグ</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {selected.requirementTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        updateDungeon(selected.id, (d) => ({
                          ...d,
                          requirementTags: d.requirementTags.filter((t) => t !== tag),
                        }))
                      }
                      title="クリックで削除"
                      className="cursor-pointer rounded border border-[#D99B26]/35 bg-[#D99B26]/10 px-2 py-0.5 text-[11px] text-[#FDE68A] hover:border-rose-400/50 hover:text-rose-200"
                    >
                      {tag} ×
                    </button>
                  ))}
                  <div className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={newTagText}
                      onChange={(e) => setNewTagText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag(selected);
                        }
                      }}
                      placeholder="タグ追加"
                      className="w-28 rounded border border-white/15 bg-[#0E1319] px-2 py-0.5 text-[11px] text-[#F1F5F9]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddTag(selected)}
                      className="cursor-pointer rounded border border-white/15 bg-[#1B2430] px-2 py-0.5 text-[11px] text-[#CBD5E1]"
                    >
                      追加
                    </button>
                  </div>
                </div>
              </div>

              {(selected.sourceUrl || selected.titleTimes || selected.unverifiedNotes) && (
                <div className="rounded-lg border border-white/10 bg-[#10161E] p-3 text-[11px] leading-relaxed text-[#94A3B8]">
                  {selected.sourceUrl && (
                    <p>
                      出典:{' '}
                      <a
                        href={selected.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#FDE68A] underline decoration-[#D99B26]/50 underline-offset-2"
                      >
                        Wiki「バベルの塔」
                      </a>
                      {selected.verifiedAt ? `（照合日 ${selected.verifiedAt}、Wikiは二次情報・実機優先）` : ''}
                    </p>
                  )}
                  {selected.titleTimes && (
                    <div className="mt-2 overflow-x-auto">
                      <table className="min-w-[520px] border-collapse text-left">
                        <thead>
                          <tr className="text-[#64748B]">
                            <th className="py-1 pr-3 font-medium">称号</th>
                            <th className="py-1 pr-3 font-medium">推奨Lv / 攻略Lv</th>
                            <th className="py-1 pr-3 font-medium">進行時間（時短なし・秒）</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selected.titleTimes.map((t) => (
                            <tr key={t.title} className="border-t border-white/5">
                              <td className="py-1 pr-3 text-[#E2E8F0]">{t.title}</td>
                              <td className="font-mono-num py-1 pr-3">
                                {t.recommendedLv ?? '未確認'} / {t.clearLv ?? '未確認'}
                              </td>
                              <td className="font-mono-num py-1 pr-3">
                                {Object.keys(t.progressSeconds).length === 0
                                  ? (t.note ?? '未確認')
                                  : Object.entries(t.progressSeconds)
                                      .map(
                                        ([k, v]) =>
                                          `${k}: ${v.toLocaleString()}${t.estimated?.includes(k) ? '（推定）' : ''}`
                                      )
                                      .join(' / ')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {selected.unverifiedNotes && selected.unverifiedNotes.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4">
                      {selected.unverifiedNotes.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                <span>備考・出典メモ</span>
                <textarea
                  rows={2}
                  value={selected.note}
                  onChange={(e) =>
                    updateDungeon(selected.id, (d) => ({ ...d, note: e.target.value }))
                  }
                  className="rounded border border-white/15 bg-[#0E1319] p-2 text-xs text-[#E2E8F0]"
                />
              </label>

              {/* Floors & Enemies */}
              <div className="border-t border-white/10 pt-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                    階層・敵編成 ({selected.floors.length}件)
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleGenerateFloors(selected)}
                      className="cursor-pointer rounded border border-white/15 bg-[#1B2430] px-2.5 py-1 text-xs text-[#CBD5E1] hover:border-[#D99B26]/55"
                    >
                      全{selected.totalFloors}階層の枠を生成
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddFloor(selected)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#D99B26]/50 bg-[#D99B26]/15 px-2.5 py-1 text-xs font-medium text-[#FDE68A] hover:bg-[#D99B26]/25"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>階層を追加</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {selected.floors.map((fl) => (
                    <div
                      key={fl.id}
                      className="rounded-lg border border-white/10 bg-[#18202B] p-3.5"
                    >
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1 text-xs text-[#94A3B8]">
                            <span>F</span>
                            <input
                              type="number"
                              min={1}
                              value={fl.floor}
                              onChange={(e) =>
                                updateDungeon(selected.id, (d) => ({
                                  ...d,
                                  floors: d.floors
                                    .map((x) =>
                                      x.id === fl.id
                                        ? {
                                            ...x,
                                            floor: Math.max(
                                              1,
                                              Math.trunc(Number(e.target.value) || 1)
                                            ),
                                          }
                                        : x
                                    )
                                    .sort((a, b) => a.floor - b.floor),
                                }))
                              }
                              className="font-mono-num w-14 rounded border border-white/15 bg-[#0E1319] px-1.5 py-1 text-xs text-[#F1F5F9]"
                            />
                          </label>
                          <input
                            type="text"
                            value={fl.title}
                            onChange={(e) =>
                              updateDungeon(selected.id, (d) => ({
                                ...d,
                                floors: d.floors.map((x) =>
                                  x.id === fl.id ? { ...x, title: e.target.value } : x
                                ),
                              }))
                            }
                            className="rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs font-medium text-[#F8FAFC]"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleAddEnemy(selected.id, fl.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-[11px] text-[#CBD5E1] hover:border-[#D99B26]/55"
                          >
                            <Plus className="h-3 w-3" />
                            <span>敵枠</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateDungeon(selected.id, (d) => ({
                                ...d,
                                floors: d.floors.filter((x) => x.id !== fl.id),
                              }))
                            }
                            aria-label="階層を削除"
                            className="cursor-pointer p-1 text-[#64748B] hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {fl.enemies.length === 0 ? (
                        <p className="text-[11px] text-[#64748B]">敵編成は未登録です。</p>
                      ) : (
                        <div className="space-y-2">
                          {fl.enemies.map((en) => (
                            <div
                              key={en.id}
                              className="rounded border border-white/5 bg-[#10161E] p-2.5 text-[11px]"
                            >
                              <div className="mb-2 flex flex-wrap items-center gap-2">
                                <select
                                  value={en.role}
                                  onChange={(e) =>
                                    updateDungeon(selected.id, (d) => ({
                                      ...d,
                                      floors: d.floors.map((x) =>
                                        x.id === fl.id
                                          ? {
                                              ...x,
                                              enemies: x.enemies.map((m) =>
                                                m.id === en.id
                                                  ? {
                                                      ...m,
                                                      role: e.target
                                                        .value as DungeonEnemySlot['role'],
                                                    }
                                                  : m
                                              ),
                                            }
                                          : x
                                      ),
                                    }))
                                  }
                                  className="rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-[11px] text-[#FDE68A]"
                                >
                                  {(Object.keys(ROLE_LABELS) as DungeonEnemySlot['role'][]).map(
                                    (r) => (
                                      <option key={r} value={r}>
                                        {ROLE_LABELS[r]}
                                      </option>
                                    )
                                  )}
                                </select>
                                <input
                                  type="text"
                                  value={en.name}
                                  onChange={(e) =>
                                    updateDungeon(selected.id, (d) => ({
                                      ...d,
                                      floors: d.floors.map((x) =>
                                        x.id === fl.id
                                          ? {
                                              ...x,
                                              enemies: x.enemies.map((m) =>
                                                m.id === en.id ? { ...m, name: e.target.value } : m
                                              ),
                                            }
                                          : x
                                      ),
                                    }))
                                  }
                                  className="min-w-[140px] flex-1 rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs text-[#F8FAFC]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDungeon(selected.id, (d) => ({
                                      ...d,
                                      floors: d.floors.map((x) =>
                                        x.id === fl.id
                                          ? {
                                              ...x,
                                              enemies: x.enemies.filter((m) => m.id !== en.id),
                                            }
                                          : x
                                      ),
                                    }))
                                  }
                                  aria-label="敵枠を削除"
                                  className="cursor-pointer p-1 text-[#64748B] hover:text-rose-300"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>

                              {(en.marker || en.titlePrefix || en.lv != null || en.hits != null || en.critPct != null || en.spells || en.breath) && (
                                <p className="mb-2 text-[11px] leading-relaxed text-[#94A3B8]">
                                  {en.marker === 'star' && <span className="text-[#FDE68A]">★他迷宮ボス系 </span>}
                                  {en.marker === 'diamond' && <span className="text-[#FDE68A]">◆回数制限ボス系 </span>}
                                  {en.titlePrefix && <span>表記称号: {en.titlePrefix} </span>}
                                  {en.lv != null && <span className="font-mono-num">Lv{en.lv} </span>}
                                  {en.hits != null && <span className="font-mono-num">{en.hits}回攻撃 </span>}
                                  {en.critPct != null && <span className="font-mono-num">必殺{en.critPct}% </span>}
                                  {en.atkPower != null && <span className="font-mono-num">攻撃威力{en.atkPower}倍 </span>}
                                  {en.spells && <span>魔法: {en.spells} </span>}
                                  {en.breath && <span>ブレス: {en.breath}</span>}
                                </p>
                              )}
                              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
                                {(
                                  [
                                    ['hp', 'HP'],
                                    ['atk', '攻撃'],
                                    ['hitPct', '命中'],
                                    ['def', '防御'],
                                    ['eva', '回避'],
                                    ['mag', '魔攻'],
                                    ['mdef', '魔防'],
                                  ] as const
                                ).map(([statKey, label]) => (
                                  <label
                                    key={statKey}
                                    className="flex flex-col gap-0.5 text-[10px] text-[#64748B]"
                                  >
                                    <span>{label}</span>
                                    <input
                                      type="number"
                                      value={en[statKey] ?? ''}
                                      placeholder="未入力"
                                      onChange={(e) =>
                                        updateDungeon(selected.id, (d) => ({
                                          ...d,
                                          floors: d.floors.map((x) =>
                                            x.id === fl.id
                                              ? {
                                                  ...x,
                                                  enemies: x.enemies.map((m) =>
                                                    m.id === en.id
                                                      ? {
                                                          ...m,
                                                          [statKey]: parseNullableNumber(
                                                            e.target.value
                                                          ),
                                                        }
                                                      : m
                                                  ),
                                                }
                                              : x
                                          ),
                                        }))
                                      }
                                      className="font-mono-num rounded border border-white/10 bg-[#0E1319] px-1.5 py-0.5 text-[11px] text-[#E2E8F0] placeholder:text-[#475569]"
                                    />
                                  </label>
                                ))}
                              </div>

                              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                                <label className="flex flex-col gap-0.5 text-[10px] text-[#64748B]">
                                  <span>個体数</span>
                                  <input type="number" min={1} value={en.count ?? ''} placeholder="未入力"
                                    onChange={(e) => updateDungeon(selected.id, (d) => ({ ...d, floors: d.floors.map((x) => x.id === fl.id ? { ...x, enemies: x.enemies.map((m) => m.id === en.id ? { ...m, count: parseNullableNumber(e.target.value) } : m) } : x) }))}
                                    className="font-mono-num rounded border border-white/10 bg-[#0E1319] px-1.5 py-0.5 text-[11px] text-[#E2E8F0] placeholder:text-[#475569]" />
                                </label>
                                {([
                                  ['race', '種族・分類'],
                                  ['className', '職業'],
                                  ['resistances', '耐性メモ'],
                                  ['statusEffects', '状態異常メモ'],
                                  ['specialActions', '特殊行動メモ'],
                                  ['titleMultiplierNote', '称号倍率メモ'],
                                  ['traits', 'その他特性メモ'],
                                ] as const).map(([field, label]) => (
                                  <label key={field} className="flex flex-col gap-0.5 text-[10px] text-[#64748B]">
                                    <span>{label}（未照合）</span>
                                    <input type="text" value={en[field] ?? ''} placeholder="未入力"
                                      onChange={(e) => updateDungeon(selected.id, (d) => ({ ...d, floors: d.floors.map((x) => x.id === fl.id ? { ...x, enemies: x.enemies.map((m) => m.id === en.id ? { ...m, [field]: e.target.value } : m) } : x) }))}
                                      className="rounded border border-white/10 bg-[#0E1319] px-1.5 py-0.5 text-[11px] text-[#CBD5E1] placeholder:text-[#475569]" />
                                  </label>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  {selected.floors.length === 0 && (
                    <p className="rounded-lg border border-dashed border-white/15 py-8 text-center text-xs text-[#94A3B8]">
                      階層データがまだ登録されていません。「階層を追加」から作成できます。
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
