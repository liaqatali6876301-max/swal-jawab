import React, { useEffect, useState } from 'react';
import { Download, Loader2, Printer } from 'lucide-react';
import type { TopicQAData } from '../data/topics';
import { toUrduDigits } from '../utils/urdu';

interface ExportViewProps {
  totalQuestions: number;
  completed500Count: number;
  totalTopics: number;
  onSelectTopic: (topicId: number) => void;
}

export const ExportView: React.FC<ExportViewProps> = ({
  totalQuestions,
  completed500Count,
  totalTopics,
  onSelectTopic,
}) => {
  const [items, setItems] = useState<TopicQAData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/qa/export-all');
        if (!res.ok) throw new Error('برآمدی ڈیٹا لوڈ نہیں ہو سکا۔');
        const json = (await res.json()) as { items?: TopicQAData[] };
        if (active) {
          setItems(json.items || []);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'برآمدی ڈیٹا لوڈ نہیں ہو سکا۔');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadAll();
    return () => {
      active = false;
    };
  }, [totalQuestions]);

  return (
    <div className="space-y-6">
      <div className="no-print bg-white dark:bg-stone-900 border border-[#E5DFD3] dark:border-stone-800 rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-semibold text-[#14532D] dark:text-emerald-400 mb-2 tabular-nums">
            {toUrduDigits(items.length)} از {toUrduDigits(totalTopics)} ابواب شروع ·{' '}
            {toUrduDigits(completed500Count)} مکمل (۵۰۰ فی باب) ·{' '}
            {toUrduDigits(totalQuestions)} مجموعی سوالات و جوابات
          </p>
          <h1 className="font-display-urdu text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-stone-100">
            مرتب شدہ کتاب برآمد کریں
          </h1>
          <p className="text-sm text-[#57534E] dark:text-stone-400 mt-2">
            تمام تیار شدہ سوالات و جوابات کا مکمل مجموعہ بغیر کسی حوالہ، حدیث یا صفحہ نمبر کے براہِ راست ڈاؤن لوڈ کریں۔
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href="/api/qa/export-file?format=txt"
            download="fiqh-e-asan-qa-collection.txt"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#14532D] hover:bg-[#114224] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>مکمل اردو کتاب (.txt)</span>
          </a>

          <a
            href="/api/qa/export-file?format=jsonl"
            download="fiqh-e-asan-304x500.jsonl"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-[#1C1917] dark:text-stone-200 border border-[#E5DFD3] dark:border-stone-700 hover:bg-[#F3EFE6] dark:hover:bg-stone-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>ڈیٹاسیٹ (.jsonl)</span>
          </a>

          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-[#1C1917] dark:text-stone-200 border border-[#E5DFD3] dark:border-stone-700 hover:bg-[#F3EFE6] dark:hover:bg-stone-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>پرنٹ</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-stone-900 border border-[#E5DFD3] dark:border-stone-800 rounded-xl p-12 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#14532D] dark:text-emerald-400 mx-auto" />
        </div>
      ) : error ? (
        <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-800 dark:text-red-200">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 border border-[#E5DFD3] dark:border-stone-800 rounded-xl p-12 text-center">
          <p className="font-prose-urdu text-base text-[#57534E] dark:text-stone-400">
            ابھی کوئی باب تیار نہیں کیا گیا۔ مطالعہ یا فہرستِ ابواب میں جا کر تیاری شروع کریں۔
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-stone-900 border border-[#E5DFD3] dark:border-stone-800 rounded-xl divide-y divide-[#E5DFD3] dark:divide-stone-800">
          {items.map((item) => {
            const allQa = [...(item.customQuestions || []), ...(item.qaList || [])];
            return (
              <section key={item.topicId} className="p-6 sm:p-8 max-w-4xl mx-auto">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h2 className="font-display-urdu text-2xl font-bold text-[#1C1917] dark:text-stone-100">
                    <span className="tabular-nums text-[#14532D] dark:text-emerald-400 ml-2">
                      {toUrduDigits(item.topicId)}.
                    </span>
                    {item.topicTitle}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onSelectTopic(item.topicId)}
                    className="no-print text-xs font-medium text-[#14532D] dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    مکمل باب کھولیں
                  </button>
                </div>

                {item.summary && (
                  <p className="font-prose-urdu text-base text-[#57534E] dark:text-stone-400 mb-5">
                    {item.summary}
                  </p>
                )}

                <div className="space-y-5">
                  {allQa.slice(0, 10).map((qa, idx) => (
                    <div key={qa.id} className="pt-3 border-t border-[#E5DFD3]/60 dark:border-stone-800/60">
                      <p className="font-prose-urdu text-base font-bold text-[#1C1917] dark:text-stone-100 mb-1.5">
                        <span className="text-[#14532D] dark:text-emerald-400 ml-2 tabular-nums">
                          سوال {toUrduDigits(idx + 1)}:
                        </span>
                        {qa.question}
                      </p>
                      <p className="font-prose-urdu text-base text-[#292524] dark:text-stone-300">
                        <span className="font-semibold text-[#78350F] dark:text-amber-400 ml-2">
                          جواب:
                        </span>
                        {qa.answer}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
