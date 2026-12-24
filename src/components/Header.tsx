import type { AppView } from '../types';

interface HeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  onResetDraft: () => void;
}

export function Header({ currentView, onNavigate, onResetDraft }: HeaderProps) {
  const navItems: { id: AppView; label: string }[] = [
    { id: 'builder', label: '装備パズル' },
    { id: 'titles', label: '称号・超レア' },
    { id: 'catalog', label: '装備品一覧' },
  ];

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-white/10 bg-[#0E1319]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('builder')}
          className="font-display cursor-pointer whitespace-nowrap shrink-0 text-lg font-semibold tracking-wide text-[#F1F5F9] transition-colors hover:text-[#E5AA38]"
        >
          冒ギル2 装備パズル
        </button>

        <nav className="flex items-center gap-6 sm:gap-8">
          {navItems.map((item) => {
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1 text-sm font-medium transition-colors ${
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

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onResetDraft}
            className="cursor-pointer whitespace-nowrap shrink-0 rounded-md bg-[#D99B26] px-4 py-2 text-xs font-semibold text-[#0E1319] transition-colors hover:bg-[#E5AA38]"
          >
            新規編成
          </button>
        </div>
      </div>
    </header>
  );
}
