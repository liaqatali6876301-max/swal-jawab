import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, Download, Loader2, Play, Search, Square } from 'lucide-react';
import { TOPICS } from './data/topics';
import { toUrduDigits } from './utils/urdu';

type PageView = 'question' | 'answer' | 'builder';

interface StatusPayload {
  counts: Record<number, number>;
  totalQuestions: number;
  completed500Count: number;
  totalTarget: number;
  builder: {
    running: boolean;
    currentTopicId: number;
    currentTopicTitle: string;
    lastError: string | null;
  };
}

export default function App() {
  const [page, setPage] = useState<PageView>('question');
  const [query, setQuery] = useState('');
  const [submittedQuestion, setSubmittedQuestion] = useState('');
  const [answerText, setAnswerText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<StatusPayload | null>(null);

  const loadStatus = async () => {
    try {
      const res = await fetch('/api/qa/status');
      if (res.ok) {
        const json = (await res.json()) as StatusPayload;
        setStatus(json);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (page !== 'builder') return;
    loadStatus();
    const timer = setInterval(loadStatus, 3000);
    return () => clearInterval(timer);
  }, [page]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q || loading) return;

    setSubmittedQuestion(q);
    setAnswerText('');
    setError(null);
    setLoading(true);
    setPage('answer');

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      });
      const json = (await res.json()) as { question?: string; answer?: string; error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'جواب تیار کرنے میں مسئلہ پیش آیا۔');
      }
      if (json.question) setSubmittedQuestion(json.question);
      setAnswerText(json.answer || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'جواب تیار کرنے میں مسئلہ پیش آیا۔');
    } finally {
      setLoading(false);
    }
  };

  const handleBackToQuestion = () => {
    setPage('question');
    setError(null);
    setCopied(false);
  };

  const handleCopy = async () => {
    if (!answerText) return;
    try {
      await navigator.clipboard.writeText(`سوال: ${submittedQuestion}\n\nجواب: ${answerText}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleStartBuilder = async () => {
    await fetch('/api/builder/start', { method: 'POST' });
    await loadStatus();
  };

  const handleStopBuilder = async () => {
    await fetch('/api/builder/stop', { method: 'POST' });
    await loadStatus();
  };

  // Page 1: Strictly ONLY the book title "سوال جواب" and the question search bar
  if (page === 'question') {
    return (
      <main className="min-h-screen w-full bg-[#FBF9F5] text-[#1C1917] flex items-center justify-center px-4">
        <div className="w-full max-w-2xl text-center space-y-10">
          <h1 className="font-display-urdu text-5xl sm:text-6xl font-bold text-[#1C1917]">
            سوال جواب
          </h1>

          <form onSubmit={handleSubmit} className="w-full">
            <div className="relative flex items-center bg-white border border-[#E5DFD3] rounded-2xl shadow-xs focus-within:border-[#14532D] focus-within:ring-2 focus-within:ring-[#14532D]/15 transition-all">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="اپنا سوال لکھیں..."
                aria-label="سوال لکھیں"
                autoFocus
                className="w-full bg-transparent pr-5 pl-16 py-4 sm:py-5 text-base sm:text-lg font-prose-urdu text-[#1C1917] placeholder:text-stone-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={query.trim().length < 2}
                aria-label="جواب حاصل کریں"
                className="absolute left-2.5 p-3 rounded-xl bg-[#14532D] hover:bg-[#114224] disabled:opacity-40 text-white transition-colors cursor-pointer"
              >
                <Search className="w-5 h-5" />
              </button>
            </div>
          </form>
        </div>
      </main>
    );
  }

  // Page 3 (Secondary): 304 x 500 = 152,000 Server Background Builder & Download
  if (page === 'builder') {
    const totalGen = status?.totalQuestions || 0;
    const totalTarget = status?.totalTarget || 152000;
    const pct = Math.min(100, (totalGen / totalTarget) * 100);

    return (
      <main className="min-h-screen w-full bg-[#FBF9F5] text-[#1C1917] px-4 sm:px-8 py-10">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#E5DFD3]">
            <button
              type="button"
              onClick={handleBackToQuestion}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1C1917] bg-white border border-[#E5DFD3] hover:bg-[#F3EFE6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>سوال جواب پر واپس</span>
            </button>

            <span className="font-display-urdu text-xl font-bold text-[#1C1917]">سوال جواب</span>
          </div>

          <section className="bg-white border border-[#E5DFD3] rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display-urdu text-2xl font-bold text-[#1C1917]">
                  ۳۰۴ ابواب × ۵۰۰ = ۱۵۲,۰۰۰ سوالات و جوابات
                </h1>
                <p className="text-sm text-[#57534E] tabular-nums mt-1">
                  تیار شدہ: {toUrduDigits(totalGen)} / ۱۵۲,۰۰۰ · مکمل ابواب: {toUrduDigits(status?.completed500Count || 0)} / ۳۰۴
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {status?.builder.running ? (
                  <button
                    type="button"
                    onClick={handleStopBuilder}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    <span>تیاری روکیں</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartBuilder}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#14532D] hover:bg-[#114224] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4" />
                    <span>سلسلہ شروع کریں</span>
                  </button>
                )}

                <a
                  href="/api/qa/export-file?format=txt"
                  download="sawal-jawab.txt"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#1C1917] border border-[#E5DFD3] hover:bg-[#F3EFE6] rounded-lg whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>ڈاؤن لوڈ (.txt)</span>
                </a>
              </div>
            </div>

            <div className="w-full h-2 bg-[#E5DFD3] rounded-full overflow-hidden">
              <div className="h-full bg-[#14532D] transition-all duration-300" style={{ width: `${pct}%` }} />
            </div>

            {status?.builder.running && (
              <p className="text-xs text-[#14532D]">
                اس وقت تیار ہو رہا ہے: باب {toUrduDigits(status.builder.currentTopicId)} — {status.builder.currentTopicTitle}
              </p>
            )}
            {status?.builder.lastError && (
              <p className="text-xs text-red-700">{status.builder.lastError}</p>
            )}
          </section>

          <section className="bg-white border border-[#E5DFD3] rounded-2xl overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[#E5DFD3]">
              {TOPICS.map((t) => {
                const count = status?.counts?.[t.id] || 0;
                return (
                  <div
                    key={t.id}
                    className="bg-white px-4 py-3 flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="truncate">
                      <span className="tabular-nums text-[#57534E] ml-1.5">{toUrduDigits(t.id)}.</span>
                      {t.title}
                    </span>
                    <span className="text-xs tabular-nums text-[#57534E] shrink-0">
                      {toUrduDigits(count)}/۵۰۰
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    );
  }

  // Page 2: Answer Page
  return (
    <main className="min-h-screen w-full bg-[#FBF9F5] text-[#1C1917] px-4 sm:px-8 py-10 sm:py-16">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-[#E5DFD3]">
          <button
            type="button"
            onClick={handleBackToQuestion}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1C1917] bg-white border border-[#E5DFD3] hover:bg-[#F3EFE6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>نیا سوال</span>
          </button>

          <span className="font-display-urdu text-xl font-bold text-[#1C1917] whitespace-nowrap shrink-0">
            سوال جواب
          </span>
        </div>

        <article className="mt-8 bg-white border border-[#E5DFD3] rounded-2xl p-6 sm:p-10 space-y-8">
          <div className="pb-6 border-b border-[#E5DFD3]">
            <p className="text-xs font-semibold text-[#14532D] mb-2">سوال</p>
            <h1 className="font-prose-urdu text-xl sm:text-2xl font-bold text-[#1C1917]">
              {submittedQuestion}
            </h1>
          </div>

          {loading ? (
            <div className="py-12 text-center space-y-4">
              <Loader2 className="w-7 h-7 animate-spin text-[#14532D] mx-auto" />
              <p className="font-prose-urdu text-base text-[#57534E]">
                جواب تیار کیا جا رہا ہے...
              </p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-semibold text-[#78350F] mb-3">جواب</p>
                <div className="font-prose-urdu text-lg sm:text-[19px] leading-[2.1] text-[#292524] whitespace-pre-line">
                  {answerText}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E5DFD3] flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setPage('builder')}
                  className="text-xs text-[#57534E] hover:text-[#1C1917] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ۳۰۴ ابواب (۱۵۲,۰۰۰) تیاری اور ڈاؤن لوڈ
                </button>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#1C1917] border border-[#E5DFD3] hover:bg-[#F3EFE6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#14532D]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? 'کاپی ہو گیا' : 'کاپی کریں'}</span>
                </button>
              </div>
            </div>
          )}
        </article>
      </div>
    </main>
  );
}
