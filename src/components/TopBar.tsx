import React from 'react';

export type ActiveSection = 'index' | 'reading' | 'saved' | 'export';

interface TopBarProps {
  activeSection: ActiveSection;
  onNavigate: (section: ActiveSection) => void;
  onGenerateNext: () => void;
  isBusy: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onNavigate,
  onGenerateNext,
  isBusy,
}) => {
  const navItems: Array<{ id: ActiveSection; label: string }> = [
    { id: 'index', label: 'فہرستِ ابواب' },
    { id: 'reading', label: 'مطالعہ' },
    { id: 'saved', label: 'محفوظ شدہ' },
    { id: 'export', label: 'کتاب برآمد' },
  ];

  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#E5DFD3] dark:border-stone-800 bg-[#FBF9F5]/95 dark:bg-stone-950/95 backdrop-blur-sm">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('reading')}
          className="font-display-urdu text-xl font-bold text-[#1C1917] dark:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D] rounded-sm"
        >
          فقہِ آسان
        </button>

        {/* Zone 2: 4 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E] dark:text-stone-400">
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  isActive
                    ? 'text-[#14532D] dark:text-emerald-400 border-[#14532D] dark:border-emerald-400 font-semibold'
                    : 'border-transparent hover:text-[#1C1917] dark:hover:text-stone-200 hover:border-stone-300 dark:hover:border-stone-700'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onGenerateNext}
            disabled={isBusy}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#14532D] hover:bg-[#114224] dark:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            اگلا باب تیار کریں
          </button>
        </div>
      </div>
    </header>
  );
};
