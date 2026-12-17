import React from 'react';
import { Check, Loader2, Play, Square } from 'lucide-react';
import { CATEGORIES, type TopicItem } from '../data/topics';
import { toUrduDigits } from '../utils/urdu';

const TARGET_PER_TOPIC = 500;
const TOTAL_TARGET = 304 * TARGET_PER_TOPIC;

interface DirectoryViewProps {
  topics: TopicItem[];
  topicCounts: Record<number, number>;
  savedIds: Set<number>;
  onlySaved?: boolean;
  batchRunning: boolean;
  batchProgress: {
    topicId: number;
    topicTitle: string;
    topicCount: number;
    totalQuestions: number;
  } | null;
  onSelectTopic: (topicId: number) => void;
  onStartGlobalBatch: () => void;
  onStartBatchForCategory: (categoryId: string) => void;
  onStopBatch: () => void;
}

export const DirectoryView: React.FC<DirectoryViewProps> = ({
  topics,
  topicCounts,
  savedIds,
  onlySaved = false,
  batchRunning,
  batchProgress,
  onSelectTopic,
  onStartGlobalBatch,
  onStartBatchForCategory,
  onStopBatch,
}) => {
  const visibleTopics = onlySaved ? topics.filter((t) => savedIds.has(t.id)) : topics;

  const totalGenerated = topics.reduce((sum, t) => sum + (topicCounts[t.id] || 0), 0);
  const completed500Topics = topics.filter((t) => (topicCounts[t.id] || 0) >= TARGET_PER_TOPIC).length;
  const globalPct = Math.min(100, (totalGenerated / TOTAL_TARGET) * 100);

  return (
    <div className="space-y-8">
      {/* Global 304 x 500 = 152,000 Progress & Pipeline Header */}
      <div className="bg-white dark:bg-stone-900 border border-[#E5DFD3] dark:border-stone-800 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-semibold text-[#14532D] dark:text-emerald-400 mb-2 tabular-nums">
              {onlySaved
                ? `محفوظ شدہ ابواب · ${toUrduDigits(visibleTopics.length)} موضوعات`
                : `ہدف: ۳۰۴ × ۵۰۰ = ۱۵۲,۰۰۰ سوالات و جوابات · تیار شدہ: ${toUrduDigits(totalGenerated.toLocaleString('en-US'))} (${toUrduDigits(completed500Topics)} مکمل ابواب)`}
            </p>
            <h1 className="font-display-urdu text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-stone-100">
              {onlySaved ? 'آپ کے محفوظ کردہ موضوعات' : '۳۰۴ ابواب — ۵۰۰ سوالات فی باب منصوبہ'}
            </h1>
          </div>

          {!onlySaved && (
            batchRunning && batchProgress ? (
              <div className="flex items-center gap-4 bg-[#F3EFE6] dark:bg-stone-800 px-4 py-3 rounded-lg">
                <Loader2 className="w-4 h-4 animate-spin text-[#14532D] dark:text-emerald-400 shrink-0" />
                <div className="text-xs text-[#1C1917] dark:text-stone-200">
                  <div className="font-semibold">
                    باب {toUrduDigits(batchProgress.topicId)}: {batchProgress.topicTitle}
                  </div>
                  <div className="text-[#57534E] dark:text-stone-400 tabular-nums mt-0.5">
                    {toUrduDigits(batchProgress.topicCount)} / ۵۰۰ · کل {toUrduDigits(batchProgress.totalQuestions.toLocaleString('en-US'))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onStopBatch}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-white dark:bg-stone-900 border border-red-200 dark:border-red-800 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>روکیں</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onStartGlobalBatch}
                disabled={completed500Topics >= topics.length}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] dark:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>تمام ۳۰۴ ابواب (۵۰۰ فی باب) خودکار سلسلہ شروع کریں</span>
              </button>
            )
          )}
        </div>

        {!onlySaved && (
          <div className="space-y-1.5">
            <div className="w-full h-2 bg-[#E5DFD3] dark:bg-stone-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#14532D] dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${globalPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-stone-400 tabular-nums">
              <span>مجموعی پیشرفت: {toUrduDigits(totalGenerated)} / ۱۵۲,۰۰۰</span>
              <span>مکمل ۵۰۰ والے ابواب: {toUrduDigits(completed500Topics)} / ۳۰۴</span>
            </div>
          </div>
        )}
      </div>

      {onlySaved && visibleTopics.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 border border-[#E5DFD3] dark:border-stone-800 rounded-xl p-12 text-center">
          <p className="font-prose-urdu text-base text-[#57534E] dark:text-stone-400">
            ابھی کوئی موضوع محفوظ نہیں کیا گیا۔ مطالعہ کے دوران کسی بھی باب کو محفوظ کریں تاکہ وہ یہاں نظر آئے۔
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {CATEGORIES.map((cat) => {
            const catTopics = visibleTopics.filter((t) => t.categoryId === cat.id);
            if (catTopics.length === 0) return null;
            const catGenerated = catTopics.reduce((s, t) => s + (topicCounts[t.id] || 0), 0);
            const catTarget = catTopics.length * TARGET_PER_TOPIC;
            const allDone = catTopics.every((t) => (topicCounts[t.id] || 0) >= TARGET_PER_TOPIC);

            return (
              <section
                key={cat.id}
                className="bg-white dark:bg-stone-900 border border-[#E5DFD3] dark:border-stone-800 rounded-xl overflow-hidden"
              >
                <div className="px-6 py-4 bg-[#F3EFE6]/55 dark:bg-stone-950/50 border-b border-[#E5DFD3] dark:border-stone-800 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-prose-urdu text-lg font-bold text-[#1C1917] dark:text-stone-100">
                      {cat.title}
                    </h2>
                    <p className="text-xs text-[#57534E] dark:text-stone-400 tabular-nums mt-0.5">
                      ابواب {cat.rangeLabel} · {toUrduDigits(catGenerated)} / {toUrduDigits(catTarget)} سوالات
                    </p>
                  </div>

                  {!onlySaved && !allDone && (
                    <button
                      type="button"
                      disabled={batchRunning}
                      onClick={() => onStartBatchForCategory(cat.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#14532D] dark:text-emerald-400 border border-[#14532D]/30 dark:border-emerald-500/30 hover:bg-[#14532D]/5 dark:hover:bg-emerald-500/10 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>اس حصے کے تمام ابواب (۵۰۰ فی باب) تیار کریں</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-[#E5DFD3]/60 dark:bg-stone-800">
                  {catTopics.map((topic) => {
                    const count = topicCounts[topic.id] || 0;
                    const isFull = count >= TARGET_PER_TOPIC;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => onSelectTopic(topic.id)}
                        className="bg-white dark:bg-stone-900 hover:bg-[#FBF9F5] dark:hover:bg-stone-800/80 px-5 py-3.5 text-right flex items-center justify-between gap-3 transition-colors cursor-pointer"
                      >
                        <div className="flex items-baseline gap-2.5 min-w-0">
                          <span className="text-xs tabular-nums text-[#57534E] dark:text-stone-400 shrink-0">
                            {toUrduDigits(topic.id)}.
                          </span>
                          <span className="text-sm font-medium text-[#1C1917] dark:text-stone-200 truncate">
                            {topic.title}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs tabular-nums text-[#57534E] dark:text-stone-400">
                            {toUrduDigits(count)}/۵۰۰
                          </span>
                          {isFull && (
                            <Check className="w-4 h-4 text-[#14532D] dark:text-emerald-400" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
