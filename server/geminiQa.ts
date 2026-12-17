import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import { TOPICS, type QAPair, type TopicItem, type TopicQAData } from '../src/data/topics.ts';
import { extractContextForFreeQuestion, extractTopicContext, normalizeUrdu } from './bookIndex.ts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const STRICT_SYSTEM_INSTRUCTION = `آپ ایک ماہر اردو اسلامی فقہ کے مترجم و مرتب ہیں جو عام مسلمانوں کے لیے نہایت آسان، سادہ اور روزمرہ کی اردو میں دینی مسائل کو "سوال اور جواب" کی شکل میں پیش کرتے ہیں۔

آپ پر درج ذیل ۷ شرائط کی پابندی ہر حال میں لازمی ہے:
۱۔ ہر بات صرف دیے گئے موضوع اور کتاب کے شرعی مسائل کے مطابق درست لکھیں۔
۲۔ کوئی حدیث ہرگز نہ لکھیں (نہ حدیث کا متن، نہ "حدیث میں ہے"، نہ "نبی کریم نے فرمایا" یا راوی کا نام)۔
۳۔ کوئی حوالہ ہرگز نہ لکھیں۔
۴۔ کوئی حاشیہ، نوٹ یا ضمنی تشریحی حوالہ ہرگز نہ لکھیں۔
۵۔ کوئی صفحہ نمبر، جلد نمبر یا باب نمبر ہرگز نہ لکھیں۔
۶۔ کسی کتاب یا مصنف کا نام/حوالہ ہرگز نہ لکھیں (مثلاً بہارِ شریعت، فتاویٰ ہندیہ، عالمگیری، ردالمحتار وغیرہ کا نام بھی نہ آئے)۔
۷۔ عالمانہ انداز کی مشکل عربی یا فارسی تراکیب اور ثقیل عبارات ہرگز استعمال نہ کریں؛ اگر کوئی ضروری شرعی لفظ آئے تو اسے بالکل سادہ روزمرہ کی اردو میں سمجھا دیں۔
۸۔ پورا مواد صرف "سوال" اور "جواب" کی صورت میں ہو۔ سوالات واضح، عملی اور عام فہم ہوں، اور جوابات مختصر، جامع، شائستہ اور عام انسان کے لیے فوراً قابلِ فہم ہوں۔`;

// 20 distinct practical angles so up to 500 questions per topic remain fresh, specific, and non-repetitive
const BATCH_ANGLES: string[] = [
  'بنیادی تعارف، اہمیت اور ابتدائی شرعی حکم',
  'بنیادی شرائط، فرائض اور واجبات کے عملی مسائل',
  'روزمرہ زندگی میں پیش آنے والی عام صورتیں اور ان کا حکم',
  'کون سی چیزیں اس عمل کو درست یا مکمل بناتی ہیں اور کون سی اسے توڑتی یا خراب کرتی ہیں',
  'بھول چوک، غلطی، شک اور لاعلمی کی صورت میں شرعی حکم',
  'مجبوری، بیماری، کمزوری اور معذوری کی حالت کے آسان مسائل',
  'سفر، جلدی اور غیر معمولی حالات سے متعلق مسائل',
  'گھر، خاندان، والدین، میاں بیوی اور بچوں سے متعلق عملی صورتیں',
  'مختلف اوقات، جگہوں اور موسموں سے متعلق خاص مسائل',
  'مکروہات، ناپسندیدہ باتیں اور احتیاط کے پہلو',
  'غلط فہمیاں اور عام لوگوں میں رائج غلط باتوں کی اصلاح',
  'نیت، دل کے ارادے اور الفاظ کی ادائیگی سے متعلق باریک مسائل',
  'کفارہ، تلافی، قضا اور نقصان پورا کرنے کی صورتیں',
  'لین دین، مال، وقت اور حق تلفی سے جڑے ہوئے پہلو',
  'نوجوانوں، طلبہ اور ملازمت یا کاروبار کرنے والوں کے عملی سوالات',
  'خواتین سے متعلق خاص شرعی مسائل اور آسان وضاحتیں',
  'بزرگوں اور شدید بیمار افراد کے لیے شرعی آسانیاں',
  'مختلف افراد کے درمیان اختلاف یا شکوک دور کرنے کے اصول',
  'نیکی اور ثواب بڑھانے والے مستحب و پسندیدہ اعمال',
  'اختتامی جامع عملی مسائل، نادر صورتیں اور احتیاطی ہدایات',
];

function sanitizeText(text: string): string {
  return text
    .replace(/[\(\[（][^)\]）]*(?:صفحہ|ص\s*[\d۰-۹]+|ج\s*[\d۰-۹]+|جلد|حوالہ|حاشیہ|حدیث|روایت|بخاری|مسلم|ترمذی|ابوداؤد|فتاویٰ|ہندیہ|عالمگیری|شامی|بہارِ?\s*شریعت)[^)\]）]*[\)\]）]/g, '')
    .replace(/(?:^|\n)\s*(?:حوالہ|حاشیہ|صفحہ|حدیث)\s*[:：].*/g, '')
    .replace(/===\s*صفحہ\s*[\d۰-۹]+\s*===/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('400') || msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        throw err;
      }
      if (attempt < retries) {
        await sleep(800 * (attempt + 1));
      }
    }
  }
  throw lastError;
}

export function deduplicateQAPairs(existing: QAPair[], incoming: QAPair[]): QAPair[] {
  const seen = new Set<string>(existing.map((q) => normalizeUrdu(q.question)));
  const added: QAPair[] = [];

  for (const item of incoming) {
    const key = normalizeUrdu(item.question);
    if (!key || key.length < 6) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    added.push(item);
  }
  return added;
}

export async function generateTopicQABatch(
  topic: TopicItem,
  options?: {
    batchSize?: number;
    batchIndex?: number;
    existingQuestions?: string[];
  }
): Promise<{ summary: string; newPairs: QAPair[] }> {
  const batchSize = Math.min(Math.max(options?.batchSize ?? 25, 5), 35);
  const batchIndex = options?.batchIndex ?? 0;
  const existingQuestions = options?.existingQuestions ?? [];

  const { excerpt } = extractTopicContext(topic, batchIndex);
  const angle = BATCH_ANGLES[batchIndex % BATCH_ANGLES.length];

  const recentSample = existingQuestions.slice(-30).join(' | ');
  const dedupInstruction = recentSample
    ? `\nپہلے سے تیار کیے جا چکے چند سوالات یہ ہیں، ان سے ملتے جلتے یا دہرائے گئے سوالات ہرگز نہ بنائیں:\n${recentSample}`
    : '';

  const prompt = `موضوع نمبر ${topic.id}: "${topic.title}"
توجہ کا خاص پہلو (حصہ نمبر ${batchIndex + 1}): ${angle}

اس موضوع پر پورے ${batchSize} منفرد، عملی اور عام فہم سوالات اور ان کے سادہ اردو جوابات تیار کریں۔
ہر سوال الگ عملی صورت یا مسئلے پر ہونا چاہیے تاکہ ۵۰۰ سوالات کے مکمل مجموعے میں تکرار نہ ہو۔
یاد رہے: کوئی حدیث، حوالہ، حاشیہ، صفحہ نمبر، کتاب کا نام یا مشکل عالمانہ عبارت بالکل نہ ہو۔ صرف سادہ عام فہم اردو میں سوال اور جواب ہوں۔
${dedupInstruction}

کتاب کا متعلقہ متن:
${excerpt || `موضوع: ${topic.title}`}`;

  const responseSchema = {
    type: 'object',
    properties: {
      summary: {
        type: 'string',
        description: 'موضوع کا دو سے تین سطروں پر مشتمل نہایت سادہ اردو تعارف، بغیر کسی حوالہ یا مشکل لفظ کے۔',
      },
      qaList: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            question: {
              type: 'string',
              description: 'سادہ، واضح اور روزمرہ اردو میں منفرد سوال۔',
            },
            answer: {
              type: 'string',
              description: 'سادہ، آسان اور عام فہم اردو میں جواب، بغیر کسی حدیث، حوالہ، حاشیہ، صفحہ نمبر یا مشکل عالمانہ عبارت کے۔',
            },
          },
          required: ['question', 'answer'],
        },
      },
    },
    required: ['summary', 'qaList'],
  };

  const interaction = await runWithRetry(() =>
    ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction: STRICT_SYSTEM_INSTRUCTION,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema,
      },
    })
  );

  const rawJson = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(rawJson) as {
    summary?: string;
    qaList?: Array<{ question?: string; answer?: string }>;
  };

  const cleanedList: QAPair[] = (parsed.qaList || [])
    .filter((item) => item.question && item.answer)
    .map((item) => ({
      id: crypto.randomUUID(),
      question: sanitizeText(item.question || ''),
      answer: sanitizeText(item.answer || ''),
    }))
    .filter((item) => item.question.length > 4 && item.answer.length > 4);

  return {
    summary: sanitizeText(parsed.summary || ''),
    newPairs: cleanedList,
  };
}

export async function generateTopicQA(
  topic: TopicItem,
  options?: { mode?: 'initial' | 'more'; existingQuestions?: string[] }
): Promise<TopicQAData> {
  const mode = options?.mode ?? 'initial';
  const existingQuestions = options?.existingQuestions ?? [];
  const batchIndex = mode === 'more' ? Math.max(1, Math.floor(existingQuestions.length / 20)) : 0;
  const batchSize = mode === 'more' ? 25 : 20;

  const { summary, newPairs } = await generateTopicQABatch(topic, {
    batchSize,
    batchIndex,
    existingQuestions,
  });

  return {
    topicId: topic.id,
    topicTitle: topic.title,
    summary,
    qaList: newPairs,
    updatedAt: new Date().toISOString(),
  };
}

export async function askTopicQuestion(
  topic: TopicItem,
  userQuestion: string
): Promise<QAPair> {
  const { excerpt } = extractTopicContext(topic, 0);

  const prompt = `موضوع: "${topic.title}"
صارف کا سوال: "${userQuestion}"

کتاب کے درج ذیل متن کی روشنی میں اس سوال کا واضح، سادہ اور عام فہم اردو میں جواب دیں۔ کسی حدیث، کتاب، حوالہ، حاشیہ، صفحہ نمبر یا عالمانہ مشکل عبارت کا ذکر بالکل نہ کریں۔

متن:
${excerpt || `موضوع: ${topic.title}`}`;

  const responseSchema = {
    type: 'object',
    properties: {
      question: {
        type: 'string',
        description: 'واضح اور سادہ اردو میں سوال۔',
      },
      answer: {
        type: 'string',
        description: 'سادہ عام فہم اردو میں براہِ راست جواب، بغیر کسی حدیث، حوالہ، حاشیہ، صفحہ نمبر یا کتاب کے نام کے۔',
      },
    },
    required: ['question', 'answer'],
  };

  const interaction = await runWithRetry(() =>
    ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction: STRICT_SYSTEM_INSTRUCTION,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema,
      },
    })
  );

  const rawJson = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(rawJson) as { question?: string; answer?: string };

  return {
    id: crypto.randomUUID(),
    question: sanitizeText(parsed.question || userQuestion),
    answer: sanitizeText(parsed.answer || ''),
  };
}

export async function answerFreeQuestion(userQuestion: string): Promise<{ question: string; answer: string }> {
  const { excerpt } = extractContextForFreeQuestion(userQuestion, TOPICS);

  const prompt = `سوال: "${userQuestion}"

نیچے کتاب کا متعلقہ متن دیا گیا ہے۔ اس کی روشنی میں سوال کا واضح، سادہ، مکمل اور عام فہم اردو میں جواب لکھیں۔
یاد رہے: کوئی حدیث، حوالہ، حاشیہ، صفحہ نمبر، کتاب کا نام یا عالمانہ مشکل عبارت ہرگز نہ لکھیں۔ صرف سادہ اور آسان روزمرہ اردو میں براہِ راست جواب دیں۔

کتاب کا متن:
${excerpt}`;

  const responseSchema = {
    type: 'object',
    properties: {
      question: {
        type: 'string',
        description: 'سادہ اور واضح اردو میں سوال۔',
      },
      answer: {
        type: 'string',
        description: 'سادہ، آسان اور عام فہم اردو میں براہِ راست جواب، بغیر کسی حدیث، حوالہ، حاشیہ، صفحہ نمبر، کتاب کے نام یا مشکل عالمانہ عبارت کے۔',
      },
    },
    required: ['question', 'answer'],
  };

  const interaction = await runWithRetry(() =>
    ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction: STRICT_SYSTEM_INSTRUCTION,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema,
      },
    })
  );

  const rawJson = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(rawJson) as { question?: string; answer?: string };

  return {
    question: sanitizeText(parsed.question || userQuestion),
    answer: sanitizeText(parsed.answer || ''),
  };
}
