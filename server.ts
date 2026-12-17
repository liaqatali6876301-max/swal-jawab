import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { TOPICS, type TopicQAData } from './src/data/topics.ts';
import { loadBookPages, normalizeUrdu } from './server/bookIndex.ts';
import {
  answerFreeQuestion,
  askTopicQuestion,
  deduplicateQAPairs,
  generateTopicQA,
  generateTopicQABatch,
} from './server/geminiQa.ts';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const TOPICS_DIR = path.join(DATA_DIR, 'topics');
const LEGACY_CACHE_FILE = path.join(DATA_DIR, 'qa-cache.json');
const TARGET_PER_TOPIC = 500;

function ensureDirs(): void {
  if (!fs.existsSync(TOPICS_DIR)) {
    fs.mkdirSync(TOPICS_DIR, { recursive: true });
  }
}

function topicFilePath(topicId: number): string {
  return path.join(TOPICS_DIR, `topic-${topicId}.json`);
}

function readTopicData(topicId: number): TopicQAData | null {
  try {
    const file = topicFilePath(topicId);
    if (!fs.existsSync(file)) return null;
    const raw = fs.readFileSync(file, 'utf8');
    return JSON.parse(raw) as TopicQAData;
  } catch {
    return null;
  }
}

function writeTopicData(data: TopicQAData): void {
  ensureDirs();
  const file = topicFilePath(data.topicId);
  const tmpFile = `${file}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, file);
}

function migrateLegacyCacheIfNeeded(): void {
  if (!fs.existsSync(LEGACY_CACHE_FILE)) return;
  try {
    const raw = fs.readFileSync(LEGACY_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, TopicQAData>;
    for (const item of Object.values(parsed)) {
      if (item && typeof item.topicId === 'number' && !fs.existsSync(topicFilePath(item.topicId))) {
        writeTopicData(item);
      }
    }
    fs.renameSync(LEGACY_CACHE_FILE, `${LEGACY_CACHE_FILE}.migrated`);
  } catch {
    // ignore
  }
}

const topicCounts = new Map<number, number>();

function buildInitialCountsIndex(): void {
  ensureDirs();
  migrateLegacyCacheIfNeeded();
  const files = fs.readdirSync(TOPICS_DIR);
  for (const f of files) {
    const match = f.match(/^topic-(\d+)\.json$/);
    if (!match) continue;
    const id = Number(match[1]);
    const data = readTopicData(id);
    if (data) {
      const count = (data.qaList?.length || 0) + (data.customQuestions?.length || 0);
      if (count > 0) topicCounts.set(id, count);
    }
  }
}

function updateTopicCount(data: TopicQAData): number {
  const count = (data.qaList?.length || 0) + (data.customQuestions?.length || 0);
  if (count > 0) {
    topicCounts.set(data.topicId, count);
  }
  return count;
}

function findMatchingStoredQA(userQuestion: string): { question: string; answer: string } | null {
  const normQ = normalizeUrdu(userQuestion).replace(/[؟?!.,،؛:]/g, '').trim();
  const qWords = normQ.split(/\s+/).filter((w) => w.length >= 2);
  if (qWords.length === 0) return null;

  let bestScore = 0;
  let bestPair: { question: string; answer: string } | null = null;

  for (const topicId of topicCounts.keys()) {
    const data = readTopicData(topicId);
    if (!data) continue;
    const pairs = [...(data.customQuestions || []), ...(data.qaList || [])];
    for (const p of pairs) {
      const normP = normalizeUrdu(p.question).replace(/[؟?!.,،؛:]/g, '').trim();
      if (normP === normQ) {
        return { question: p.question, answer: p.answer };
      }
      let matched = 0;
      for (const w of qWords) {
        if (normP.includes(w)) matched += 1;
      }
      const ratio = matched / qWords.length;
      if (ratio >= 0.8 && matched >= 2 && ratio > bestScore) {
        bestScore = ratio;
        bestPair = { question: p.question, answer: p.answer };
      }
    }
  }

  return bestPair;
}

// Background 304 x 500 = 152,000 server-side worker state
const builderState = {
  running: false,
  stopRequested: false,
  currentTopicId: 1,
  currentTopicTitle: '',
  lastError: null as string | null,
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runBackgroundBuilder(): Promise<void> {
  if (builderState.running) return;
  builderState.running = true;
  builderState.stopRequested = false;
  builderState.lastError = null;

  try {
    for (const topic of TOPICS) {
      if (builderState.stopRequested) break;
      const existingInitial = readTopicData(topic.id);
      let currentCount = existingInitial?.qaList?.length || 0;
      if (currentCount >= TARGET_PER_TOPIC) continue;

      builderState.currentTopicId = topic.id;
      builderState.currentTopicTitle = topic.title;

      let consecutiveZero = 0;
      while (!builderState.stopRequested && currentCount < TARGET_PER_TOPIC) {
        const existing = readTopicData(topic.id) || {
          topicId: topic.id,
          topicTitle: topic.title,
          summary: '',
          qaList: [],
          updatedAt: new Date().toISOString(),
        };

        const remaining = TARGET_PER_TOPIC - existing.qaList.length;
        const batchSize = Math.min(30, Math.max(10, remaining));
        const batchIndex = Math.floor(existing.qaList.length / 25);

        try {
          const { summary, newPairs } = await generateTopicQABatch(topic, {
            batchSize,
            batchIndex,
            existingQuestions: existing.qaList.map((q) => q.question),
          });

          const uniqueAdded = deduplicateQAPairs(existing.qaList, newPairs);
          const updatedList = [...existing.qaList, ...uniqueAdded].slice(0, TARGET_PER_TOPIC);
          const updated: TopicQAData = {
            ...existing,
            summary: existing.summary || summary,
            qaList: updatedList,
            updatedAt: new Date().toISOString(),
          };

          writeTopicData(updated);
          updateTopicCount(updated);
          currentCount = updatedList.length;

          if (uniqueAdded.length === 0) {
            consecutiveZero += 1;
            if (consecutiveZero >= 2) break;
          } else {
            consecutiveZero = 0;
          }

          await sleep(400);
        } catch (err) {
          const formatted = formatErrorMessage(err);
          builderState.lastError = formatted.message;
          if (formatted.status === 429) {
            await sleep(8000);
          } else {
            builderState.stopRequested = true;
            break;
          }
        }
      }
    }
  } finally {
    builderState.running = false;
  }
}

function formatErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'جیمنائی API کی درست نہیں ہے یا دستیاب نہیں ہے۔ براہ کرم Settings > Secrets میں GEMINI_API_KEY چیک کریں۔',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'اس وقت درخواستوں کی حد پوری ہو گئی ہے۔ چند لمحے انتظار کر کے دوبارہ کوشش کریں۔',
    };
  }
  return {
    status: 500,
    message: 'سوال و جواب تیار کرنے میں عارضی مسئلہ پیش آیا۔ براہ کرم دوبارہ کوشش کریں۔',
  };
}

async function startServer(): Promise<void> {
  loadBookPages();
  buildInitialCountsIndex();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const pages = loadBookPages();
    res.json({
      ok: true,
      pagesIndexed: pages.length,
      cachedTopics: topicCounts.size,
      targetPerTopic: TARGET_PER_TOPIC,
      totalTarget: TOPICS.length * TARGET_PER_TOPIC,
    });
  });

  app.get('/api/qa/status', (_req, res) => {
    const counts: Record<number, number> = {};
    let totalQuestions = 0;
    let completed500Count = 0;
    const completedIds: number[] = [];

    for (const [id, count] of topicCounts.entries()) {
      counts[id] = count;
      totalQuestions += count;
      if (count > 0) completedIds.push(id);
      if (count >= TARGET_PER_TOPIC) completed500Count += 1;
    }

    res.json({
      completedIds,
      counts,
      totalQuestions,
      completed500Count,
      targetPerTopic: TARGET_PER_TOPIC,
      totalTarget: TOPICS.length * TARGET_PER_TOPIC,
      builder: {
        running: builderState.running,
        currentTopicId: builderState.currentTopicId,
        currentTopicTitle: builderState.currentTopicTitle,
        lastError: builderState.lastError,
      },
    });
  });

  app.post('/api/builder/start', (_req, res) => {
    if (!builderState.running) {
      void runBackgroundBuilder();
    }
    res.json({ running: true });
  });

  app.post('/api/builder/stop', (_req, res) => {
    builderState.stopRequested = true;
    res.json({ stopping: true });
  });

  app.get('/api/qa/export-file', (req, res) => {
    const format = req.query.format === 'jsonl' ? 'jsonl' : 'txt';
    const filename =
      format === 'jsonl'
        ? 'sawal-jawab-304x500.jsonl'
        : 'sawal-jawab.txt';

    res.setHeader(
      'Content-Type',
      format === 'jsonl' ? 'application/x-ndjson; charset=utf-8' : 'text/plain; charset=utf-8'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    for (const topic of TOPICS) {
      const data = readTopicData(topic.id);
      if (!data) continue;
      const allQa = [...(data.customQuestions || []), ...(data.qaList || [])];
      if (allQa.length === 0) continue;

      if (format === 'jsonl') {
        for (let i = 0; i < allQa.length; i++) {
          const line = JSON.stringify({
            topicId: data.topicId,
            topicTitle: data.topicTitle,
            number: i + 1,
            question: allQa[i].question,
            answer: allQa[i].answer,
          });
          res.write(`${line}\n`);
        }
      } else {
        res.write(`${data.topicId}. ${data.topicTitle}\n`);
        res.write('----------------------------------------\n');
        for (let i = 0; i < allQa.length; i++) {
          res.write(`سوال ${i + 1}: ${allQa[i].question}\n`);
          res.write(`جواب: ${allQa[i].answer}\n\n`);
        }
        res.write('\n');
      }
    }
    res.end();
  });

  app.get('/api/qa/export-all', (_req, res) => {
    const items: TopicQAData[] = [];
    for (const topic of TOPICS) {
      const data = readTopicData(topic.id);
      if (data) {
        items.push({
          ...data,
          qaList: (data.qaList || []).slice(0, 50),
          customQuestions: data.customQuestions || [],
        });
      }
    }
    res.json({ items });
  });

  app.get('/api/qa/:topicId', (req, res) => {
    const topicId = Number(req.params.topicId);
    const data = readTopicData(topicId);
    if (!data) {
      res.status(404).json({ error: 'Not generated yet' });
      return;
    }
    res.json(data);
  });

  app.post('/api/qa/:topicId/generate', async (req, res) => {
    const topicId = Number(req.params.topicId);
    const topic = TOPICS.find((t) => t.id === topicId);
    if (!topic) {
      res.status(404).json({ error: 'موضوع نہیں ملا۔' });
      return;
    }

    const mode = req.body?.mode === 'more' ? 'more' : 'initial';
    const force = Boolean(req.body?.force);
    const existing = readTopicData(topicId);

    if (mode === 'initial' && !force && existing && existing.qaList.length > 0) {
      res.json(existing);
      return;
    }

    try {
      if (mode === 'more' && existing) {
        const existingQuestions = existing.qaList.map((q) => q.question);
        const generated = await generateTopicQA(topic, { mode: 'more', existingQuestions });
        const uniqueAdded = deduplicateQAPairs(existing.qaList, generated.qaList);
        const merged: TopicQAData = {
          ...existing,
          qaList: [...existing.qaList, ...uniqueAdded],
          updatedAt: new Date().toISOString(),
        };
        writeTopicData(merged);
        updateTopicCount(merged);
        res.json(merged);
        return;
      }

      const generated = await generateTopicQA(topic, { mode: 'initial' });
      if (existing?.customQuestions?.length) {
        generated.customQuestions = existing.customQuestions;
      }
      writeTopicData(generated);
      updateTopicCount(generated);
      res.json(generated);
    } catch (err) {
      const { status, message } = formatErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/qa/:topicId/batch-step', async (req, res) => {
    const topicId = Number(req.params.topicId);
    const topic = TOPICS.find((t) => t.id === topicId);
    if (!topic) {
      res.status(404).json({ error: 'موضوع نہیں ملا۔' });
      return;
    }

    const target = Math.min(Math.max(Number(req.body?.target ?? TARGET_PER_TOPIC), 10), 500);
    const existing = readTopicData(topicId) || {
      topicId: topic.id,
      topicTitle: topic.title,
      summary: '',
      qaList: [],
      updatedAt: new Date().toISOString(),
    };

    const currentCount = existing.qaList.length;
    if (currentCount >= target) {
      res.json({ topicData: existing, addedCount: 0, totalCount: currentCount, reachedTarget: true });
      return;
    }

    const remaining = target - currentCount;
    const batchSize = Math.min(30, Math.max(10, remaining));
    const batchIndex = Math.floor(currentCount / 25);

    try {
      const { summary, newPairs } = await generateTopicQABatch(topic, {
        batchSize,
        batchIndex,
        existingQuestions: existing.qaList.map((q) => q.question),
      });

      const uniqueAdded = deduplicateQAPairs(existing.qaList, newPairs);
      const updatedList = [...existing.qaList, ...uniqueAdded].slice(0, target);
      const updated: TopicQAData = {
        ...existing,
        summary: existing.summary || summary,
        qaList: updatedList,
        updatedAt: new Date().toISOString(),
      };

      writeTopicData(updated);
      updateTopicCount(updated);

      res.json({
        topicData: updated,
        addedCount: uniqueAdded.length,
        totalCount: updated.qaList.length,
        reachedTarget: updated.qaList.length >= target,
      });
    } catch (err) {
      const { status, message } = formatErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ask', async (req, res) => {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (question.length < 2 || question.length > 500) {
      res.status(400).json({ error: 'براہ کرم اپنا سوال لکھیں۔' });
      return;
    }

    // Check already-prepared 304x500 cache first for instant response
    const storedMatch = findMatchingStoredQA(question);
    if (storedMatch) {
      res.json(storedMatch);
      return;
    }

    try {
      const result = await answerFreeQuestion(question);
      res.json(result);
    } catch (err) {
      const { status, message } = formatErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/qa/:topicId/ask', async (req, res) => {
    const topicId = Number(req.params.topicId);
    const topic = TOPICS.find((t) => t.id === topicId);
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';

    if (!topic) {
      res.status(404).json({ error: 'موضوع نہیں ملا۔' });
      return;
    }
    if (question.length < 3 || question.length > 400) {
      res.status(400).json({ error: 'براہ کرم اپنا سوال واضح الفاظ میں لکھیں۔' });
      return;
    }

    try {
      const qaPair = await askTopicQuestion(topic, question);
      const existing = readTopicData(topicId) || {
        topicId: topic.id,
        topicTitle: topic.title,
        summary: '',
        qaList: [],
        updatedAt: new Date().toISOString(),
      };
      const updated: TopicQAData = {
        ...existing,
        customQuestions: [qaPair, ...(existing.customQuestions || [])],
        updatedAt: new Date().toISOString(),
      };
      writeTopicData(updated);
      updateTopicCount(updated);
      res.json({ qaPair, topicData: updated });
    } catch (err) {
      const { status, message } = formatErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
