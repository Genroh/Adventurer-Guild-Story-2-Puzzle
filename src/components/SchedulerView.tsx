import {
  Clock,
  Copy,
  Download,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createSchedulerSampleStore } from '../data/schedulerMock';
import type { SavedBuild, SavedParty } from '../types';
import { partyTimeShortenFactor } from '../utils/calculator';
import type { ScheduleSlotRecord, SchedulerStore } from '../types/scheduler';
import { loadDungeonStore } from '../utils/dungeonStorage';
import {
  emptySchedulerStore,
  loadSchedulerStore,
  normalizeSchedulerStore,
  saveSchedulerStore,
} from '../utils/schedulerStorage';

const MAX_PARTIES = 7;

let scSeq = 1;
const makeId = () => `sc_${Date.now()}_${++scSeq}`;

function parseStartTimeToMinutes(hhmm: string): number {
  const m = hhmm.match(/^(\d{2}):(\d{2})$/);
  if (!m) return 20 * 60;
  return Number(m[1]) * 60 + Number(m[2]);
}

function formatClock(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * 仮の所要時間試算式（厳密な時短適用順・端数処理は今後 Muse 側で実機照合して確定）
 */
function calcEstimatedDuration(slot: ScheduleSlotRecord): number {
  const scaled = Math.max(0, slot.baseMinutes) * Math.max(0.1, slot.timeMult);
  return Math.max(1, Math.round(scaled - Math.max(0, slot.flatReduceMinutes)));
}

export function SchedulerView({
  savedParties,
  savedBuilds,
}: {
  savedParties: SavedParty[];
  savedBuilds: SavedBuild[];
}) {
  // 接続PTのメンバーから時短倍率を集計（脱兎3/4・隠密4/5/3/4、併用3/5・9/16。仮計算）
  const shortenForParty = (partyId: string | null | undefined) => {
    const party = savedParties.find((pt) => pt.id === partyId);
    if (!party) return null;
    const buildMap = new Map(savedBuilds.map((b) => [b.id, b]));
    const members = party.memberBuildIds
      .map((id) => (id ? buildMap.get(id) : undefined))
      .filter((b): b is SavedBuild => Boolean(b));
    return partyTimeShortenFactor(members);
  };
  const [store, setStore] = useState<SchedulerStore>(() => loadSchedulerStore() ?? emptySchedulerStore());
  const [notice, setNotice] = useState<string | null>(null);
  const [showJson, setShowJson] = useState(false);
  const [jsonText, setJsonText] = useState('');

  // Read-only suggestion list from the Dungeon catalog prototype
  const dungeonOptions = useMemo(() => {
    const ds = loadDungeonStore();
    return ds && !ds.isSampleLoaded ? ds.dungeons : [];
  }, []);

  const skipFirstSave = useRef(true);
  useEffect(() => {
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    saveSchedulerStore(store);
  }, [store]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  const baseClockMinutes = useMemo(
    () => parseStartTimeToMinutes(store.baseStartTime),
    [store.baseStartTime]
  );

  const computed = useMemo(() => {
    const rows = store.slots.map((slot) => {
      const duration = calcEstimatedDuration(slot);
      const startRel = Math.max(0, Math.round(slot.startOffsetMinutes));
      const endRel = startRel + duration;
      const failDuration = Math.max(
        1,
        Math.round(duration * Math.max(0.1, Math.min(1, slot.failReturnRatio)))
      );
      const failEndRel = startRel + failDuration;
      return {
        slot,
        duration,
        startRel,
        endRel,
        failDuration,
        failEndRel,
      };
    });

    const active = rows.filter((r) => r.slot.enabled);
    const maxEndRel = active.length > 0 ? Math.max(...active.map((r) => r.endRel)) : 0;
    const minEndRel = active.length > 0 ? Math.min(...active.map((r) => r.endRel)) : 0;
    const spreadMinutes = active.length > 1 ? maxEndRel - minEndRel : 0;
    const startBatchCount = new Set(active.map((r) => r.startRel)).size;
    const endBatchCount = new Set(active.map((r) => r.endRel)).size;
    const timelineSpan = Math.max(60, maxEndRel);

    return {
      rows,
      activeCount: active.length,
      maxEndRel,
      spreadMinutes,
      startBatchCount,
      endBatchCount,
      timelineSpan,
    };
  }, [store.slots]);

  function updateSlot(id: string, patch: Partial<ScheduleSlotRecord>) {
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      slots: prev.slots.map((s) =>
        s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s
      ),
    }));
  }

  function handleAddSlot() {
    if (store.slots.length >= MAX_PARTIES) {
      setNotice(`PT枠は最大${MAX_PARTIES}件までです`);
      return;
    }
    const idx = store.slots.length + 1;
    const rec: ScheduleSlotRecord = {
      id: makeId(),
      partyName: `第${idx}PT`,
      partyId: null,
      dungeonName: dungeonOptions[0]?.name ?? '未設定ダンジョン',
      dungeonId: dungeonOptions[0]?.id ?? null,
      baseMinutes: 60,
      startOffsetMinutes: 0,
      timeMult: 1.0,
      flatReduceMinutes: 0,
      returnCondition: '完走',
      failReturnRatio: 0.5,
      enabled: true,
      isEstimate: true,
      note: '',
      updatedAt: Date.now(),
    };
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      slots: [...prev.slots, rec],
    }));
    setNotice(`${rec.partyName}を追加しました`);
  }

  function handleDeleteSlot(id: string) {
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      slots: prev.slots.filter((s) => s.id !== id),
    }));
  }

  function handleAlignSimultaneousFinish() {
    const activeDurations = store.slots
      .filter((s) => s.enabled)
      .map((s) => calcEstimatedDuration(s));
    if (activeDurations.length === 0) return;
    const targetEnd = Math.max(...activeDurations);
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      slots: prev.slots.map((s) => {
        if (!s.enabled) return s;
        const dur = calcEstimatedDuration(s);
        return {
          ...s,
          startOffsetMinutes: Math.max(0, targetEnd - dur),
          updatedAt: Date.now(),
        };
      }),
    }));
    setNotice(`有効PTを同時完走（+${targetEnd}分）に試算整列しました`);
  }

  function handleResetOffsets() {
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      slots: prev.slots.map((s) => ({ ...s, startOffsetMinutes: 0, updatedAt: Date.now() })),
    }));
    setNotice('全PTの開始オフセットを0分に揃えました');
  }

  function handleExportJson() {
    const out = JSON.stringify(store, null, 2);
    setJsonText(out);
    setShowJson(true);
    navigator.clipboard?.writeText(out).catch(() => {});
    setNotice('スケジュールJSONを表示しました（コピー試行済）');
  }

  function handleImportJson() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setNotice('JSONの解析に失敗しました。既存データは変更していません');
      return;
    }
    const result = normalizeSchedulerStore(parsed);
    if (!result) {
      setNotice('JSON形式が不正です（slots 配列が必要です）。既存データは変更していません');
      return;
    }
    const next = { ...result.store, isSampleLoaded: false };
    const warn = result.warnings.length > 0 ? `\n注意: ${result.warnings.join(' / ')}` : '';
    if (!window.confirm(`スケジュール${next.slots.length}件で現在の設定を上書きしますか？${warn}`)) return;
    setStore(next);
    setShowJson(false);
    setNotice(`取り込み完了（${next.slots.length}件）`);
  }

  return (
    <main className="animate-panel-enter mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <section className="mb-5 rounded-xl border border-white/10 bg-[#151C25] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-semibold text-[#F8FAFC]">
                周回スケジューラ
              </h1>
              <span className="rounded border border-[#D99B26]/40 bg-[#D99B26]/10 px-2 py-0.5 text-[11px] font-medium text-[#FDE68A]">
                試作UI / 試算式
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              7PT分の探索時間・時短倍率・ラビット/チケット等の固定短縮・開始ずらし・失敗時短縮を並べ、同時完走への近さと操作回数を試算する画面です。
              時短適用順や端数処理は仮計算（要Muse検証）で、既存データ・保存形式とは分離しています。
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
                if (store.slots.length > 0 && !window.confirm('現在のスケジュールを7PT分の仮サンプルで上書きしますか？')) return;
                setStore(createSchedulerSampleStore());
                setNotice('7PT分の仮スケジュールサンプルを読み込みました（仮計算です）');
              }}
              className="cursor-pointer whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:text-[#F8FAFC]"
            >
              サンプル読込
            </button>
            <button
              type="button"
              onClick={() => {
                if (!window.confirm('スケジュールを空にしますか？')) return;
                setStore(emptySchedulerStore());
                setNotice('スケジュールを空にしました');
              }}
              className="cursor-pointer whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-rose-400/50 hover:text-rose-300"
            >
              全消去
            </button>
          </div>
        </div>

        {/* Base start time & Quick align actions */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <Clock className="h-3.5 w-3.5 text-[#E5AA38]" />
            <span>基準開始時刻</span>
            <input
              type="time"
              value={store.baseStartTime}
              onChange={(e) =>
                setStore((prev) => ({
                  ...prev,
                  baseStartTime: e.target.value || '20:00',
                }))
              }
              className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2.5 py-1 text-xs text-[#F1F5F9]"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAlignSimultaneousFinish}
              className="cursor-pointer whitespace-nowrap rounded-md border border-[#D99B26]/55 bg-[#D99B26]/15 px-3 py-1.5 text-xs font-medium text-[#FDE68A] hover:bg-[#D99B26]/25"
            >
              同時完走に整列（試算）
            </button>
            <button
              type="button"
              onClick={handleResetOffsets}
              className="cursor-pointer whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:text-[#F8FAFC]"
            >
              同時出撃に戻す
            </button>
            <button
              type="button"
              onClick={handleAddSlot}
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md bg-[#D99B26] px-3 py-1.5 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>PT枠を追加</span>
            </button>
          </div>
        </div>
      </section>

      {store.isSampleLoaded && (
        <p className="mb-4 rounded-md border border-[#D99B26]/40 bg-[#1B2430] px-4 py-2 text-xs text-[#FDE68A]">
          ※7PT分の仮サンプルです。時間・倍率は仮計算で、実データではありません。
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
            <h2 className="text-sm font-semibold text-[#F8FAFC]">スケジュールJSON入出力（試作 v1）</h2>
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

      {/* Evaluation Strip */}
      <section className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
          <p className="text-[11px] text-[#94A3B8]">有効PT数</p>
          <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#F8FAFC]">
            {computed.activeCount}
            <span className="text-sm font-normal text-[#64748B]"> / {MAX_PARTIES}</span>
          </p>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
          <p className="text-[11px] text-[#94A3B8]">完走時刻の差（試算）</p>
          <p
            className={`font-mono-num mt-0.5 text-xl font-semibold ${
              computed.spreadMinutes === 0 ? 'text-[#34D399]' : 'text-[#FDE68A]'
            }`}
          >
            {computed.spreadMinutes}分
          </p>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
          <p className="text-[11px] text-[#94A3B8]">最終完走予定</p>
          <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#E5AA38]">
            {computed.activeCount > 0
              ? formatClock(baseClockMinutes + computed.maxEndRel)
              : '—'}
          </p>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
          <p className="text-[11px] text-[#94A3B8]">操作バッチ（開始 / 帰還）</p>
          <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#CBD5E1]">
            {computed.startBatchCount}回 / {computed.endBatchCount}回
          </p>
        </div>
      </section>

      {/* Timeline Visualization */}
      <section className="mb-5 rounded-xl border border-white/10 bg-[#151C25] p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
            タイムライン（試算）
          </h2>
          <span className="font-mono-num text-[11px] text-[#94A3B8]">
            {store.baseStartTime} 〜 {formatClock(baseClockMinutes + computed.timelineSpan)}（{computed.timelineSpan}分幅）
          </span>
        </div>

        {computed.rows.length === 0 ? (
          <p className="rounded-lg border border-dashed border-white/15 py-8 text-center text-xs text-[#94A3B8]">
            「PT枠を追加」または「サンプル読込」からスケジュールを作成できます。
          </p>
        ) : (
          <div className="space-y-2.5">
            {computed.rows.map(({ slot, duration, startRel, endRel, failEndRel }) => {
              const leftPct = (startRel / computed.timelineSpan) * 100;
              const widthPct = Math.max(2, (duration / computed.timelineSpan) * 100);
              const failWidthPct = Math.max(
                1,
                ((failEndRel - startRel) / computed.timelineSpan) * 100
              );

              return (
                <div
                  key={slot.id}
                  className={`rounded-lg border px-3 py-2 ${
                    slot.enabled
                      ? 'border-white/10 bg-[#10161E]'
                      : 'border-white/5 bg-[#0E1319] opacity-55'
                  }`}
                >
                  <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[#F8FAFC]">
                      {slot.partyName}
                      <span className="ml-2 text-[11px] font-normal text-[#94A3B8]">
                        {slot.dungeonName}
                      </span>
                    </span>
                    <span className="font-mono-num shrink-0 text-[11px] text-[#CBD5E1]">
                      {formatClock(baseClockMinutes + startRel)} →{' '}
                      <span className="text-[#E5AA38]">
                        {formatClock(baseClockMinutes + endRel)}
                      </span>{' '}
                      ({duration}分 / 失敗目安 {formatClock(baseClockMinutes + failEndRel)})
                    </span>
                  </div>

                  <div className="relative h-3.5 w-full overflow-hidden rounded bg-[#0B0F14]">
                    <div
                      style={{
                        left: `${leftPct}%`,
                        width: `${Math.min(100 - leftPct, widthPct)}%`,
                      }}
                      className={`absolute top-0 h-full rounded ${
                        slot.enabled ? 'bg-[#D99B26]/35 border border-[#D99B26]/65' : 'bg-white/10'
                      }`}
                    />
                    {slot.failReturnRatio < 1 && (
                      <div
                        style={{
                          left: `${leftPct}%`,
                          width: `${Math.min(100 - leftPct, failWidthPct)}%`,
                        }}
                        title="失敗時の想定帰還位置（試算）"
                        className="absolute top-0 h-full border-r-2 border-dashed border-rose-400/75"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Slot Editors */}
      <section className="rounded-xl border border-white/10 bg-[#151C25] p-5">
        <h2 className="font-display mb-3 text-lg font-semibold text-[#F8FAFC]">
          PT別スケジュール設定
        </h2>

        <datalist id="dungeon-name-suggestions">
          {dungeonOptions.map((d) => (
            <option key={d.id} value={d.name} />
          ))}
        </datalist>

        <div className="space-y-3">
          {store.slots.map((slot) => (
            <div
              key={slot.id}
              className="rounded-lg border border-white/10 bg-[#18202B] p-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#CBD5E1]">
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={(e) => updateSlot(slot.id, { enabled: e.target.checked })}
                      className="accent-[#D99B26]"
                    />
                    <span>有効</span>
                  </label>
                  <input
                    type="text"
                    value={slot.partyName}
                    onChange={(e) => updateSlot(slot.id, { partyName: e.target.value })}
                    className="w-28 rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs font-semibold text-[#F8FAFC]"
                  />
                  <input
                    type="text"
                    list="dungeon-name-suggestions"
                    value={slot.dungeonName}
                    onChange={(e) => updateSlot(slot.id, { dungeonName: e.target.value })}
                    placeholder="対象ダンジョン名"
                    className="min-w-[180px] rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs text-[#F1F5F9]"
                  />
                  <select
                    value={slot.partyId ?? ''}
                    onChange={(e) => {
                      const party = savedParties.find((pt) => pt.id === e.target.value);
                      const shorten = party ? shortenForParty(party.id) : null;
                      updateSlot(slot.id, {
                        partyId: party?.id ?? null,
                        partyName: party?.name ?? slot.partyName,
                        ...(shorten ? { timeMult: shorten.factor } : {}),
                      });
                      if (party && shorten) {
                        setNotice(
                          `「${party.name}」の時短倍率×${shorten.factor}${shorten.labels.length > 0 ? `（${shorten.labels.join(' + ')}）` : ''}を反映しました（仮計算）`
                        );
                      }
                    }}
                    aria-label="保存済みPTと接続"
                    title="保存済みPTとIDで接続"
                    className="w-32 cursor-pointer rounded border border-white/10 bg-[#0E1319] px-1.5 py-1 text-[11px] text-[#CBD5E1]"
                  >
                    <option value="">PT未接続</option>
                    {savedParties.map((pt) => (
                      <option key={pt.id} value={pt.id}>{pt.name}</option>
                    ))}
                  </select>
                  <select
                    value={slot.dungeonId ?? ''}
                    onChange={(e) => {
                      const dungeon = dungeonOptions.find((d) => d.id === e.target.value);
                      updateSlot(slot.id, { dungeonId: dungeon?.id ?? null, dungeonName: dungeon?.name ?? slot.dungeonName });
                    }}
                    aria-label="ダンジョンカタログと接続"
                    title="ダンジョンカタログとIDで接続"
                    className="w-36 cursor-pointer rounded border border-white/10 bg-[#0E1319] px-1.5 py-1 text-[11px] text-[#CBD5E1]"
                  >
                    <option value="">迷宮未接続</option>
                    {dungeonOptions.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteSlot(slot.id)}
                  aria-label="削除"
                  className="cursor-pointer p-1 text-[#64748B] hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <label className="flex flex-col gap-1 text-[10px] text-[#94A3B8]">
                  <span>基本探索（分）</span>
                  <input
                    type="number"
                    min={1}
                    value={slot.baseMinutes}
                    onChange={(e) =>
                      updateSlot(slot.id, {
                        baseMinutes: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs text-[#F1F5F9]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[10px] text-[#94A3B8]">
                  <span>開始ずらし（分）</span>
                  <input
                    type="number"
                    min={0}
                    value={slot.startOffsetMinutes}
                    onChange={(e) =>
                      updateSlot(slot.id, {
                        startOffsetMinutes: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs text-[#F1F5F9]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[10px] text-[#94A3B8]">
                  <span>時短倍率（隠密等）</span>
                  <select
                    value={String(slot.timeMult)}
                    onChange={(e) =>
                      updateSlot(slot.id, { timeMult: Number(e.target.value) || 1 })
                    }
                    className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs text-[#F1F5F9]"
                  >
                    <option value="1">1.00（なし）</option>
                    <option value="0.8">0.80（4/5 仮）</option>
                    <option value="0.75">0.75（3/4 仮）</option>
                    <option value="0.6">0.60（3/5 脱兎+隠密）</option>
                    <option value="0.5625">0.5625（9/16 脱兎+隠密マスター）</option>
                    <option value="0.5">0.50（半分 仮）</option>
                  </select>
                </label>

                <div className="flex flex-col justify-end gap-1">
                  <button
                    type="button"
                    disabled={!slot.partyId}
                    title="接続PTの脱兎・隠密から時短倍率を再集計（仮計算）"
                    onClick={() => {
                      const shorten = shortenForParty(slot.partyId);
                      if (!shorten) return;
                      updateSlot(slot.id, { timeMult: shorten.factor });
                      setNotice(
                        `時短倍率×${shorten.factor}${shorten.labels.length > 0 ? `（${shorten.labels.join(' + ')}）` : ''}を反映しました（仮計算）`
                      );
                    }}
                    className="cursor-pointer rounded border border-[#D99B26]/50 px-2 py-1 text-[11px] text-[#FDE68A] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    PTから時短を反映
                  </button>
                </div>

                <label className="flex flex-col gap-1 text-[10px] text-[#94A3B8]">
                  <span>固定短縮（分）</span>
                  <input
                    type="number"
                    min={0}
                    value={slot.flatReduceMinutes}
                    onChange={(e) =>
                      updateSlot(slot.id, {
                        flatReduceMinutes: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs text-[#F1F5F9]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[10px] text-[#94A3B8]">
                  <span>失敗時割合（0.1〜1）</span>
                  <input
                    type="number"
                    min={0.1}
                    max={1}
                    step={0.1}
                    value={slot.failReturnRatio}
                    onChange={(e) =>
                      updateSlot(slot.id, {
                        failReturnRatio: Math.max(0.1, Math.min(1, Number(e.target.value) || 0.5)),
                      })
                    }
                    className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs text-[#F1F5F9]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[10px] text-[#94A3B8]">
                  <span>帰還条件</span>
                  <input
                    type="text"
                    value={slot.returnCondition}
                    onChange={(e) => updateSlot(slot.id, { returnCondition: e.target.value })}
                    className="rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs text-[#F1F5F9]"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
