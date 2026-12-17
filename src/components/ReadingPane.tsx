import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Loader2,
  Moon,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  Square,
  Sun,
} from 'lucide-react';
import { CATEGORIES, type QAPair, type TopicItem, type TopicQAData } from '../data/topics';
import { normalizeSearchText, toUrduDigits } from '../utils/urdu';

export type FontScale = 'sm' | 'md' | 'lg';

const PAGE_SIZE = 25;
const TARGET_PER_TOPIC = 500;

interface ReadingPaneProps {
  topic: TopicItem;
  data: TopicQAData | null;
  isLoading: boolean;
  isGenerating: boolean;
  isGeneratingMore: boolean;
  isBuilding500: boolean;
  isAsking: boolean;
  error: string | null;
  isSaved: boolean;
  isDark: boolean;
  fontScale: FontScale;
  onToggleDark: () => void;
  onFontScaleChange: (scale: FontScale) => void;
  onToggleSave: (topicId: number) => void;
  onGenerate: (force?: boolean) => void;
  onGenerateMore: () => void;
  onBuildTopic500: () => void;
  onStopBuild500: () => void;
  onAskQuestion: (question: string) => Promise<boolean>;
  onSelectTopic: (topicId: number) => void;
  totalTopics: number;
}

export const ReadingPane: React.FC<ReadingPaneProps> = ({
  topic,
  data,
  isLoading,
  isGenerating,
  isGeneratingMore,
  isBuilding500,
  isAsking,
  error,
  isSaved,
  isDark,
  fontScale,
  onToggleDark,
  onFontScaleChange,
  onToggleSave,
  onGenerate,
  onGenerateMore,
  onBuildTopic500,
  onStopBuild500,
  onAskQuestion,
  onSelectTopic,
  totalTopics,
}) => {
  const [customInput, setCustomInput] = useState('');
  const [innerSearch, setInnerSearch] = useState('');
  const [page, setPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  useEffect(() => {
    setPage(1);
    setInnerSearch('');
  }, [topic.id]);

  const category = CATEGORIES.find((c) => c.id === topic.categoryId);
  const allQa: QAPair[] = useMemo(
    () => [...(data?.customQuestions || []), ...(data?.qaList || [])],
    [data]
  );

  const filteredQa = useMemo(() => {
    const q = normalizeSearchText(innerSearch);
    if (!q) return allQa;
    return allQa.filter(
      (item) =>
        normalizeSearchText(item.question).includes(q) ||
        normalizeSearchText(item.answer).includes(q)
    );
  }, [allQa, innerSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredQa.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedQa = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredQa.slice(start, start + PAGE_SIZE);
  }, [filteredQa, safePage]);

  const baseCount = data?.qaList?.length || 0;
  const progressPct = Math.min(100, Math.round((baseCount / TARGET_PER_TOPIC) * 100));

  const proseSizeClass =
    fontScale === 'sm'
      ? 'text-[16px]'
      : fontScale === 'lg'
        ? 'text-[21px]'
        : 'text-[18px]';

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (key === 'all') {
        setCopiedAll(true);
        setTimeout(() => setCopiedAll(false), 1800);
      } else {
        setCopiedId(key);
        setTimeout(() => setCopiedId(null), 1800);
      }
    } catch {
      // ignore
    }
  };

  const buildPlainTopicText = (): string => {
    if (!data) return '';
    const lines: string[] = [`${toUrduDigits(topic.id)}. ${topic.title}`, ''];
    if (data.summary) {
      lines.push(data.summary, '');
    }
    allQa.forEach((item, idx) => {
      lines.push(`سوال ${toUrduDigits(idx + 1)}: ${item.question}`);
      lines.push(`جواب: ${item.answer}`);
      lines.push('');
    });
    return lines.join('\n').trim();
  };

  const handleDownloadTopic = () => {
    const content = buildPlainTopicText();
    if (!content) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `topic-${topic.id}-${topic.title}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = customInput.trim();
    if (!q || isAsking) return;
    const ok = await onAskQuestion(q);
    if (ok) {
      setCustomInput('');
      setPage(1);
    }
  };

  return (
    <div className="bg-white dark:bg-stone-900 border border-[#E5DFD3] dark:border-stone-800 rounded-xl overflow-hidden">
      {/* Workspace Reading Toolbar */}
      <div className="no-print px-6 py-3 border-b border-[#E5DFD3] dark:border-stone-800 bg-[#F3EFE6]/45 dark:bg-stone-950/50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#57534E] dark:text-stone-400">
          <span>اندازِ مطالعہ:</span>
          <div className="flex items-center gap-1 p-0.5 bg-[#E5DFD3]/60 dark:bg-stone-800 rounded-md">
            {(
              [
                { id: 'sm', label: 'چھوٹا' },
                { id: 'md', label: 'درمیانہ' },
                { id: 'lg', label: 'بڑا' },
              ] as const
            ).map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => onFontScaleChange(sz.id)}
                className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  fontScale === sz.id
                    ? 'bg-white dark:bg-stone-900 text-[#1C1917] dark:text-stone-100 font-semibold'
                    : 'text-[#57534E] dark:text-stone-400 hover:text-[#1C1917] dark:hover:text-stone-200'
                }`}
              >
                {sz.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleDark}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#57534E] dark:text-stone-300 hover:text-[#1C1917] dark:hover:text-white border border-[#E5DFD3] dark:border-stone-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isDark ? 'روشن منظر' : 'شبِ مطالعہ'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSave(topic.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isSaved
                ? 'border-[#78350F]/40 dark:border-amber-500/40 bg-[#78350F]/10 dark:bg-amber-500/10 text-[#78350F] dark:text-amber-300'
                : 'border-[#E5DFD3] dark:border-stone-700 text-[#57534E] dark:text-stone-300 hover:text-[#1C1917] dark:hover:text-white'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            <span>{isSaved ? 'محفوظ شدہ' : 'محفوظ کریں'}</span>
          </button>
        </div>
      </div>

      <div className="px-6 sm:px-10 py-8 sm:py-10">
        <div className="max-w-3xl mx-auto">
          {/* Topic Metadata */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] dark:text-stone-400 mb-3">
            <span className="tabular-nums font-semibold text-[#14532D] dark:text-emerald-400">
              باب {toUrduDigits(topic.id)} از {toUrduDigits(totalTopics)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{category?.title || 'فقہی مسائل'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {toUrduDigits(baseCount)} / {toUrduDigits(TARGET_PER_TOPIC)} سوالات و جوابات
            </span>
          </div>

          <h1 className="font-display-urdu text-3xl sm:text-4xl font-bold text-[#1C1917] dark:text-stone-100 mb-4">
            {topic.title}
          </h1>

          {/* 500-Question Progress Bar */}
          <div className="no-print mb-6 space-y-2">
            <div className="w-full h-1.5 bg-[#E5DFD3] dark:bg-stone-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#14532D] dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-[#57534E] dark:text-stone-400">
              آسان عام فہم اردو · صرف سوال و جواب · بغیر حدیث، حوالہ، حاشیہ، صفحہ نمبر اور مشکل عالمانہ عبارات کے
            </p>
          </div>

          {/* Action Bar */}
          <div className="no-print flex flex-wrap items-center gap-2.5 pb-6 border-b border-[#E5DFD3] dark:border-stone-800">
            {baseCount < TARGET_PER_TOPIC && (
              isBuilding500 ? (
                <button
                  type="button"
                  onClick={onStopBuild500}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>تیاری روکیں ({toUrduDigits(baseCount)} / ۵۰۰)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onBuildTopic500}
                  disabled={isGenerating || isGeneratingMore}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#114224] dark:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {baseCount === 0
                      ? '۵۰۰ سوالات و جوابات تیار کریں'
                      : `۵۰۰ مکمل کریں (باقی ${toUrduDigits(TARGET_PER_TOPIC - baseCount)})`}
                  </span>
                </button>
              )
            )}

            {data && allQa.length > 0 && (
              <>
                {baseCount < TARGET_PER_TOPIC && !isBuilding500 && (
                  <button
                    type="button"
                    onClick={onGenerateMore}
                    disabled={isGeneratingMore || isGenerating}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] dark:text-stone-200 border border-[#E5DFD3] dark:border-stone-700 hover:bg-[#F3EFE6] dark:hover:bg-stone-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isGeneratingMore ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>مزید ۲۵ سوالات</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onGenerate(true)}
                  disabled={isGenerating || isGeneratingMore || isBuilding500}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] dark:text-stone-200 border border-[#E5DFD3] dark:border-stone-700 hover:bg-[#F3EFE6] dark:hover:bg-stone-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                  <span>از سرِ نو</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyText(buildPlainTopicText(), 'all')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] dark:text-stone-200 border border-[#E5DFD3] dark:border-stone-700 hover:bg-[#F3EFE6] dark:hover:bg-stone-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedAll ? (
                    <Check className="w-3.5 h-3.5 text-[#14532D] dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedAll ? 'کاپی ہو گیا' : 'مکمل کاپی'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadTopic}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] dark:text-stone-200 border border-[#E5DFD3] dark:border-stone-700 hover:bg-[#F3EFE6] dark:hover:bg-stone-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ڈاؤن لوڈ</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] dark:text-stone-200 border border-[#E5DFD3] dark:border-stone-700 hover:bg-[#F3EFE6] dark:hover:bg-stone-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>پرنٹ</span>
                </button>
              </>
            )}
          </div>

          {error && (
            <div className="my-6 p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          {isBuilding500 && (
            <div className="my-4 p-4 rounded-lg bg-[#F3EFE6] dark:bg-stone-800/70 border border-[#E5DFD3] dark:border-stone-700 flex items-center gap-3 text-sm text-[#1C1917] dark:text-stone-200">
              <Loader2 className="w-4 h-4 animate-spin text-[#14532D] dark:text-emerald-400 shrink-0" />
              <span>
                "{topic.title}" کے ۵۰۰ سوالات مرحلہ وار تیار ہو رہے ہیں ({toUrduDigits(baseCount)} / ۵۰۰ مکمل)... ہر مرحلہ خودکار محفوظ ہو رہا ہے۔
              </span>
            </div>
          )}

          {isLoading || (isGenerating && allQa.length === 0) ? (
            <div className="py-16 text-center space-y-4">
              <Loader2 className="w-8 h-8 animate-spin text-[#14532D] dark:text-emerald-400 mx-auto" />
              <p className="font-prose-urdu text-base text-[#57534E] dark:text-stone-300">
                "{topic.title}" کے مسائل آسان اردو سوال و جواب میں تیار کیے جا رہے ہیں...
              </p>
            </div>
          ) : !data || allQa.length === 0 ? (
            <div className="my-8 p-8 sm:p-10 rounded-xl bg-[#FBF9F5] dark:bg-stone-950/60 border border-[#E5DFD3] dark:border-stone-800 text-center space-y-5">
              <h2 className="font-prose-urdu text-xl font-semibold text-[#1C1917] dark:text-stone-100">
                اس موضوع کے سوال و جواب ابھی تیار نہیں کیے گئے
              </h2>
              <p className="font-prose-urdu text-sm sm:text-base text-[#57534E] dark:text-stone-400 max-w-xl mx-auto">
                آپ فوری طور پر ابتدائی ۲۰ سوالات تیار کر سکتے ہیں یا مسلسل ۵۰۰ سوالات و جوابات کی تیاری شروع کر سکتے ہیں۔
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onGenerate(false)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#14532D] dark:text-emerald-400 border border-[#14532D]/40 dark:border-emerald-500/40 hover:bg-[#14532D]/5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>ابتدائی ۲۰ سوالات تیار کریں</span>
                </button>
                <button
                  type="button"
                  onClick={onBuildTopic500}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>مکمل ۵۰۰ سوالات تیار کریں</span>
                </button>
              </div>
            </div>
          ) : (
            <div>
              {data.summary && (
                <div className="py-6 border-b border-[#E5DFD3] dark:border-stone-800">
                  <p className={`font-prose-urdu ${proseSizeClass} text-[#44403C] dark:text-stone-300`}>
                    {data.summary}
                  </p>
                </div>
              )}

              {/* Custom Question + In-Topic Search */}
              <div className="no-print py-6 border-b border-[#E5DFD3] dark:border-stone-800 space-y-4">
                <form onSubmit={handleAskSubmit}>
                  <label
                    htmlFor="custom-fiqh-question"
                    className="block text-xs font-semibold text-[#57534E] dark:text-stone-400 mb-2"
                  >
                    اس موضوع پر اپنا کوئی خاص سوال پوچھیں
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="custom-fiqh-question"
                      type="text"
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder={`مثلاً: ${topic.title} کے متعلق کوئی عملی سوال لکھیں...`}
                      className="flex-1 px-4 py-2.5 text-sm bg-[#FBF9F5] dark:bg-stone-950 border border-[#E5DFD3] dark:border-stone-700 rounded-lg text-[#1C1917] dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#14532D]/30"
                    />
                    <button
                      type="submit"
                      disabled={isAsking || customInput.trim().length < 3}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#14532D] hover:bg-[#114224] dark:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isAsking ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>جواب حاصل کریں</span>
                    </button>
                  </div>
                </form>

                {allQa.length > 25 && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="w-3.5 h-3.5 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={innerSearch}
                        onChange={(e) => {
                          setInnerSearch(e.target.value);
                          setPage(1);
                        }}
                        placeholder="ان سوالات میں تلاش کریں..."
                        className="w-full pr-8 pl-3 py-1.5 text-xs bg-[#FBF9F5] dark:bg-stone-950 border border-[#E5DFD3] dark:border-stone-700 rounded-lg text-[#1C1917] dark:text-stone-100"
                      />
                    </div>
                    <span className="text-xs text-[#57534E] dark:text-stone-400 tabular-nums">
                      صفحہ {toUrduDigits(safePage)} از {toUrduDigits(totalPages)} · کل {toUrduDigits(filteredQa.length)} نتائج
                    </span>
                  </div>
                )}
              </div>

              {/* Paged Q&A List */}
              <div className="divide-y divide-[#E5DFD3] dark:divide-stone-800">
                {pagedQa.map((item, idx) => {
                  const globalNumber = (safePage - 1) * PAGE_SIZE + idx + 1;
                  const pairText = `سوال: ${item.question}\nجواب: ${item.answer}`;
                  return (
                    <article key={item.id} className="py-7 group">
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <h2
                          className={`font-prose-urdu ${proseSizeClass} font-bold text-[#14532D] dark:text-emerald-400`}
                        >
                          <span className="tabular-nums ml-2">سوال {toUrduDigits(globalNumber)}:</span>
                          <span className="text-[#1C1917] dark:text-stone-100">{item.question}</span>
                        </h2>

                        <button
                          type="button"
                          onClick={() => handleCopyText(pairText, item.id)}
                          aria-label="سوال اور جواب کاپی کریں"
                          className="no-print p-1.5 text-stone-400 hover:text-[#1C1917] dark:hover:text-stone-200 opacity-60 group-hover:opacity-100 transition-opacity rounded-md shrink-0 cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-4 h-4 text-[#14532D] dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <div className={`font-prose-urdu ${proseSizeClass} text-[#292524] dark:text-stone-200`}>
                        <span className="font-semibold text-[#78350F] dark:text-amber-400 ml-2">
                          جواب:
                        </span>
                        <span>{item.answer}</span>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Inner Pagination */}
              {totalPages > 1 && (
                <div className="no-print py-4 border-t border-[#E5DFD3] dark:border-stone-800 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 text-xs font-medium border border-[#E5DFD3] dark:border-stone-700 rounded-lg disabled:opacity-40 cursor-pointer"
                  >
                    پچھلے ۲۵ سوالات
                  </button>
                  <span className="text-xs text-[#57534E] dark:text-stone-400 tabular-nums">
                    صفحہ {toUrduDigits(safePage)} / {toUrduDigits(totalPages)}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 text-xs font-medium border border-[#E5DFD3] dark:border-stone-700 rounded-lg disabled:opacity-40 cursor-pointer"
                  >
                    اگلے ۲۵ سوالات
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Previous / Next Topic Navigation */}
          <div className="no-print mt-8 pt-6 border-t border-[#E5DFD3] dark:border-stone-800 flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={topic.id <= 1}
              onClick={() => onSelectTopic(topic.id - 1)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1C1917] dark:text-stone-200 border border-[#E5DFD3] dark:border-stone-700 hover:bg-[#F3EFE6] dark:hover:bg-stone-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
              <span>پچھلا باب</span>
            </button>

            <span className="text-xs text-[#57534E] dark:text-stone-400 tabular-nums">
              {toUrduDigits(topic.id)} / {toUrduDigits(totalTopics)}
            </span>

            <button
              type="button"
              disabled={topic.id >= totalTopics}
              onClick={() => onSelectTopic(topic.id + 1)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1C1917] dark:text-stone-200 border border-[#E5DFD3] dark:border-stone-700 hover:bg-[#F3EFE6] dark:hover:bg-stone-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>اگلا باب</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
