import fs from 'fs';
import path from 'path';
import { env, pipeline } from '@huggingface/transformers';
import {
  AnalyzedDocument,
  AspectMention,
  CustomAspectDef,
  CustomLexiconEntry,
  EmotionDetection,
  EmotionType,
  EngineSettings,
  HumanAnnotation,
  ProcessingMetrics,
  RawInputRow,
  SentimentLabel,
  SmartModelId,
  TopicInfo,
} from '../src/types/farsiInsight';
import { DEFAULT_ASPECT_DEFINITIONS } from '../src/engines/aspect';
import { detectPersianEmotions } from '../src/engines/emotion';
import { preprocessPersianText } from '../src/engines/preprocessing';
import {
  analyzePersianSentiment,
  CONTRAST_CONJUNCTIONS_REGEX,
  splitPersianClauses,
  trainAdaptedSentimentModel,
} from '../src/engines/sentiment';
import { buildTopicsSummary, runTopicModeling } from '../src/engines/topicModeling';

const CACHE_DIR = process.env.MODELS_DIR || path.resolve(process.cwd(), 'models_cache');
env.cacheDir = CACHE_DIR;

export const SMART_MODELS = {
  cinesense: {
    id: 'Aminvost/cinesense-persian-sentiment-onnx',
    label: 'Persian Sentiment BERT (CineSense INT8)',
    task: 'تحلیل قطبیت و جنبه‌های فارسی',
    dtype: 'q8' as const,
  },
  parsbert: {
    id: 'onnx-community/bert-base-parsbert-uncased-ONNX',
    label: 'ParsBERT Base Persian (HooshvareLab ONNX Q4)',
    task: 'مدل پایه فارسی ParsBERT (تحلیل متنی و استنباطی)',
    dtype: 'q4' as const,
  },
  emotionEmbedder: {
    id: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
    label: 'Multilingual Semantic Embedder (MiniLM-L12 INT8)',
    task: 'تشخیص معنایی ۸ هیجان و خوشه‌بندی موضوعات',
    dtype: 'q8' as const,
  },
};

type ClassifierFn = (texts: string | string[], opts?: Record<string, unknown>) => Promise<unknown>;
type FillMaskFn = (text: string, opts?: Record<string, unknown>) => Promise<Array<{ token_str: string; score: number }>>;
type EmbedderFn = (texts: string[], opts?: Record<string, unknown>) => Promise<{ tolist: () => number[][] }>;

// Singleton in-memory pipelines (loaded once per server lifecycle)
let cinesensePipe: ClassifierFn | null = null;
let parsbertPipe: FillMaskFn | null = null;
let embedderPipe: EmbedderFn | null = null;
let emotionProtoEmbeddings: number[][] | null = null;

const EMOTION_PROTOTYPES: Array<{ emotion: EmotionType; prompt: string }> = [
  { emotion: 'خشم', prompt: 'خیلی عصبانی و خشمگین هستم، اعصابم خرد شده، توهین و بی‌احترامی غیرقابل تحمل است' },
  { emotion: 'شادی', prompt: 'بسیار خوشحال، شاد، راضی و خرسند هستم و از کیفیت عالی لذت بردم' },
  { emotion: 'غم', prompt: 'بسیار غمگین، ناراحت، دلگیر و اندوهگین شدم و افسوس می‌خورم' },
  { emotion: 'ترس', prompt: 'می‌ترسم، وحشت‌زده و هراسان هستم و نگران خطرات امنیتی هستم' },
  { emotion: 'نفرت', prompt: 'حالم به هم خورد، متنفرم و انزجار دارم، کاملاً تقلبی و آشغال و چندش است' },
  { emotion: 'تعجب', prompt: 'خیلی تعجب کردم، شگفت‌زده و شوکه شدم و اصلاً فکرش را نمی‌کردم' },
  { emotion: 'نگرانی', prompt: 'نگران و مضطرب هستم، استرس و دلشوره دارم و بلاتکلیف مانده‌ام' },
  { emotion: 'ناامیدی', prompt: 'کاملاً ناامید، مأیوس و پشیمان شدم، انتظار نداشتم این‌قدر بد و بی‌فایده باشد' },
];

const PARSBERT_POS_TOKENS = new Set(['خوب', 'مثبت', 'عالی', 'خوشحال', 'راضی', 'مناسب', 'خوشایند', 'زیبا', 'مفید']);
const PARSBERT_NEG_TOKENS = new Set(['بد', 'منفی', 'ضعیف', 'افتضاح', 'ناراحت', 'عصبانی', 'ناامید', 'تلخ', 'خراب', 'گران']);

function isModelCached(modelId: string): boolean {
  const dir = path.join(CACHE_DIR, ...modelId.split('/'));
  try {
    return fs.existsSync(dir) && fs.readdirSync(dir).length > 0;
  } catch {
    return false;
  }
}

export function getModelsStatus() {
  const rssMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1));
  return {
    offlineReady:
      isModelCached(SMART_MODELS.cinesense.id) &&
      isModelCached(SMART_MODELS.emotionEmbedder.id),
    serverRamMb: rssMb,
    models: [
      {
        key: 'cinesense',
        id: SMART_MODELS.cinesense.id,
        label: SMART_MODELS.cinesense.label,
        task: SMART_MODELS.cinesense.task,
        cachedOnDisk: isModelCached(SMART_MODELS.cinesense.id),
        loadedInMemory: Boolean(cinesensePipe),
      },
      {
        key: 'parsbert',
        id: SMART_MODELS.parsbert.id,
        label: SMART_MODELS.parsbert.label,
        task: SMART_MODELS.parsbert.task,
        cachedOnDisk: isModelCached(SMART_MODELS.parsbert.id),
        loadedInMemory: Boolean(parsbertPipe),
      },
      {
        key: 'emotionEmbedder',
        id: SMART_MODELS.emotionEmbedder.id,
        label: SMART_MODELS.emotionEmbedder.label,
        task: SMART_MODELS.emotionEmbedder.task,
        cachedOnDisk: isModelCached(SMART_MODELS.emotionEmbedder.id),
        loadedInMemory: Boolean(embedderPipe),
      },
    ],
  };
}

async function getCinesensePipeline(): Promise<ClassifierFn> {
  if (!cinesensePipe) {
    cinesensePipe = (await pipeline('text-classification', SMART_MODELS.cinesense.id, {
      dtype: SMART_MODELS.cinesense.dtype,
    })) as unknown as ClassifierFn;
  }
  return cinesensePipe;
}

async function getParsbertPipeline(): Promise<FillMaskFn> {
  if (!parsbertPipe) {
    parsbertPipe = (await pipeline('fill-mask', SMART_MODELS.parsbert.id, {
      dtype: SMART_MODELS.parsbert.dtype,
    })) as unknown as FillMaskFn;
  }
  return parsbertPipe;
}

async function getEmbedderPipeline(): Promise<EmbedderFn> {
  if (!embedderPipe) {
    embedderPipe = (await pipeline('feature-extraction', SMART_MODELS.emotionEmbedder.id, {
      dtype: SMART_MODELS.emotionEmbedder.dtype,
    })) as unknown as EmbedderFn;
  }
  if (!emotionProtoEmbeddings) {
    const out = await embedderPipe(
      EMOTION_PROTOTYPES.map((p) => p.prompt),
      { pooling: 'mean', normalize: true }
    );
    emotionProtoEmbeddings = out.tolist();
  }
  return embedderPipe;
}

export async function warmupSmartModels(smartModelId: SmartModelId = 'cinesense_persian_bert') {
  const tasks: Promise<unknown>[] = [getEmbedderPipeline()];
  if (smartModelId === 'parsbert_mlm') {
    tasks.push(getParsbertPipeline());
  } else {
    tasks.push(getCinesensePipeline());
  }
  await Promise.all(tasks);
  return getModelsStatus();
}

async function classifyClauseWithTransformer(
  clause: string,
  smartModelId: SmartModelId
): Promise<{ pos: number; neg: number }> {
  if (smartModelId === 'parsbert_mlm') {
    const fm = await getParsbertPipeline();
    const maskedPrompt = `حس و نظر گوینده در این عبارت کاملاً [MASK] است: «${clause.slice(0, 180)}»`;
    const preds = await fm(maskedPrompt, { top_k: 12 });
    let pos = 0.05;
    let neg = 0.05;
    for (const p of preds) {
      const tok = p.token_str.trim();
      if (PARSBERT_POS_TOKENS.has(tok)) pos += p.score;
      if (PARSBERT_NEG_TOKENS.has(tok)) neg += p.score;
    }
    const sum = pos + neg;
    return { pos: pos / sum, neg: neg / sum };
  }

  const clf = await getCinesensePipeline();
  const res = (await clf(clause.slice(0, 320), { top_k: null })) as Array<{ label: string; score: number }>;
  const posObj = res.find((r) => r.label.toLowerCase() === 'positive');
  const negObj = res.find((r) => r.label.toLowerCase() === 'negative');
  return {
    pos: posObj?.score ?? 0.5,
    neg: negObj?.score ?? 0.5,
  };
}

function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export async function runSmartNeuralAnalysis(params: {
  rawRows?: RawInputRow[];
  existingDocs?: AnalyzedDocument[];
  settings: EngineSettings;
  customAspects: CustomAspectDef[];
  customLexicon: CustomLexiconEntry[];
  annotations: Record<string, HumanAnnotation>;
}): Promise<{
  documents: AnalyzedDocument[];
  topics: TopicInfo[];
  metrics: ProcessingMetrics;
}> {
  const startTime = performance.now();
  const {
    rawRows,
    existingDocs = [],
    settings,
    customAspects = DEFAULT_ASPECT_DEFINITIONS,
    customLexicon = [],
    annotations = {},
  } = params;

  const inputs = rawRows
    ? rawRows.map((r, idx) => ({
        id: r.id || `doc_${Date.now()}_${idx + 1}`,
        text: r.text,
        source: r.source?.trim() || 'ورود مستقیم',
        date: r.date?.trim() || 'نامشخص',
      }))
    : existingDocs.map((d) => ({
        id: d.id,
        text: d.originalText,
        source: d.source,
        date: d.date,
      }));

  const preps = inputs.map((inp) => ({
    inp,
    prep: preprocessPersianText(inp.text, {
      normalizeDigitsToLatin: settings.normalizeDigitsToLatin,
    }),
  }));

  const adaptedModel = trainAdaptedSentimentModel(
    preps.map((p) => ({ id: p.inp.id, tokens: p.prep.tokens })),
    annotations
  );

  // Deduplication tracking
  const seenHashes = new Map<string, string>();
  let duplicatesDetected = 0;
  let invalidDetected = 0;

  const uniqueValidIndices: number[] = [];
  const docMeta = preps.map(({ inp, prep }, idx) => {
    if (prep.isEmptyOrInvalid) invalidDetected++;
    let isDuplicate = false;
    let duplicateOfId: string | undefined;
    if (!prep.isEmptyOrInvalid && settings.deduplicateTexts) {
      const firstId = seenHashes.get(prep.contentHash);
      if (firstId) {
        isDuplicate = true;
        duplicateOfId = firstId;
        duplicatesDetected++;
      } else {
        seenHashes.set(prep.contentHash, inp.id);
      }
    }
    if (!prep.isEmptyOrInvalid && !isDuplicate) {
      uniqueValidIndices.push(idx);
    }
    return { inp, prep, isDuplicate, duplicateOfId };
  });

  // Preload active models once before batching
  const smartModelId: SmartModelId = settings.smartModelId || 'cinesense_persian_bert';
  const validTexts = uniqueValidIndices.map((idx) => docMeta[idx].prep.normalizedText);

  let docEmbeddings: number[][] = [];
  if ((settings.enableEmotion || settings.enableTopic) && validTexts.length > 0) {
    const emb = await getEmbedderPipeline();
    const out = await emb(
      validTexts.map((t) => t.slice(0, 320)),
      { pooling: 'mean', normalize: true }
    );
    docEmbeddings = out.tolist();
  }

  let docClassifierScores: Array<{ pos: number; neg: number }> = [];
  if (settings.enableSentiment && validTexts.length > 0) {
    if (smartModelId === 'cinesense_persian_bert') {
      const clf = await getCinesensePipeline();
      const batchRes = (await clf(
        validTexts.map((t) => t.slice(0, 320)),
        { top_k: null }
      )) as Array<Array<{ label: string; score: number }>>;
      docClassifierScores = batchRes.map((res) => ({
        pos: res.find((r) => r.label.toLowerCase() === 'positive')?.score ?? 0.5,
        neg: res.find((r) => r.label.toLowerCase() === 'negative')?.score ?? 0.5,
      }));
    } else {
      for (const txt of validTexts) {
        docClassifierScores.push(await classifyClauseWithTransformer(txt, 'parsbert_mlm'));
      }
    }
  }

  const validPosMap = new Map<number, number>();
  uniqueValidIndices.forEach((docIdx, batchPos) => validPosMap.set(docIdx, batchPos));

  const engineLabel =
    smartModelId === 'parsbert_mlm'
      ? 'ParsBERT ONNX + MiniLM Semantic'
      : 'Persian BERT (CineSense INT8) + MiniLM Semantic';

  const analyzedDocs: AnalyzedDocument[] = await Promise.all(
    docMeta.map(async ({ inp, prep, isDuplicate, duplicateOfId }, idx) => {
      const lingSentiment = analyzePersianSentiment(prep, {
        modelType: settings.sentimentModel,
        customLexicon,
        adaptedModel,
      });

      if (prep.isEmptyOrInvalid) {
        return {
          id: inp.id,
          originalText: prep.originalText,
          normalizedText: prep.normalizedText,
          contentHash: prep.contentHash,
          source: inp.source,
          date: inp.date,
          isDuplicate,
          duplicateOfId,
          isInvalid: true,
          invalidReason: prep.invalidReason,
          preprocessing: {
            emojis: prep.emojis,
            exclamationCount: prep.exclamationCount,
            questionCount: prep.questionCount,
            elongatedWords: prep.elongatedWords,
          },
          sentiment: { ...lingSentiment, engineUsed: engineLabel },
          emotions: [],
          aspects: [],
          topicId: null,
          topicName: null,
          topicConfidence: 0,
        };
      }

      const batchPos = validPosMap.get(idx);

      // 1. Smart Transformer Sentiment (with clause-level contrast detection & factual-neutral guard)
      let sentiment = { ...lingSentiment, engineUsed: engineLabel };
      if (settings.enableSentiment && batchPos !== undefined) {
        const clauses = splitPersianClauses(prep.normalizedText);
        const hasContrast = CONTRAST_CONJUNCTIONS_REGEX.test(prep.normalizedText);
        const nnDoc = docClassifierScores[batchPos] || { pos: 0.5, neg: 0.5 };

        let finalLabel: SentimentLabel = lingSentiment.label;
        let finalPos = nnDoc.pos;
        let finalNeg = nnDoc.neg;
        let finalMix = 0.04;
        let finalNeu = 0.06;

        // If linguistic guard saw purely factual sentence with zero evaluative cues, keep neutral
        if (
          lingSentiment.label === 'خنثی' &&
          lingSentiment.classScores.خنثی >= 0.65 &&
          prep.emojis.length === 0
        ) {
          finalLabel = 'خنثی';
          finalNeu = 0.78;
          finalPos = 0.1;
          finalNeg = 0.08;
        } else if (clauses.length >= 2 && (hasContrast || lingSentiment.label === 'ترکیبی')) {
          // Evaluate individual clauses with Transformer so mixed feelings are genuinely verified!
          const clauseResults: Array<{ pos: number; neg: number }> = [];
          for (const cl of clauses.slice(0, 4)) {
            clauseResults.push(await classifyClauseWithTransformer(cl, smartModelId));
          }
          const hasPosClause = clauseResults.some((c) => c.pos >= 0.62);
          const hasNegClause = clauseResults.some((c) => c.neg >= 0.62);

          if (hasPosClause && hasNegClause) {
            finalLabel = 'ترکیبی';
            finalMix = 0.82;
            finalPos = Math.max(...clauseResults.map((c) => c.pos)) * 0.45;
            finalNeg = Math.max(...clauseResults.map((c) => c.neg)) * 0.45;
            finalNeu = 0.04;
          } else {
            finalLabel = nnDoc.pos >= nnDoc.neg ? 'مثبت' : 'منفی';
          }
        } else {
          finalLabel = nnDoc.pos >= nnDoc.neg ? 'مثبت' : 'منفی';
        }

        const sum = finalPos + finalNeg + finalNeu + finalMix || 1;
        const classScores: Record<SentimentLabel, number> = {
          مثبت: Number((finalPos / sum).toFixed(3)),
          منفی: Number((finalNeg / sum).toFixed(3)),
          خنثی: Number((finalNeu / sum).toFixed(3)),
          ترکیبی: Number((finalMix / sum).toFixed(3)),
        };
        const confidence = Number(
          Math.min(0.98, Math.max(0.45, Math.max(nnDoc.pos, nnDoc.neg))).toFixed(2)
        );
        const disagreement = finalLabel !== lingSentiment.label;

        sentiment = {
          label: finalLabel,
          confidence,
          classScores,
          explanation: `تحلیل شبکه عصبی (${smartModelId === 'parsbert_mlm' ? 'ParsBERT' : 'Persian BERT'}) با اطمینان ${Math.round(confidence * 100)}٪ · ${lingSentiment.explanation}`,
          secondaryModelLabel: lingSentiment.label,
          modelDisagreement: disagreement,
          isLowConfidence: confidence < 0.64 || disagreement,
          engineUsed: engineLabel,
        };
      }

      // 2. Smart Semantic + Clause-Lexicon Emotion Detection
      let emotions: EmotionDetection[] = [];
      if (settings.enableEmotion) {
        const lexEmotions = detectPersianEmotions(prep);
        const merged = new Map<EmotionType, EmotionDetection>(
          lexEmotions.map((e) => [e.emotion, { ...e }])
        );

        if (batchPos !== undefined && docEmbeddings[batchPos] && emotionProtoEmbeddings) {
          const vec = docEmbeddings[batchPos];
          const sims = EMOTION_PROTOTYPES.map((proto, pi) => ({
            emotion: proto.emotion,
            sim: dot(vec, emotionProtoEmbeddings![pi]),
          })).sort((a, b) => b.sim - a.sim);

          for (const top of sims.slice(0, 2)) {
            if (top.sim >= 0.41) {
              const existing = merged.get(top.emotion);
              const neuralScore = Number(Math.min(0.96, 0.45 + top.sim * 0.7).toFixed(2));
              if (existing) {
                existing.score = Math.max(existing.score, neuralScore);
                existing.matchedTerms = [...new Set([...existing.matchedTerms, 'تطابق معنایی ترنسفورمر'])];
              } else {
                merged.set(top.emotion, {
                  emotion: top.emotion,
                  score: neuralScore,
                  matchedTerms: ['تشخیص معنایی ترنسفورمر'],
                  clauseText: prep.normalizedText.slice(0, 90),
                });
              }
            }
          }
        }
        emotions = Array.from(merged.values()).sort((a, b) => b.score - a.score);
      }

      // 3. Smart Clause-Level Transformer ABSA
      const aspects: AspectMention[] = [];
      if (settings.enableAspect) {
        const clauses = splitPersianClauses(prep.normalizedText);
        for (const clause of clauses) {
          let clauseNn: { pos: number; neg: number } | null = null;
          for (const def of customAspects) {
            const matchedKeyword = def.keywords.find((kw) => clause.includes(kw));
            if (!matchedKeyword) continue;

            if (!clauseNn) {
              clauseNn = await classifyClauseWithTransformer(clause, smartModelId);
            }
            const aspSentiment: SentimentLabel =
              clauseNn.pos >= 0.62 ? 'مثبت' : clauseNn.neg >= 0.62 ? 'منفی' : 'خنثی';
            const conf = Number(Math.max(clauseNn.pos, clauseNn.neg).toFixed(2));

            const existing = aspects.find((a) => a.aspect === def.name);
            if (existing) {
              if (existing.sentiment !== aspSentiment) {
                existing.sentiment = 'ترکیبی';
                existing.snippet = `${existing.snippet} / ${clause}`;
              }
              continue;
            }
            aspects.push({
              aspect: def.name,
              group: def.group,
              sentiment: aspSentiment,
              confidence: conf,
              snippet: clause,
              matchedKeyword,
            });
          }
        }
      }

      return {
        id: inp.id,
        originalText: prep.originalText,
        normalizedText: prep.normalizedText,
        contentHash: prep.contentHash,
        source: inp.source,
        date: inp.date,
        isDuplicate,
        duplicateOfId,
        isInvalid: false,
        preprocessing: {
          emojis: prep.emojis,
          exclamationCount: prep.exclamationCount,
          questionCount: prep.questionCount,
          elongatedWords: prep.elongatedWords,
        },
        sentiment,
        emotions,
        aspects,
        topicId: null,
        topicName: null,
        topicConfidence: 0,
      };
    })
  );

  // Copy neural outputs to duplicates from originals
  const byId = new Map(analyzedDocs.map((d) => [d.id, d]));
  for (const d of analyzedDocs) {
    if (d.isDuplicate && d.duplicateOfId) {
      const orig = byId.get(d.duplicateOfId);
      if (orig) {
        d.sentiment = orig.sentiment;
        d.emotions = orig.emotions;
        d.aspects = orig.aspects;
      }
    }
  }

  // 4. Topic Modeling (Semantic Embeddings K-Means + TF-IDF Keywords, or fallback TF-IDF)
  let topics: TopicInfo[] = [];
  let finalDocs = analyzedDocs;
  if (settings.enableTopic && analyzedDocs.length > 0) {
    if (docEmbeddings.length >= 2) {
      const k =
        settings.topicCount === 'auto'
          ? Math.min(6, Math.max(2, Math.round(Math.sqrt(docEmbeddings.length / 2))))
          : Math.max(1, Math.min(settings.topicCount, docEmbeddings.length));

      // Run K-Means directly in 384-dim semantic embedding space
      const centroids: number[][] = [docEmbeddings[0].slice()];
      for (let c = 1; c < k; c++) {
        let bestIdx = c % docEmbeddings.length;
        let lowestSim = Infinity;
        for (let i = 0; i < docEmbeddings.length; i++) {
          const maxSim = Math.max(...centroids.map((cent) => dot(docEmbeddings[i], cent)));
          if (maxSim < lowestSim) {
            lowestSim = maxSim;
            bestIdx = i;
          }
        }
        centroids.push(docEmbeddings[bestIdx].slice());
      }

      const assignments = new Array<number>(docEmbeddings.length).fill(0);
      const confs = new Array<number>(docEmbeddings.length).fill(0.7);
      for (let iter = 0; iter < 12; iter++) {
        for (let i = 0; i < docEmbeddings.length; i++) {
          let bestC = 0;
          let bestS = -Infinity;
          for (let c = 0; c < k; c++) {
            const s = dot(docEmbeddings[i], centroids[c]);
            if (s > bestS) {
              bestS = s;
              bestC = c;
            }
          }
          assignments[i] = bestC;
          confs[i] = Math.max(0.35, Math.min(0.97, bestS));
        }
        for (let c = 0; c < k; c++) centroids[c].fill(0);
        for (let i = 0; i < docEmbeddings.length; i++) {
          const c = assignments[i];
          for (let j = 0; j < centroids[c].length; j++) centroids[c][j] += docEmbeddings[i][j];
        }
        for (let c = 0; c < k; c++) {
          const norm = Math.sqrt(centroids[c].reduce((s, v) => s + v * v, 0)) || 1;
          for (let j = 0; j < centroids[c].length; j++) centroids[c][j] /= norm;
        }
      }

      // Extract TF-IDF keywords per semantic cluster
      const clusterTokens = Array.from({ length: k }, () => new Map<string, number>());
      const tfidfTopicRef = runTopicModeling(analyzedDocs, { topicCount: k, mode: 'accurate' });
      const stopWords = new Set(['از', 'به', 'در', 'با', 'برای', 'که', 'این', 'آن', 'را', 'و', 'هم', 'اما', 'ولی', 'است', 'بود', 'شد', 'خیلی', 'واقعا', 'واقعاً', 'همه']);

      uniqueValidIndices.forEach((docIdx, batchPos) => {
        const c = assignments[batchPos];
        const words = analyzedDocs[docIdx].normalizedText
          .replace(/[!؟?.,،؛:()«»]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 3 && !stopWords.has(w));
        for (const w of words) {
          clusterTokens[c].set(w, (clusterTokens[c].get(w) ?? 0) + 1);
        }
      });

      const topicMeta = new Map<string, { name: string; keywords: string[] }>();
      for (let c = 0; c < k; c++) {
        const ranked = Array.from(clusterTokens[c].entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([term]) => term);
        const fallbackKw = tfidfTopicRef.topics[c]?.keywords || [];
        const keywords = ranked.length >= 2 ? ranked : fallbackKw;
        const id = `topic_${c + 1}`;
        topicMeta.set(id, {
          name: keywords.slice(0, 2).join(' و ') || `موضوع معنایی ${c + 1}`,
          keywords,
        });
      }

      uniqueValidIndices.forEach((docIdx, batchPos) => {
        const id = `topic_${assignments[batchPos] + 1}`;
        finalDocs[docIdx].topicId = id;
        finalDocs[docIdx].topicName = topicMeta.get(id)?.name ?? id;
        finalDocs[docIdx].topicConfidence = Number(confs[batchPos].toFixed(2));
      });

      for (const d of finalDocs) {
        if (d.isDuplicate && d.duplicateOfId) {
          const orig = byId.get(d.duplicateOfId);
          if (orig) {
            d.topicId = orig.topicId;
            d.topicName = orig.topicName;
            d.topicConfidence = orig.topicConfidence;
          }
        }
      }

      topics = buildTopicsSummary(finalDocs, topicMeta);
    } else {
      const topicRes = runTopicModeling(analyzedDocs, {
        topicCount: settings.topicCount,
        mode: 'accurate',
      });
      finalDocs = topicRes.updatedDocs;
      topics = topicRes.topics;
    }
  }

  const durationMs = Math.max(1, Math.round(performance.now() - startTime));
  const rssMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1));

  return {
    documents: finalDocs,
    topics,
    metrics: {
      mode: settings.processingMode,
      totalProcessed: finalDocs.length,
      skippedUnchanged: 0,
      duplicatesDetected,
      invalidDetected,
      durationMs,
      estimatedRamMb: rssMb,
      lastRunAt: new Date().toISOString(),
      engineUsed: engineLabel,
    },
  };
}
