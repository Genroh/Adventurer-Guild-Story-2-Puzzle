import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardPaste,
  Copy,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CLASS_MAP,
  CLASSES,
  ITEM_CATEGORIES,
  LOADOUT_TEMPLATES,
  NORMAL_TITLES,
  PERSONALITIES,
  PERSONALITIES2,
  PERSONALITY2_MAP,
  PERSONALITY_MAP,
  RACES,
  RACE_MAP,
  SUPER_RARE_TITLES,
  VERIFIED_STAT_LABELS,
  effectiveMainClassId,
  isMasterPair,
  normalizeClassId,
} from '../data/catalog';
import { CORES, resolveCore } from '../data/cores';
import { NPCS, resolveNpc } from '../data/npcs';
import type {
  CharacterSex,
  EquipmentItem,
  EquippedEntry,
  ItemCategory,
  LoadoutTemplate,
  SavedBuild,
  VerifiedStats,
} from '../types';
import {
  ARMOR_CUT_TIERS,
  analyzeLoadout,
  computeEntryStats,
  computeSlotBreakdown,
  getEntryDisplayName,
  getEquipmentSignature,
} from '../utils/calculator';
import { useItemRegistry } from '../utils/itemRegistry';
import {
  encodeCharacterText,
  equippedEntriesFromTransfer,
  type TransferBuildData,
} from '../utils/transfer';
import { GemPickerModal } from './GemPickerModal';
import { ItemEditorModal } from './ItemEditorModal';
import { StatsSummaryCard } from './StatsSummaryCard';
import { TransferImportModal, type CharacterImportTarget } from './TransferImportModal';
import {
  playEquipSound,
  playErrorSound,
  playSuperRareSound,
  playTitleSound,
  playUnequipSound,
} from '../utils/sound';
import guildHeroTable from '../assets/images/guild_hero_table_1797712222204.jpg';
import portraitBlade from '../assets/images/portrait_blade_1797712222073.jpg';
import portraitMage from '../assets/images/portrait_mage_1797712223452.jpg';
import portraitRogue from '../assets/images/portrait_rogue_1797712225144.jpg';
import portraitWarrior from '../assets/images/portrait_warrior_1797712221194.jpg';

/** Portrait shown beside the character selectors, grouped by main class. */
const CLASS_PORTRAITS: Record<string, string> = {
  warrior: portraitWarrior,
  swordsman: portraitWarrior,
  monk: portraitWarrior,
  lord: portraitWarrior,
  mage: portraitMage,
  priest: portraitMage,
  sage: portraitMage,
  thief: portraitRogue,
  hunter: portraitRogue,
  ninja: portraitRogue,
  samurai: portraitBlade,
  kensei: portraitBlade,
  spellsword: portraitBlade,
  royal: portraitWarrior,
};

interface BuilderViewProps {
  npcId: string | null;
  npcFormId: string | null;
  raceId: string;
  sex: CharacterSex;
  personality2Id: string;
  coreId: string | null;
  coreNormalTitleId: string;
  coreSuperRareId: string | null;
  coreGemModId: string | null;
  mainClassId: string;
  subClassId: string;
  personalityId: string;
  level: number;
  slotOffset: number;
  baseStats: VerifiedStats;
  equipped: EquippedEntry[];
  savedBuilds: SavedBuild[];
  /** パンドラボックス登録済みシグネチャ（完全一致装備は†表示・戦闘能力値1.5倍） */
  pandoraSignatures: ReadonlySet<string>;
  editingBuildId: string | null;
  onUpdateDraft: (patch: {
    npcId?: string | null;
    npcFormId?: string | null;
    raceId?: string;
    sex?: CharacterSex;
    personality2Id?: string;
    coreId?: string | null;
    coreNormalTitleId?: string;
    coreSuperRareId?: string | null;
    coreGemModId?: string | null;
    mainClassId?: string;
    subClassId?: string;
    personalityId?: string;
    level?: number;
    slotOffset?: number;
    baseStats?: VerifiedStats;
    equipped?: EquippedEntry[];
    editingBuildId?: string | null;
  }) => void;
  onSaveBuilds: (builds: SavedBuild[]) => void;
}

const STAT_DISPLAY_ORDER: (keyof VerifiedStats)[] = [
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
  'str',
  'wis',
  'spr',
  'vit',
  'agi',
  'luk',
];

function formatStatBadges(stats: VerifiedStats): string {
  return STAT_DISPLAY_ORDER.map((k) => {
    const v = stats[k];
    if (v === undefined || v === 0) return null;
    const meta = VERIFIED_STAT_LABELS[k];
    const shown = Number.isInteger(v) ? String(v) : v.toFixed(1);
    return `${meta.short}${v > 0 ? '+' : ''}${shown}${meta.unit}`;
  })
    .filter(Boolean)
    .join(' ');
}

let uid = 1;
const makeUid = () => `ld_${Date.now()}_${++uid}`;

export function BuilderView({
  npcId,
  npcFormId,
  raceId,
  sex,
  personality2Id,
  coreId,
  coreNormalTitleId,
  coreSuperRareId,
  coreGemModId,
  mainClassId,
  subClassId,
  personalityId,
  level,
  slotOffset,
  baseStats,
  equipped,
  savedBuilds,
  pandoraSignatures,
  editingBuildId,
  onUpdateDraft,
  onSaveBuilds,
}: BuilderViewProps) {
  const {
    items,
    itemMap,
    gemItems,
    overrideIds,
    customIds,
    saveOverride,
    addCustomItem,
    addImportedCustomItems,
    resetItem,
    deleteCustomItem,
  } = useItemRegistry();

  const [category, setCategory] = useState<'すべて' | ItemCategory>('すべて');
  const [query, setQuery] = useState('');
  const [buildName, setBuildName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [gemPickerEntryId, setGemPickerEntryId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [editorState, setEditorState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    item: EquipmentItem | null;
  }>({ isOpen: false, mode: 'create', item: null });

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2400);
    return () => window.clearTimeout(t);
  }, [notice]);

  const editingBuild = editingBuildId
    ? savedBuilds.find((build) => build.id === editingBuildId) ?? null
    : null;
  const previousEditingBuildIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (previousEditingBuildIdRef.current === editingBuildId) return;
    previousEditingBuildIdRef.current = editingBuildId;
    if (editingBuild) setBuildName(editingBuild.name);
  }, [editingBuildId, editingBuild]);

  const currentRace = RACE_MAP[raceId] ?? RACES[0] ?? {
    id: 'human',
    name: '人間',
    maxLv: 200,
    maxLvVerified: true,
    slotBonus: 0,
    baseStats: {},
    sexes: ['male', 'female'] as CharacterSex[],
    skills: [],
    note: '',
  };
  const npcResolved = resolveNpc(npcId, npcFormId);
  const maxLevel = npcResolved ? npcResolved.form.maxLv : currentRace.maxLv;
  const currentPersonality2 = PERSONALITY2_MAP[personality2Id] ?? PERSONALITIES2[0];
  const currentPersonality = PERSONALITY_MAP[personalityId] ?? PERSONALITIES[0] ?? {
    id: 'none',
    name: '標準（なし）',
    slotBonus: 0,
    skills: [],
    note: '',
  };

  const analysis = useMemo(
    () =>
      analyzeLoadout(
        raceId,
        mainClassId,
        subClassId,
        personalityId,
        level,
        slotOffset,
        equipped,
        itemMap,
        baseStats,
        {
          sex,
          personality2Id,
          npcId,
          npcFormId,
          pandoraSignatures,
          coreId,
          coreNormalTitleId,
          coreSuperRareId,
          coreGemModId,
        }
      ),
    [npcId, npcFormId, raceId, sex, personality2Id, coreId, coreNormalTitleId, coreSuperRareId, coreGemModId, mainClassId, subClassId, personalityId, level, slotOffset, equipped, itemMap, baseStats, pandoraSignatures]
  );

  const maxSlots = analysis.slotBreakdown.total;
  const gemPickerEntry = gemPickerEntryId
    ? equipped.find((e) => e.instanceId === gemPickerEntryId) ?? null
    : null;

  const catalogItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== 'すべて' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.includes(q) ||
        item.sourceNote.toLowerCase().includes(q) ||
        item.skills.some((s) => s.label.toLowerCase().includes(q))
      );
    });
  }, [items, category, query]);

  function handleEquip(itemId: string) {
    if (equipped.length >= maxSlots) {
      playErrorSound();
      setNotice(`装備枠上限（${maxSlots}枠）に達しています`);
      return;
    }
    onUpdateDraft({
      equipped: [
        ...equipped,
        {
          instanceId: makeUid(),
          itemId,
          normalTitleId: 'none',
          superRareId: null,
          gemModId: null,
        },
      ],
    });
    playEquipSound();
  }

  function handleRemove(instanceId: string) {
    onUpdateDraft({ equipped: equipped.filter((e) => e.instanceId !== instanceId) });
    playUnequipSound();
  }

  function handleMove(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= equipped.length) return;
    const next = [...equipped];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    onUpdateDraft({ equipped: next });
    playTitleSound();
  }

  function handleApplyTemplate(tpl: LoadoutTemplate) {
    onUpdateDraft({
      npcId: null,
      npcFormId: null,
      raceId: tpl.raceId,
      sex: tpl.sex ?? 'male',
      personality2Id: tpl.personality2Id ?? 'none',
      coreId: null,
      coreNormalTitleId: 'none',
      coreSuperRareId: null,
      coreGemModId: null,
      mainClassId: tpl.mainClassId,
      subClassId: tpl.subClassId,
      personalityId: tpl.personalityId,
      level: tpl.level,
      slotOffset: tpl.slotOffset,
      equipped: tpl.equipped.map((e) => ({ ...e, instanceId: makeUid() })),
      editingBuildId: null,
    });
    playSuperRareSound();
    setNotice(`「${tpl.name}」を読み込みました`);
  }

  function handleSaveBuild(asNew = false) {
    const updating = !asNew && editingBuild ? editingBuild : null;
    const name =
      buildName.trim() ||
      updating?.name ||
      (npcResolved
        ? `${npcResolved.npc.name} ${CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)]?.name ?? ''} Lv${level}`
        : `${CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)]?.name ?? '構成'}（${equipped.length}枠）`);
    const record: SavedBuild = {
      id: updating?.id ?? makeUid(),
      name,
      npcId,
      npcFormId,
      raceId,
      sex,
      personality2Id,
      coreId: raceId === 'homunculus' && !npcResolved ? coreId : null,
      coreNormalTitleId,
      coreSuperRareId,
      coreGemModId,
      mainClassId: normalizeClassId(mainClassId),
      subClassId: normalizeClassId(subClassId),
      personalityId,
      level,
      slotOffset,
      baseStats: Object.keys(baseStats).length > 0 ? { ...baseStats } : undefined,
      equipped: equipped.map((e) => ({ ...e })),
      updatedAt: Date.now(),
    };
    if (updating) {
      onSaveBuilds(savedBuilds.map((build) => (build.id === updating.id ? record : build)));
    } else {
      onSaveBuilds([record, ...savedBuilds]);
      onUpdateDraft({ editingBuildId: record.id });
    }
    setBuildName(name);
    playTitleSound();
    setNotice(
      updating
        ? `「${name}」を更新しました（PT編成にも反映されます）`
        : `「${name}」を保存しました`
    );
  }

  function handleLoadBuild(b: SavedBuild) {
    onUpdateDraft({
      npcId: b.npcId ?? null,
      npcFormId: b.npcFormId ?? null,
      raceId: b.raceId,
      sex: b.sex ?? 'male',
      personality2Id: b.personality2Id ?? 'none',
      coreId: b.coreId ?? null,
      coreNormalTitleId: b.coreNormalTitleId ?? 'none',
      coreSuperRareId: b.coreSuperRareId ?? null,
      coreGemModId: b.coreGemModId ?? null,
      mainClassId: normalizeClassId(b.mainClassId),
      subClassId: normalizeClassId(b.subClassId),
      personalityId: b.personalityId,
      level: b.level,
      slotOffset: b.slotOffset,
      baseStats: b.baseStats ?? {},
      equipped: b.equipped.map((e) => ({ ...e, instanceId: makeUid() })),
      editingBuildId: b.id,
    });
    playTitleSound();
    setNotice(`「${b.name}」を読み込みました`);
  }

  function handleSelectNpc(nextNpcId: string) {
    const resolved = resolveNpc(nextNpcId, null);
    if (!resolved) return;
    const { npc, form } = resolved;
    onUpdateDraft({
      npcId: npc.id,
      npcFormId: form.id,
      raceId: form.raceId,
      sex: form.sex,
      mainClassId: form.mainClassId,
      subClassId: form.subClassId,
      personalityId: 'none',
      personality2Id: 'none',
      level: Math.min(Math.max(level, 1), form.maxLv),
      editingBuildId: null,
    });
    playSuperRareSound();
    setNotice(
      `固有NPC「${npc.name}」（${form.label}）に切り替えました。固有装備は固定枠で、通常装備は残り枠で編成できます`
    );
  }

  function handleSelectNpcForm(nextFormId: string) {
    if (!npcResolved) return;
    const resolved = resolveNpc(npcResolved.npc.id, nextFormId);
    if (!resolved) return;
    const { form } = resolved;
    onUpdateDraft({
      npcFormId: form.id,
      raceId: form.raceId,
      sex: form.sex,
      mainClassId: form.mainClassId,
      subClassId: form.subClassId,
      level: Math.min(Math.max(level, 1), form.maxLv),
    });
    playTitleSound();
    setNotice(`形態を「${form.label}」に切り替えました`);
  }

  function handleSelectNormal() {
    onUpdateDraft({ npcId: null, npcFormId: null, editingBuildId: null });
    playTitleSound();
    setNotice('通常キャラに戻しました（種族・職業・装備はそのままです）');
  }

  async function handleCopySummary() {
    const sb = analysis.slotBreakdown;
    const cs = analysis.computedStats;
    const statLine = STAT_DISPLAY_ORDER.map((k) => {
      const val = cs[k].final;
      if (val === 0) return null;
      const meta = VERIFIED_STAT_LABELS[k];
      return `${meta.short}${val > 0 ? '+' : ''}${val}${meta.unit}`;
    })
      .filter(Boolean)
      .join(' ');
    const lines = [
      npcResolved
        ? `【固有NPC ${npcResolved.npc.name}（${npcResolved.form.label}） ${currentRace.name} Lv${level}/${npcResolved.form.maxLv} / 現職:${CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)]?.name} / 前職:${CLASS_MAP[normalizeClassId(subClassId)]?.name}】`
        : `【${currentRace.name}${analysis.coreInfo ? `「${analysis.coreInfo.name}」` : ''}${currentRace.sexes.length > 1 ? `（${sex === 'female' ? '女性' : '男性'}）` : ''} Lv${level} / 現職:${CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)]?.name} / 前職:${CLASS_MAP[normalizeClassId(subClassId)]?.name} / 個性:${currentPersonality.name}${currentPersonality2 && currentPersonality2.id !== 'none' ? ` / 個性その2:${currentPersonality2.name}` : ''}】`,
      `枠数: ${equipped.length}/${sb.total}（Lv枠${sb.normalLevelSlots}${sb.hasSlotTalent ? `+才能+${sb.talentBonus}` : ''}+種族${sb.raceBonus}+現職${sb.mainClassBonus}+前職${sb.subClassBonus}+個性${sb.personalityBonus}${sb.manualOffset !== 0 ? `+補正${sb.manualOffset}` : ''}）`,
      ...(statLine ? [`ステータス計算: ${statLine}`] : []),
      `追加ダメージ: ${analysis.additionalDamage.final} (+${analysis.additionalDamage.base} x ${analysis.additionalDamage.multiplier.toFixed(1)}倍)`,
      `物理軽減合計: -${analysis.physCutPct}% / 攻撃威力: +${analysis.atkAmpPct}% / 魔法威力: +${analysis.magAmpPct}% / 必殺威力: +${analysis.critAmpPct}%`,
      `アイテム獲得+: +${analysis.lootAddPct}% / アイテム獲得倍増: ×${analysis.lootMultFactor.toFixed(2)} / 称号付与+: +${analysis.titleAddPct}%`,
      `獲得経験値+: +${analysis.expAddPct}% / 経験値倍率: ×${analysis.expMultFactor.toFixed(2)} / 取得GP+: +${analysis.gpAddPct}% / GP倍率: ×${analysis.gpMultFactor.toFixed(2)} / 成長倍率合成: ×${analysis.growthMult.toFixed(2)}`,
      ...(analysis.duplicateSkills.length > 0
        ? [`重複無効(${analysis.duplicateSkills.length}件): ${analysis.duplicateSkills.map((d) => d.label).join(', ')}`]
        : ['重複スキルなし']),
      ...(npcResolved
        ? ['--- 固有装備（固定枠） ---', ...npcResolved.form.fixedItems.map((f) => `・${f.name}`)]
        : []),
      '--- 装備 ---',
      ...equipped.map(
        (e, i) => `${i + 1}. ${getEntryDisplayName(e, itemMap, pandoraSignatures)}`
      ),
    ];
    const transferBuild: TransferBuildData = {
      name:
        buildName.trim() ||
        editingBuild?.name ||
        (npcResolved
          ? `${npcResolved.npc.name} ${CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)]?.name ?? ''} Lv${level}`
          : `${currentRace.name} ${CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)]?.name ?? ''} Lv${level}`),
      npcId,
      npcFormId,
      raceId,
      sex,
      mainClassId: normalizeClassId(mainClassId),
      subClassId: normalizeClassId(subClassId),
      personalityId,
      personality2Id,
      coreId: raceId === 'homunculus' && !npcResolved ? coreId : null,
      coreNormalTitleId,
      coreSuperRareId,
      coreGemModId,
      level,
      slotOffset,
      baseStats: { ...baseStats },
      equipped: equipped.map((e) => ({
        itemId: e.itemId,
        normalTitleId: e.normalTitleId,
        superRareId: e.superRareId,
        gemModId: e.gemModId,
      })),
    };
    const missingCount = equipped.filter(
      (e) => !itemMap[e.itemId] || (e.gemModId && !itemMap[e.gemModId])
    ).length;
    try {
      await navigator.clipboard.writeText(
        encodeCharacterText(
          [`編成名: ${transferBuild.name}`, ...lines],
          transferBuild,
          { itemMap, overrideIds, customIds, pandoraSignatures }
        )
      );
      playTitleSound();
      setNotice(
        missingCount > 0
          ? `編成テキストをコピーしました（欠落装備${missingCount}件は定義が無いため、取り込み先ではエラーになります）`
          : '編成テキストをコピーしました（末尾の取り込み用コードで復元できます）'
      );
    } catch {
      playErrorSound();
      setNotice('コピーに失敗しました');
    }
  }

  function handleImportCharacter(
    build: TransferBuildData,
    itemsToAdd: Parameters<typeof addImportedCustomItems>[0],
    target: CharacterImportTarget
  ) {
    addImportedCustomItems(itemsToAdd);
    if (target === 'newBuild') {
      const record: SavedBuild = {
        id: makeUid(),
        name: build.name,
        npcId: build.npcId,
        npcFormId: build.npcFormId,
        raceId: build.raceId,
        sex: build.sex,
        personality2Id: build.personality2Id,
        coreId: build.coreId ?? null,
        coreNormalTitleId: build.coreNormalTitleId ?? 'none',
        coreSuperRareId: build.coreSuperRareId ?? null,
        coreGemModId: build.coreGemModId ?? null,
        mainClassId: build.mainClassId,
        subClassId: build.subClassId,
        personalityId: build.personalityId,
        level: build.level,
        slotOffset: build.slotOffset,
        baseStats: Object.keys(build.baseStats).length > 0 ? { ...build.baseStats } : undefined,
        actionRates: build.actionRates ? { ...build.actionRates } : undefined,
        equipped: equippedEntriesFromTransfer(build, makeUid),
        updatedAt: Date.now(),
      };
      onSaveBuilds([record, ...savedBuilds]);
      playSuperRareSound();
      setNotice(`「${build.name}」を新規保存ビルドとして取り込みました`);
      return;
    }
    onUpdateDraft({
      npcId: build.npcId,
      npcFormId: build.npcFormId,
      raceId: build.raceId,
      sex: build.sex,
      personality2Id: build.personality2Id,
      coreId: build.coreId ?? null,
      coreNormalTitleId: build.coreNormalTitleId ?? 'none',
      coreSuperRareId: build.coreSuperRareId ?? null,
      coreGemModId: build.coreGemModId ?? null,
      mainClassId: build.mainClassId,
      subClassId: build.subClassId,
      personalityId: build.personalityId,
      level: build.level,
      slotOffset: build.slotOffset,
      baseStats: { ...build.baseStats },
      equipped: equippedEntriesFromTransfer(build, makeUid),
      editingBuildId: null,
    });
    setBuildName(build.name);
    playSuperRareSound();
    setNotice(`「${build.name}」を編集中ドラフトへ取り込みました`);
  }

  return (
    <main className="animate-panel-enter mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="relative mb-6 overflow-hidden rounded-xl border border-white/10">
        <img
          src={guildHeroTable}
          alt="ランタンの灯るギルドの卓。装備の図面と台帳が広げられている"
          width={1280}
          height={714}
          loading="lazy"
          decoding="async"
          className="h-28 w-full object-cover object-[50%_62%] sm:h-40"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0E1319]/85 via-transparent to-transparent"
        />
        <p className="font-display absolute bottom-3 left-4 text-sm font-semibold tracking-wide text-[#FDE68A] sm:text-base">
          ギルド台帳 — 装備編成の記録
        </p>
      </div>

      {/* Intro & Character Config */}
      <section className="mb-6 rounded-xl border border-white/10 bg-[#151C25] p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#F8FAFC]">
              装備パズル・スキル重複チェッカー
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              種族・現職・前職・個性・装備・超レア・宝石改造を組み合わせ、完全同名スキルの重複や加算/乗算倍率を確認できます。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:border-[#D99B26]/55"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>テキスト出力</span>
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:border-[#D99B26]/55"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>テキスト取り込み</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateDraft({ equipped: [] });
                playUnequipSound();
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:text-[#F8FAFC]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>装備全解除</span>
            </button>
          </div>
        </div>

        {/* 通常キャラ / 固有NPC 切り替え */}
        <div className="mb-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div
            role="group"
            aria-label="キャラ種別"
            className="inline-flex overflow-hidden rounded-md border border-white/15"
          >
            <button
              type="button"
              onClick={handleSelectNormal}
              aria-pressed={!npcResolved}
              className={`cursor-pointer px-3.5 py-1.5 text-xs font-medium ${
                !npcResolved
                  ? 'bg-[#D99B26] text-[#0E1319]'
                  : 'bg-[#1B2430] text-[#CBD5E1] hover:text-[#F8FAFC]'
              }`}
            >
              通常キャラ
            </button>
            <button
              type="button"
              onClick={() => {
                if (!npcResolved) handleSelectNpc(NPCS[0]?.id ?? '');
              }}
              aria-pressed={Boolean(npcResolved)}
              className={`cursor-pointer px-3.5 py-1.5 text-xs font-medium ${
                npcResolved
                  ? 'bg-[#D99B26] text-[#0E1319]'
                  : 'bg-[#1B2430] text-[#CBD5E1] hover:text-[#F8FAFC]'
              }`}
            >
              固有NPC
            </button>
          </div>

          {npcResolved && (
            <>
              <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <span>固有NPC</span>
                <select
                  value={npcResolved.npc.id}
                  onChange={(e) => handleSelectNpc(e.target.value)}
                  aria-label="固有NPCを選択"
                  className="cursor-pointer rounded border border-[#D99B26]/50 bg-[#0E1319] px-2.5 py-1.5 text-xs font-medium text-[#FDE68A]"
                >
                  {NPCS.map((npc) => (
                    <option key={npc.id} value={npc.id}>
                      {npc.name}（上限Lv{resolveNpc(npc.id, null)?.form.maxLv}）
                    </option>
                  ))}
                </select>
              </label>
              {npcResolved.npc.forms.length > 1 && (
                <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
                  <span>形態</span>
                  <select
                    value={npcResolved.form.id}
                    onChange={(e) => handleSelectNpcForm(e.target.value)}
                    aria-label="固有NPCの形態を選択"
                    className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                  >
                    {npcResolved.npc.forms.map((form) => (
                      <option key={form.id} value={form.id}>
                        {form.label}（上限Lv{form.maxLv}）
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <span className="text-[11px] leading-relaxed text-[#94A3B8]">
                種族・性別・個性は固有NPC固定。現職・前職は転職後の編成として変更できます。
              </span>
            </>
          )}
        </div>

        {/* Character Selectors */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <img
            src={CLASS_PORTRAITS[mainClassId.replace(/_master$/, '')] ?? portraitWarrior}
            alt=""
            width={56}
            height={56}
            loading="lazy"
            decoding="async"
            className="h-14 w-14 shrink-0 rounded-lg border border-[#D99B26]/35 object-cover"
          />
          <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <span>種族</span>
            <select
              value={raceId}
              disabled={Boolean(npcResolved)}
              title={npcResolved ? '固有NPCは種族固定です' : undefined}
              onChange={(e) => {
                const nextRaceId = e.target.value;
                const nextRace = RACE_MAP[nextRaceId];
                const nextLv = nextRace ? Math.min(level, nextRace.maxLv) : level;
                const nextSex =
                  nextRace && !nextRace.sexes.includes(sex) ? nextRace.sexes[0] : sex;
                onUpdateDraft({
                  raceId: nextRaceId,
                  level: nextLv,
                  sex: nextSex,
                  ...(nextRaceId === 'homunculus'
                    ? { personalityId: 'none' }
                    : { coreId: null }),
                });
              }}
              className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
            >
              {RACES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.slotBonus > 0 ? ` (+${r.slotBonus}枠)` : ''}
                </option>
              ))}
            </select>
          </label>

          {!npcResolved && raceId === 'homunculus' && (
            <>
              <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <span>核</span>
                <select
                  value={coreId ?? ''}
                  aria-label="魔造生物の核を選択"
                  onChange={(e) =>
                    onUpdateDraft({ coreId: e.target.value || null, personalityId: 'none' })
                  }
                  className="cursor-pointer rounded border border-[#D99B26]/50 bg-[#0E1319] px-2.5 py-1.5 text-xs font-medium text-[#FDE68A]"
                >
                  <option value="">未選択（他核は未対応）</option>
                  {CORES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.timeShortenFactor ? `（時短${c.timeShortenFactor}）` : ''}
                    </option>
                  ))}
                </select>
              </label>
              {resolveCore(coreId) && (
                <>
                  <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
                    <span>核の称号</span>
                    <select
                      value={coreNormalTitleId}
                      aria-label="核の通常称号を選択"
                      title="通常称号は核の宝石改造の効果にのみ影響します"
                      onChange={(e) => onUpdateDraft({ coreNormalTitleId: e.target.value })}
                      className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      {NORMAL_TITLES.map((title) => (
                        <option key={title.id} value={title.id}>
                          {title.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
                    <span>核の超レア</span>
                    <select
                      value={coreSuperRareId ?? ''}
                      aria-label="核の超レア称号を選択"
                      title="超レアはスキル追加＋宝石改造2倍"
                      onChange={(e) =>
                        onUpdateDraft({ coreSuperRareId: e.target.value || null })
                      }
                      className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      <option value="">なし</option>
                      {SUPER_RARE_TITLES.map((title) => (
                        <option key={title.id} value={title.id}>
                          No.{title.no} {title.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
                    <span>核の宝石改造</span>
                    <select
                      value={coreGemModId ?? ''}
                      aria-label="核への宝石改造を選択"
                      title="装備枠を消費しない+1枠"
                      onChange={(e) => onUpdateDraft({ coreGemModId: e.target.value || null })}
                      className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                    >
                      <option value="">なし</option>
                      {gemItems.map((gem) => (
                        <option key={gem.id} value={gem.id}>
                          {gem.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </>
          )}

          {npcResolved ? (
            <span className="text-xs text-[#94A3B8]">
              性別{' '}
              <span className="text-[#F1F5F9]">
                {npcResolved.form.sex === 'male'
                  ? '男性'
                  : npcResolved.form.sex === 'female'
                    ? '女性'
                    : '性別不明'}
              </span>
              <span className="ml-1 text-[11px] text-[#64748B]">（固定）</span>
            </span>
          ) : (
            currentRace.sexes.length > 1 && (
              <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <span>性別</span>
                <select
                  value={sex}
                  onChange={(e) => onUpdateDraft({ sex: e.target.value as CharacterSex })}
                  className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                >
                  <option value="male">男性</option>
                  <option value="female">女性</option>
                </select>
              </label>
            )
          )}

          <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <span>現職</span>
            <select
              value={normalizeClassId(mainClassId)}
              onChange={(e) => onUpdateDraft({ mainClassId: e.target.value })}
              className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
            >
              {CLASSES.filter((c) => c.id !== 'none' && !c.isMaster).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.slotBonus > 0
                    ? ` (+${c.slotBonus}枠)`
                    : c.hasSlotTalent
                      ? ' (才能枠)'
                      : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <span>前職</span>
            <select
              value={normalizeClassId(subClassId)}
              onChange={(e) => onUpdateDraft({ subClassId: e.target.value })}
              className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
            >
              {CLASSES.filter((c) => !c.isMaster).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.slotBonus > 0
                    ? ` (+${c.slotBonus}枠)`
                    : c.hasSlotTalent
                      ? ' (才能枠)'
                      : ''}
                </option>
              ))}
            </select>
          </label>

          {isMasterPair(mainClassId, subClassId) ? (
            <span className="rounded border border-[#D99B26]/50 bg-[#D99B26]/10 px-2 py-1 text-[11px] font-medium text-[#FDE68A]">
              {CLASS_MAP[effectiveMainClassId(mainClassId, subClassId)]?.name}
              （同職転職・職業スキル強化）
            </span>
          ) : (
            <span className="text-[11px] text-[#64748B]">
              現職と前職を同じ職業にするとマスター職になります
            </span>
          )}

          <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <span>個性</span>
            <select
              value={npcResolved || raceId === 'homunculus' ? 'none' : personalityId}
              disabled={Boolean(npcResolved) || raceId === 'homunculus'}
              title={
                npcResolved
                  ? '固有NPCは個性を選べません（固有スキルに含まれる）'
                  : raceId === 'homunculus'
                    ? '魔造生物は個性その1を付けられません（核の固定個性が代わり）'
                    : undefined
              }
              onChange={(e) => onUpdateDraft({ personalityId: e.target.value })}
              className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
            >
              {PERSONALITIES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.slotBonus > 0 ? ` (+${p.slotBonus}枠)` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <span>個性その2</span>
            <select
              value={npcResolved ? 'none' : personality2Id}
              disabled={Boolean(npcResolved)}
              title={npcResolved ? '固有NPCは個性その2を選べません' : undefined}
              onChange={(e) => onUpdateDraft({ personality2Id: e.target.value })}
              className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
            >
              {PERSONALITIES2.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
            <label htmlFor="builder-level" className="whitespace-nowrap">
              Lv
            </label>
            <input
              id="builder-level"
              type="number"
              min={1}
              max={maxLevel}
              value={level}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (!Number.isFinite(v)) return;
                onUpdateDraft({ level: Math.max(1, Math.min(maxLevel, Math.trunc(v))) });
              }}
              className="font-mono-num w-16 rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
            />
            <button
              type="button"
              onClick={() => onUpdateDraft({ level: maxLevel })}
              className="cursor-pointer whitespace-nowrap rounded border border-white/15 bg-[#1B2430] px-2 py-1 text-[11px] text-[#CBD5E1] hover:border-[#D99B26]/60 hover:text-[#FDE68A]"
            >
              最大{maxLevel}
              {!npcResolved && !currentRace.maxLvVerified ? '*' : ''}
            </button>
          </div>

          <label className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
            <span className="whitespace-nowrap">枠補正</span>
            <select
              value={slotOffset}
              onChange={(e) => onUpdateDraft({ slotOffset: Number(e.target.value) })}
              className="font-mono-num cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2 py-1.5 text-xs text-[#F1F5F9]"
            >
              {[-10, -8, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n > 0 ? `+${n}` : n}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Auto-calculated Slot Breakdown & Selected Personality Note */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg border border-white/8 bg-[#10161E] px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#CBD5E1]">
            <span className="text-[#94A3B8]">自動計算 装備可能数:</span>
            <strong className="font-mono-num text-sm text-[#E5AA38]">
              {analysis.slotBreakdown.total}枠
            </strong>
            <span className="font-mono-num text-[11px] text-[#94A3B8]">
              = Lv基本{analysis.slotBreakdown.normalLevelSlots}
              {analysis.slotBreakdown.hasSlotTalent &&
                ` + [才能]+${analysis.slotBreakdown.talentBonus}（Lv枠${analysis.slotBreakdown.levelSlots}）`}
              {analysis.slotBreakdown.raceBonus > 0 && ` + 種族${analysis.slotBreakdown.raceBonus}`}
              {analysis.slotBreakdown.mainClassBonus > 0 &&
                ` + 現職${analysis.slotBreakdown.mainClassBonus}`}
              {analysis.slotBreakdown.subClassBonus > 0 &&
                ` + 前職${analysis.slotBreakdown.subClassBonus}`}
              {analysis.slotBreakdown.personalityBonus > 0 &&
                ` + 個性${analysis.slotBreakdown.personalityBonus}`}
              {(analysis.slotBreakdown.npcBonus ?? 0) !== 0 &&
                ` + 固有NPC${(analysis.slotBreakdown.npcBonus ?? 0) > 0 ? '+' : ''}${analysis.slotBreakdown.npcBonus}`}
              {(analysis.slotBreakdown.coreBonus ?? 0) !== 0 &&
                ` + 核${(analysis.slotBreakdown.coreBonus ?? 0) > 0 ? '+' : ''}${analysis.slotBreakdown.coreBonus}`}
              {analysis.slotBreakdown.slotHalf && '（Lv基本枠は[半減]で半減）'}
              {analysis.slotBreakdown.manualOffset !== 0 &&
                ` + 手動補正${analysis.slotBreakdown.manualOffset > 0 ? '+' : ''}${analysis.slotBreakdown.manualOffset}`}
            </span>
            {analysis.slotBreakdown.duplicateSlotBonuses.map((dup) => (
              <span
                key={`${dup.sourceName}-${dup.bonus}`}
                title={`重複無効（既に有効: ${dup.firstSourceName}）`}
                className="font-mono-num text-[11px] text-rose-300/90 line-through decoration-rose-400/80"
              >
                {dup.sourceName} [+{dup.bonus}]
                <span className="ml-1 inline-block no-underline text-rose-400">(重複無効)</span>
              </span>
            ))}
          </div>
          {analysis.coreInfo && (
            <p className="text-[11px] leading-relaxed text-[#94A3B8]">
              核「<span className="text-[#FDE68A]">{analysis.coreInfo.name}</span>」:{' '}
              {analysis.coreInfo.notes.join(' ')}
              {analysis.coreInfo.timeShortenFactor &&
                ` 探索時間×${analysis.coreInfo.timeShortenFactor}。`}
              {' '}称号継承は表示のみ（操作は未実装）。
            </p>
          )}
          {!npcResolved && raceId !== 'homunculus' && currentPersonality.id !== 'none' && (
            <p className="text-[11px] text-[#94A3B8]">
              個性「<span className="text-[#E2E8F0]">{currentPersonality.name}</span>」:{' '}
              {currentPersonality.note}
            </p>
          )}
        </div>

        {/* Starter Templates */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/5 pt-3.5 text-xs">
          <span className="text-[#94A3B8]">参考構成を読み込む:</span>
          {LOADOUT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleApplyTemplate(tpl)}
              title={tpl.summary}
              className="cursor-pointer whitespace-nowrap rounded border border-white/15 bg-[#1B2430] px-2.5 py-1 text-xs text-[#CBD5E1] transition-colors hover:border-[#D99B26]/60 hover:text-[#FDE68A]"
            >
              {tpl.name}
            </button>
          ))}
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

      {/* 3-Column Workbench */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[350px_minmax(0,1fr)_370px]">
        {/* Left Column: Calculated Stats, Aggregated Skill Math & Duplicate Checker */}
        <aside className="space-y-5 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1">
          <StatsSummaryCard
            character={analysis.character}
            computedStats={analysis.computedStats}
            additionalDamage={analysis.additionalDamage}
            baseStats={baseStats}
            unappliedStatNotes={analysis.unappliedStatNotes}
            onChangeBaseStats={(next) => onUpdateDraft({ baseStats: next })}
          />

          <section className="rounded-xl border border-white/10 bg-[#151C25] p-5">
            <h2 className="font-display mb-3 text-lg font-semibold text-[#F8FAFC]">
              有効スキル集計
            </h2>

            {analysis.warnings.length > 0 && (
              <div className="mb-4 space-y-1.5 rounded-md border border-rose-500/35 bg-rose-950/30 p-3 text-xs text-rose-200">
                {analysis.warnings.map((w, i) => (
                  <p key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}

            <dl className="space-y-2 text-xs">
              <div className="flex items-baseline justify-between border-b border-white/5 pb-1.5">
                <dt className="text-[#94A3B8]">物理ダメージ軽減（加算）</dt>
                <dd className="font-mono-num font-semibold text-[#34D399]">
                  -{analysis.physCutPct}%
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-b border-white/5 pb-1.5">
                <dt className="text-[#94A3B8]">攻撃威力の増減（加算）</dt>
                <dd className="font-mono-num font-semibold text-[#F8FAFC]">
                  +{analysis.atkAmpPct}%
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-b border-white/5 pb-1.5">
                <dt className="text-[#94A3B8]">魔法威力の増減（加算）</dt>
                <dd className="font-mono-num font-semibold text-[#F8FAFC]">
                  +{analysis.magAmpPct}%
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-b border-white/5 pb-1.5">
                <dt className="text-[#94A3B8]">必殺威力の増減（加算）</dt>
                <dd className="font-mono-num font-semibold text-[#F8FAFC]">
                  +{analysis.critAmpPct}%
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-b border-white/5 pb-1.5">
                <dt className="text-[#94A3B8]">ブレス威力の増減（加算）</dt>
                <dd className="font-mono-num font-semibold text-[#F8FAFC]">
                  +{analysis.breathAmpPct}%
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-b border-white/5 pb-1.5">
                <dt className="text-[#94A3B8]">アイテム獲得+（加算）</dt>
                <dd className="font-mono-num font-semibold text-[#E5AA38]">
                  +{analysis.lootAddPct}%
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-b border-white/5 pb-1.5">
                <dt className="text-[#94A3B8]">アイテム獲得倍増（乗算）</dt>
                <dd className="font-mono-num font-semibold text-[#E5AA38]">
                  ×{analysis.lootMultFactor.toFixed(2)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-b border-white/5 pb-1.5">
                <dt className="text-[#94A3B8]">称号付与+（加算）</dt>
                <dd className="font-mono-num font-medium text-[#CBD5E1]">
                  +{analysis.titleAddPct}%
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-b border-white/5 pb-1.5">
                <dt className="text-[#94A3B8]">獲得経験値+ / 倍率</dt>
                <dd className="font-mono-num font-medium text-[#CBD5E1]">
                  +{analysis.expAddPct}% / ×{analysis.expMultFactor.toFixed(2)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-b border-white/5 pb-1.5">
                <dt className="text-[#94A3B8]">取得GP+ / 倍率</dt>
                <dd className="font-mono-num font-medium text-[#CBD5E1]">
                  +{analysis.gpAddPct}% / ×{analysis.gpMultFactor.toFixed(2)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between">
                <dt className="text-[#94A3B8]">成長倍率スキル</dt>
                <dd className="font-mono-num font-medium text-[#FDE68A]">
                  {analysis.growthValues.length > 0
                    ? `${analysis.growthValues.map((v) => `×${v.toFixed(1)}`).join(' · ')}（合成×${analysis.growthMult.toFixed(2)}）`
                    : '—'}
                </dd>
              </div>
            </dl>

            {/* Armor Physical Cut Checklist */}
            <div className="mt-5 border-t border-white/10 pt-4">
              <p className="mb-2 text-xs font-medium text-[#CBD5E1]">
                物理ダメージ軽減アーマー状況
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {ARMOR_CUT_TIERS.map((tier) => {
                  const has = analysis.armorCutTiers.includes(tier.value);
                  return (
                    <div
                      key={tier.value}
                      className={`flex items-center gap-1.5 rounded px-2 py-1 ${
                        has
                          ? 'bg-[#10B981]/15 text-[#6EE7B7]'
                          : 'bg-[#0E1319] text-[#64748B]'
                      }`}
                    >
                      <Check className={`h-3 w-3 shrink-0 ${has ? 'opacity-100' : 'opacity-25'}`} />
                      <span className="font-mono-num truncate">
                        {tier.label} {tier.name.split('アーマー')[0]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Duplicate Skills Panel */}
          <section className="rounded-xl border border-white/10 bg-[#151C25] p-5">
            <div className="mb-2.5 flex items-baseline justify-between">
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                同名スキルの重複判定
              </h2>
              <span
                className={`font-mono-num text-xs ${
                  analysis.duplicateSkills.length > 0 ? 'text-rose-400' : 'text-[#34D399]'
                }`}
              >
                {analysis.duplicateSkills.length > 0
                  ? `${analysis.duplicateSkills.length}件 重複`
                  : '重複なし'}
              </span>
            </div>

            {analysis.duplicateSkills.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">
                完全一致するスキルは検出されていません。
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {analysis.duplicateSkills.map((d, idx) => (
                  <li
                    key={idx}
                    className="rounded border border-rose-500/25 bg-rose-950/20 px-2.5 py-1.5"
                  >
                    <p className="font-mono-num text-rose-300 line-through">
                      {d.label}
                      <span className="ml-1.5 inline-block no-underline font-sans text-[10px] font-semibold text-rose-200">
                        （無効）
                      </span>
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">無効化元: {d.sourceName}</p>
                    {d.firstSourceName && (
                      <p className="text-[10px] text-[#64748B]">
                        有効元: {d.firstSourceName}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {/* Effective Unique Skills List */}
            <div className="mt-4 border-t border-white/10 pt-3">
              <div className="mb-1.5 flex items-baseline justify-between">
                <p className="text-[11px] font-medium text-[#CBD5E1]">
                  有効スキル一覧（重複除外後）
                </p>
                <span className="font-mono-num text-[11px] text-[#94A3B8]">
                  {analysis.activeSkills.length}件
                </span>
              </div>
              {analysis.activeSkills.length === 0 ? (
                <p className="text-[11px] text-[#64748B]">—</p>
              ) : (
                <div className="max-h-40 space-y-1 overflow-y-auto pr-1 text-[11px]">
                  {analysis.activeSkills.map((s, idx) => (
                    <div
                      key={`${s.label}_${idx}`}
                      className="flex items-baseline justify-between gap-2 border-b border-white/5 pb-1 last:border-b-0"
                    >
                      <span className="font-mono-num truncate text-[#E5AA38]">{s.label}</span>
                      <span className="shrink-0 max-w-[130px] truncate text-[10px] text-[#64748B]">
                        {s.sourceName}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </section>

          {/* Saved Builds */}
          <section className="rounded-xl border border-white/10 bg-[#151C25] p-5">
            <h2 className="font-display mb-3 text-base font-semibold text-[#F8FAFC]">
              保存済み編成
            </h2>
            {editingBuild && (
              <div className="mb-3 rounded-md border border-[#D99B26]/40 bg-[#D99B26]/10 px-3 py-2 text-[11px] leading-relaxed text-[#FDE68A]">
                「{editingBuild.name}」を編集中です。「更新」で保存すると、参照しているPT編成にも反映されます。
                <button
                  type="button"
                  onClick={() => {
                    onUpdateDraft({ editingBuildId: null });
                    setBuildName('');
                  }}
                  className="ml-2 cursor-pointer font-medium text-[#F8FAFC] underline underline-offset-2"
                >
                  編集対象を解除
                </button>
              </div>
            )}
            <div className="mb-3 flex flex-wrap gap-2">
              <input
                type="text"
                value={buildName}
                onChange={(e) => setBuildName(e.target.value)}
                placeholder="編成名を入力"
                className="min-w-0 flex-1 rounded-md border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B]"
              />
              <button
                type="button"
                onClick={() => handleSaveBuild(false)}
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md bg-[#D99B26] px-3 py-1.5 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{editingBuild ? '更新' : '保存'}</span>
              </button>
              {editingBuild && (
                <button
                  type="button"
                  onClick={() => handleSaveBuild(true)}
                  className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-white/15 bg-[#1B2430] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-[#D99B26]/60 hover:text-[#FDE68A]"
                >
                  新規として保存
                </button>
              )}
            </div>
            {savedBuilds.length === 0 ? (
              <p className="py-2 text-xs text-[#64748B]">保存済みの編成はありません。</p>
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {savedBuilds.map((b) => (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between gap-2 rounded border bg-[#18202B] px-3 py-2 ${
                      b.id === editingBuildId ? 'border-[#D99B26]/60' : 'border-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadBuild(b)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <p className="truncate text-xs font-medium text-[#F8FAFC] hover:text-[#E5AA38]">
                        {b.name}
                        {(() => {
                          const pandoraCount = b.equipped.filter((e) =>
                            pandoraSignatures.has(getEquipmentSignature(e))
                          ).length;
                          return pandoraCount > 0 ? (
                            <span className="ml-2 text-[10px] font-semibold text-[#FDE68A]">
                              †パンドラ{pandoraCount}件
                            </span>
                          ) : null;
                        })()}
                      </p>
                      <p className="text-[11px] text-[#94A3B8]">
                        {(() => {
                          const bNpc = resolveNpc(b.npcId, b.npcFormId);
                          return bNpc ? `固有NPC ${bNpc.npc.name} · ` : '';
                        })()}
                        {RACE_MAP[b.raceId]?.name}{' '}
                        {CLASS_MAP[effectiveMainClassId(b.mainClassId, b.subClassId)]?.name} Lv
                        {b.level} · {b.equipped.length}/
                        {
                          computeSlotBreakdown(
                            b.raceId,
                            b.mainClassId,
                            b.subClassId,
                            b.npcId ? 'none' : b.personalityId,
                            b.level,
                            b.slotOffset,
                            resolveNpc(b.npcId, b.npcFormId)?.form.fixedItems.flatMap(
                              (f) => f.skills
                            ) ?? []
                          ).total
                        }
                        枠
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSaveBuilds(savedBuilds.filter((x) => x.id !== b.id));
                        if (b.id === editingBuildId) onUpdateDraft({ editingBuildId: null });
                        playUnequipSound();
                      }}
                      aria-label={`${b.name}を削除`}
                      className="cursor-pointer p-1 text-[#64748B] hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>

        {/* Center Column: Equipped Slots */}
        <section className="flex flex-col rounded-xl border border-white/10 bg-[#151C25] p-5 lg:sticky lg:top-20 lg:h-[calc(100dvh-6rem)]">
          <div className="mb-4 flex shrink-0 items-baseline justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
                装備スロット一覧
              </h2>
              <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                部位固定なし・装備可能数の範囲で自由に追加できます。
              </p>
            </div>
            <span
              className={`font-mono-num text-sm font-semibold ${
                equipped.length > maxSlots ? 'text-rose-400' : 'text-[#E5AA38]'
              }`}
            >
              {equipped.length} / {maxSlots} 枠
            </span>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {npcResolved && (
              <div className="rounded-lg border border-[#D99B26]/45 bg-[#1B2430] p-3.5">
                <p className="text-xs font-semibold text-[#FDE68A]">
                  固有装備（固定枠・外せません）
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#94A3B8]">
                  {npcResolved.npc.name}（{npcResolved.form.label}・上限Lv
                  {npcResolved.form.maxLv}）。固有装備は装備可能数を消費せず、能力値と
                  固有スキルが計算へ入ります。通常装備は残り{maxSlots}枠で編成してください。
                </p>
                <div className="mt-2.5 space-y-2">
                  {npcResolved.form.fixedItems.map((fixed) => {
                    const statLine = formatStatBadges(fixed.stats);
                    const occs = analysis.characterSkillStatuses.npc.filter(
                      (o) => o.sourceName === `固有装備「${fixed.name}」`
                    );
                    return (
                      <div
                        key={fixed.name}
                        className="rounded border border-white/10 bg-[#141B25] px-2.5 py-2"
                      >
                        <p className="text-xs font-medium text-[#F8FAFC]">
                          {fixed.name}
                          {fixed.category && (
                            <span className="ml-1.5 text-[10px] text-[#94A3B8]">
                              {fixed.category}倍率対象
                            </span>
                          )}
                        </p>
                        {statLine && (
                          <p className="font-mono-num mt-0.5 text-[11px] text-[#CBD5E1]">
                            {statLine}
                          </p>
                        )}
                        {occs.length > 0 && (
                          <p className="mt-1 flex flex-wrap gap-1">
                            {occs.map((occ, i) => (
                              <span
                                key={`${occ.label}_${i}`}
                                title={
                                  occ.locked
                                    ? `Lv${occ.requiredLv}で発動（未到達）`
                                    : occ.isDuplicate
                                      ? `重複無効（有効元: ${occ.firstSourceName ?? ''}）`
                                      : undefined
                                }
                                className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] ${
                                  occ.locked
                                    ? 'bg-white/5 text-[#64748B]'
                                    : occ.isDuplicate
                                      ? 'bg-rose-950/40 text-rose-300 line-through'
                                      : 'bg-[#D99B26]/12 text-[#FDE68A]'
                                }`}
                              >
                                {occ.label}
                                {occ.locked && `（Lv${occ.requiredLv}〜）`}
                              </span>
                            ))}
                          </p>
                        )}
                        {fixed.note && (
                          <p className="mt-1 text-[10px] leading-relaxed text-[#64748B]">
                            {fixed.note}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-[#64748B]">
                  {npcResolved.form.note}
                </p>
              </div>
            )}
            {analysis.coreInfo && (
              <div className="rounded-lg border border-[#D99B26]/45 bg-[#1B2430] p-3.5">
                <p className="text-xs font-semibold text-[#FDE68A]">
                  核「{analysis.coreInfo.name}」（固定枠・装備可能数を消費しません）
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#94A3B8]">
                  基本能力値補正・固定個性・核スキルが計算へ入ります。核への宝石改造は+1枠分で、
                  通常称号は宝石改造の効果にのみ、超レアはスキル追加＋宝石改造2倍に影響します。
                </p>
                <p className="mt-2 flex flex-wrap gap-1">
                  {analysis.characterSkillStatuses.core.map((occ, i) => (
                    <span
                      key={`${occ.label}_${i}`}
                      title={
                        occ.locked
                          ? `Lv${occ.requiredLv}で発動（未到達）`
                          : occ.isDuplicate
                            ? `重複無効（有効元: ${occ.firstSourceName ?? ''}）`
                            : occ.sourceName
                      }
                      className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] ${
                        occ.locked
                          ? 'bg-white/5 text-[#64748B]'
                          : occ.isDuplicate
                            ? 'bg-rose-950/40 text-rose-300 line-through'
                            : 'bg-[#D99B26]/12 text-[#FDE68A]'
                      }`}
                    >
                      {occ.label}
                      {occ.locked && `（Lv${occ.requiredLv}〜）`}
                    </span>
                  ))}
                </p>
              </div>
            )}
            {equipped.map((entry, idx) => {
              const item = itemMap[entry.itemId];
              if (!item) return null;
              const isPandora = pandoraSignatures.has(getEquipmentSignature(entry));
              const entryStats = computeEntryStats(entry, itemMap, { pandora: isPandora });
              const statLine = formatStatBadges(entryStats);
              const slotOccs = analysis.entrySkillStatuses[entry.instanceId] ?? [];
              const disabledCount = slotOccs.filter((o) => o.isDuplicate).length;
              const isOverridden = overrideIds.has(item.id);
              const isCustom = customIds.has(item.id);

              return (
                <div
                  key={entry.instanceId}
                  className={`rounded-lg border p-3.5 ${
                    entry.superRareId
                      ? 'border-[#D99B26]/55 bg-[#1B2430]'
                      : 'border-white/10 bg-[#18202B]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#94A3B8]">
                        <span className="font-mono-num text-[#64748B]">
                          #{String(idx + 1).padStart(2, '0')}
                        </span>
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.sourceNote}</span>
                        {entry.normalTitleId !== 'none' && (() => {
                          const nt = NORMAL_TITLES.find((t) => t.id === entry.normalTitleId);
                          return nt ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num text-[#CBD5E1]">
                                +{nt.plusMult.toFixed(2)}倍 / -{nt.minusMult.toFixed(2)}倍
                              </span>
                            </>
                          ) : null;
                        })()}
                        {disabledCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-rose-400">
                              重複無効 {disabledCount}件
                            </span>
                          </>
                        )}
                      </div>
                      <p
                        className={`mt-0.5 text-sm font-semibold ${
                          entry.superRareId ? 'text-[#FDE68A]' : 'text-[#F8FAFC]'
                        }`}
                      >
                        {getEntryDisplayName(entry, itemMap, pandoraSignatures)}
                        {isPandora && (
                          <span className="ml-2 text-[10px] font-semibold text-[#FDE68A]">
                            †パンドラ×1.5
                          </span>
                        )}
                        {isCustom && (
                          <span className="ml-2 text-[10px] font-semibold text-sky-300">追加</span>
                        )}
                        {!isCustom && isOverridden && (
                          <span className="ml-2 text-[10px] font-semibold text-[#34D399]">編集済</span>
                        )}
                        {!isCustom && !isOverridden && item.isEstimated && (
                          <span className="ml-2 text-[10px] font-semibold text-[#FDE68A]">暫定</span>
                        )}
                      </p>
                      {statLine && (
                        <p className="font-mono-num mt-1 text-[11px] text-[#CBD5E1]">
                          {statLine}
                        </p>
                      )}
                      {slotOccs.length > 0 && (
                        <div className="font-mono-num mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-relaxed">
                          {slotOccs.map((occ, sIdx) => (
                            <span
                              key={`${occ.label}_${sIdx}`}
                              title={
                                occ.isDuplicate && occ.firstSourceName
                                  ? `重複無効（既に有効: ${occ.firstSourceName}）`
                                  : '有効'
                              }
                              className={
                                occ.isDuplicate
                                  ? 'text-rose-300/75 line-through'
                                  : 'text-[#E5AA38]'
                              }
                            >
                              {occ.label}
                              {occ.isDuplicate && (
                                <span className="ml-0.5 inline-block font-sans text-[10px] no-underline text-rose-300">
                                  (無効)
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setEditorState({ isOpen: true, mode: 'edit', item })
                        }
                        title="この装備の数値・スキルを修正"
                        aria-label={`${item.name}を修正`}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:border-[#D99B26]/60 hover:text-[#FDE68A]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, -1)}
                        disabled={idx === 0}
                        aria-label="上へ移動"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 1)}
                        disabled={idx === equipped.length - 1}
                        aria-label="下へ移動"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemove(entry.instanceId)}
                        aria-label="外す"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:border-rose-400/50 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Real Title, Super Rare & Gem Mod selectors */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/5 pt-2.5 text-[11px]">
                    <label className="flex items-center gap-1.5 text-[#94A3B8]">
                      <span>称号</span>
                      <select
                        value={entry.normalTitleId}
                        onChange={(e) => {
                          onUpdateDraft({
                            equipped: equipped.map((x) =>
                              x.instanceId === entry.instanceId
                                ? { ...x, normalTitleId: e.target.value }
                                : x
                            ),
                          });
                          playTitleSound();
                        }}
                        className="cursor-pointer rounded border border-white/15 bg-[#0E1319] px-2 py-1 text-xs text-[#F1F5F9]"
                      >
                        {NORMAL_TITLES.map((nt) => (
                          <option key={nt.id} value={nt.id}>
                            {nt.name} (×{nt.plusMult.toFixed(2)})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex items-center gap-1.5 text-[#D99B26]">
                      <span>超レア</span>
                      <select
                        value={entry.superRareId ?? ''}
                        onChange={(e) => {
                          const val = e.target.value === '' ? null : e.target.value;
                          onUpdateDraft({
                            equipped: equipped.map((x) =>
                              x.instanceId === entry.instanceId ? { ...x, superRareId: val } : x
                            ),
                          });
                          if (val) playSuperRareSound();
                          else playUnequipSound();
                        }}
                        aria-label="超レア称号（図鑑番号順）"
                        className="max-w-[210px] cursor-pointer rounded border border-[#D99B26]/40 bg-[#0E1319] px-2 py-1 text-xs text-[#FDE68A]"
                      >
                        <option value="">なし</option>
                        {SUPER_RARE_TITLES.map((sr) => (
                          <option key={sr.id} value={sr.id}>
                            No.{sr.no} {sr.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    {!item.isGem && (
                      <div className="flex items-center gap-1.5 text-[#94A3B8]">
                        <span>宝石改造</span>
                        <button
                          type="button"
                          onClick={() => setGemPickerEntryId(entry.instanceId)}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors ${
                            entry.gemModId
                              ? 'border-[#34D399]/40 bg-[#0E1319] text-[#6EE7B7] hover:border-[#34D399]/70'
                              : 'border-white/15 bg-[#0E1319] text-[#CBD5E1] hover:border-[#D99B26]/60 hover:text-[#FDE68A]'
                          }`}
                        >
                          <Sparkles className="h-3 w-3 shrink-0" />
                          <span>
                            {entry.gemModId
                              ? gemItems.find((g) => g.id === entry.gemModId)?.name ?? '不明'
                              : '絞り込んで選択'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {equipped.length === 0 && (
              <div className="rounded-lg border border-dashed border-white/15 py-12 text-center text-sm text-[#94A3B8]">
                右側の装備一覧から追加するか、上部の参考構成を読み込んでください。
              </div>
            )}
          </div>
          <p className="mt-4 shrink-0 text-[11px] text-[#64748B]">
            ※ゲーム内仕様メモ：超レア称号が付いた宝石を「宝石改造」の素材に使うと超レアごと消滅するためご注意ください。
          </p>
        </section>

        {/* Right Column: Verified Equipment Catalog Picker */}
        <section className="flex flex-col rounded-xl border border-white/10 bg-[#151C25] p-5 lg:sticky lg:top-20 lg:h-[calc(100dvh-6rem)]">
          <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
              装備品を追加
            </h2>
            <button
              type="button"
              onClick={() => setEditorState({ isOpen: true, mode: 'create', item: null })}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#D99B26]/50 bg-[#D99B26]/15 px-2.5 py-1 text-[11px] font-medium text-[#FDE68A] hover:bg-[#D99B26]/25"
            >
              <Plus className="h-3 w-3" />
              <span>未登録を追加</span>
            </button>
          </div>

          <label className="relative mb-2.5 flex shrink-0 items-center">
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="装備名・スキル（例: 獲得 / 物理）"
              className="w-full rounded-md border border-white/10 bg-[#0E1319] py-1.5 pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B]"
            />
          </label>

          <div className="mb-3 flex shrink-0 flex-wrap gap-1.5 pb-1.5">
            {(['すべて', ...ITEM_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${
                  category === cat
                    ? 'bg-[#D99B26] text-[#0E1319]'
                    : 'bg-[#1B2430] text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {catalogItems.map((item) => {
              const statText = formatStatBadges(item.stats);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleEquip(item.id)}
                  className="flex w-full cursor-pointer items-start justify-between gap-2.5 rounded-lg border border-white/10 bg-[#18202B] p-3 text-left transition-colors hover:border-[#D99B26]/55 hover:bg-[#1E2836]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-[#94A3B8]">
                      {item.category} · {item.sourceNote}
                    </p>
                    <p className="mt-0.5 truncate text-sm font-medium text-[#F8FAFC]">
                      {item.name}
                      {customIds.has(item.id) && (
                        <span className="ml-1.5 text-[10px] font-semibold text-sky-300">追加</span>
                      )}
                      {!customIds.has(item.id) && overrideIds.has(item.id) && (
                        <span className="ml-1.5 text-[10px] font-semibold text-[#34D399]">編集済</span>
                      )}
                      {!customIds.has(item.id) && !overrideIds.has(item.id) && item.isEstimated && (
                        <span className="ml-1.5 text-[10px] font-semibold text-[#FDE68A]">暫定</span>
                      )}
                    </p>
                    {statText && (
                      <p className="font-mono-num mt-0.5 text-[11px] text-[#CBD5E1]">
                        {statText}
                      </p>
                    )}
                    {item.skills.length > 0 && (
                      <p className="font-mono-num mt-0.5 text-[11px] text-[#E5AA38]">
                        {item.skills.map((s) => s.label).join(' · ')}
                      </p>
                    )}
                  </div>
                  <span className="mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#D99B26]/20 text-[#E5AA38]">
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <GemPickerModal
        isOpen={gemPickerEntry !== null}
        targetName={gemPickerEntry ? itemMap[gemPickerEntry.itemId]?.name ?? '装備' : ''}
        normalTitleId={gemPickerEntry?.normalTitleId ?? 'none'}
        superRareId={gemPickerEntry?.superRareId ?? null}
        targetCategory={gemPickerEntry ? itemMap[gemPickerEntry.itemId]?.category : undefined}
        currentGemId={gemPickerEntry?.gemModId ?? null}
        onSelect={(gemId) => {
          if (!gemPickerEntry) return;
          onUpdateDraft({
            equipped: equipped.map((x) =>
              x.instanceId === gemPickerEntry.instanceId ? { ...x, gemModId: gemId } : x
            ),
          });
          if (gemId) playTitleSound();
          else playUnequipSound();
        }}
        onClose={() => setGemPickerEntryId(null)}
      />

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
            if (equipped.length < maxSlots) {
              onUpdateDraft({
                equipped: [
                  ...equipped,
                  {
                    instanceId: makeUid(),
                    itemId: created.id,
                    normalTitleId: 'none',
                    superRareId: null,
                    gemModId: null,
                  },
                ],
              });
              playEquipSound();
              setNotice(`「${created.name}」を追加して装備しました`);
            } else {
              playTitleSound();
              setNotice(`「${created.name}」を追加しました（枠上限のため未装備）`);
            }
          } else {
            saveOverride(payload as EquipmentItem);
            playTitleSound();
            setNotice(`「${payload.name}」を修正し、合計値を再計算しました`);
          }
        }}
        onReset={(id) => {
          resetItem(id);
          setNotice('装備データを初期値に戻しました');
        }}
        onDelete={(id) => {
          deleteCustomItem(id);
          onUpdateDraft({ equipped: equipped.filter((e) => e.itemId !== id) });
          setNotice('追加装備を削除し、スロットからも外しました');
        }}
        onClose={() => setEditorState((prev) => ({ ...prev, isOpen: false }))}
      />

      <TransferImportModal
        isOpen={importOpen}
        mode="builder"
        existingBuildNames={savedBuilds.map((b) => b.name)}
        existingPartyNames={[]}
        onClose={() => setImportOpen(false)}
        onImportCharacter={handleImportCharacter}
        onImportParty={() => undefined}
      />
    </main>
  );
}
