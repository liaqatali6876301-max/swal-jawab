import fs from 'node:fs';
import path from 'node:path';
import type { TopicItem } from '../src/data/topics.ts';

interface BookPage {
  page: number;
  rawText: string;
  normalizedText: string;
  lines: string[];
}

const BOOK_PATH = path.resolve(process.cwd(), 'public/assets/aistudio/20jildall__1__706105e6.txt');

let cachedPages: BookPage[] | null = null;

export function normalizeUrdu(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ىي]/g, 'ی')
    .replace(/ة/g, 'ہ')
    .replace(/ۃ/g, 'ہ')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ھ/g, 'ہ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadBookPages(): BookPage[] {
  if (cachedPages) return cachedPages;

  if (!fs.existsSync(BOOK_PATH)) {
    cachedPages = [];
    return cachedPages;
  }

  const raw = fs.readFileSync(BOOK_PATH, 'utf8');
  const chunks = raw.split(/=== صفحہ (\d+) ===/);
  const pages: BookPage[] = [];

  for (let i = 1; i < chunks.length; i += 2) {
    const pageNum = Number(chunks[i]);
    const text = (chunks[i + 1] || '').trim();
    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    pages.push({
      page: pageNum,
      rawText: text,
      normalizedText: normalizeUrdu(text),
      lines,
    });
  }

  cachedPages = pages;
  return pages;
}

function cleanPageTextForModel(rawText: string): string {
  const lines = rawText.split('\n');
  const kept: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('=== صفحہ')) continue;
    if (line.startsWith('حوالہ:') || line.startsWith('حوالہ :') || line.startsWith('(حوالہ')) continue;
    if (/^\[?صفحہ\s*[\d۰-۹]+/.test(line)) continue;
    if (/^حدیث\s*[\(（\d۰-۹]/.test(line)) continue;
    if (line.includes('الفتاویٰ') && line.includes('ص ')) continue;
    if (line.includes('شریعت حصہ') && line.includes('صفحہ')) continue;

    const cleaned = line
      .replace(/[\(\[（][^)\]）]*(?:صفحہ|ص\s*[\d۰-۹]+|ج\s*[\d۰-۹]+|حدیث\s*[\d۰-۹]+|حوالہ)[^)\]）]*[\)\]）]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length > 0) {
      kept.push(cleaned);
    }
  }

  return kept.join('\n');
}

function buildSearchTerms(topic: TopicItem): string[] {
  const rawTerms = [
    topic.title.replace(/\(.*?\)/g, '').trim(),
    ...(topic.keywords || []),
  ];

  const parenMatch = topic.title.match(/\(([^)]+)\)/);
  if (parenMatch && parenMatch[1]) {
    rawTerms.push(parenMatch[1].trim());
  }

  const stripped = topic.title
    .replace(/\(.*?\)/g, '')
    .replace(/\b(کا بیان|کی بیان|کے احکام|کا حکم|کی فرضیت|کی فضیلت|کی شرائط|کے فرائض|کے واجبات|کے آداب|کی اقسام|کی حد|کے ارکان)\b/g, '')
    .trim();
  if (stripped.length >= 2) {
    rawTerms.push(stripped);
  }

  const unique = new Set<string>();
  for (const t of rawTerms) {
    const norm = normalizeUrdu(t);
    if (norm.length >= 2) unique.add(norm);
  }
  return Array.from(unique);
}

export function extractTopicContext(
  topic: TopicItem,
  sliceIndex = 0
): { excerpt: string; matchedPageCount: number } {
  const pages = loadBookPages();
  if (pages.length === 0) {
    return { excerpt: '', matchedPageCount: 0 };
  }

  const totalPages = pages[pages.length - 1].page || 1281;
  const expectedPage = Math.round(((topic.id - 1) / 303) * (totalPages - 1)) + 1;
  const searchTerms = buildSearchTerms(topic);
  const primaryTitleNorm = normalizeUrdu(topic.title.replace(/\(.*?\)/g, '').trim());

  const scored = pages.map((p) => {
    let score = 0;

    const dist = Math.abs(p.page - expectedPage);
    if (dist <= 90) {
      score += 18 - (dist / 90) * 10;
    } else if (dist <= 200) {
      score += 6 - ((dist - 90) / 110) * 5;
    }

    for (const term of searchTerms) {
      if (p.normalizedText.includes(term)) {
        const parts = p.normalizedText.split(term);
        const count = Math.min(parts.length - 1, 6);
        const weight = term === primaryTitleNorm ? 12 : 6;
        score += count * weight;

        for (const line of p.lines.slice(0, 15)) {
          if (line.length < 55 && normalizeUrdu(line).includes(term)) {
            score += 18;
            break;
          }
        }
      }
    }

    return { page: p, score, dist };
  });

  scored.sort((a, b) => b.score - a.score || a.dist - b.dist);

  // Build an ordered pool of up to 24 relevant pages so repeated batches (toward 500 Q&As) rotate across all sub-pages
  const topHits = scored.filter((s) => s.score > 10).slice(0, 14);
  const poolSet = new Set<number>();

  if (topHits.length === 0) {
    for (let pg = Math.max(1, expectedPage - 8); pg <= Math.min(totalPages, expectedPage + 12); pg++) {
      poolSet.add(pg);
    }
  } else {
    const anchor = topHits[0].page.page;
    for (let pg = Math.max(1, anchor - 1); pg <= Math.min(totalPages, anchor + 8); pg++) {
      poolSet.add(pg);
    }
    for (const hit of topHits.slice(1, 10)) {
      poolSet.add(hit.page.page);
      if (hit.page.page + 1 <= totalPages) {
        poolSet.add(hit.page.page + 1);
      }
    }
  }

  const poolPages = Array.from(poolSet)
    .sort((a, b) => a - b)
    .map((num) => pages.find((p) => p.page === num))
    .filter((p): p is BookPage => Boolean(p));

  // Rotate window based on sliceIndex so later batches see fresh pages from the chapter
  const windowSize = 6;
  const startOffset = poolPages.length > windowSize ? (sliceIndex * 2) % poolPages.length : 0;
  const orderedPages: BookPage[] = [];
  for (let i = 0; i < Math.min(windowSize, poolPages.length); i++) {
    orderedPages.push(poolPages[(startOffset + i) % poolPages.length]);
  }

  let excerpt = '';
  const MAX_CHARS = 14000;
  for (const p of orderedPages) {
    const cleaned = cleanPageTextForModel(p.rawText);
    if (!cleaned) continue;
    if (excerpt.length + cleaned.length > MAX_CHARS) {
      const remaining = MAX_CHARS - excerpt.length;
      if (remaining > 400) {
        excerpt += `\n${cleaned.slice(0, remaining)}`;
      }
      break;
    }
    excerpt += (excerpt ? '\n\n' : '') + cleaned;
  }

  return {
    excerpt: excerpt.trim(),
    matchedPageCount: orderedPages.length,
  };
}

const URDU_STOP_WORDS = new Set([
  'کیا', 'کیوں', 'کب', 'کہاں', 'کون', 'کیسے', 'کس', 'کتنے', 'کتنا', 'کتنی',
  'ہے', 'ہیں', 'تھا', 'تھی', 'تھے', 'ہو', 'ہوگا', 'ہوگی', 'ہوں', 'گے',
  'کا', 'کی', 'کے', 'کو', 'میں', 'پر', 'سے', 'تک', 'اور', 'یا', 'اگر',
  'تو', 'بھی', 'ہی', 'نہ', 'نہیں', 'کر', 'کرنا', 'کرنے', 'کرتا', 'کرتی',
  'دینا', 'لینا', 'والا', 'والی', 'والے', 'اس', 'ان', 'یہ', 'وہ', 'جو',
  'بتائیں', 'بتائیے', 'سمجھائیں', 'حکم', 'مسئلہ', 'شرعی', 'سوال', 'جواب',
  'بارے', 'متعلق', 'لیے', 'لئے', 'جائز', 'ناجائز',
]);

export function extractContextForFreeQuestion(
  question: string,
  topics: TopicItem[]
): { excerpt: string; matchedPageCount: number } {
  const pages = loadBookPages();
  if (pages.length === 0) {
    return { excerpt: '', matchedPageCount: 0 };
  }

  const normQ = normalizeUrdu(question);
  const words = normQ
    .split(/\s+/)
    .map((w) => w.replace(/[؟?!.,،؛:]/g, '').trim())
    .filter((w) => w.length >= 2 && !URDU_STOP_WORDS.has(w));

  // Find matching topics first to leverage sequential topic knowledge
  const topicMatches = topics
    .map((t) => {
      const tNorm = normalizeUrdu(t.title.replace(/\(.*?\)/g, ''));
      let score = 0;
      for (const w of words) {
        if (tNorm.includes(w)) score += 10;
        for (const kw of t.keywords || []) {
          if (normalizeUrdu(kw).includes(w)) score += 6;
        }
      }
      return { topic: t, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);

  const searchTerms = Array.from(new Set(words));
  if (topicMatches.length > 0) {
    const topTopic = topicMatches[0].topic;
    const tTerms = buildSearchTerms(topTopic);
    for (const term of tTerms.slice(0, 4)) {
      if (!searchTerms.includes(term)) searchTerms.push(term);
    }
  }

  if (searchTerms.length === 0) {
    return extractTopicContext(topics[0], 0);
  }

  const scored = pages.map((p) => {
    let score = 0;
    for (const term of searchTerms) {
      if (p.normalizedText.includes(term)) {
        const count = Math.min(p.normalizedText.split(term).length - 1, 6);
        score += count * (words.includes(term) ? 10 : 6);
        for (const line of p.lines.slice(0, 12)) {
          if (line.length < 55 && normalizeUrdu(line).includes(term)) {
            score += 14;
            break;
          }
        }
      }
    }
    return { page: p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const topHits = scored.filter((s) => s.score > 0).slice(0, 5);
  const selectedPages = new Set<number>();

  if (topHits.length === 0) {
    for (let i = 1; i <= Math.min(5, pages.length); i++) selectedPages.add(i);
  } else {
    const anchor = topHits[0].page.page;
    for (let pg = anchor; pg <= Math.min(pages.length, anchor + 2); pg++) {
      selectedPages.add(pg);
    }
    for (const hit of topHits.slice(1, 5)) {
      selectedPages.add(hit.page.page);
      if (hit.page.page + 1 <= pages.length) {
        selectedPages.add(hit.page.page + 1);
      }
    }
  }

  const orderedPages = Array.from(selectedPages)
    .sort((a, b) => a - b)
    .map((num) => pages.find((p) => p.page === num))
    .filter((p): p is BookPage => Boolean(p));

  let excerpt = '';
  const MAX_CHARS = 14000;
  for (const p of orderedPages) {
    const cleaned = cleanPageTextForModel(p.rawText);
    if (!cleaned) continue;
    if (excerpt.length + cleaned.length > MAX_CHARS) {
      const remaining = MAX_CHARS - excerpt.length;
      if (remaining > 400) excerpt += `\n${cleaned.slice(0, remaining)}`;
      break;
    }
    excerpt += (excerpt ? '\n\n' : '') + cleaned;
  }

  return {
    excerpt: excerpt.trim(),
    matchedPageCount: orderedPages.length,
  };
}
