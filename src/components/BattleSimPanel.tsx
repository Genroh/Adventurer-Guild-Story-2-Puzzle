import { useMemo, useState } from 'react';
import { Swords } from 'lucide-react';
import {
  runBattleMonteCarlo,
  type BattleAllyInput,
  type BattleSimResult,
} from '../utils/battleSim';

interface BattleSimPanelProps {
  /** 選択中PTのメンバー（解析済み）。空なら実行不可 */
  allies: BattleAllyInput[];
  partyName: string;
}

/**
 * 伝説バベル1階層モンテカルロ戦闘シミュレーター。
 * 計算はアプリ内で完結し、保存データは変更しない。
 */
export function BattleSimPanel({ allies, partyName }: BattleSimPanelProps) {
  const [floor, setFloor] = useState(49);
  const [trials, setTrials] = useState(1000);
  const [seed, setSeed] = useState(1);
  const [result, setResult] = useState<BattleSimResult | null>(null);
  const [running, setRunning] = useState(false);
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
    // 描画を挟んでから同期計算（1000回程度を想定）
    window.setTimeout(() => {
      try {
        setResult(
          runBattleMonteCarlo(allies, { floor, trials, seed, collectLog: true })
        );
      } finally {
        setRunning(false);
      }
    }, 30);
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
        Wiki「戦闘データ」準拠（精密化第1段反映）で、画像式で未取得の部分は近似です（下部の注記参照）。
        保存データは変更しません。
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
        {allies.length === 0 && (
          <span className="text-xs text-amber-200">PTにメンバーを入れてください</span>
        )}
      </div>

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
