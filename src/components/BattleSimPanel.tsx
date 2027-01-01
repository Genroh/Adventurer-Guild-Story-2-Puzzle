import { useEffect, useMemo, useRef, useState } from 'react';
import { Swords } from 'lucide-react';
import {
  createBattleMonteCarlo,
  normalizeActionRates,
  type BattleAllyInput,
  type BattleSimResult,
} from '../utils/battleSim';
import type { ActionRates } from '../types';

interface BattleSimPanelProps {
  /** 選択中PTのメンバー（解析済み）。空なら実行不可 */
  allies: BattleAllyInput[];
  partyName: string;
  /** 行動率の変更を保存ビルドへ反映する（buildId があるメンバーだけ編集可） */
  onActionRatesChange?: (buildId: string, rates: ActionRates) => void;
}

/**
 * 伝説バベル1階層モンテカルロ戦闘シミュレーター。
 * 計算はアプリ内で完結し、保存データは変更しない。
 */
export function BattleSimPanel({ allies, partyName, onActionRatesChange }: BattleSimPanelProps) {
  const [floor, setFloor] = useState(49);
  const [trials, setTrials] = useState(1000);
  const [seed, setSeed] = useState(1);
  const [result, setResult] = useState<BattleSimResult | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const cancelRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      cancelRef.current = true;
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    },
    []
  );
  const [showLog, setShowLog] = useState(false);
  const [showNotes, setShowNotes] = useState(false);

  const canRun = allies.length > 0 && !running;
  const resultSummary = useMemo(() => {
    if (!result) return null;
    return {
      winPct: (result.winRate * 100).toFixed(1),
      losePct: ((result.losses / result.trials) * 100).toFixed(1),
      drawPct: ((result.draws / result.trials) * 100).toFixed(1),
    };
  }, [result]);

  function handleRun() {
    if (!canRun) return;
    setRunning(true);
    cancelRef.current = false;
    // 分割実行: 1フレーム分（約12ms）ずつ進めて描画を挟み、
    // 1000回・10000回でも画面が固まらないようにする。
    // 乱数の消費順は一括実行と同一で、同じシードで結果は変わらない
    const runner = createBattleMonteCarlo(allies, {
      floor,
      trials,
      seed,
      collectLog: true,
    });
    setProgress({ done: 0, total: runner.totalTrials });
    const chunk = () => {
      if (cancelRef.current) {
        setRunning(false);
        setProgress(null);
        return;
      }
      const started = performance.now();
      let finished = false;
      while (!finished && performance.now() - started < 12) {
        finished = runner.step(10);
      }
      setProgress({ done: runner.doneTrials, total: runner.totalTrials });
      if (finished) {
        setResult(runner.result());
        setRunning(false);
        setProgress(null);
        timerRef.current = null;
      } else {
        timerRef.current = window.setTimeout(chunk, 0);
      }
    };
    timerRef.current = window.setTimeout(chunk, 30);
  }

  function handleCancel() {
    cancelRef.current = true;
  }

  const selectClass =
    'rounded-lg border border-white/10 bg-[#0F1620] px-3 py-2 text-sm text-[#F1F5F9]';

  return (
    <section className="mb-5 rounded-xl border border-white/10 bg-[#151C25] p-5">
      <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-[#F8FAFC]">
        <Swords className="h-5 w-5 text-[#FDE68A]" />
        バベル戦闘シミュレーター（1階層）
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-400">
        選択中PT「{partyName}」で伝説のバベルの塔の指定階層をモンテカルロ試行します。
        Wiki「戦闘データ」準拠で確定式を反映済み。未確認の部分は近似です（下部の注記参照）。保存データは変更しません。
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-slate-400">
          階層
          <select
            className={selectClass}
            value={floor}
            onChange={(e) => setFloor(Number(e.target.value))}
          >
            {Array.from({ length: 49 }, (_, i) => i + 1).map((f) => (
              <option key={f} value={f}>
                {f}F
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-400">
          試行回数
          <select
            className={selectClass}
            value={trials}
            onChange={(e) => setTrials(Number(e.target.value))}
          >
            <option value={100}>100回</option>
            <option value={1000}>1000回</option>
            <option value={10000}>10000回（重い）</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-400">
          シード
          <input
            className={`${selectClass} w-24`}
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value) || 0)}
          />
        </label>
        <button
          type="button"
          disabled={!canRun}
          onClick={handleRun}
          className="rounded-lg bg-[#B45309] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#D97706] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {running ? '計算中…' : 'シミュレーション実行'}
        </button>
        {running && (
          <button
            type="button"
            onClick={handleCancel}
            className="rounded-lg border border-white/10 bg-[#0F1620] px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-[#1B2534]"
          >
            キャンセル
          </button>
        )}
        {running && progress && (
          <span className="text-xs text-slate-400">
            {progress.done.toLocaleString()} / {progress.total.toLocaleString()}回
            （{Math.floor((progress.done / Math.max(1, progress.total)) * 100)}%）
          </span>
        )}
        {allies.length === 0 && (
          <span className="text-xs text-amber-200">PTにメンバーを入れてください</span>
        )}
      </div>

      {allies.length > 0 && (
        <div className="mt-4">
          <h3 className="text-xs font-semibold text-slate-300">行動率（%）</h3>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            ブレス&gt;僧侶魔法&gt;魔法使い魔法&gt;物理&gt;防御の優先順位で判定します。
            未設定はブレス50%・僧侶100%・魔法50%・攻撃100%、ブレスは30〜70%の範囲制限があります。変更は保存ビルドへ保存されます。
          </p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs text-slate-300">
              <thead>
                <tr className="text-slate-500">
                  <th className="py-1 pr-2 font-medium">キャラ</th>
                  <th className="py-1 pr-2 font-medium">攻撃</th>
                  <th className="py-1 pr-2 font-medium">僧侶魔法</th>
                  <th className="py-1 pr-2 font-medium">魔法使い魔法</th>
                  <th className="py-1 font-medium">ブレス</th>
                </tr>
              </thead>
              <tbody>
                {allies.map((ally, i) => {
                  const rates = normalizeActionRates(ally.actionRates);
                  const fields: { key: keyof ActionRates; value: number; min: number; max: number }[] = [
                    { key: 'attackPct', value: rates.attackPct, min: 0, max: 100 },
                    { key: 'priestPct', value: rates.priestPct, min: 0, max: 100 },
                    { key: 'magePct', value: rates.magePct, min: 0, max: 100 },
                    { key: 'breathPct', value: rates.breathPct, min: 30, max: 70 },
                  ];
                  return (
                    <tr key={`${ally.name}-${i}`} className="border-t border-white/5">
                      <td className="max-w-[160px] truncate py-1.5 pr-2">{ally.name}</td>
                      {fields.map((f) => (
                        <td key={f.key} className="py-1.5 pr-2">
                          <input
                            type="number"
                            min={f.min}
                            max={f.max}
                            step={1}
                            value={f.value}
                            disabled={!ally.buildId || !onActionRatesChange}
                            onChange={(e) => {
                              if (!ally.buildId || !onActionRatesChange) return;
                              const raw = Number(e.target.value);
                              const value = Number.isFinite(raw)
                                ? Math.min(f.max, Math.max(f.min, raw))
                                : f.value;
                              onActionRatesChange(ally.buildId, {
                                ...ally.actionRates,
                                [f.key]: value,
                              });
                              setResult(null);
                            }}
                            className="w-16 rounded-md border border-white/10 bg-[#0F1620] px-2 py-1 text-xs text-[#F1F5F9] disabled:opacity-40"
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {result && resultSummary && (
        <div className="mt-5 space-y-4">
          <div className="text-xs text-slate-400">
            {result.floor}F 敵編成: {result.enemyNames.join(' / ') || '固定戦闘なし'}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-white/10 bg-[#0F1620] p-3">
              <div className="text-xs text-slate-400">勝率</div>
              <div className="mt-1 text-2xl font-bold text-[#FDE68A]">
                {resultSummary.winPct}%
              </div>
              <div className="text-[11px] text-slate-500">
                ±{result.winRateStdErrPct.toFixed(1)}pt（標準誤差）
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#0F1620] p-3">
              <div className="text-xs text-slate-400">敗北 / 引分</div>
              <div className="mt-1 text-lg font-semibold text-[#F1F5F9]">
                {resultSummary.losePct}% / {resultSummary.drawPct}%
              </div>
              <div className="text-[11px] text-slate-500">
                {result.wins}勝 {result.losses}敗 {result.draws}分（{result.trials}回）
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#0F1620] p-3">
              <div className="text-xs text-slate-400">平均ターン</div>
              <div className="mt-1 text-lg font-semibold text-[#F1F5F9]">
                {result.avgTurns.toFixed(1)}
              </div>
              <div className="text-[11px] text-slate-500">上限20ターン</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#0F1620] p-3">
              <div className="text-xs text-slate-400">平均残HP</div>
              <div className="mt-1 text-lg font-semibold text-[#F1F5F9]">
                {result.avgRemainingHpPct.toFixed(1)}%
              </div>
              <div className="text-[11px] text-slate-500">味方合計HP比</div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-300">キャラ別死亡率</h3>
              <ul className="mt-2 space-y-1 text-sm text-slate-300">
                {result.deathRatePct.map((row) => (
                  <li key={row.name} className="flex justify-between gap-2">
                    <span className="truncate">{row.name}</span>
                    <span>{row.pct.toFixed(1)}%</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-300">勝利時の残HP分布</h3>
              <ul className="mt-2 space-y-1 text-sm text-slate-300">
                {result.remainingHpBuckets.map((bucket) => (
                  <li key={bucket.label} className="flex justify-between gap-2">
                    <span>{bucket.label}</span>
                    <span>
                      {bucket.count}回
                      {result.wins > 0 &&
                        `（${((bucket.count / result.wins) * 100).toFixed(1)}%）`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowLog((v) => !v)}
              className="rounded-lg border border-white/10 bg-[#0F1620] px-3 py-1.5 text-xs text-slate-200 hover:bg-[#1B2534]"
            >
              {showLog ? '1戦目ログを閉じる' : '1戦目ログを見る'}
            </button>
            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className="rounded-lg border border-white/10 bg-[#0F1620] px-3 py-1.5 text-xs text-slate-200 hover:bg-[#1B2534]"
            >
              {showNotes ? '近似・未実装を閉じる' : '近似・未実装の一覧'}
            </button>
          </div>

          {showLog && (
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-[#0B1119] p-3 text-[11px] leading-relaxed text-slate-300">
              {result.log.join('\n') || 'ログなし'}
            </pre>
          )}
          {showNotes && (
            <div className="grid gap-4 text-xs leading-relaxed text-slate-400 sm:grid-cols-2">
              <div>
                <h3 className="font-semibold text-amber-200">近似している仕様</h3>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {result.approximations.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-amber-200">未実装</h3>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {result.unimplemented.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
