// 冒険者ギルド物語2 装備パズル
//
// Standalone Vite app. Drafts, saved builds, parties and item edits persist in
// localStorage (same keys as the original app), so existing browser data
// keeps loading.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BuilderView } from './components/BuilderView';
import { CatalogView } from './components/CatalogView';
import { DungeonView } from './components/DungeonView';
import { Header, type SaveStatus } from './components/Header';
import { InventoryView } from './components/InventoryView';
import { PartyView } from './components/PartyView';
import { SchedulerView } from './components/SchedulerView';
import { TitlesView } from './components/TitlesView';
import { LOADOUT_TEMPLATES } from './data/catalog';
import type {
  AppView,
  CharacterSex,
  EquippedEntry,
  ItemRegistryData,
  LoadoutTemplate,
  SavedBuild,
  SavedParty,
  VerifiedStats,
} from './types';
import type { PandoraStore } from './types/pandora';
import { ItemRegistryProvider } from './utils/itemRegistry';
import {
  compactPandoraEntries,
  emptyPandoraStore,
  loadPandoraStore,
  pandoraSignatureSet,
  savePandoraStore,
} from './utils/pandoraStorage';
import {
  loadActiveDraft,
  loadItemRegistry,
  loadSavedBuilds,
  loadSavedParties,
  saveActiveDraft,
  saveItemRegistry,
  saveSavedBuilds,
  saveSavedParties,
  type ActiveDraft,
} from './utils/storage';

let initUid = 1;
const makeInitEntries = (list: Omit<EquippedEntry, 'instanceId'>[]): EquippedEntry[] =>
  list.map((e) => ({ ...e, instanceId: `init_${++initUid}` }));

const DEFAULT_TEMPLATE: LoadoutTemplate = LOADOUT_TEMPLATES[0] ?? {
  id: 'fallback',
  name: '',
  summary: '',
  raceId: 'human',
  mainClassId: 'warrior',
  subClassId: 'none',
  personalityId: 'none',
  level: 200,
  slotOffset: 0,
  equipped: [],
};

export default function App() {
  const [view, setView] = useState<AppView>('builder');
  const [savedBuilds, setSavedBuilds] = useState<SavedBuild[]>(() => loadSavedBuilds());
  const [savedParties, setSavedParties] = useState<SavedParty[]>(() => loadSavedParties());
  // パンドラボックスは全体設定として分離ストアに保存する（旧データに無ければ空）
  const [pandoraStore, setPandoraStore] = useState<PandoraStore>(
    () => loadPandoraStore() ?? emptyPandoraStore()
  );
  const pandoraSignatures = useMemo(
    () => pandoraSignatureSet(pandoraStore),
    [pandoraStore]
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  // Read the stored draft / registry once on mount; later edits never get
  // reset by a reload of the same values.
  const initialDraft = useMemo(() => loadActiveDraft(), []);
  const initialRegistry = useMemo(() => loadItemRegistry(), []);

  const [npcId, setNpcId] = useState<string | null>(initialDraft?.npcId ?? null);
  const [npcFormId, setNpcFormId] = useState<string | null>(initialDraft?.npcFormId ?? null);
  const [raceId, setRaceId] = useState(initialDraft?.raceId ?? DEFAULT_TEMPLATE.raceId);
  const [mainClassId, setMainClassId] = useState(
    initialDraft?.mainClassId ?? DEFAULT_TEMPLATE.mainClassId
  );
  const [subClassId, setSubClassId] = useState(
    initialDraft?.subClassId ?? DEFAULT_TEMPLATE.subClassId
  );
  const [personalityId, setPersonalityId] = useState(
    initialDraft?.personalityId ?? DEFAULT_TEMPLATE.personalityId
  );
  const [sex, setSex] = useState<CharacterSex>(initialDraft?.sex ?? DEFAULT_TEMPLATE.sex ?? 'male');
  const [personality2Id, setPersonality2Id] = useState(
    initialDraft?.personality2Id ?? DEFAULT_TEMPLATE.personality2Id ?? 'none'
  );
  const [coreId, setCoreId] = useState<string | null>(initialDraft?.coreId ?? null);
  const [coreNormalTitleId, setCoreNormalTitleId] = useState(
    initialDraft?.coreNormalTitleId ?? 'none'
  );
  const [coreSuperRareId, setCoreSuperRareId] = useState<string | null>(
    initialDraft?.coreSuperRareId ?? null
  );
  const [coreGemModId, setCoreGemModId] = useState<string | null>(
    initialDraft?.coreGemModId ?? null
  );
  const [level, setLevel] = useState(initialDraft?.level ?? DEFAULT_TEMPLATE.level);
  const [slotOffset, setSlotOffset] = useState(
    initialDraft?.slotOffset ?? DEFAULT_TEMPLATE.slotOffset
  );
  const [baseStats, setBaseStats] = useState<VerifiedStats>(initialDraft?.baseStats ?? {});
  const [equipped, setEquipped] = useState<EquippedEntry[]>(
    initialDraft?.equipped ?? makeInitEntries(DEFAULT_TEMPLATE.equipped)
  );
  const [editingBuildId, setEditingBuildId] = useState<string | null>(
    initialDraft?.editingBuildId ?? null
  );

  // --- localStorage persistence ---
  useEffect(() => {
    const ok = saveActiveDraft({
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
      editingBuildId,
    });
    setSaveStatus(ok ? 'saved' : 'error');
  }, [npcId, npcFormId, raceId, sex, personality2Id, coreId, coreNormalTitleId, coreSuperRareId, coreGemModId, mainClassId, subClassId, personalityId, level, slotOffset, baseStats, equipped, editingBuildId]);

  const handleRegistryChange = useCallback((registry: ItemRegistryData) => {
    setSaveStatus(saveItemRegistry(registry) ? 'saved' : 'error');
  }, []);

  function handleUpdateDraft(patch: {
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
  }) {
    if (patch.npcId !== undefined) setNpcId(patch.npcId);
    if (patch.npcFormId !== undefined) setNpcFormId(patch.npcFormId);
    if (patch.raceId !== undefined) setRaceId(patch.raceId);
    if (patch.sex !== undefined) setSex(patch.sex);
    if (patch.personality2Id !== undefined) setPersonality2Id(patch.personality2Id);
    if (patch.coreId !== undefined) setCoreId(patch.coreId);
    if (patch.coreNormalTitleId !== undefined) setCoreNormalTitleId(patch.coreNormalTitleId);
    if (patch.coreSuperRareId !== undefined) setCoreSuperRareId(patch.coreSuperRareId);
    if (patch.coreGemModId !== undefined) setCoreGemModId(patch.coreGemModId);
    if (patch.mainClassId !== undefined) setMainClassId(patch.mainClassId);
    if (patch.subClassId !== undefined) setSubClassId(patch.subClassId);
    if (patch.personalityId !== undefined) setPersonalityId(patch.personalityId);
    if (patch.level !== undefined) setLevel(patch.level);
    if (patch.slotOffset !== undefined) setSlotOffset(patch.slotOffset);
    if (patch.baseStats !== undefined) setBaseStats(patch.baseStats);
    if (patch.equipped !== undefined) setEquipped(patch.equipped);
    if (patch.editingBuildId !== undefined) setEditingBuildId(patch.editingBuildId);
  }

  function handleResetDraft() {
    setNpcId(null);
    setNpcFormId(null);
    setRaceId('human');
    setSex('male');
    setPersonality2Id('none');
    setCoreId(null);
    setCoreNormalTitleId('none');
    setCoreSuperRareId(null);
    setCoreGemModId(null);
    setMainClassId('warrior');
    setSubClassId('none');
    setPersonalityId('none');
    setLevel(200);
    setSlotOffset(0);
    setBaseStats({});
    setEquipped([]);
    setEditingBuildId(null);
    setView('builder');
  }

  function handleSaveBuilds(builds: SavedBuild[]) {
    setSavedBuilds(builds);
    setSaveStatus(saveSavedBuilds(builds) ? 'saved' : 'error');
  }

  function handleSaveParties(parties: SavedParty[]) {
    setSavedParties(parties);
    setSaveStatus(saveSavedParties(parties) ? 'saved' : 'error');
  }

  function handleSavePandora(store: PandoraStore) {
    // 疎配列・null を状態にも残さないよう詰めてから保持・保存する
    const compacted: PandoraStore = { version: 1, entries: compactPandoraEntries(store.entries) };
    setPandoraStore(compacted);
    setSaveStatus(savePandoraStore(compacted) ? 'saved' : 'error');
  }

  function handleEditPartyMember(build: SavedBuild) {
    handleUpdateDraft({
      npcId: build.npcId ?? null,
      npcFormId: build.npcFormId ?? null,
      raceId: build.raceId,
      sex: build.sex ?? 'male',
      personality2Id: build.personality2Id ?? 'none',
      coreId: build.coreId ?? null,
      coreNormalTitleId: build.coreNormalTitleId ?? 'none',
      coreSuperRareId: build.coreSuperRareId ?? null,
      coreGemModId: build.coreGemModId ?? null,
      mainClassId: build.mainClassId,
      subClassId: build.subClassId,
      personalityId: build.personalityId,
      level: build.level,
      slotOffset: build.slotOffset,
      baseStats: build.baseStats ?? {},
      equipped: build.equipped.map((entry) => ({ ...entry })),
      editingBuildId: build.id,
    });
    setView('builder');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const currentDraft: ActiveDraft = {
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
    editingBuildId,
  };

  return (
    <ItemRegistryProvider
      initialRegistry={initialRegistry}
      onRegistryChange={handleRegistryChange}
    >
      <div className="min-h-screen bg-[#0E1319] text-[#E6EBF1]">
        <Header
          currentView={view}
          onNavigate={setView}
          onResetDraft={handleResetDraft}
          saveStatus={saveStatus}
        />

        {view === 'builder' && (
          <BuilderView
            npcId={npcId}
            npcFormId={npcFormId}
            raceId={raceId}
            sex={sex}
            personality2Id={personality2Id}
            coreId={coreId}
            coreNormalTitleId={coreNormalTitleId}
            coreSuperRareId={coreSuperRareId}
            coreGemModId={coreGemModId}
            mainClassId={mainClassId}
            subClassId={subClassId}
            personalityId={personalityId}
            level={level}
            slotOffset={slotOffset}
            baseStats={baseStats}
            equipped={equipped}
            savedBuilds={savedBuilds}
            pandoraSignatures={pandoraSignatures}
            editingBuildId={editingBuildId}
            onUpdateDraft={handleUpdateDraft}
            onSaveBuilds={handleSaveBuilds}
          />
        )}

        {view === 'party' && (
          <PartyView
            parties={savedParties}
            savedBuilds={savedBuilds}
            pandoraSignatures={pandoraSignatures}
            currentDraft={currentDraft}
            onSaveParties={handleSaveParties}
            onSaveBuilds={handleSaveBuilds}
            onEditMember={handleEditPartyMember}
          />
        )}

        {view === 'inventory' && (
          <InventoryView
            savedBuilds={savedBuilds}
            savedParties={savedParties}
            pandoraStore={pandoraStore}
            onSavePandora={handleSavePandora}
          />
        )}

        {view === 'dungeon' && <DungeonView />}

        {view === 'scheduler' && <SchedulerView savedParties={savedParties} savedBuilds={savedBuilds} />}

        {view === 'titles' && <TitlesView />}

        {view === 'catalog' && <CatalogView />}

        <footer className="mt-4 border-t border-white/10 px-4 py-3 text-center text-[11px] leading-relaxed text-[#64748B]">
          冒険者ギルド物語2 装備パズル — 編成・保存ビルド・PT編成・装備編集データはこのブラウザのlocalStorageに自動保存されます。暫定値・未収録装備は各画面の「編集」「追加」から修正できます。
        </footer>
      </div>
    </ItemRegistryProvider>
  );
}
