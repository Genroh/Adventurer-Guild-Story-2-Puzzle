import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ClipboardPaste,
  Copy,
  Pencil,
  Plus,
  Save,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  CLASS_MAP,
  RACE_MAP,
  VERIFIED_STAT_LABELS,
  effectiveMainClassId,
  normalizeClassId,
} from '../data/catalog';
import { resolveCore } from '../data/cores';
import { resolveNpc } from '../data/npcs';
import type { PuzzleAnalysis, SavedBuild, SavedParty, VerifiedStats } from '../types';
import {
  analyzeLoadout,
  getEntryDisplayName,
  partyTimeShortenFactor,
} from '../utils/calculator';
import { useItemRegistry } from '../utils/itemRegistry';
import {
  encodePartyText,
  equippedEntriesFromTransfer,
  transferBuildFromSaved,
  type TransferBuildData,
} from '../utils/transfer';
import { TransferImportModal } from './TransferImportModal';
import { BattleSimPanel } from './BattleSimPanel';
import type { BattleAllyInput } from '../utils/battleSim';
import { PARTY_SIZE, type ActiveDraft } from '../utils/storage';
import { playErrorSound, playSuperRareSound, playTitleSound, playUnequipSound } from '../utils/sound';

interface PartyViewProps {
  parties: SavedParty[];
  savedBuilds: SavedBuild[];
  /** パンドラボックス登録済みシグネチャ（完全一致装備は†表示・戦闘能力値1.5倍） */
  pandoraSignatures: ReadonlySet<string>;
  currentDraft: ActiveDraft;
  onSaveParties: (parties: SavedParty[]) => void;
  onSaveBuilds: (builds: SavedBuild[]) => void;
  onEditMember: (build: SavedBuild) => void;
}

interface MemberSlot {
  index: number;
  buildId: string | null;
  build: SavedBuild | null;
  analysis: PuzzleAnalysis | null;
  missing: boolean;
}

let uid = 1;
const makeUid = (prefix: string) => `${prefix}_${Date.now()}_${++uid}`;

function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('ja-JP');
}

function formatAverage(value: number): string {
  return Number.isInteger(value)
    ? value.toLocaleString('ja-JP')
    : value.toLocaleString('ja-JP', { maximumFractionDigits: 1 });
}

function buildSummary(build: SavedBuild): string {
  const race = RACE_MAP[build.raceId]?.name ?? build.raceId;
  const mainClass =
    CLASS_MAP[effectiveMainClassId(build.mainClassId, build.subClassId)]?.name ?? build.mainClassId;
  const npc = resolveNpc(build.npcId, build.npcFormId);
  const prefix = npc ? `固有NPC ${npc.npc.name} · ` : '';
  const core =
    build.raceId === 'homunculus' && !npc ? resolveCore(build.coreId) : undefined;
  return `${prefix}${race}${core ? `「${core.name}」` : ''} / ${mainClass} Lv${build.level} · ${build.equipped.length}枠`;
}

interface StatRow {
  key: keyof VerifiedStats | 'additionalDamage';
  label: string;
  unit: string;
  /** 合計に意味がある項目だけ true（割合・上限系は合計しない） */
  showTotal: boolean;
  group: '基本能力値' | '戦闘能力値';
}

const STAT_ROWS: StatRow[] = [
  ...(['str', 'wis', 'spr', 'vit', 'agi', 'luk'] as const).map(
    (key): StatRow => ({
      key,
      label: VERIFIED_STAT_LABELS[key].label,
      unit: VERIFIED_STAT_LABELS[key].unit,
      showTotal: false,
      group: '基本能力値',
    })
  ),
  { key: 'hp', label: '最大HP', unit: '', showTotal: true, group: '戦闘能力値' },
  { key: 'atk', label: '攻撃力', unit: '', showTotal: true, group: '戦闘能力値' },
  { key: 'hitPct', label: '命中精度', unit: '%', showTotal: false, group: '戦闘能力値' },
  { key: 'critPct', label: '必殺率', unit: '%', showTotal: false, group: '戦闘能力値' },
  { key: 'hits', label: '攻撃回数', unit: '回', showTotal: true, group: '戦闘能力値' },
  { key: 'def', label: '防御力', unit: '', showTotal: false, group: '戦闘能力値' },
  { key: 'eva', label: '回避能力', unit: '', showTotal: false, group: '戦闘能力値' },
  { key: 'mag', label: '魔法攻撃力', unit: '', showTotal: true, group: '戦闘能力値' },
  { key: 'heal', label: '魔法回復量', unit: '', showTotal: true, group: '戦闘能力値' },
  { key: 'mdef', label: '魔法防御力', unit: '', showTotal: false, group: '戦闘能力値' },
  { key: 'trap', label: '罠解除能力', unit: '', showTotal: false, group: '戦闘能力値' },
  { key: 'additionalDamage', label: '追加ダメージ', unit: '', showTotal: true, group: '戦闘能力値' },
];

function statValue(member: MemberSlot, key: StatRow['key']): number | null {
  if (!member.analysis) return null;
  if (key === 'additionalDamage') return member.analysis.additionalDamage.final;
  return member.analysis.stats[key];
}

interface RoleResult {
  strength: 0 | 1 | 2;
  evidence: string;
}

interface RoleDef {
  id: string;
  label: string;
  description: string;
  evaluate: (member: MemberSlot) => RoleResult;
}

const SUPPORT_SKILL_RE = /全体回復|蘇生|結界|魔法支援|保護|ブレス増幅|反射回復|回復能力/;

const ROLE_DEFS: RoleDef[] = [
  {
    id: 'physical',
    label: '物理攻撃',
    description: '攻撃力と攻撃威力から推定',
    evaluate: (m) => {
      const a = m.analysis;
      if (!a) return { strength: 0, evidence: '' };
      const strength = a.stats.atk >= 5000 || a.atkAmpPct >= 80 ? 2 : a.stats.atk >= 2500 || a.atkAmpPct >= 40 ? 1 : 0;
      return { strength, evidence: `攻撃力${formatNumber(a.stats.atk)} / 攻撃威力+${a.atkAmpPct}%` };
    },
  },
  {
    id: 'magic',
    label: '魔法攻撃',
    description: '魔法攻撃力と魔法威力から推定',
    evaluate: (m) => {
      const a = m.analysis;
      if (!a) return { strength: 0, evidence: '' };
      const strength = a.stats.mag >= 4000 || a.magAmpPct >= 80 ? 2 : a.stats.mag >= 2000 || a.magAmpPct >= 40 ? 1 : 0;
      return { strength, evidence: `魔法攻撃力${formatNumber(a.stats.mag)} / 魔法威力+${a.magAmpPct}%` };
    },
  },
  {
    id: 'heal',
    label: '回復',
    description: '魔法回復量と回復系スキルから推定',
    evaluate: (m) => {
      const a = m.analysis;
      if (!a) return { strength: 0, evidence: '' };
      const hasRecoverySkill = a.activeSkills.some((s) => /全体回復|回復能力|蘇生/.test(s.label));
      const strength = a.stats.heal >= 4000 ? 2 : a.stats.heal >= 1800 || hasRecoverySkill ? 1 : 0;
      return { strength, evidence: `魔法回復量${formatNumber(a.stats.heal)}${hasRecoverySkill ? ' / 回復系スキルあり' : ''}` };
    },
  },
  {
    id: 'tank',
    label: '防御・耐久',
    description: '最大HP・防御力・物理軽減から推定',
    evaluate: (m) => {
      const a = m.analysis;
      if (!a) return { strength: 0, evidence: '' };
      const strength =
        (a.stats.hp >= 15000 && a.stats.def >= 3000) || a.physCutPct >= 60
          ? 2
          : a.stats.hp >= 9000 || a.stats.def >= 3000 || a.physCutPct >= 40
            ? 1
            : 0;
      return {
        strength,
        evidence: `HP${formatNumber(a.stats.hp)} / 防御力${formatNumber(a.stats.def)} / 物理軽減-${a.physCutPct}%`,
      };
    },
  },
  {
    id: 'evasion',
    label: '回避',
    description: '回避能力から推定',
    evaluate: (m) => {
      const a = m.analysis;
      if (!a) return { strength: 0, evidence: '' };
      const strength = a.stats.eva >= 6000 ? 2 : a.stats.eva >= 3000 ? 1 : 0;
      return { strength, evidence: `回避能力${formatNumber(a.stats.eva)}` };
    },
  },
  {
    id: 'trap',
    label: '罠解除',
    description: '罠解除能力から推定（最高値のメンバーが重要）',
    evaluate: (m) => {
      const a = m.analysis;
      if (!a) return { strength: 0, evidence: '' };
      const strength = a.stats.trap >= 900 ? 2 : a.stats.trap >= 450 ? 1 : 0;
      return { strength, evidence: `罠解除${formatNumber(a.stats.trap)}` };
    },
  },
  {
    id: 'crit',
    label: '必殺',
    description: '必殺率と必殺威力から推定',
    evaluate: (m) => {
      const a = m.analysis;
      if (!a) return { strength: 0, evidence: '' };
      const strength = a.stats.critPct >= 70 || a.critAmpPct >= 80 ? 2 : a.stats.critPct >= 40 || a.critAmpPct >= 40 ? 1 : 0;
      return { strength, evidence: `必殺率${a.stats.critPct}% / 必殺威力+${a.critAmpPct}%` };
    },
  },
  {
    id: 'treasure',
    label: 'トレハン・獲得',
    description: 'アイテム獲得・倍増・称号付与から推定',
    evaluate: (m) => {
      const a = m.analysis;
      if (!a) return { strength: 0, evidence: '' };
      const strength =
        a.lootAddPct >= 100 || a.lootMultFactor >= 1.5
          ? 2
          : a.lootAddPct >= 40 || a.lootMultFactor > 1.1 || a.titleAddPct >= 40
            ? 1
            : 0;
      return {
        strength,
        evidence: `獲得+${a.lootAddPct}% / 倍増×${a.lootMultFactor.toFixed(2)} / 称号付与+${a.titleAddPct}%`,
      };
    },
  },
  {
    id: 'support',
    label: '支援・バフ',
    description: '結界・蘇生・全体回復などの有効スキルから推定',
    evaluate: (m) => {
      const a = m.analysis;
      if (!a) return { strength: 0, evidence: '' };
      const skills = a.activeSkills.filter((s) => SUPPORT_SKILL_RE.test(s.label));
      const strength = skills.length >= 2 ? 2 : skills.length >= 1 ? 1 : 0;
      return {
        strength,
        evidence: skills.length > 0 ? skills.slice(0, 3).map((s) => s.label).join('、') : '該当スキルなし',
      };
    },
  },
  {
    id: 'growth',
    label: '育成・経験値',
    description: '経験値・GP・成長倍率から推定',
    evaluate: (m) => {
      const a = m.analysis;
      if (!a) return { strength: 0, evidence: '' };
      const strength =
        a.expAddPct >= 100 || a.expMultFactor >= 1.8 || a.growthMult >= 1.5
          ? 2
          : a.expAddPct >= 40 || a.expMultFactor > 1.2 || a.gpAddPct >= 40 || a.growthMult > 1.1
            ? 1
            : 0;
      return {
        strength,
        evidence: `経験値+${a.expAddPct}% ×${a.expMultFactor.toFixed(2)} / GP+${a.gpAddPct}% / 成長×${a.growthMult.toFixed(2)}`,
      };
    },
  },
];

interface SkillAggregateRow {
  label: string;
  note: string;
  value: (a: PuzzleAnalysis) => number;
  format: (v: number) => string;
  isActive: (v: number) => boolean;
}

const SKILL_AGGREGATE_ROWS: SkillAggregateRow[] = [
  { label: '物理ダメージ軽減', note: '個人の被ダメージ軽減', value: (a) => a.physCutPct, format: (v) => `-${formatAverage(v)}%`, isActive: (v) => v > 0 },
  { label: '攻撃威力+', note: '個人の攻撃威力', value: (a) => a.atkAmpPct, format: (v) => `+${formatAverage(v)}%`, isActive: (v) => v > 0 },
  { label: '魔法威力+', note: '個人の魔法威力', value: (a) => a.magAmpPct, format: (v) => `+${formatAverage(v)}%`, isActive: (v) => v > 0 },
  { label: '必殺威力+', note: '個人の必殺威力', value: (a) => a.critAmpPct, format: (v) => `+${formatAverage(v)}%`, isActive: (v) => v > 0 },
  { label: 'ブレス威力+', note: '個人のブレス威力', value: (a) => a.breathAmpPct, format: (v) => `+${formatAverage(v)}%`, isActive: (v) => v > 0 },
  { label: 'アイテム獲得+', note: '個人の獲得補正', value: (a) => a.lootAddPct, format: (v) => `+${formatAverage(v)}%`, isActive: (v) => v > 0 },
  { label: 'アイテム獲得倍増', note: '個人の倍率', value: (a) => a.lootMultFactor, format: (v) => `×${v.toFixed(2)}`, isActive: (v) => v > 1.001 },
  { label: '称号付与+', note: '個人の称号付与補正', value: (a) => a.titleAddPct, format: (v) => `+${formatAverage(v)}%`, isActive: (v) => v > 0 },
  { label: '獲得経験値+', note: '個人の経験値補正', value: (a) => a.expAddPct, format: (v) => `+${formatAverage(v)}%`, isActive: (v) => v > 0 },
  { label: '経験値倍率', note: '個人の倍率', value: (a) => a.expMultFactor, format: (v) => `×${v.toFixed(2)}`, isActive: (v) => v > 1.001 },
  { label: '取得GP+', note: '個人のGP補正', value: (a) => a.gpAddPct, format: (v) => `+${formatAverage(v)}%`, isActive: (v) => v > 0 },
  { label: 'GP倍率', note: '個人の倍率', value: (a) => a.gpMultFactor, format: (v) => `×${v.toFixed(2)}`, isActive: (v) => v > 1.001 },
  { label: '成長倍率合成', note: '個人の成長倍率', value: (a) => a.growthMult, format: (v) => `×${v.toFixed(2)}`, isActive: (v) => v > 1.001 },
];

export function PartyView({
  parties,
  savedBuilds,
  pandoraSignatures,
  currentDraft,
  onSaveParties,
  onSaveBuilds,
  onEditMember,
}: PartyViewProps) {
  const { itemMap, overrideIds, customIds, addImportedCustomItems } = useItemRegistry();
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(parties[0]?.id ?? null);
  const [notice, setNotice] = useState<string | null>(null);
  const [currentBuildName, setCurrentBuildName] = useState('');
  const [confirmDeletePartyId, setConfirmDeletePartyId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (selectedPartyId && parties.some((p) => p.id === selectedPartyId)) return;
    setSelectedPartyId(parties[0]?.id ?? null);
  }, [parties, selectedPartyId]);

  const selectedParty = parties.find((p) => p.id === selectedPartyId) ?? parties[0] ?? null;
  const buildMap = useMemo(
    () => new Map(savedBuilds.map((build) => [build.id, build])),
    [savedBuilds]
  );

  const members = useMemo<MemberSlot[]>(() => {
    if (!selectedParty) return [];
    return Array.from({ length: PARTY_SIZE }, (_, index) => {
      const buildId = selectedParty.memberBuildIds[index] ?? null;
      const build = buildId ? buildMap.get(buildId) ?? null : null;
      const analysis = build
        ? analyzeLoadout(
            build.raceId,
            build.mainClassId,
            build.subClassId,
            build.personalityId,
            build.level,
            build.slotOffset,
            build.equipped,
            itemMap,
            build.baseStats ?? {},
            {
              sex: build.sex ?? 'male',
              personality2Id: build.personality2Id ?? 'none',
              npcId: build.npcId ?? null,
              npcFormId: build.npcFormId ?? null,
              pandoraSignatures,
              coreId: build.coreId ?? null,
              coreNormalTitleId: build.coreNormalTitleId ?? 'none',
              coreSuperRareId: build.coreSuperRareId ?? null,
              coreGemModId: build.coreGemModId ?? null,
            }
          )
        : null;
      return { index, buildId, build, analysis, missing: Boolean(buildId && !build) };
    });
  }, [selectedParty, buildMap, itemMap, pandoraSignatures]);

  const filledMembers = useMemo(() => members.filter((m) => m.build && m.analysis), [members]);
  const missingMembers = members.filter((m) => m.missing);

  const duplicateBuildIdsInParty = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of selectedParty?.memberBuildIds ?? []) {
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([id]) => id));
  }, [selectedParty]);

  const duplicateNpcIdsInParty = useMemo(() => {
    const counts = new Map<string, number>();
    for (const member of members) {
      const npcId = member.build?.npcId;
      if (npcId) counts.set(npcId, (counts.get(npcId) ?? 0) + 1);
    }
    return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([id]) => id));
  }, [members]);

  const otherPartyUsage = useMemo(() => {
    const usage = new Map<string, string[]>();
    for (const party of parties) {
      if (party.id === selectedParty?.id) continue;
      for (const buildId of party.memberBuildIds) {
        if (!buildId) continue;
        usage.set(buildId, [...(usage.get(buildId) ?? []), party.name]);
      }
    }
    return usage;
  }, [parties, selectedParty?.id]);

  const equipmentDuplicates = useMemo(() => {
    const byItem = new Map<
      string,
      {
        itemId: string;
        itemName: string;
        total: number;
        users: Map<string, { buildName: string; variants: string[] }>;
      }
    >();
    for (const member of filledMembers) {
      if (!member.build) continue;
      for (const entry of member.build.equipped) {
        const item = itemMap[entry.itemId];
        const itemName = item?.name ?? entry.itemId;
        const record = byItem.get(entry.itemId) ?? {
          itemId: entry.itemId,
          itemName,
          total: 0,
          users: new Map(),
        };
        record.total += 1;
        const gemName = entry.gemModId ? itemMap[entry.gemModId]?.name ?? entry.gemModId : null;
        const variant = `${getEntryDisplayName(entry, itemMap, pandoraSignatures)}${gemName ? `（宝石改造: ${gemName}）` : ''}`;
        const user = record.users.get(member.build.id) ?? { buildName: member.build.name, variants: [] };
        user.variants.push(variant);
        record.users.set(member.build.id, user);
        byItem.set(entry.itemId, record);
      }
    }
    return [...byItem.values()]
      .filter((record) => record.users.size >= 2)
      .sort((a, b) => b.total - a.total || a.itemName.localeCompare(b.itemName, 'ja'));
  }, [filledMembers, itemMap, pandoraSignatures]);

  const roleSummaries = useMemo(
    () =>
      ROLE_DEFS.map((role) => {
        const results = filledMembers
          .map((member) => ({ member, result: role.evaluate(member) }))
          .filter(({ result }) => result.strength > 0);
        const strongCount = results.filter(({ result }) => result.strength === 2).length;
        const status =
          filledMembers.length === 0
            ? '未編成'
            : results.length === 0
              ? '不足'
              : results.length >= 4
                ? '偏り・多め'
                : strongCount === 0
                  ? '薄い'
                  : '充足';
        return { role, results, strongCount, status };
      }),
    [filledMembers]
  );

  function updateParty(partyId: string, patch: Partial<SavedParty>) {
    onSaveParties(
      parties.map((party) =>
        party.id === partyId ? { ...party, ...patch, updatedAt: Date.now() } : party
      )
    );
  }

  function createParty(memberBuildIds: (string | null)[] = Array(PARTY_SIZE).fill(null)) {
    const usedNames = new Set(parties.map((p) => p.name));
    let number = parties.length + 1;
    while (usedNames.has(`PT ${number}`)) number += 1;
    const party: SavedParty = {
      id: makeUid('party'),
      name: `PT ${number}`,
      memberBuildIds: [...memberBuildIds.slice(0, PARTY_SIZE), ...Array(PARTY_SIZE).fill(null)].slice(0, PARTY_SIZE),
      updatedAt: Date.now(),
    };
    onSaveParties([...parties, party]);
    setSelectedPartyId(party.id);
    playSuperRareSound();
    setNotice(`「${party.name}」を作成しました`);
    return party;
  }

  function duplicateParty(party: SavedParty) {
    const copy: SavedParty = {
      ...party,
      id: makeUid('party'),
      name: `${party.name} コピー`,
      memberBuildIds: [...party.memberBuildIds],
      updatedAt: Date.now(),
    };
    const index = parties.findIndex((p) => p.id === party.id);
    const next = [...parties];
    next.splice(index + 1, 0, copy);
    onSaveParties(next);
    setSelectedPartyId(copy.id);
    playTitleSound();
    setNotice(`「${party.name}」を複製しました`);
  }

  function deleteParty(party: SavedParty) {
    const next = parties.filter((p) => p.id !== party.id);
    onSaveParties(next);
    setConfirmDeletePartyId(null);
    setSelectedPartyId(next[0]?.id ?? null);
    playUnequipSound();
    setNotice(`「${party.name}」を削除しました（保存済みビルドは残ります）`);
  }

  function moveParty(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= parties.length) return;
    const next = [...parties];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    onSaveParties(next);
    playTitleSound();
  }

  function setMember(slotIndex: number, buildId: string | null) {
    if (!selectedParty) return;
    if (
      buildId &&
      selectedParty.memberBuildIds.some((id, index) => id === buildId && index !== slotIndex)
    ) {
      playErrorSound();
      setNotice('同じ保存済みビルドは同一PTへ重複追加できません');
      return;
    }
    const candidate = buildId ? buildMap.get(buildId) : null;
    if (candidate?.npcId) {
      const conflict = members.some(
        (member) =>
          member.index !== slotIndex && member.build?.npcId === candidate.npcId
      );
      if (conflict) {
        playErrorSound();
        setNotice(
          `固有NPC「${resolveNpc(candidate.npcId, candidate.npcFormId)?.npc.name ?? candidate.npcId}」は同一PTへ重複追加できません`
        );
        return;
      }
    }
    const memberBuildIds = [...selectedParty.memberBuildIds];
    memberBuildIds[slotIndex] = buildId;
    updateParty(selectedParty.id, { memberBuildIds });
    if (buildId) playTitleSound();
    else playUnequipSound();
  }

  function swapMembers(slotIndex: number, delta: -1 | 1) {
    if (!selectedParty) return;
    const target = slotIndex + delta;
    if (target < 0 || target >= PARTY_SIZE) return;
    const memberBuildIds = [...selectedParty.memberBuildIds];
    const current = memberBuildIds[slotIndex] ?? null;
    memberBuildIds[slotIndex] = memberBuildIds[target] ?? null;
    memberBuildIds[target] = current;
    updateParty(selectedParty.id, { memberBuildIds });
    playTitleSound();
  }

  function createBuildFromCurrentDraft(): SavedBuild {
    const raceName = RACE_MAP[currentDraft.raceId]?.name ?? currentDraft.raceId;
    const className =
      CLASS_MAP[effectiveMainClassId(currentDraft.mainClassId, currentDraft.subClassId)]?.name ??
      currentDraft.mainClassId;
    const draftNpc = resolveNpc(currentDraft.npcId, currentDraft.npcFormId);
    const record: SavedBuild = {
      id: makeUid('build'),
      name:
        currentBuildName.trim() ||
        (draftNpc
          ? `${draftNpc.npc.name} ${className} Lv${currentDraft.level}`
          : `${raceName} ${className} Lv${currentDraft.level}`),
      npcId: currentDraft.npcId ?? null,
      npcFormId: currentDraft.npcFormId ?? null,
      raceId: currentDraft.raceId,
      sex: currentDraft.sex ?? 'male',
      personality2Id: currentDraft.personality2Id ?? 'none',
      coreId: currentDraft.coreId ?? null,
      coreNormalTitleId: currentDraft.coreNormalTitleId ?? 'none',
      coreSuperRareId: currentDraft.coreSuperRareId ?? null,
      coreGemModId: currentDraft.coreGemModId ?? null,
      mainClassId: normalizeClassId(currentDraft.mainClassId),
      subClassId: normalizeClassId(currentDraft.subClassId),
      personalityId: currentDraft.personalityId,
      level: currentDraft.level,
      slotOffset: currentDraft.slotOffset,
      baseStats:
        currentDraft.baseStats && Object.keys(currentDraft.baseStats).length > 0
          ? { ...currentDraft.baseStats }
          : undefined,
      equipped: currentDraft.equipped.map((entry) => ({ ...entry })),
      updatedAt: Date.now(),
    };
    onSaveBuilds([record, ...savedBuilds]);
    setCurrentBuildName('');
    return record;
  }

  function addCurrentDraftToSlot(slotIndex: number) {
    if (!selectedParty) return;
    if (
      currentDraft.npcId &&
      members.some(
        (member) => member.index !== slotIndex && member.build?.npcId === currentDraft.npcId
      )
    ) {
      playErrorSound();
      setNotice(
        `固有NPC「${resolveNpc(currentDraft.npcId, currentDraft.npcFormId)?.npc.name ?? currentDraft.npcId}」はこのPTに既に編成されています`
      );
      return;
    }
    const build = createBuildFromCurrentDraft();
    const memberBuildIds = [...selectedParty.memberBuildIds];
    memberBuildIds[slotIndex] = build.id;
    updateParty(selectedParty.id, { memberBuildIds });
    playSuperRareSound();
    setNotice(`現在の編成を「${build.name}」として保存し、メンバー${slotIndex + 1}へ追加しました`);
  }

  function addCurrentDraftToFirstEmpty() {
    if (!selectedParty) {
      const build = createBuildFromCurrentDraft();
      createParty([build.id]);
      setNotice(`現在の編成を「${build.name}」として保存し、新規PTへ追加しました`);
      return;
    }
    const slotIndex = selectedParty.memberBuildIds.findIndex((id) => !id);
    if (slotIndex < 0) {
      playErrorSound();
      setNotice('PTは6枠すべて埋まっています');
      return;
    }
    addCurrentDraftToSlot(slotIndex);
  }

  async function handleCopyPartyText() {
    if (!selectedParty) return;
    const memberData = members.map((member) =>
      member.build ? transferBuildFromSaved(member.build) : null
    );
    const missingSlots = members.map((member) => member.missing);
    try {
      await navigator.clipboard.writeText(
        encodePartyText(selectedParty.name, memberData, missingSlots, {
          itemMap,
          overrideIds,
          customIds,
          pandoraSignatures,
        })
      );
      playTitleSound();
      setNotice(
        missingMembers.length > 0
          ? `PT「${selectedParty.name}」のテキストをコピーしました（欠落${missingMembers.length}枠は空枠として出力されます）`
          : `PT「${selectedParty.name}」のテキストをコピーしました（末尾の取り込み用コードで復元できます）`
      );
    } catch {
      playErrorSound();
      setNotice('コピーに失敗しました');
    }
  }

  function handleImportParty(
    imported: { name: string; members: (TransferBuildData | null)[] },
    itemsToAdd: Parameters<typeof addImportedCustomItems>[0]
  ) {
    addImportedCustomItems(itemsToAdd);
    const now = Date.now();
    const newBuilds: SavedBuild[] = [];
    const memberBuildIds = imported.members.map((member) => {
      if (!member) return null;
      const record: SavedBuild = {
        id: makeUid('build'),
        name: member.name,
        npcId: member.npcId,
        npcFormId: member.npcFormId,
        raceId: member.raceId,
        sex: member.sex,
        personality2Id: member.personality2Id,
        coreId: member.coreId ?? null,
        coreNormalTitleId: member.coreNormalTitleId ?? 'none',
        coreSuperRareId: member.coreSuperRareId ?? null,
        coreGemModId: member.coreGemModId ?? null,
        mainClassId: member.mainClassId,
        subClassId: member.subClassId,
        personalityId: member.personalityId,
        level: member.level,
        slotOffset: member.slotOffset,
        baseStats:
          Object.keys(member.baseStats).length > 0 ? { ...member.baseStats } : undefined,
        actionRates: member.actionRates ? { ...member.actionRates } : undefined,
        equipped: equippedEntriesFromTransfer(member, () => makeUid('entry')),
        updatedAt: now,
      };
      newBuilds.push(record);
      return record.id;
    });
    const party: SavedParty = {
      id: makeUid('party'),
      name: imported.name,
      memberBuildIds,
      updatedAt: now,
    };
    onSaveBuilds([...newBuilds, ...savedBuilds]);
    onSaveParties([...parties, party]);
    setSelectedPartyId(party.id);
    playSuperRareSound();
    setNotice(
      `PT「${party.name}」を取り込みました（新規ビルド${newBuilds.length}件を追加。既存のPT・ビルドは変更していません）`
    );
  }

  const currentDraftNpc = resolveNpc(currentDraft.npcId, currentDraft.npcFormId);
  const currentDraftSummary = `${currentDraftNpc ? `固有NPC ${currentDraftNpc.npc.name} · ` : ''}${RACE_MAP[currentDraft.raceId]?.name ?? currentDraft.raceId} / ${
    CLASS_MAP[effectiveMainClassId(currentDraft.mainClassId, currentDraft.subClassId)]?.name ??
    currentDraft.mainClassId
  } Lv${currentDraft.level} · ${currentDraft.equipped.length}枠`;

  return (
    <main className="animate-panel-enter mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <section className="mb-5 rounded-xl border border-white/10 bg-[#151C25] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display flex items-center gap-2 text-2xl font-semibold text-[#F8FAFC]">
              <Users className="h-6 w-6 text-[#E5AA38]" aria-hidden="true" />
              PT編成
            </h1>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#94A3B8]">
              1PT最大6名。メンバーは保存済みビルドへの参照なので、ビルドを更新するとPTのステータス・装備重複・役割分析へそのまま反映されます。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => createParty()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#D99B26] px-3.5 py-2 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              新規PT
            </button>
            <button
              type="button"
              onClick={addCurrentDraftToFirstEmpty}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D99B26]/50 bg-[#1B2430] px-3.5 py-2 text-xs font-medium text-[#FDE68A] hover:border-[#D99B26]"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              現在の編成を保存して追加
            </button>
            <button
              type="button"
              onClick={handleCopyPartyText}
              disabled={!selectedParty}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-[#1B2430] px-3.5 py-2 text-xs font-medium text-[#E2E8F0] hover:border-[#D99B26]/55 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              テキスト出力
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-[#1B2430] px-3.5 py-2 text-xs font-medium text-[#E2E8F0] hover:border-[#D99B26]/55"
            >
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              テキスト取り込み
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-white/8 bg-[#10161E] px-3.5 py-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-[#94A3B8]">現在の編集中ドラフト</p>
            <p className="truncate text-sm font-medium text-[#F1F5F9]">{currentDraftSummary}</p>
          </div>
          <label className="flex w-full min-w-0 flex-1 items-center gap-2 text-xs text-[#94A3B8] sm:min-w-[220px] sm:max-w-sm">
            <span className="whitespace-nowrap">保存名</span>
            <input
              type="text"
              value={currentBuildName}
              onChange={(event) => setCurrentBuildName(event.target.value)}
              placeholder="空欄なら種族・職業・Lvから自動命名"
              className="min-w-0 flex-1 rounded-md border border-white/15 bg-[#0E1319] px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B]"
            />
          </label>
        </div>

        {parties.length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="保存済みPT一覧">
            {parties.map((party, index) => {
              const filled = party.memberBuildIds.filter(Boolean).length;
              const missing = party.memberBuildIds.filter((id) => id && !buildMap.has(id)).length;
              const selected = party.id === selectedParty?.id;
              return (
                <div
                  key={party.id}
                  className={`rounded-lg border p-3 ${
                    selected ? 'border-[#D99B26]/70 bg-[#D99B26]/10' : 'border-white/10 bg-[#18202B]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPartyId(party.id)}
                    aria-current={selected ? 'true' : undefined}
                    className="w-full cursor-pointer text-left"
                  >
                    <span className="block truncate text-sm font-semibold text-[#F8FAFC]">{party.name}</span>
                    <span className="mt-0.5 block text-[11px] text-[#94A3B8]">
                      {filled}/6名{missing > 0 ? ` · 欠落${missing}件` : ''}
                    </span>
                  </button>
                  {confirmDeletePartyId === party.id ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-rose-200">このPTを削除しますか？</span>
                      <button
                        type="button"
                        onClick={() => deleteParty(party)}
                        className="cursor-pointer rounded bg-rose-600 px-2 py-1 font-semibold text-white hover:bg-rose-500"
                      >
                        削除する
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePartyId(null)}
                        className="cursor-pointer rounded border border-white/15 px-2 py-1 text-[#CBD5E1]"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveParty(index, -1)}
                        disabled={index === 0}
                        aria-label={`${party.name}を前へ移動`}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveParty(index, 1)}
                        disabled={index === parties.length - 1}
                        aria-label={`${party.name}を後へ移動`}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateParty(party)}
                        aria-label={`${party.name}を複製`}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-white/10 px-2 text-[11px] text-[#CBD5E1] hover:border-[#D99B26]/60 hover:text-[#FDE68A]"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        複製
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePartyId(party.id)}
                        aria-label={`${party.name}を削除`}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-white/10 px-2 text-[11px] text-[#CBD5E1] hover:border-rose-400/50 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        削除
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {notice && (
        <div role="status" className="mb-4 rounded-md border border-[#D99B26]/40 bg-[#1B2430] px-4 py-2 text-xs text-[#FDE68A]">
          {notice}
        </div>
      )}

      {!selectedParty ? (
        <section className="rounded-xl border border-dashed border-white/15 bg-[#151C25] px-5 py-14 text-center">
          <Users className="mx-auto h-9 w-9 text-[#64748B]" aria-hidden="true" />
          <h2 className="font-display mt-3 text-lg font-semibold text-[#F8FAFC]">まだPTがありません</h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#94A3B8]">
            新規PTを作るか、現在の編集中ドラフトを保存して最初のメンバーにしてください。保存済みビルドがあれば、作成後に6枠へ選択できます。
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => createParty()}
              className="cursor-pointer rounded-md bg-[#D99B26] px-4 py-2 text-xs font-semibold text-[#0E1319] hover:bg-[#E5AA38]"
            >
              新規PTを作成
            </button>
            <button
              type="button"
              onClick={addCurrentDraftToFirstEmpty}
              className="cursor-pointer rounded-md border border-[#D99B26]/50 px-4 py-2 text-xs font-medium text-[#FDE68A]"
            >
              現在の編成からPTを作成
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="mb-5 rounded-xl border border-white/10 bg-[#151C25] p-5">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-4">
              <label className="min-w-[240px] flex-1 sm:max-w-md">
                <span className="mb-1 block text-[11px] text-[#94A3B8]">PT名</span>
                <input
                  type="text"
                  value={selectedParty.name}
                  onChange={(event) => updateParty(selectedParty.id, { name: event.target.value })}
                  aria-label="PT名"
                  className="font-display w-full rounded-md border border-white/15 bg-[#0E1319] px-3 py-2 text-lg font-semibold text-[#F8FAFC]"
                />
              </label>
              <p className="text-xs text-[#94A3B8]">
                {filledMembers.length}/6名 編成済み
                {(() => {
                  const shorten = partyTimeShortenFactor(
                    filledMembers
                      .map((m) => m.build)
                      .filter((b): b is SavedBuild => Boolean(b))
                  );
                  return (
                    <span className="ml-2 text-[#FDE68A]">
                      探索時間×{shorten.factor}
                      {shorten.labels.length > 0 && `（${shorten.labels.join(' + ')}）`}
                    </span>
                  );
                })()}
                {missingMembers.length > 0 && <span className="ml-2 text-rose-300">欠落{missingMembers.length}件</span>}
              </p>
            </div>

            {savedBuilds.length === 0 && (
              <p className="mb-4 rounded-md border border-[#D99B26]/35 bg-[#D99B26]/10 px-3 py-2 text-xs text-[#FDE68A]">
                保存済みビルドがまだありません。空枠の「現在の編成を保存して追加」から最初のメンバーを作れます。
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {members.map((member) => {
                const otherParties = member.buildId ? otherPartyUsage.get(member.buildId) ?? [] : [];
                const duplicateInParty = member.buildId ? duplicateBuildIdsInParty.has(member.buildId) : false;
                const duplicateNpcInParty = member.build?.npcId
                  ? duplicateNpcIdsInParty.has(member.build.npcId)
                  : false;
                return (
                  <article
                    key={member.index}
                    className={`rounded-lg border p-3.5 ${
                      member.missing
                        ? 'border-rose-500/45 bg-rose-950/20'
                        : member.build
                          ? 'border-white/10 bg-[#18202B]'
                          : 'border-dashed border-white/15 bg-[#10161E]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-mono-num text-[11px] text-[#64748B]">
                        MEMBER {String(member.index + 1).padStart(2, '0')}
                      </p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => swapMembers(member.index, -1)}
                          disabled={member.index === 0}
                          aria-label={`メンバー${member.index + 1}を前の枠と入れ替え`}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:text-white disabled:opacity-30"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => swapMembers(member.index, 1)}
                          disabled={member.index === PARTY_SIZE - 1}
                          aria-label={`メンバー${member.index + 1}を次の枠と入れ替え`}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:text-white disabled:opacity-30"
                        >
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {member.buildId && (
                          <button
                            type="button"
                            onClick={() => setMember(member.index, null)}
                            aria-label={`メンバー${member.index + 1}をPTから外す`}
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-white/10 text-[#94A3B8] hover:border-rose-400/50 hover:text-rose-300"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {member.build ? (
                      <button
                        type="button"
                        onClick={() => onEditMember(member.build as SavedBuild)}
                        className="mt-1 w-full cursor-pointer text-left"
                        aria-label={`${member.build.name}の装備編成を編集`}
                      >
                        <span className="block truncate text-base font-semibold text-[#F8FAFC] hover:text-[#E5AA38]">
                          {member.build.name}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[#94A3B8]">{buildSummary(member.build)}</span>
                      </button>
                    ) : member.missing ? (
                      <div className="mt-1">
                        <p className="flex items-center gap-1.5 text-sm font-semibold text-rose-200">
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                          参照先ビルドが欠落しています
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#CBD5E1]">
                          保存済みビルドが削除されたため、この枠は集計から除外されています。別のビルドを選ぶか、枠を外してください。
                        </p>
                      </div>
                    ) : (
                      <p className="mt-1 text-sm font-medium text-[#94A3B8]">空枠</p>
                    )}

                    {member.analysis && (
                      <dl className="font-mono-num mt-3 grid grid-cols-4 gap-1.5 text-center text-[11px]">
                        {[
                          ['HP', member.analysis.stats.hp],
                          ['攻撃', member.analysis.stats.atk],
                          ['回復', member.analysis.stats.heal],
                          ['罠', member.analysis.stats.trap],
                        ].map(([label, value]) => (
                          <div key={label} className="rounded bg-[#0E1319] px-1 py-1.5">
                            <dt className="text-[#64748B]">{label}</dt>
                            <dd className="mt-0.5 font-semibold text-[#E2E8F0]">{formatNumber(Number(value))}</dd>
                          </div>
                        ))}
                      </dl>
                    )}

                    {(duplicateInParty || duplicateNpcInParty || otherParties.length > 0 || (member.analysis?.warnings.length ?? 0) > 0) && (
                      <div className="mt-2.5 space-y-1 text-[11px]">
                        {duplicateInParty && (
                          <p className="text-rose-300">警告: 同じビルドがこのPT内に重複しています。</p>
                        )}
                        {duplicateNpcInParty && (
                          <p className="text-rose-300">
                            警告: 同じ固有NPCがこのPT内に重複しています（ゲーム内では同一NPCは1人だけです）。
                          </p>
                        )}
                        {otherParties.length > 0 && (
                          <p className="text-[#FDE68A]">他PTでも使用中: {[...new Set(otherParties)].join('、')}</p>
                        )}
                        {(member.analysis?.warnings.length ?? 0) > 0 && (
                          <p className="text-rose-300">編成警告{member.analysis?.warnings.length}件（装備画面で確認）</p>
                        )}
                      </div>
                    )}

                    <label className="mt-3 block text-[11px] text-[#94A3B8]">
                      <span className="mb-1 block">保存済みビルドを選択</span>
                      <select
                        value={member.buildId ?? ''}
                        onChange={(event) => setMember(member.index, event.target.value || null)}
                        aria-label={`メンバー${member.index + 1}の保存済みビルド`}
                        className="w-full cursor-pointer rounded-md border border-white/15 bg-[#0E1319] px-2.5 py-2 text-xs text-[#F1F5F9]"
                      >
                        <option value="">空枠にする</option>
                        {member.missing && member.buildId && (
                          <option value={member.buildId} disabled>
                            欠落したビルド
                          </option>
                        )}
                        {savedBuilds.map((build) => {
                          const alreadyInParty = selectedParty.memberBuildIds.some(
                            (id, index) => id === build.id && index !== member.index
                          );
                          const sameNpcInParty = Boolean(
                            build.npcId &&
                              members.some(
                                (m) => m.index !== member.index && m.build?.npcId === build.npcId
                              )
                          );
                          const usedElsewhere = (otherPartyUsage.get(build.id) ?? []).length > 0;
                          return (
                            <option
                              key={build.id}
                              value={build.id}
                              disabled={alreadyInParty || sameNpcInParty}
                            >
                              {build.name}（{buildSummary(build)}）
                              {alreadyInParty
                                ? ' — このPTに編成済み'
                                : sameNpcInParty
                                  ? ' — 同じ固有NPCが編成済み'
                                  : usedElsewhere
                                    ? ' — 他PT使用中'
                                    : ''}
                            </option>
                          );
                        })}
                      </select>
                    </label>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {member.build && (
                        <button
                          type="button"
                          onClick={() => onEditMember(member.build as SavedBuild)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#D99B26]/45 px-2.5 py-1.5 text-[11px] font-medium text-[#FDE68A] hover:border-[#D99B26]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          装備を編集
                        </button>
                      )}
                      {!member.build && (
                        <button
                          type="button"
                          onClick={() => addCurrentDraftToSlot(member.index)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/15 px-2.5 py-1.5 text-[11px] text-[#CBD5E1] hover:border-[#D99B26]/60 hover:text-[#FDE68A]"
                        >
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                          現在の編成を保存して追加
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="mb-5 rounded-xl border border-white/10 bg-[#151C25] p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">ステータス比較</h2>
              <p className="text-[11px] text-[#94A3B8]">
                合計はHP・攻撃・魔法攻撃・回復・攻撃回数・追加ダメージのみ。割合や個人能力は平均・最低・最高で見ます。
              </p>
            </div>
            {filledMembers.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B]">メンバーを選択すると比較表が表示されます。</p>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[980px] border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-left">
                        <th scope="col" className="sticky left-0 z-10 bg-[#151C25] px-3 py-2 font-medium text-[#94A3B8]">
                          項目
                        </th>
                        {members.map((member) => (
                          <th key={member.index} scope="col" className="min-w-[118px] px-3 py-2 font-medium text-[#F1F5F9]">
                            <span className="block max-w-[150px] truncate">
                              {member.build?.name ?? (member.missing ? '欠落' : `空枠${member.index + 1}`)}
                            </span>
                            {member.build && (
                              <span className="block text-[10px] font-normal text-[#64748B]">{buildSummary(member.build)}</span>
                            )}
                          </th>
                        ))}
                        {['合計', '平均', '最低', '最高'].map((label) => (
                          <th key={label} scope="col" className="px-3 py-2 text-right font-medium text-[#E5AA38]">
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {STAT_ROWS.map((row, rowIndex) => {
                        const values = filledMembers
                          .map((member) => statValue(member, row.key))
                          .filter((value): value is number => value !== null);
                        const total = values.reduce((sum, value) => sum + value, 0);
                        const average = values.length ? total / values.length : 0;
                        const min = values.length ? Math.min(...values) : 0;
                        const max = values.length ? Math.max(...values) : 0;
                        const showGroup = rowIndex === 0 || STAT_ROWS[rowIndex - 1]?.group !== row.group;
                        return (
                          <Fragment key={row.key}>
                            {showGroup && (
                              <tr key={`${row.group}-heading`} className="bg-[#10161E]">
                                <th
                                  scope="colgroup"
                                  colSpan={members.length + 5}
                                  className="px-3 py-1.5 text-left text-[11px] font-semibold text-[#94A3B8]"
                                >
                                  {row.group}
                                </th>
                              </tr>
                            )}
                            <tr key={row.key} className="border-b border-white/5">
                              <th scope="row" className="sticky left-0 z-10 bg-[#151C25] px-3 py-2 text-left font-medium text-[#CBD5E1]">
                                {row.label}
                              </th>
                              {members.map((member) => {
                                const value = statValue(member, row.key);
                                return (
                                  <td
                                    key={member.index}
                                    className={`font-mono-num px-3 py-2 text-right ${
                                      value !== null && value === max && filledMembers.length > 1
                                        ? 'font-semibold text-[#FDE68A]'
                                        : 'text-[#E2E8F0]'
                                    }`}
                                  >
                                    {value === null ? '—' : `${formatNumber(value)}${row.unit}`}
                                  </td>
                                );
                              })}
                              <td className="font-mono-num px-3 py-2 text-right font-semibold text-[#F8FAFC]">
                                {row.showTotal ? `${formatNumber(total)}${row.unit}` : '—'}
                              </td>
                              <td className="font-mono-num px-3 py-2 text-right text-[#CBD5E1]">
                                {formatAverage(average)}{row.unit}
                              </td>
                              <td className="font-mono-num px-3 py-2 text-right text-[#CBD5E1]">
                                {formatNumber(min)}{row.unit}
                              </td>
                              <td className="font-mono-num px-3 py-2 text-right text-[#CBD5E1]">
                                {formatNumber(max)}{row.unit}
                              </td>
                            </tr>
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-3 md:hidden">
                  {filledMembers.map((member) => (
                    <article key={member.build?.id} className="rounded-lg border border-white/10 bg-[#18202B] p-3.5">
                      <h3 className="truncate text-sm font-semibold text-[#F8FAFC]">{member.build?.name}</h3>
                      <p className="text-[11px] text-[#94A3B8]">{member.build ? buildSummary(member.build) : ''}</p>
                      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                        {STAT_ROWS.map((row) => {
                          const value = statValue(member, row.key);
                          return (
                            <div key={row.key} className="flex items-baseline justify-between gap-2 border-b border-white/5 pb-1">
                              <dt className="text-[#94A3B8]">{row.label}</dt>
                              <dd className="font-mono-num font-medium text-[#E2E8F0]">
                                {value === null ? '—' : `${formatNumber(value)}${row.unit}`}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    </article>
                  ))}
                  <article className="rounded-lg border border-[#D99B26]/35 bg-[#10161E] p-3.5">
                    <h3 className="text-sm font-semibold text-[#FDE68A]">PT集計</h3>
                    <dl className="mt-3 space-y-1.5 text-[11px]">
                      {STAT_ROWS.map((row) => {
                        const values = filledMembers
                          .map((member) => statValue(member, row.key))
                          .filter((value): value is number => value !== null);
                        const total = values.reduce((sum, value) => sum + value, 0);
                        const average = values.length ? total / values.length : 0;
                        const min = values.length ? Math.min(...values) : 0;
                        const max = values.length ? Math.max(...values) : 0;
                        return (
                          <div key={row.key} className="border-b border-white/5 pb-1.5">
                            <dt className="font-medium text-[#CBD5E1]">{row.label}</dt>
                            <dd className="font-mono-num mt-0.5 text-[#94A3B8]">
                              {row.showTotal && <>合計 {formatNumber(total)}{row.unit} · </>}
                              平均 {formatAverage(average)}{row.unit} · 最低 {formatNumber(min)}{row.unit} · 最高 {formatNumber(max)}{row.unit}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </article>
                </div>
              </>
            )}
          </section>

          <BattleSimPanel
            partyName={selectedParty.name}
            onActionRatesChange={(buildId, rates) =>
              onSaveBuilds(
                savedBuilds.map((b) =>
                  b.id === buildId ? { ...b, actionRates: rates, updatedAt: Date.now() } : b
                )
              )
            }
            allies={filledMembers.flatMap((member): BattleAllyInput[] => {
              if (!member.build || !member.analysis) return [];
              const classNames = [member.build.mainClassId, member.build.subClassId]
                .map((id) => CLASS_MAP[normalizeClassId(id)]?.name)
                .filter((name): name is string => Boolean(name) && name !== 'なし');
              return [
                {
                  name: member.build.name,
                  level: member.build.level,
                  classNames,
                  mainClassId: normalizeClassId(member.build.mainClassId),
                  subClassId: normalizeClassId(member.build.subClassId),
                  actionRates: member.build.actionRates,
                  buildId: member.build.id,
                  analysis: member.analysis,
                },
              ];
            })}
          />

          <div className="mb-5 grid items-start gap-5 xl:grid-cols-2">
            <section className="rounded-xl border border-white/10 bg-[#151C25] p-5">
              <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">役割分析</h2>
              <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
                職業・ステータス・有効スキルからの編成確認用の目安です。ゲーム内の確定シナジーや必要条件を示すものではありません。
              </p>
              {filledMembers.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64748B]">メンバーを選択すると役割の充足・不足・偏りを表示します。</p>
              ) : (
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {roleSummaries.map(({ role, results, status }) => (
                    <article key={role.id} className="rounded-lg border border-white/10 bg-[#18202B] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#F8FAFC]">{role.label}</h3>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            status === '不足'
                              ? 'bg-rose-500/15 text-rose-300'
                              : status === '薄い' || status === '偏り・多め'
                                ? 'bg-amber-500/15 text-amber-200'
                                : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">{role.description}</p>
                      {results.length === 0 ? (
                        <p className="mt-2 text-[11px] text-rose-200">該当メンバーがいません。</p>
                      ) : (
                        <ul className="mt-2 space-y-1.5 text-[11px]">
                          {results.map(({ member, result }) => (
                            <li key={member.build?.id} className="border-b border-white/5 pb-1.5 last:border-b-0">
                              <span className="font-medium text-[#E2E8F0]">
                                {member.build?.name}
                                {result.strength === 2 ? '（強）' : ''}
                              </span>
                              <span className="block text-[#94A3B8]">{result.evidence}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-white/10 bg-[#151C25] p-5">
              <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">装備重複チェック</h2>
              <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
                同じ装備IDを複数メンバーが使っている場合の警告です。複数所持できれば問題ありません。称号・超レア・宝石改造の組み合わせも確認できます。
              </p>
              {filledMembers.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64748B]">メンバーを選択すると装備の重複を確認します。</p>
              ) : equipmentDuplicates.length === 0 ? (
                <p className="mt-4 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  メンバー間で重複している装備はありません。
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {equipmentDuplicates.map((record) => (
                    <li key={record.itemId} className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-sm font-semibold text-amber-100">{record.itemName}</h3>
                        <span className="font-mono-num text-[11px] text-amber-200">
                          {record.users.size}名 / 合計{record.total}個
                        </span>
                      </div>
                      <ul className="mt-2 space-y-1.5 text-[11px]">
                        {[...record.users.values()].map((user) => (
                          <li key={user.buildName} className="border-b border-white/5 pb-1.5 last:border-b-0">
                            <span className="font-medium text-[#E2E8F0]">
                              {user.buildName} ×{user.variants.length}
                            </span>
                            <span className="block text-[#CBD5E1]">{user.variants.join(' / ')}</span>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-white/10 bg-[#151C25] p-5">
            <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">PT全体スキル集計</h2>
            <p className="mt-1 max-w-4xl text-[11px] leading-relaxed text-[#94A3B8]">
              ここに並ぶ倍率・加算は基本的に各メンバー個人への効力です。PT効力として単純合計せず、最大値・平均・該当者数で表示します。全体回復・結界・蘇生などの支援系は役割分析側で確認してください。
            </p>
            {filledMembers.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B]">メンバーを選択するとスキル集計を表示します。</p>
            ) : (
              <>
              <div className="mt-4 space-y-2 md:hidden">
                {SKILL_AGGREGATE_ROWS.map((row) => {
                  const entries = filledMembers
                    .filter((member) => member.analysis && member.build)
                    .map((member) => ({ member, value: row.value(member.analysis as PuzzleAnalysis) }));
                  const values = entries.map((entry) => entry.value);
                  const max = values.length ? Math.max(...values) : 0;
                  const average = values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
                  const activeCount = values.filter((value) => row.isActive(value)).length;
                  const maxMembers = entries
                    .filter((entry) => entry.value === max && row.isActive(max))
                    .map((entry) => entry.member.build?.name)
                    .filter(Boolean)
                    .join('、');
                  return (
                    <article key={row.label} className="rounded-lg border border-white/10 bg-[#18202B] px-3.5 py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="text-xs font-semibold text-[#F1F5F9]">{row.label}</h3>
                        <span className="font-mono-num text-[11px] text-[#94A3B8]">{activeCount}/{filledMembers.length}名</span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-[#64748B]">{row.note}</p>
                      <p className="font-mono-num mt-2 text-[11px] text-[#CBD5E1]">
                        最大 {row.format(max)} · 平均 {row.format(average)}
                      </p>
                      {maxMembers && <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">最大: {maxMembers}</p>}
                    </article>
                  );
                })}
              </div>
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full min-w-[640px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-left">
                      <th scope="col" className="px-3 py-2 font-medium text-[#94A3B8]">項目</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium text-[#E5AA38]">最大</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium text-[#E5AA38]">平均</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium text-[#E5AA38]">該当者</th>
                      <th scope="col" className="px-3 py-2 font-medium text-[#94A3B8]">最大のメンバー</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SKILL_AGGREGATE_ROWS.map((row) => {
                      const entries = filledMembers
                        .filter((member) => member.analysis && member.build)
                        .map((member) => ({
                          member,
                          value: row.value(member.analysis as PuzzleAnalysis),
                        }));
                      const values = entries.map((entry) => entry.value);
                      const max = values.length ? Math.max(...values) : 0;
                      const average = values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
                      const activeCount = values.filter((value) => row.isActive(value)).length;
                      const maxMembers = entries
                        .filter((entry) => entry.value === max && row.isActive(max))
                        .map((entry) => entry.member.build?.name)
                        .filter(Boolean)
                        .join('、');
                      return (
                        <tr key={row.label} className="border-b border-white/5">
                          <th scope="row" className="px-3 py-2 text-left font-medium text-[#CBD5E1]">
                            {row.label}
                            <span className="block text-[10px] font-normal text-[#64748B]">{row.note}</span>
                          </th>
                          <td className="font-mono-num px-3 py-2 text-right font-semibold text-[#F8FAFC]">{row.format(max)}</td>
                          <td className="font-mono-num px-3 py-2 text-right text-[#CBD5E1]">{row.format(average)}</td>
                          <td className="font-mono-num px-3 py-2 text-right text-[#CBD5E1]">
                            {activeCount}/{filledMembers.length}名
                          </td>
                          <td className="max-w-[220px] truncate px-3 py-2 text-[#94A3B8]">{maxMembers || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </section>
        </>
      )}

      <TransferImportModal
        isOpen={importOpen}
        mode="party"
        existingBuildNames={savedBuilds.map((b) => b.name)}
        existingPartyNames={parties.map((party) => party.name)}
        onClose={() => setImportOpen(false)}
        onImportCharacter={() => undefined}
        onImportParty={handleImportParty}
      />
    </main>
  );
}
