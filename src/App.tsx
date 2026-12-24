import { useEffect, useState } from 'react';
import { BuilderView } from './components/BuilderView';
import { CatalogView } from './components/CatalogView';
import { Header } from './components/Header';
import { TitlesView } from './components/TitlesView';
import { LOADOUT_TEMPLATES } from './data/catalog';
import type { AppView, EquippedEntry, SavedBuild, VerifiedStats } from './types';
import { ItemRegistryProvider } from './utils/itemRegistry';
import {
  loadActiveDraft,
  loadSavedBuilds,
  saveActiveDraft,
  saveBuildList,
} from './utils/storage';

let initUid = 1;
const makeInitEntries = (list: Omit<EquippedEntry, 'instanceId'>[]): EquippedEntry[] =>
  list.map((e) => ({ ...e, instanceId: `init_${++initUid}` }));

const DEFAULT_TEMPLATE = LOADOUT_TEMPLATES[0];

export default function App() {
  const [view, setView] = useState<AppView>('builder');
  const [savedBuilds, setSavedBuilds] = useState<SavedBuild[]>(() => loadSavedBuilds());

  const initialDraft = loadActiveDraft();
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
  const [level, setLevel] = useState(initialDraft?.level ?? DEFAULT_TEMPLATE.level);
  const [slotOffset, setSlotOffset] = useState(
    initialDraft?.slotOffset ?? DEFAULT_TEMPLATE.slotOffset
  );
  const [baseStats, setBaseStats] = useState<VerifiedStats>(initialDraft?.baseStats ?? {});
  const [equipped, setEquipped] = useState<EquippedEntry[]>(
    initialDraft?.equipped ?? makeInitEntries(DEFAULT_TEMPLATE.equipped)
  );

  useEffect(() => {
    saveActiveDraft({
      raceId,
      mainClassId,
      subClassId,
      personalityId,
      level,
      slotOffset,
      baseStats,
      equipped,
    });
  }, [raceId, mainClassId, subClassId, personalityId, level, slotOffset, baseStats, equipped]);

  function handleUpdateDraft(patch: {
    raceId?: string;
    mainClassId?: string;
    subClassId?: string;
    personalityId?: string;
    level?: number;
    slotOffset?: number;
    baseStats?: VerifiedStats;
    equipped?: EquippedEntry[];
  }) {
    if (patch.raceId !== undefined) setRaceId(patch.raceId);
    if (patch.mainClassId !== undefined) setMainClassId(patch.mainClassId);
    if (patch.subClassId !== undefined) setSubClassId(patch.subClassId);
    if (patch.personalityId !== undefined) setPersonalityId(patch.personalityId);
    if (patch.level !== undefined) setLevel(patch.level);
    if (patch.slotOffset !== undefined) setSlotOffset(patch.slotOffset);
    if (patch.baseStats !== undefined) setBaseStats(patch.baseStats);
    if (patch.equipped !== undefined) setEquipped(patch.equipped);
  }

  function handleResetDraft() {
    setRaceId('human');
    setMainClassId('warrior');
    setSubClassId('none');
    setPersonalityId('none');
    setLevel(200);
    setSlotOffset(0);
    setBaseStats({});
    setEquipped([]);
    setView('builder');
  }

  function handleSaveBuilds(builds: SavedBuild[]) {
    setSavedBuilds(builds);
    saveBuildList(builds);
  }

  return (
    <ItemRegistryProvider>
      <div className="min-h-screen bg-[#0E1319] text-[#E6EBF1]">
        <Header
          currentView={view}
          onNavigate={setView}
          onResetDraft={handleResetDraft}
        />

        {view === 'builder' && (
          <BuilderView
            raceId={raceId}
            mainClassId={mainClassId}
            subClassId={subClassId}
            personalityId={personalityId}
            level={level}
            slotOffset={slotOffset}
            baseStats={baseStats}
            equipped={equipped}
            savedBuilds={savedBuilds}
            onUpdateDraft={handleUpdateDraft}
            onSaveBuilds={handleSaveBuilds}
          />
        )}

        {view === 'titles' && <TitlesView />}

        {view === 'catalog' && <CatalogView />}

        <footer className="mt-16 border-t border-white/10 py-6 text-center text-xs text-[#64748B]">
          冒険者ギルド物語2 装備パズル — 編成・装備編集データはブラウザに自動保存されます。暫定値・未収録装備は各画面の「編集」「追加」から修正できます。
        </footer>
      </div>
    </ItemRegistryProvider>
  );
}
