import React, { useMemo } from 'react';
import { Bookmark, Check, Search, X } from 'lucide-react';
import { CATEGORIES, type TopicItem } from '../data/topics';
import { normalizeSearchText, toUrduDigits } from '../utils/urdu';

export type SidebarFilter = 'all' | 'completed' | 'saved';

interface TopicSidebarProps {
  topics: TopicItem[];
  selectedTopicId: number;
  topicCounts: Record<number, number>;
  savedIds: Set<number>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategory: string;
  onCategoryChange: (catId: string) => void;
  filterMode: SidebarFilter;
  onFilterModeChange: (mode: SidebarFilter) => void;
  onSelectTopic: (topicId: number) => void;
}

export const TopicSidebar: React.FC<TopicSidebarProps> = ({
  topics,
  selectedTopicId,
  topicCounts,
  savedIds,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  filterMode,
  onFilterModeChange,
  onSelectTopic,
}) => {
  const startedCount = useMemo(
    () => topics.filter((t) => (topicCounts[t.id] || 0) > 0).length,
    [topics, topicCounts]
  );

  const filteredTopics = useMemo(() => {
    const normQuery = normalizeSearchText(searchQuery);
    return topics.filter((topic) => {
      if (selectedCategory !== 'all' && topic.categoryId !== selectedCategory) {
        return false;
      }
      if (filterMode === 'completed' && (topicCounts[topic.id] || 0) === 0) {
        return false;
      }
      if (filterMode === 'saved' && !savedIds.has(topic.id)) {
        return false;
      }
      if (!normQuery) return true;

      if (String(topic.id) === normQuery) return true;
      if (normalizeSearchText(topic.title).includes(normQuery)) return true;
      return (topic.keywords || []).some((kw) => normalizeSearchText(kw).includes(normQuery));
    });
  }, [topics, searchQuery, selectedCategory, filterMode, topicCounts, savedIds]);

  return (
    <aside className="no-print flex flex-col h-full bg-[#F3EFE6]/65 dark:bg-stone-900/70 border border-[#E5DFD3] dark:border-stone-800 rounded-xl overflow-hidden">
      <div className="p-4 border-b border-[#E5DFD3] dark:border-stone-800 space-y-3">
        <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-stone-400">
          <span className="font-semibold text-[#1C1917] dark:text-stone-200">فہرستِ موضوعات</span>
          <span className="tabular-nums">
            {toUrduDigits(startedCount)} / {toUrduDigits(topics.length)} شروع
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#57534E] dark:text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="موضوع یا نمبر تلاش کریں (مثلاً: وضو، ۱۲۵)..."
            className="w-full pr-9 pl-8 py-2 text-sm bg-white dark:bg-stone-950 border border-[#E5DFD3] dark:border-stone-700 rounded-lg text-[#1C1917] dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D] dark:focus:border-emerald-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="تلاش صاف کریں"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-[#E5DFD3]/50 dark:bg-stone-800/70 rounded-lg">
          {(
            [
              { id: 'all', label: 'تمام' },
              { id: 'completed', label: 'تیار شدہ' },
              { id: 'saved', label: 'محفوظ' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onFilterModeChange(tab.id)}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === tab.id
                  ? 'bg-white dark:bg-stone-900 text-[#1C1917] dark:text-stone-100 shadow-xs'
                  : 'text-[#57534E] dark:text-stone-400 hover:text-[#1C1917] dark:hover:text-stone-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => onCategoryChange(e.target.value)}
          aria-label="حصہ منتخب کریں"
          className="w-full px-3 py-2 text-xs font-medium bg-white dark:bg-stone-950 border border-[#E5DFD3] dark:border-stone-700 rounded-lg text-[#1C1917] dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 cursor-pointer"
        >
          <option value="all">تمام ۱۳ حصے (۱ تا ۳۰۴)</option>
          {CATEGORIES.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.title} ({cat.rangeLabel})
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#E5DFD3]/70 dark:divide-stone-800/80">
        {filteredTopics.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#57534E] dark:text-stone-400">
            کوئی متعلقہ موضوع نہیں ملا۔
          </div>
        ) : (
          filteredTopics.map((topic) => {
            const isSelected = topic.id === selectedTopicId;
            const count = topicCounts[topic.id] || 0;
            const isFull = count >= 500;
            const isSaved = savedIds.has(topic.id);

            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => onSelectTopic(topic.id)}
                className={`w-full text-right px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-white dark:bg-stone-800/90 text-[#14532D] dark:text-emerald-400 font-semibold'
                    : 'hover:bg-white/60 dark:hover:bg-stone-800/40 text-[#1C1917] dark:text-stone-200'
                }`}
              >
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="text-xs tabular-nums text-[#57534E] dark:text-stone-400 shrink-0 w-7">
                    {toUrduDigits(topic.id)}.
                  </span>
                  <span className="text-sm truncate">{topic.title}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {count > 0 && (
                    <span className="text-[11px] tabular-nums text-[#57534E] dark:text-stone-400">
                      {toUrduDigits(count)}/۵۰۰
                    </span>
                  )}
                  {isSaved && (
                    <Bookmark className="w-3.5 h-3.5 text-[#78350F] dark:text-amber-400 fill-current" />
                  )}
                  {isFull && (
                    <Check className="w-3.5 h-3.5 text-[#14532D] dark:text-emerald-400" />
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
