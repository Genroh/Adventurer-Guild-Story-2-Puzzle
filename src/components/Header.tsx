import guildEmblem from '../assets/images/guild_emblem_1797712224744.jpg';
import type { AppView } from '../types';

export type SaveStatus = 'saved' | 'saving' | 'error';

interface HeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  onResetDraft: () => void;
  saveStatus: SaveStatus;
}

const SAVE_STATUS_LABEL: Record<SaveStatus, string> = {
  saved: '保存済み',
  saving: '保存中…',
  error: '保存に失敗しました',
};

export function Header({ currentView, onNavigate, onResetDraft, saveStatus }: HeaderProps) {
  const navItems: { id: AppView; label: string; shortLabel: string }[] = [
    { id: 'builder', label: '装備パズル', shortLabel: '装備' },
    { id: 'party', label: 'PT編成', shortLabel: 'PT' },
    { id: 'inventory', label: '所持資産', shortLabel: '資産' },
    { id: 'dungeon', label: 'ダンジョン', shortLabel: '迷宮' },
    { id: 'scheduler', label: '周回日程', shortLabel: '周回' },
    { id: 'titles', label: '称号・超レア', shortLabel: '称号' },
    { id: 'catalog', label: '装備品一覧', shortLabel: '一覧' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0E1319]/95 backdrop-blur-md">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => onNavigate('builder')}
            className="flex shrink-0 cursor-pointer items-center gap-2.5 whitespace-nowrap"
          >
            <img
              src={guildEmblem}
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 rounded-md border border-[#D99B26]/35 object-cover"
            />
            <span className="font-display text-lg font-semibold tracking-wide text-[#F1F5F9] transition-colors hover:text-[#E5AA38]">
              冒ギル2 装備パズル
            </span>
          </button>

          {/* Tabs stay visible at every width (no hamburger menu). */}
          <nav aria-label="主要画面" className="hidden items-center gap-5 md:flex lg:gap-8">
            {navItems.map((item) => {
              const active = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onNavigate(item.id)}
                  className={`shrink-0 cursor-pointer whitespace-nowrap border-b-2 py-1 text-sm font-medium transition-colors ${
                    active
                      ? 'border-[#D99B26] text-[#F8FAFC]'
                      : 'border-transparent text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            <span
              role="status"
              className={`hidden text-[11px] whitespace-nowrap md:inline ${
                saveStatus === 'error' ? 'text-rose-300' : 'text-[#64748B]'
              }`}
            >
              {SAVE_STATUS_LABEL[saveStatus]}
            </span>
            <button
              type="button"
              onClick={onResetDraft}
              className="shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-[#D99B26] px-4 py-2 text-xs font-semibold text-[#0E1319] transition-colors hover:bg-[#E5AA38]"
            >
              新規編成
            </button>
          </div>
        </div>

        {/* Phone/tablet: all seven tabs stay visible as a full-width second row. */}
        <nav aria-label="主要画面" className="grid grid-cols-7 items-stretch gap-0.5 pb-2 md:hidden">
          {navItems.map((item) => {
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={`cursor-pointer whitespace-nowrap rounded-md border-b-2 px-0.5 py-2 text-[11px] font-medium transition-colors sm:text-xs ${
                  active
                    ? 'border-[#D99B26] bg-[#D99B26]/10 text-[#F8FAFC]'
                    : 'border-transparent text-[#94A3B8]'
                }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
