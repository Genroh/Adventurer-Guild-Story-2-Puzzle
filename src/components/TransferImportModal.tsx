import { AlertTriangle, Check, ClipboardPaste, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { EquipmentItem } from '../types';
import { useItemRegistry } from '../utils/itemRegistry';
import {
  TRANSFER_FORMAT,
  TRANSFER_VERSION,
  describeTransferBuild,
  entryDisplayName,
  parseTransferText,
  uniqueImportName,
  type TransferBuildData,
} from '../utils/transfer';

export type CharacterImportTarget = 'draft' | 'newBuild';

interface TransferImportModalProps {
  isOpen: boolean;
  /** builder: キャラ取り込み（ドラフト反映 / 新規ビルド） / party: PT取り込み */
  mode: 'builder' | 'party';
  existingBuildNames: string[];
  existingPartyNames: string[];
  onClose: () => void;
  onImportCharacter: (
    build: TransferBuildData,
    itemsToAdd: EquipmentItem[],
    target: CharacterImportTarget
  ) => void;
  onImportParty: (
    party: { name: string; members: (TransferBuildData | null)[] },
    itemsToAdd: EquipmentItem[]
  ) => void;
}

export function TransferImportModal({
  isOpen,
  mode,
  existingBuildNames,
  existingPartyNames,
  onClose,
  onImportCharacter,
  onImportParty,
}: TransferImportModalProps) {
  const { itemMap, overrideIds, customIds } = useItemRegistry();
  const [text, setText] = useState('');
  const [target, setTarget] = useState<CharacterImportTarget>('draft');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setText('');
    setTarget('draft');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => textareaRef.current?.focus(), 40);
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

  const result = useMemo(
    () =>
      text.trim()
        ? parseTransferText(text, { itemMap, overrideIds, customIds })
        : null,
    [text, itemMap, overrideIds, customIds]
  );

  const previewItemMap = useMemo(() => {
    if (!result || result.itemsToAdd.length === 0) return itemMap;
    return {
      ...itemMap,
      ...Object.fromEntries(result.itemsToAdd.map((i) => [i.id, i])),
    };
  }, [result, itemMap]);

  // 取り込み先の最終形（同名の自動区別を含む）をプレビューと実行で共有する。
  const planned = useMemo(() => {
    if (!result?.ok) return null;
    if (mode === 'builder') {
      if (result.kind === 'party') return { kindMismatch: 'party' as const };
      if (!result.build) return null;
      const finalName =
        target === 'newBuild'
          ? uniqueImportName(result.build.name, existingBuildNames)
          : result.build.name;
      return {
        kindMismatch: null,
        build: { ...result.build, name: finalName },
        party: null,
      };
    }
    // party モード: キャラ単体は1人PTとして取り込む
    const sourceParty =
      result.kind === 'party' && result.party
        ? result.party
        : result.build
          ? {
              name: `${result.build.name} PT`,
              members: [result.build, null, null, null, null, null] as (
                | TransferBuildData
                | null
              )[],
            }
          : null;
    if (!sourceParty) return null;
    const usedBuildNames = [...existingBuildNames];
    const members = sourceParty.members.map((member) => {
      if (!member) return null;
      const finalName = uniqueImportName(member.name, usedBuildNames);
      usedBuildNames.push(finalName);
      return { ...member, name: finalName };
    });
    return {
      kindMismatch: null,
      build: null,
      party: {
        name: uniqueImportName(sourceParty.name, existingPartyNames),
        members,
      },
    };
  }, [result, mode, target, existingBuildNames, existingPartyNames]);

  if (!isOpen) return null;

  const canImport = Boolean(result?.ok && planned && !planned.kindMismatch);
  const extraWarnings: string[] = [];
  if (result?.ok && mode === 'party' && result.kind === 'character') {
    extraWarnings.push('キャラ1人分のテキストのため、メンバー1人の新規PTとして取り込みます');
  }
  if (planned?.build && planned.build.name !== result?.build?.name) {
    extraWarnings.push(
      `同名の保存済みビルドがあるため「${planned.build.name}」として追加します（既存ビルドは上書きしません）`
    );
  }
  if (planned?.party && result?.party && planned.party.name !== result.party.name) {
    extraWarnings.push(
      `同名のPTがあるため「${planned.party.name}」として追加します（既存PTは上書きしません）`
    );
  }
  if (planned?.party && result) {
    const sourceMembers =
      result.kind === 'party' && result.party
        ? result.party.members
        : result.build
          ? [result.build]
          : [];
    planned.party.members.forEach((member, i) => {
      const source = sourceMembers[i];
      if (member && source && member.name !== source.name) {
        extraWarnings.push(
          `メンバー${i + 1}「${source.name}」は同名ビルドがあるため「${member.name}」として追加します`
        );
      }
    });
  }

  function handleConfirm() {
    if (!result?.ok || !planned || planned.kindMismatch) return;
    if (mode === 'builder' && planned.build) {
      onImportCharacter(planned.build, result.itemsToAdd, target);
    } else if (mode === 'party' && planned.party) {
      onImportParty(planned.party, result.itemsToAdd);
    }
    onClose();
  }

  const renderBuildPreview = (build: TransferBuildData, heading: string) => (
    <div key={heading} className="rounded-lg border border-white/10 bg-[#10161E] px-3.5 py-3">
      <p className="text-xs font-semibold text-[#F8FAFC]">
        {heading}
        <span className="ml-2 font-normal text-[#94A3B8]">{describeTransferBuild(build)}</span>
      </p>
      {build.equipped.length === 0 ? (
        <p className="mt-1.5 text-[11px] text-[#64748B]">装備なし</p>
      ) : (
        <ol className="mt-1.5 space-y-0.5 text-[11px] leading-relaxed text-[#CBD5E1]">
          {build.equipped.map((entry, i) => (
            <li key={i} className="truncate">
              <span className="font-mono-num text-[#64748B]">{i + 1}. </span>
              {entryDisplayName(entry, previewItemMap)}
            </li>
          ))}
        </ol>
      )}
      {Object.keys(build.baseStats).length > 0 && (
        <p className="mt-1.5 text-[11px] text-[#94A3B8]">
          素の値の手入力上書き: {Object.keys(build.baseStats).length}項目を含みます
        </p>
      )}
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/75 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-import-title"
      onClick={onClose}
    >
      <div
        className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#151C25] shadow-2xl sm:max-h-[90dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="transfer-import-title"
              className="font-display flex items-center gap-2 text-lg font-semibold text-[#F8FAFC]"
            >
              <ClipboardPaste className="h-4 w-4 text-[#E5AA38]" aria-hidden="true" />
              テキスト取り込み
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#94A3B8]">
              「テキスト出力」でコピーしたテキスト全体を貼ってください（
              {TRANSFER_FORMAT} v{TRANSFER_VERSION}
              ）。旧形式の要約テキストも可能な範囲で読み取ります。既存のビルド・PTは上書きしません。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="テキスト取り込みを閉じる"
            className="cursor-pointer rounded-md border border-white/15 p-1.5 text-[#CBD5E1] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
              出力テキストを貼り付け
            </span>
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="取り込むテキスト"
              rows={7}
              placeholder={
                mode === 'party'
                  ? 'PTのテキスト出力（またはキャラ1人分）をここに貼り付け'
                  : 'キャラのテキスト出力をここに貼り付け'
              }
              className="w-full resize-y rounded-md border border-white/15 bg-[#0E1319] px-3 py-2 font-mono text-[11px] leading-relaxed text-[#E2E8F0] placeholder:text-[#64748B]"
            />
          </label>

          {result && (
            <div className="space-y-3" aria-live="polite">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span
                  className={`rounded border px-2 py-0.5 font-medium ${
                    result.ok
                      ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
                      : 'border-rose-400/40 bg-rose-400/10 text-rose-300'
                  }`}
                >
                  {result.ok ? '解析できました' : '解析エラー'}
                </span>
                {result.kind && (
                  <span className="rounded border border-white/15 bg-[#1B2430] px-2 py-0.5 text-[#CBD5E1]">
                    {result.kind === 'party' ? 'PT単位' : 'キャラ1人分'}
                  </span>
                )}
                <span className="rounded border border-white/15 bg-[#1B2430] px-2 py-0.5 text-[#CBD5E1]">
                  {result.legacy
                    ? '旧形式（コードなし）'
                    : `${TRANSFER_FORMAT} v${result.formatVersion ?? '?'}`}
                </span>
              </div>

              {planned?.kindMismatch === 'party' && (
                <div className="rounded-md border border-rose-500/35 bg-rose-950/30 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200">
                  これはPT単位のテキストです。PT編成画面の「テキスト取り込み」から取り込んでください。
                </div>
              )}

              {result.errors.length > 0 && (
                <div className="space-y-1.5 rounded-md border border-rose-500/35 bg-rose-950/30 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200">
                  <p className="font-semibold">取り込めません（部分的な取り込みはしません）</p>
                  {result.errors.map((error, i) => (
                    <p key={i} className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
                      <span>{error}</span>
                    </p>
                  ))}
                </div>
              )}

              {(result.warnings.length > 0 || extraWarnings.length > 0) && (
                <div className="space-y-1.5 rounded-md border border-[#D99B26]/40 bg-[#D99B26]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#FDE68A]">
                  <p className="font-semibold">警告・確認事項</p>
                  {[...result.warnings, ...extraWarnings].map((warning, i) => (
                    <p key={i} className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{warning}</span>
                    </p>
                  ))}
                </div>
              )}

              {result.ambiguous.length > 0 && (
                <div className="space-y-1.5 rounded-md border border-[#D99B26]/40 bg-[#D99B26]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#FDE68A]">
                  <p className="font-semibold">曖昧な項目（採用候補を表示しています）</p>
                  {result.ambiguous.map((item, i) => (
                    <p key={i}>{item}</p>
                  ))}
                </div>
              )}

              {result.ok && planned?.build &&
                renderBuildPreview(planned.build, `「${planned.build.name}」`)}
              {result.ok && planned?.party && (
                <div className="space-y-2.5">
                  <p className="text-sm font-semibold text-[#F8FAFC]">
                    PT「{planned.party.name}」
                    <span className="ml-2 text-xs font-normal text-[#94A3B8]">
                      {planned.party.members.filter(Boolean).length}/6名を新規ビルド群として追加
                    </span>
                  </p>
                  {planned.party.members.map((member, i) =>
                    member ? (
                      renderBuildPreview(member, `メンバー${i + 1}「${member.name}」`)
                    ) : (
                      <p
                        key={i}
                        className="rounded-lg border border-dashed border-white/15 bg-[#10161E] px-3.5 py-2.5 text-xs text-[#64748B]"
                      >
                        メンバー{i + 1}: 空枠
                      </p>
                    )
                  )}
                </div>
              )}

              {result.ok && result.itemsToAdd.length > 0 && (
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  カスタム装備を{result.itemsToAdd.length}件追加します:{' '}
                  {result.itemsToAdd.map((i) => i.name).join('、')}
                </p>
              )}
            </div>
          )}

          {mode === 'builder' && (
            <fieldset>
              <legend className="mb-1.5 text-xs font-medium text-[#CBD5E1]">取り込み先</legend>
              <div className="flex flex-wrap gap-2">
                <label
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs ${
                    target === 'draft'
                      ? 'border-[#D99B26]/70 bg-[#D99B26]/10 text-[#FDE68A]'
                      : 'border-white/15 bg-[#1B2430] text-[#CBD5E1]'
                  }`}
                >
                  <input
                    type="radio"
                    name="transfer-target"
                    value="draft"
                    checked={target === 'draft'}
                    aria-label="現在の編集中ドラフトへ反映"
                    onChange={() => setTarget('draft')}
                    className="h-4 w-4 shrink-0 accent-[#D99B26]"
                  />
                  現在の編集中ドラフトへ反映
                </label>
                <label
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs ${
                    target === 'newBuild'
                      ? 'border-[#D99B26]/70 bg-[#D99B26]/10 text-[#FDE68A]'
                      : 'border-white/15 bg-[#1B2430] text-[#CBD5E1]'
                  }`}
                >
                  <input
                    type="radio"
                    name="transfer-target"
                    value="newBuild"
                    checked={target === 'newBuild'}
                    aria-label="新規保存ビルドとして追加"
                    onChange={() => setTarget('newBuild')}
                    className="h-4 w-4 shrink-0 accent-[#D99B26]"
                  />
                  新規保存ビルドとして追加
                </label>
              </div>
              {target === 'draft' && (
                <p className="mt-1.5 text-[11px] text-[#94A3B8]">
                  現在の編集中の内容は置き換わります（保存済みビルドは変更されません）。
                </p>
              )}
            </fieldset>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 px-5 py-4 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-white/15 bg-[#1B2430] px-4 py-2 text-xs text-[#CBD5E1] hover:text-white"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canImport}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#D99B26] px-4 py-2 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {mode === 'party'
              ? '新規PTとして取り込む'
              : target === 'draft'
                ? 'ドラフトへ反映する'
                : '新規ビルドとして取り込む'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
