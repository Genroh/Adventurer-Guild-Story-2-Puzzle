import {
  Copy,
  Download,
  Lock,
  Minus,
  Package,
  Plus,
  Search,
  Trash2,
  Unlock,
  Upload,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CLASS_MAP,
  CLASSES,
  ITEM_CATEGORIES,
  NORMAL_TITLE_MAP,
  NORMAL_TITLES,
  PERSONALITIES,
  PERSONALITY_MAP,
  RACE_MAP,
  RACES,
  SUPER_RARE_MAP,
  SUPER_RARE_TITLES,
} from '../data/catalog';
import { createInventorySampleStore } from '../data/inventoryMock';
import { resolveCore } from '../data/cores';
import { NPC_MAP } from '../data/npcs';
import type { CharacterSex, ItemCategory, SavedBuild, SavedParty } from '../types';
import type {
  InventoryCharacterRecord,
  InventoryItemRecord,
  InventoryStore,
} from '../types/inventory';
import {
  PANDORA_CAPACITY,
  type PandoraEntry,
  type PandoraStore,
} from '../types/pandora';
import { getEquipmentSignature } from '../utils/calculator';
import { compactPandoraEntries } from '../utils/pandoraStorage';
import { useItemRegistry } from '../utils/itemRegistry';
import {
  emptyInventoryStore,
  loadInventoryStore,
  normalizeInventoryStore,
  saveInventoryStore,
} from '../utils/inventoryStorage';

interface InventoryViewProps {
  savedBuilds: SavedBuild[];
  savedParties: SavedParty[];
  /** パンドラボックス全体設定（最大5種） */
  pandoraStore: PandoraStore;
  onSavePandora: (store: PandoraStore) => void;
}

type InventoryTab = 'items' | 'characters';
type StateFilter = 'all' | 'locked' | 'reserved' | 'free';

const ROSTER_CAPACITY = 42;
const ROLE_OPTIONS = ['未設定', '壁', '物理', '魔法', '回復', '罠', 'トレハン', 'GP'];

let invSeq = 1;
const makeId = (prefix: string) => `${prefix}_${Date.now()}_${++invSeq}`;

function makeItemSignature(
  itemId: string,
  normalTitleId: string,
  superRareId: string | null,
  gemModId: string | null
): string {
  return getEquipmentSignature({ itemId, normalTitleId, superRareId, gemModId });
}

export function InventoryView({
  savedBuilds,
  savedParties,
  pandoraStore,
  onSavePandora,
}: InventoryViewProps) {
  const { itemMap, items: catalogItems, gemItems } = useItemRegistry();

  const [store, setStore] = useState<InventoryStore>(() => loadInventoryStore() ?? emptyInventoryStore());
  const [tab, setTab] = useState<InventoryTab>('items');
  const [notice, setNotice] = useState<string | null>(null);

  // Item filters
  const [itemQuery, setItemQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'すべて' | ItemCategory>('すべて');
  const [itemStateFilter, setItemStateFilter] = useState<StateFilter>('all');
  const [superRareOnly, setSuperRareOnly] = useState(false);

  // Character filters
  const [charQuery, setCharQuery] = useState('');
  const [charStateFilter, setCharStateFilter] = useState<StateFilter>('all');

  // Collapsible drawers
  const [showAddItem, setShowAddItem] = useState(false);
  const [showAddChar, setShowAddChar] = useState(false);
  const [showJsonPanel, setShowJsonPanel] = useState(false);
  const [jsonText, setJsonText] = useState('');

  // Add item draft
  const [pickQuery, setPickQuery] = useState('');
  const [newItemId, setNewItemId] = useState('sw_excalibur');
  const [newNtId, setNewNtId] = useState('none');
  const [newSrId, setNewSrId] = useState('');
  const [newGemId, setNewGemId] = useState('');
  const [newQty, setNewQty] = useState(1);
  const [newReserved, setNewReserved] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newLocked, setNewLocked] = useState(false);

  // Add character draft
  const [newCharName, setNewCharName] = useState('');
  const [newRaceId, setNewRaceId] = useState('human');
  const [newMainClassId, setNewMainClassId] = useState('warrior');
  const [newSubClassId, setNewSubClassId] = useState('none');
  const [newPersId, setNewPersId] = useState('none');
  const [newPers2Id, setNewPers2Id] = useState('none');
  const [newSex, setNewSex] = useState<CharacterSex>('unknown');
  const [newLevel, setNewLevel] = useState(150);
  const [newRole, setNewRole] = useState('未設定');
  const [newCharReserved, setNewCharReserved] = useState('');

  const skipFirstSave = useRef(true);
  useEffect(() => {
    // 初回表示では保存しない（空状態や旧サンプルを勝手に上書きしない）
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    saveInventoryStore(store);
  }, [store]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  const selectableBaseClasses = useMemo(
    () => CLASSES.filter((c) => !c.isMaster && c.id !== 'none'),
    []
  );
  const selectableSubClasses = useMemo(() => CLASSES.filter((c) => !c.isMaster), []);

  const pickerCandidates = useMemo(() => {
    const q = pickQuery.trim().toLowerCase();
    const list = q
      ? catalogItems.filter(
          (i) => i.name.toLowerCase().includes(q) || i.category.includes(q)
        )
      : catalogItems;
    return list.slice(0, 80);
  }, [catalogItems, pickQuery]);

  // 選択中の装備が候補（先頭80件）に無いと、select の表示は先頭候補に
  // 見えるのに state は初期値（エクスカリバー等）のまま残り、表示と
  // 登録内容が食い違う。選択中を必ず候補へ含めて表示と state を一致させる。
  const pickerOptions = useMemo(() => {
    if (pickerCandidates.some((i) => i.id === newItemId)) return pickerCandidates;
    const selected = itemMap[newItemId];
    return selected ? [selected, ...pickerCandidates] : pickerCandidates;
  }, [pickerCandidates, newItemId, itemMap]);

  function handlePickQueryChange(value: string) {
    setPickQuery(value);
    const q = value.trim().toLowerCase();
    if (!q) return;
    const first = catalogItems.find(
      (i) => i.name.toLowerCase().includes(q) || i.category.includes(q)
    );
    // 絞り込み結果の先頭を選択状態にし、表示どおりの装備が登録されるようにする
    if (first) setNewItemId(first.id);
  }

  // Item metrics
  const itemStats = useMemo(() => {
    let totalQty = 0;
    let lockedCount = 0;
    let reservedCount = 0;
    for (const r of store.items) {
      totalQty += r.quantity;
      if (r.locked) lockedCount += 1;
      if (r.reservedParty.trim() !== '') reservedCount += 1;
    }
    return { recordCount: store.items.length, totalQty, lockedCount, reservedCount };
  }, [store.items]);

  // Character metrics
  const charStats = useMemo(() => {
    let lockedCount = 0;
    let reservedCount = 0;
    for (const c of store.characters) {
      if (c.locked) lockedCount += 1;
      if (c.reservedParty.trim() !== '') reservedCount += 1;
    }
    return {
      count: store.characters.length,
      lockedCount,
      reservedCount,
      freeCount: store.characters.length - reservedCount,
    };
  }, [store.characters]);

  const filteredItems = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    return store.items.filter((rec) => {
      const item = itemMap[rec.itemId];
      if (categoryFilter !== 'すべて' && item?.category !== categoryFilter) return false;
      if (superRareOnly && !rec.superRareId) return false;
      if (itemStateFilter === 'locked' && !rec.locked) return false;
      if (itemStateFilter === 'reserved' && rec.reservedParty.trim() === '') return false;
      if (itemStateFilter === 'free' && (rec.locked || rec.reservedParty.trim() !== '')) return false;
      if (!q) return true;
      const srName = rec.superRareId ? SUPER_RARE_MAP[rec.superRareId]?.name ?? '' : '';
      const ntName = NORMAL_TITLE_MAP[rec.normalTitleId]?.name ?? '';
      const gemName = rec.gemModId ? itemMap[rec.gemModId]?.name ?? '' : '';
      const hay = `${item?.name ?? ''} ${item?.category ?? ''} ${ntName} ${srName} ${gemName} ${rec.reservedParty} ${rec.note}`.toLowerCase();
      return hay.includes(q);
    });
  }, [store.items, itemMap, itemQuery, categoryFilter, itemStateFilter, superRareOnly]);

  const filteredChars = useMemo(() => {
    const q = charQuery.trim().toLowerCase();
    return store.characters.filter((c) => {
      if (charStateFilter === 'locked' && !c.locked) return false;
      if (charStateFilter === 'reserved' && c.reservedParty.trim() === '') return false;
      if (charStateFilter === 'free' && (c.locked || c.reservedParty.trim() !== '')) return false;
      if (!q) return true;
      const raceName = RACE_MAP[c.raceId]?.name ?? '';
      const mainName = CLASS_MAP[c.mainClassId]?.name ?? '';
      const subName = CLASS_MAP[c.subClassId]?.name ?? '';
      const hay = `${c.name} ${raceName} ${mainName} ${subName} ${c.roleTag} ${c.reservedParty} ${c.note}`.toLowerCase();
      return hay.includes(q);
    });
  }, [store.characters, charQuery, charStateFilter]);

  function formatInventoryName(rec: InventoryItemRecord): string {
    const item = itemMap[rec.itemId];
    const nt = NORMAL_TITLE_MAP[rec.normalTitleId];
    const sr = rec.superRareId ? SUPER_RARE_MAP[rec.superRareId] : null;
    const gem = rec.gemModId ? itemMap[rec.gemModId] : null;
    if (!item) return `未収録ID: ${rec.itemId}`;
    return `${sr ? sr.name : ''}${nt && nt.id !== 'none' ? nt.name : ''}${item.name}${gem ? ` [${gem.name}改造]` : ''}`;
  }

  // --- パンドラボックス（全体設定・最大5種） ---
  const pandoraEntries = useMemo(
    () => compactPandoraEntries(pandoraStore.entries),
    [pandoraStore.entries]
  );
  const pandoraSignatures = useMemo(
    () => new Set(pandoraEntries.map((e) => getEquipmentSignature(e))),
    [pandoraEntries]
  );

  function formatPandoraName(entry: PandoraEntry): string {
    const item = itemMap[entry.itemId];
    const nt = NORMAL_TITLE_MAP[entry.normalTitleId];
    const sr = entry.superRareId ? SUPER_RARE_MAP[entry.superRareId] : null;
    const gem = entry.gemModId ? itemMap[entry.gemModId] : null;
    if (!item) return `未収録ID: ${entry.itemId}`;
    return `†${sr ? sr.name : ''}${nt && nt.id !== 'none' ? nt.name : ''}${item.name}${gem ? ` [${gem.name}改造]` : ''}`;
  }

  /** 同一シグネチャの所持個数合計（箱用+1の充足確認用。個数自体は変更しない） */
  function ownedQuantityFor(entry: PandoraEntry): number {
    const sig = getEquipmentSignature(entry);
    return store.items
      .filter((rec) => getEquipmentSignature(rec) === sig)
      .reduce((sum, rec) => sum + rec.quantity, 0);
  }

  function handleTogglePandora(rec: InventoryItemRecord) {
    const entry: PandoraEntry = {
      itemId: rec.itemId,
      normalTitleId: rec.normalTitleId,
      superRareId: rec.superRareId,
      gemModId: rec.gemModId,
    };
    const sig = getEquipmentSignature(entry);
    if (pandoraSignatures.has(sig)) {
      onSavePandora({
        version: 1,
        entries: pandoraEntries.filter((e) => getEquipmentSignature(e) !== sig),
      });
      setNotice(`「${formatInventoryName(rec)}」をパンドラボックスから外しました`);
      return;
    }
    if (pandoraEntries.length >= PANDORA_CAPACITY) {
      setNotice(`パンドラボックスは最大${PANDORA_CAPACITY}種です。先にどれかを外してください`);
      return;
    }
    onSavePandora({ version: 1, entries: [...pandoraEntries, entry] });
    setNotice(
      `「${formatInventoryName(rec)}」をパンドラボックスに登録しました（箱用に同名装備がもう1つ必要です）`
    );
  }

  /**
   * 枠の入れ替え・解除（slotIndex の登録を置換する。空文字なら解除）。
   * 登録は詰めた配列で保持する仕様のため、登録件数より後ろの枠
   * （例: 未登録で枠5）を選んだ場合は末尾へ詰めて登録する。
   * 疎配列を作らないこと（空要素が null 化して保存・判定を壊すため）。
   */
  function handleReplacePandoraSlot(slotIndex: number, signature: string) {
    const entries = [...pandoraEntries];
    if (!signature) {
      if (slotIndex < entries.length) entries.splice(slotIndex, 1);
      onSavePandora({ version: 1, entries });
      setNotice('パンドラボックスの登録を解除しました');
      return;
    }
    const rec = store.items.find((r) => getEquipmentSignature(r) === signature);
    if (!rec) return;
    const entry: PandoraEntry = {
      itemId: rec.itemId,
      normalTitleId: rec.normalTitleId,
      superRareId: rec.superRareId,
      gemModId: rec.gemModId,
    };
    // 他枠と重複する場合はそちらを外してから入れる
    const deduped = entries.filter(
      (e, i) => i === slotIndex || getEquipmentSignature(e) !== signature
    );
    if (slotIndex < deduped.length) {
      deduped[slotIndex] = entry;
    } else if (deduped.length < PANDORA_CAPACITY) {
      deduped.push(entry);
    } else {
      setNotice(`パンドラボックスは最大${PANDORA_CAPACITY}種です。先にどれかを外してください`);
      return;
    }
    onSavePandora({ version: 1, entries: compactPandoraEntries(deduped) });
    setNotice(`「${formatInventoryName(rec)}」をパンドラボックスに登録しました`);
  }

  function handleAddItem() {
    const item = itemMap[newItemId];
    if (!item) {
      setNotice('装備を選択してください');
      return;
    }
    const rec: InventoryItemRecord = {
      id: makeId('inv'),
      itemId: item.id,
      normalTitleId: newNtId,
      superRareId: newSrId || null,
      gemModId: item.isGem ? null : newGemId || null,
      quantity: Math.max(1, Math.trunc(newQty) || 1),
      locked: newLocked,
      reservedParty: newReserved.trim(),
      note: newNote.trim(),
      updatedAt: Date.now(),
    };
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      items: [rec, ...prev.items],
    }));
    setNewNote('');
    setNewReserved('');
    setNewQty(1);
    setShowAddItem(false);
    setNotice(`「${item.name}」を所持装備に追加しました`);
  }

  function handleDuplicateItem(rec: InventoryItemRecord) {
    const copy: InventoryItemRecord = {
      ...rec,
      id: makeId('inv'),
      locked: false,
      reservedParty: '',
      reservedPartyId: null,
      updatedAt: Date.now(),
    };
    setStore((prev) => ({ ...prev, isSampleLoaded: false, items: [copy, ...prev.items] }));
    setNotice('装備を複製しました');
  }

  function handleUpdateItem(id: string, patch: Partial<InventoryItemRecord>) {
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      items: prev.items.map((r) =>
        r.id === id ? { ...r, ...patch, updatedAt: Date.now() } : r
      ),
    }));
  }

  function handleDeleteItem(id: string) {
    if (store.items.find((r) => r.id === id)?.locked) {
      setNotice('ロック中の装備は削除できません。先にロックを解除してください');
      return;
    }
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      items: prev.items.filter((r) => r.id !== id),
    }));
    setNotice('所持装備を削除しました');
  }

  function handleImportItemsFromBuilds() {
    if (savedBuilds.length === 0) {
      setNotice('保存済みビルドがありません');
      return;
    }
    let baseItems = store.items;
    if (store.isSampleLoaded) {
      if (!window.confirm('サンプルデータが読み込まれています。サンプルを空にしてから取り込みますか？')) return;
      baseItems = [];
    }
    // 保存ビルド全体で同時に必要な個数を数える。同じ実物の使い回しか
    // 別所持かは不明なため、既存個数を下回らないよう不足分だけ追加する。
    const required = new Map<string, { entry: SavedBuild['equipped'][number]; count: number; buildName: string }>();
    for (const b of savedBuilds) {
      for (const e of b.equipped) {
        if (!itemMap[e.itemId]) continue;
        const sig = makeItemSignature(e.itemId, e.normalTitleId, e.superRareId, e.gemModId);
        const cur = required.get(sig);
        if (cur) cur.count += 1;
        else required.set(sig, { entry: e, count: 1, buildName: b.name });
      }
    }
    const existingQty = new Map<string, number>();
    for (const r of baseItems) {
      const sig = makeItemSignature(r.itemId, r.normalTitleId, r.superRareId, r.gemModId);
      existingQty.set(sig, (existingQty.get(sig) ?? 0) + r.quantity);
    }
    const nextItems = [...baseItems];
    let addedKinds = 0;
    let addedQty = 0;
    for (const [sig, req] of required) {
      const shortage = req.count - (existingQty.get(sig) ?? 0);
      if (shortage <= 0) continue;
      nextItems.unshift({
        id: makeId('inv'),
        itemId: req.entry.itemId,
        normalTitleId: req.entry.normalTitleId,
        superRareId: req.entry.superRareId,
        gemModId: req.entry.gemModId,
        quantity: shortage,
        locked: false,
        reservedParty: '',
        reservedPartyId: null,
        note: `ビルド取込: ${req.buildName}（必要${req.count}個の不足分）`,
        updatedAt: Date.now(),
      });
      addedKinds += 1;
      addedQty += shortage;
    }
    if (addedQty === 0 && !store.isSampleLoaded) {
      setNotice('既存個数で保存ビルドの必要個数を満たしています（追加なし）');
      return;
    }
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      items: nextItems,
      characters: store.isSampleLoaded ? [] : prev.characters,
    }));
    setNotice(
      `保存ビルドの必要個数に対し不足分${addedQty}個（${addedKinds}種）を追加しました。同じ実物の使い回しの場合は個数を調整してください`
    );
  }

  function handleAddCharacter() {
    const race = RACE_MAP[newRaceId] ?? RACES[0];
    const mainCls = CLASS_MAP[newMainClassId];
    const rec: InventoryCharacterRecord = {
      id: makeId('chr'),
      name: newCharName.trim() || `${race.name} ${mainCls?.name ?? ''}`.trim(),
      raceId: race.id,
      mainClassId: newMainClassId,
      subClassId: newSubClassId,
      personalityId: newPersId,
      personality2Id: newPers2Id,
      sex: newSex,
      npcId: null,
      npcFormId: null,
      level: Math.max(1, Math.min(race.maxLv, Math.trunc(newLevel) || 1)),
      roleTag: newRole,
      locked: false,
      reservedParty: newCharReserved.trim(),
      note: '',
      updatedAt: Date.now(),
    };
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      characters: [rec, ...prev.characters],
    }));
    setNewCharName('');
    setNewCharReserved('');
    setShowAddChar(false);
    setNotice(`「${rec.name}」を所持キャラに追加しました`);
  }

  function handleImportCharsFromBuilds() {
    if (savedBuilds.length === 0) {
      setNotice('保存済みビルドがありません');
      return;
    }
    let baseChars = store.characters;
    if (store.isSampleLoaded) {
      if (!window.confirm('サンプルデータが読み込まれています。サンプルを空にしてから取り込みますか？')) return;
      baseChars = [];
    }
    const existingRefs = new Set(baseChars.map((c) => c.sourceBuildId).filter(Boolean));
    let added = 0;
    const nextChars = [...baseChars];
    for (const b of savedBuilds) {
      if (existingRefs.has(b.id)) continue;
      nextChars.unshift({
        id: makeId('chr'),
        name: b.name,
        raceId: b.raceId,
        mainClassId: b.mainClassId.replace(/_master$/, ''),
        subClassId: b.subClassId.replace(/_master$/, ''),
        personalityId: b.personalityId,
        personality2Id: b.personality2Id,
        sex: b.sex,
        npcId: b.npcId ?? null,
        npcFormId: b.npcFormId ?? null,
        coreId: b.coreId ?? null,
        baseStats: b.baseStats ? { ...b.baseStats } : undefined,
        level: b.level,
        roleTag: '未設定',
        locked: false,
        reservedParty: '',
        reservedPartyId: null,
        sourceBuildId: b.id,
        note: '保存済みビルドから取込',
        updatedAt: Date.now(),
      });
      added += 1;
    }
    if (added === 0) {
      setNotice('新規に取り込むビルドはありませんでした');
      return;
    }
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      characters: nextChars,
      items: store.isSampleLoaded ? [] : prev.items,
    }));
    setNotice(`保存済みビルドから${added}人を取り込みました`);
  }

  function handleUpdateChar(id: string, patch: Partial<InventoryCharacterRecord>) {
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      characters: prev.characters.map((c) =>
        c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c
      ),
    }));
  }

  function handleDeleteChar(id: string) {
    if (store.characters.find((c) => c.id === id)?.locked) {
      setNotice('ロック中のキャラは削除できません。先にロックを解除してください');
      return;
    }
    setStore((prev) => ({
      ...prev,
      isSampleLoaded: false,
      characters: prev.characters.filter((c) => c.id !== id),
    }));
    setNotice('所持キャラを削除しました');
  }

  function handleExportJson() {
    const out = JSON.stringify(store, null, 2);
    setJsonText(out);
    setShowJsonPanel(true);
    navigator.clipboard?.writeText(out).catch(() => {});
    setNotice('インベントリJSONを表示しました（コピー試行済）');
  }

  function handleImportJson() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setNotice('JSONの解析に失敗しました。既存データは変更していません');
      return;
    }
    const result = normalizeInventoryStore(parsed);
    if (!result) {
      setNotice('JSON形式が不正です（items / characters 配列が必要です）。既存データは変更していません');
      return;
    }
    const next = { ...result.store, isSampleLoaded: false };
    const warn = result.warnings.length > 0 ? `\n注意: ${result.warnings.join(' / ')}` : '';
    if (
      !window.confirm(
        `装備${next.items.length}件・キャラ${next.characters.length}人で現在のインベントリを上書きしますか？${warn}`
      )
    ) {
      return;
    }
    setStore(next);
    setShowJsonPanel(false);
    setNotice(`取り込み完了（装備${next.items.length}件・キャラ${next.characters.length}人）`);
  }

  return (
    <main className="animate-panel-enter mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Header & Prototype Notice */}
      <section className="mb-5 rounded-xl border border-white/10 bg-[#151C25] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-semibold text-[#F8FAFC]">
                所持資産インベントリ
              </h1>
              <span className="rounded border border-[#D99B26]/40 bg-[#D99B26]/10 px-2 py-0.5 text-[11px] font-medium text-[#FDE68A]">
                試作UI
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              所持装備の実物・個数・ロック・予約PTと、所持キャラ一覧（42人目安）を管理する試作画面です。
              既存の計算コア・保存ビルド・PT編成・転送形式とは分離し、専用領域（localStorage）に保存します。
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
                if (
                  (store.items.length > 0 || store.characters.length > 0) &&
                  !window.confirm('現在のインベントリをサンプルデータで上書きしますか？')
                ) return;
                setStore(createInventorySampleStore());
                setNotice('試作サンプルデータを読み込みました（実データではありません）');
              }}
              className="cursor-pointer whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:text-[#F8FAFC]"
            >
              サンプル読込
            </button>
            <button
              type="button"
              onClick={() => {
                if (!window.confirm('インベントリを空にしますか？')) return;
                setStore(emptyInventoryStore());
                setNotice('インベントリを空にしました');
              }}
              className="cursor-pointer whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-rose-400/50 hover:text-rose-300"
            >
              全消去
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-white/10 bg-[#0E1319] p-1">
            <button
              type="button"
              onClick={() => setTab('items')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                tab === 'items'
                  ? 'bg-[#D99B26] text-[#0E1319]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              <span>所持装備 ({itemStats.recordCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('characters')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                tab === 'characters'
                  ? 'bg-[#D99B26] text-[#0E1319]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>所持キャラ ({charStats.count}/{ROSTER_CAPACITY})</span>
            </button>
          </div>

          {store.isSampleLoaded && (
            <p className="text-[11px] text-[#FDE68A]/85">
              ※サンプルデータです（実データではありません）。実データを入れる前に「全消去」するか、保存ビルド取込でサンプルを空にしてください。
            </p>
          )}
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-md border border-[#D99B26]/40 bg-[#1B2430] px-4 py-2 text-xs text-[#FDE68A]"
        >
          {notice}
        </div>
      )}

      {/* パンドラボックス（全体設定・最大5種） */}
      <section className="mb-5 rounded-xl border border-[#D99B26]/35 bg-[#151C25] p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            †パンドラボックス（{pandoraEntries.length}/{PANDORA_CAPACITY}種）
          </h2>
          <p className="text-[11px] text-[#94A3B8]">
            登録と完全一致した装備は戦闘能力値1.5倍（マイナス・必殺率含む、攻撃回数は小手のみ、基本能力値は対象外）
          </p>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
          所持装備から選んで登録できます。箱に入れる分として同名装備がもう1つ必要です（必要個数+1）。
          所持個数自体は自動変更しません。編成・PT画面では一致装備に†が付き、計算へ反映されます。
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: PANDORA_CAPACITY }, (_, slotIndex) => {
            const entry = pandoraEntries[slotIndex] ?? null;
            const owned = entry ? ownedQuantityFor(entry) : 0;
            return (
              <div
                key={slotIndex}
                className={`rounded-lg border p-2.5 ${
                  entry ? 'border-[#D99B26]/50 bg-[#1B2430]' : 'border-white/10 bg-[#18202B]'
                }`}
              >
                <p className="text-[11px] text-[#94A3B8]">枠{slotIndex + 1}</p>
                <p
                  className={`mt-0.5 min-h-[2.2em] text-xs font-semibold leading-snug ${
                    entry ? 'text-[#FDE68A]' : 'text-[#64748B]'
                  }`}
                >
                  {entry ? formatPandoraName(entry) : '未登録'}
                </p>
                {entry && (
                  <p className={`text-[11px] ${owned >= 2 ? 'text-[#34D399]' : 'text-rose-300'}`}>
                    所持×{owned}（箱用+1含め必要{Math.max(2, owned)}個
                    {owned >= 2 ? `・装備用${owned - 1}個` : '・同名がもう1つ必要'}）
                  </p>
                )}
                <select
                  value={entry ? getEquipmentSignature(entry) : ''}
                  onChange={(e) => handleReplacePandoraSlot(slotIndex, e.target.value)}
                  aria-label={`パンドラボックス枠${slotIndex + 1}の装備`}
                  className="mt-2 w-full cursor-pointer rounded border border-white/15 bg-[#0E1319] px-1.5 py-1 text-[11px] text-[#E2E8F0]"
                >
                  <option value="">（解除／未登録）</option>
                  {[...new Map(store.items.map((rec) => [getEquipmentSignature(rec), rec])).values()].map(
                    (rec) => (
                      <option key={rec.id} value={getEquipmentSignature(rec)}>
                        {formatInventoryName(rec)} ×{ownedQuantityFor(rec)}
                      </option>
                    )
                  )}
                </select>
              </div>
            );
          })}
        </div>
        {store.items.length === 0 && (
          <p className="mt-2 text-[11px] text-[#64748B]">
            先に所持装備を登録すると、ここからパンドラボックスへ入れられます。
          </p>
        )}
      </section>

      {/* JSON Import/Export Drawer */}
      {showJsonPanel && (
        <section className="mb-5 rounded-xl border border-[#D99B26]/35 bg-[#151C25] p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">JSON 入出力（試作形式 v1）</h2>
            <button
              type="button"
              onClick={() => setShowJsonPanel(false)}
              className="cursor-pointer text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              閉じる
            </button>
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            rows={7}
            placeholder="エクスポートされたJSONを貼り付けて取り込めます"
            className="font-mono-num w-full rounded-md border border-white/15 bg-[#0E1319] p-3 text-xs text-[#E2E8F0]"
          />
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(jsonText).then(
                  () => setNotice('クリップボードにコピーしました'),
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

      {/* ==================== ITEMS TAB ==================== */}
      {tab === 'items' && (
        <section className="space-y-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
              <p className="text-[11px] text-[#94A3B8]">登録アイテム種</p>
              <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#F8FAFC]">
                {itemStats.recordCount}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
              <p className="text-[11px] text-[#94A3B8]">所持個数合計</p>
              <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#E5AA38]">
                {itemStats.totalQty}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
              <p className="text-[11px] text-[#94A3B8]">ロック中</p>
              <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#FDE68A]">
                {itemStats.lockedCount}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
              <p className="text-[11px] text-[#94A3B8]">予約済PTあり</p>
              <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#34D399]">
                {itemStats.reservedCount}
              </p>
            </div>
          </div>

          {/* Toolbar */}
          <div className="rounded-xl border border-white/10 bg-[#151C25] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <label className="relative flex min-w-[200px] flex-1 items-center sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#64748B]" />
                  <input
                    type="text"
                    value={itemQuery}
                    onChange={(e) => setItemQuery(e.target.value)}
                    placeholder="装備名・超レア・予約PT・メモ"
                    className="w-full rounded-md border border-white/10 bg-[#0E1319] py-1.5 pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B]"
                  />
                </label>

                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'すべて' | ItemCategory)}
                  className="cursor-pointer rounded-md border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                >
                  <option value="すべて">全カテゴリ</option>
                  {ITEM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  value={itemStateFilter}
                  onChange={(e) => setItemStateFilter(e.target.value as StateFilter)}
                  className="cursor-pointer rounded-md border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                >
                  <option value="all">状態: すべて</option>
                  <option value="locked">ロック中のみ</option>
                  <option value="reserved">予約済のみ</option>
                  <option value="free">空きのみ</option>
                </select>

                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={superRareOnly}
                    onChange={(e) => setSuperRareOnly(e.target.checked)}
                    className="accent-[#D99B26]"
                  />
                  <span>超レア付のみ</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleImportItemsFromBuilds}
                  className="cursor-pointer whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-[#D99B26]/55 hover:text-[#FDE68A]"
                >
                  保存ビルドから取込
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddItem((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md bg-[#D99B26] px-3 py-1.5 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>装備を追加</span>
                </button>
              </div>
            </div>

            {/* Add Item Form */}
            {showAddItem && (
              <div className="mt-4 rounded-lg border border-[#D99B26]/30 bg-[#10161E] p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>装備を絞る</span>
                    <input
                      type="text"
                      value={pickQuery}
                      onChange={(e) => handlePickQueryChange(e.target.value)}
                      placeholder="例: 刀 / ロイヤル"
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>装備品</span>
                    <select
                      value={newItemId}
                      onChange={(e) => setNewItemId(e.target.value)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      {pickerOptions.map((i) => (
                        <option key={i.id} value={i.id}>
                          [{i.category}] {i.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>通常称号</span>
                    <select
                      value={newNtId}
                      onChange={(e) => setNewNtId(e.target.value)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      {NORMAL_TITLES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>超レア称号</span>
                    <select
                      value={newSrId}
                      onChange={(e) => setNewSrId(e.target.value)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#FDE68A]"
                    >
                      <option value="">なし</option>
                      {SUPER_RARE_TITLES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.no}. {t.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>宝石改造</span>
                    <select
                      value={newGemId}
                      onChange={(e) => setNewGemId(e.target.value)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      <option value="">なし</option>
                      {gemItems.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>個数</span>
                    <input
                      type="number"
                      min={1}
                      value={newQty}
                      onChange={(e) => setNewQty(Number(e.target.value))}
                      className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>予約PT（任意）</span>
                    <input
                      type="text"
                      value={newReserved}
                      onChange={(e) => setNewReserved(e.target.value)}
                      placeholder="例: 第1PT"
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>メモ</span>
                    <input
                      type="text"
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      placeholder="入手元など"
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    />
                  </label>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#CBD5E1]">
                    <input
                      type="checkbox"
                      checked={newLocked}
                      onChange={(e) => setNewLocked(e.target.checked)}
                      className="accent-[#D99B26]"
                    />
                    <span>追加時にロックする</span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddItem(false)}
                      className="cursor-pointer rounded border border-white/15 px-3 py-1.5 text-xs text-[#CBD5E1]"
                    >
                      キャンセル
                    </button>
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="cursor-pointer rounded bg-[#D99B26] px-4 py-1.5 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
                    >
                      登録する
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Item Rows */}
            <div className="mt-4 space-y-2">
              {filteredItems.map((rec) => {
                const item = itemMap[rec.itemId];
                const isPandora = pandoraSignatures.has(getEquipmentSignature(rec));
                return (
                  <div
                    key={rec.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 ${
                      rec.superRareId
                        ? 'border-[#D99B26]/40 bg-[#1B2430]'
                        : 'border-white/10 bg-[#18202B]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#94A3B8]">
                        <span>{item?.category ?? '不明'}</span>
                        {rec.note && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{rec.note}</span>
                          </>
                        )}
                      </div>
                      <p
                        className={`mt-0.5 truncate text-sm font-semibold ${
                          rec.superRareId ? 'text-[#FDE68A]' : 'text-[#F8FAFC]'
                        }`}
                      >
                        {isPandora ? '†' : ''}
                        {formatInventoryName(rec)}
                        {isPandora && (
                          <span className="ml-2 text-[10px] font-semibold text-[#FDE68A]">
                            †パンドラ登録中（箱用+1個必要）
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Quantity stepper */}
                      <div className="inline-flex items-center rounded border border-white/15 bg-[#0E1319]">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateItem(rec.id, { quantity: Math.max(1, rec.quantity - 1) })
                          }
                          aria-label="個数を減らす"
                          className="cursor-pointer px-2 py-1 text-[#94A3B8] hover:text-[#F8FAFC]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="font-mono-num min-w-[2.2rem] text-center text-xs font-semibold text-[#F8FAFC]">
                          ×{rec.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateItem(rec.id, { quantity: rec.quantity + 1 })
                          }
                          aria-label="個数を増やす"
                          className="cursor-pointer px-2 py-1 text-[#94A3B8] hover:text-[#F8FAFC]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      {/* Reserved PT */}
                      <input
                        type="text"
                        value={rec.reservedParty}
                        onChange={(e) =>
                          handleUpdateItem(rec.id, { reservedParty: e.target.value })
                        }
                        placeholder="予約PT"
                        aria-label="予約PT"
                        className={`w-24 rounded border px-2 py-1 text-xs ${
                          rec.reservedParty.trim()
                            ? 'border-[#34D399]/40 bg-[#0E1319] text-[#6EE7B7]'
                            : 'border-white/10 bg-[#0E1319] text-[#CBD5E1] placeholder:text-[#475569]'
                        }`}
                      />
                      <select
                        value={rec.reservedPartyId ?? ''}
                        onChange={(e) => {
                          const party = savedParties.find((pt) => pt.id === e.target.value);
                          handleUpdateItem(rec.id, {
                            reservedPartyId: party?.id ?? null,
                            reservedParty: party?.name ?? rec.reservedParty,
                          });
                        }}
                        aria-label="予約PT（保存PTから選択）"
                        title="保存済みPTとIDで接続"
                        className="w-28 cursor-pointer rounded border border-white/10 bg-[#0E1319] px-1.5 py-1 text-[11px] text-[#CBD5E1]"
                      >
                        <option value="">PT未接続</option>
                        {savedParties.map((pt) => (
                          <option key={pt.id} value={pt.id}>{pt.name}</option>
                        ))}
                      </select>

                      {/* Pandora toggle */}
                      <button
                        type="button"
                        onClick={() => handleTogglePandora(rec)}
                        aria-label={isPandora ? 'パンドラボックスから外す' : 'パンドラボックスに登録'}
                        title={
                          isPandora
                            ? '†パンドラ登録中（押すと解除）'
                            : 'パンドラボックスに登録（同名装備がもう1つ必要）'
                        }
                        className={`inline-flex h-7 cursor-pointer items-center justify-center rounded border px-1.5 text-xs font-semibold ${
                          isPandora
                            ? 'border-[#D99B26]/55 bg-[#D99B26]/15 text-[#FDE68A]'
                            : 'border-white/10 text-[#64748B] hover:text-[#CBD5E1]'
                        }`}
                      >
                        †
                      </button>

                      {/* Lock toggle */}
                      <button
                        type="button"
                        onClick={() => handleUpdateItem(rec.id, { locked: !rec.locked })}
                        aria-label={rec.locked ? 'ロック解除' : 'ロック'}
                        title={rec.locked ? 'ロック中（削除保護）' : '未ロック'}
                        className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border ${
                          rec.locked
                            ? 'border-[#D99B26]/55 bg-[#D99B26]/15 text-[#FDE68A]'
                            : 'border-white/10 text-[#64748B] hover:text-[#CBD5E1]'
                        }`}
                      >
                        {rec.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                      </button>

                      {/* Duplicate */}
                      <button
                        type="button"
                        onClick={() => handleDuplicateItem(rec)}
                        aria-label="複製"
                        title="複製"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:text-[#F8FAFC]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>

                      {/* Delete */}
                      <button
                        type="button"
                        disabled={rec.locked}
                        onClick={() => handleDeleteItem(rec.id)}
                        aria-label="削除"
                        title={rec.locked ? 'ロック中は削除できません' : '削除'}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:border-rose-400/50 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredItems.length === 0 && (
                <div className="rounded-lg border border-dashed border-white/15 py-10 text-center text-xs text-[#94A3B8]">
                  条件に一致する所持装備はありません。
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ==================== CHARACTERS TAB ==================== */}
      {tab === 'characters' && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
              <p className="text-[11px] text-[#94A3B8]">登録人数 / 目安</p>
              <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#F8FAFC]">
                {charStats.count}
                <span className="text-sm font-normal text-[#64748B]"> / {ROSTER_CAPACITY}</span>
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
              <p className="text-[11px] text-[#94A3B8]">ロック中</p>
              <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#FDE68A]">
                {charStats.lockedCount}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
              <p className="text-[11px] text-[#94A3B8]">PT予約済</p>
              <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#34D399]">
                {charStats.reservedCount}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#151C25] px-4 py-3">
              <p className="text-[11px] text-[#94A3B8]">未予約</p>
              <p className="font-mono-num mt-0.5 text-xl font-semibold text-[#CBD5E1]">
                {charStats.freeCount}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#151C25] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <label className="relative flex min-w-[200px] flex-1 items-center sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#64748B]" />
                  <input
                    type="text"
                    value={charQuery}
                    onChange={(e) => setCharQuery(e.target.value)}
                    placeholder="キャラ名・種族・職業・役割・PT"
                    className="w-full rounded-md border border-white/10 bg-[#0E1319] py-1.5 pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B]"
                  />
                </label>

                <select
                  value={charStateFilter}
                  onChange={(e) => setCharStateFilter(e.target.value as StateFilter)}
                  className="cursor-pointer rounded-md border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                >
                  <option value="all">状態: すべて</option>
                  <option value="locked">ロック中のみ</option>
                  <option value="reserved">予約済のみ</option>
                  <option value="free">未予約のみ</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleImportCharsFromBuilds}
                  className="cursor-pointer whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-[#D99B26]/55 hover:text-[#FDE68A]"
                >
                  保存ビルドから取込
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddChar((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md bg-[#D99B26] px-3 py-1.5 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>キャラを追加</span>
                </button>
              </div>
            </div>

            {showAddChar && (
              <div className="mt-4 rounded-lg border border-[#D99B26]/30 bg-[#10161E] p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>表示名</span>
                    <input
                      type="text"
                      value={newCharName}
                      onChange={(e) => setNewCharName(e.target.value)}
                      placeholder="例: 前衛壁ドワーフ1"
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>種族</span>
                    <select
                      value={newRaceId}
                      onChange={(e) => setNewRaceId(e.target.value)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      {RACES.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>現職</span>
                    <select
                      value={newMainClassId}
                      onChange={(e) => setNewMainClassId(e.target.value)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      {selectableBaseClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>前職</span>
                    <select
                      value={newSubClassId}
                      onChange={(e) => setNewSubClassId(e.target.value)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      {selectableSubClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>個性</span>
                    <select
                      value={newPersId}
                      onChange={(e) => setNewPersId(e.target.value)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      {PERSONALITIES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>個性その2</span>
                    <select
                      value={newPers2Id}
                      onChange={(e) => setNewPers2Id(e.target.value)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      {PERSONALITIES.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>性別</span>
                    <select
                      value={newSex}
                      onChange={(e) => setNewSex(e.target.value as CharacterSex)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      <option value="unknown">未設定</option>
                      <option value="male">男性</option>
                      <option value="female">女性</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>Lv</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={newLevel}
                      onChange={(e) => setNewLevel(Number(e.target.value))}
                      className="font-mono-num rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>役割</span>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value)}
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                    <span>予約PT</span>
                    <input
                      type="text"
                      value={newCharReserved}
                      onChange={(e) => setNewCharReserved(e.target.value)}
                      placeholder="例: 第1PT"
                      className="rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
                    />
                  </label>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddChar(false)}
                    className="cursor-pointer rounded border border-white/15 px-3 py-1.5 text-xs text-[#CBD5E1]"
                  >
                    キャンセル
                  </button>
                  <button
                    type="button"
                    onClick={handleAddCharacter}
                    className="cursor-pointer rounded bg-[#D99B26] px-4 py-1.5 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
                  >
                    登録する
                  </button>
                </div>
              </div>
            )}

            <div className="mt-4 space-y-2">
              {filteredChars.map((c) => {
                const race = RACE_MAP[c.raceId];
                const mainCls = CLASS_MAP[c.mainClassId];
                const subCls = CLASS_MAP[c.subClassId];
                const pers = PERSONALITY_MAP[c.personalityId];
                return (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#18202B] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#F8FAFC]">{c.name}</p>
                      <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                        {race?.name ?? c.raceId} Lv{c.level} · 現:{mainCls?.name ?? c.mainClassId}
                        {subCls && subCls.id !== 'none' ? ` / 前:${subCls.name}` : ''}
                        {pers && pers.id !== 'none' ? ` · ${pers.name}` : ''}
                        {c.personality2Id && PERSONALITY_MAP[c.personality2Id]?.id !== 'none' ? ` · ${PERSONALITY_MAP[c.personality2Id].name}` : ''}
                        {c.sex === 'male' ? ' · 男性' : c.sex === 'female' ? ' · 女性' : ''}
                        {c.npcId ? ` · 固有NPC: ${NPC_MAP[c.npcId]?.name ?? c.npcId}` : ''}
                        {c.coreId ? ` · 核: ${resolveCore(c.coreId)?.name ?? c.coreId}` : ''}
                        {c.baseStats ? ' · 素能力値上書きあり' : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={c.roleTag}
                        onChange={(e) => handleUpdateChar(c.id, { roleTag: e.target.value })}
                        aria-label="役割"
                        className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs text-[#CBD5E1]"
                      >
                        {ROLE_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={c.reservedParty}
                        onChange={(e) =>
                          handleUpdateChar(c.id, { reservedParty: e.target.value })
                        }
                        placeholder="予約PT"
                        aria-label="予約PT"
                        className={`w-24 rounded border px-2 py-1 text-xs ${
                          c.reservedParty.trim()
                            ? 'border-[#34D399]/40 bg-[#0E1319] text-[#6EE7B7]'
                            : 'border-white/10 bg-[#0E1319] text-[#CBD5E1] placeholder:text-[#475569]'
                        }`}
                      />
                      <select
                        value={c.reservedPartyId ?? ''}
                        onChange={(e) => {
                          const party = savedParties.find((pt) => pt.id === e.target.value);
                          handleUpdateChar(c.id, {
                            reservedPartyId: party?.id ?? null,
                            reservedParty: party?.name ?? c.reservedParty,
                          });
                        }}
                        aria-label="予約PT（保存PTから選択）"
                        title="保存済みPTとIDで接続"
                        className="w-28 cursor-pointer rounded border border-white/10 bg-[#0E1319] px-1.5 py-1 text-[11px] text-[#CBD5E1]"
                      >
                        <option value="">PT未接続</option>
                        {savedParties.map((pt) => (
                          <option key={pt.id} value={pt.id}>{pt.name}</option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleUpdateChar(c.id, { locked: !c.locked })}
                        aria-label={c.locked ? 'ロック解除' : 'ロック'}
                        className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border ${
                          c.locked
                            ? 'border-[#D99B26]/55 bg-[#D99B26]/15 text-[#FDE68A]'
                            : 'border-white/10 text-[#64748B] hover:text-[#CBD5E1]'
                        }`}
                      >
                        {c.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                      </button>

                      <button
                        type="button"
                        disabled={c.locked}
                        onClick={() => handleDeleteChar(c.id)}
                        aria-label="削除"
                        title={c.locked ? 'ロック中は削除できません' : '削除'}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:border-rose-400/50 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredChars.length === 0 && (
                <div className="rounded-lg border border-dashed border-white/15 py-10 text-center text-xs text-[#94A3B8]">
                  条件に一致する所持キャラはいません。
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
