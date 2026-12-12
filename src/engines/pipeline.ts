import {
  AnalyzedDocument,
  CustomAspectDef,
  CustomLexiconEntry,
  EngineSettings,
  HumanAnnotation,
  ProcessingMetrics,
  RawInputRow,
  TopicInfo,
} from '../types/farsiInsight';
import { DEFAULT_ASPECT_DEFINITIONS, extractAspectSentiments } from './aspect';
import { detectPersianEmotions } from './emotion';
import { preprocessPersianText } from './preprocessing';
import { analyzePersianSentiment, trainAdaptedSentimentModel } from './sentiment';
import { runTopicModeling } from './topicModeling';

export function getDefaultEngineSettings(): EngineSettings {
  return {
    engineTier: 'light',
    smartModelId: 'cinesense_persian_bert',
    processingMode: 'accurate',
    sentimentModel: 'general_persian',
    enableSentiment: true,
    enableEmotion: true,
    enableAspect: true,
    enableTopic: true,
    topicCount: 'auto',
    normalizeDigitsToLatin: true,
    deduplicateTexts: true,
    maskPiiInReports: true,
  };
}

export interface PipelineRunParams {
  rawRows?: RawInputRow[];
  existingDocs?: AnalyzedDocument[];
  settings: EngineSettings;
  customAspects: CustomAspectDef[];
  customLexicon: CustomLexiconEntry[];
  annotations: Record<string, HumanAnnotation>;
  forceReanalyze?: boolean;
}

export function runAnalysisPipeline(params: PipelineRunParams): {
  documents: AnalyzedDocument[];
  topics: TopicInfo[];
  metrics: ProcessingMetrics;
} {
  const startTime = performance.now();

  const {
    rawRows,
    existingDocs = [],
    settings,
    customAspects = DEFAULT_ASPECT_DEFINITIONS,
    customLexicon = [],
    annotations = {},
    forceReanalyze = false,
  } = params;

  const existingById = new Map(existingDocs.map((d) => [d.id, d]));

  const inputs: Array<{ id: string; text: string; source: string; date: string }> = rawRows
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

  const seenHashes = new Map<string, string>();
  let skippedUnchanged = 0;
  let duplicatesDetected = 0;
  let invalidDetected = 0;

  const lightEngineLabel =
    settings.processingMode === 'accurate'
      ? 'موتور سبک دقیق (قواعد فارسی + NMF دوگرمی)'
      : 'موتور سبک فوری (قواعد فارسی + K-Means)';

  let analyzedDocs: AnalyzedDocument[] = preps.map(({ inp, prep }) => {
    if (prep.isEmptyOrInvalid) invalidDetected++;

    let isDuplicate = false;
    let duplicateOfId: string | undefined;
    if (!prep.isEmptyOrInvalid && settings.deduplicateTexts) {
      const existingFirstId = seenHashes.get(prep.contentHash);
      if (existingFirstId) {
        isDuplicate = true;
        duplicateOfId = existingFirstId;
        duplicatesDetected++;
      } else {
        seenHashes.set(prep.contentHash, inp.id);
      }
    }

    const prev = existingById.get(inp.id);
    if (!forceReanalyze && prev && prev.contentHash === prep.contentHash && prev.isDuplicate === isDuplicate) {
      skippedUnchanged++;
      return prev;
    }

    const sentiment = settings.enableSentiment
      ? {
          ...analyzePersianSentiment(prep, {
            modelType: settings.sentimentModel,
            customLexicon,
            adaptedModel,
          }),
          engineUsed: lightEngineLabel,
        }
      : {
          label: 'خنثی' as const,
          confidence: 0,
          classScores: { مثبت: 0, منفی: 0, خنثی: 1, ترکیبی: 0 },
          explanation: 'موتور تحلیل قطبیت غیرفعال است.',
          isLowConfidence: false,
          engineUsed: lightEngineLabel,
        };

    const emotions = settings.enableEmotion && !prep.isEmptyOrInvalid ? detectPersianEmotions(prep) : [];

    const aspects =
      settings.enableAspect && !prep.isEmptyOrInvalid
        ? extractAspectSentiments(prep, customAspects, customLexicon)
        : [];

    return {
      id: inp.id,
      originalText: prep.originalText,
      normalizedText: prep.normalizedText,
      contentHash: prep.contentHash,
      source: inp.source,
      date: inp.date,
      isDuplicate,
      duplicateOfId,
      isInvalid: prep.isEmptyOrInvalid,
      invalidReason: prep.invalidReason,
      preprocessing: {
        emojis: prep.emojis,
        exclamationCount: prep.exclamationCount,
        questionCount: prep.questionCount,
        elongatedWords: prep.elongatedWords,
      },
      sentiment,
      emotions,
      aspects,
      topicId: prev?.topicId ?? null,
      topicName: prev?.topicName ?? null,
      topicConfidence: prev?.topicConfidence ?? 0,
    };
  });

  let topics: TopicInfo[] = [];
  if (settings.enableTopic && analyzedDocs.length > 0) {
    const topicRes = runTopicModeling(analyzedDocs, {
      topicCount: settings.topicCount,
      mode: settings.processingMode,
    });
    analyzedDocs = topicRes.updatedDocs;
    topics = topicRes.topics;
  } else {
    analyzedDocs = analyzedDocs.map((d) => ({
      ...d,
      topicId: null,
      topicName: null,
      topicConfidence: 0,
    }));
  }

  const durationMs = Math.max(1, Math.round(performance.now() - startTime));
  const docBytes = analyzedDocs.length * (settings.processingMode === 'accurate' ? 4200 : 2100);
  const matrixBytes = settings.enableTopic
    ? analyzedDocs.length * (settings.processingMode === 'accurate' ? 220 * 8 * 2 : 120 * 8)
    : 0;
  const baseEngineBytes = settings.processingMode === 'accurate' ? 18 * 1024 * 1024 : 9 * 1024 * 1024;
  const estimatedRamMb = Number(((baseEngineBytes + docBytes + matrixBytes) / (1024 * 1024)).toFixed(1));

  return {
    documents: analyzedDocs,
    topics,
    metrics: {
      mode: settings.processingMode,
      totalProcessed: analyzedDocs.length,
      skippedUnchanged,
      duplicatesDetected,
      invalidDetected,
      durationMs,
      estimatedRamMb,
      lastRunAt: new Date().toISOString(),
      engineUsed: lightEngineLabel,
    },
  };
}

export async function executeSmartOrLightPipeline(params: PipelineRunParams): Promise<{
  documents: AnalyzedDocument[];
  topics: TopicInfo[];
  metrics: ProcessingMetrics;
}> {
  if (params.settings.engineTier === 'smart') {
    const resp = await fetch('/api/analyze/smart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rawRows: params.rawRows,
        existingDocs: params.existingDocs,
        settings: params.settings,
        customAspects: params.customAspects,
        customLexicon: params.customLexicon,
        annotations: params.annotations,
      }),
    });

    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data?.ok) {
      throw new Error(data?.error || 'خطا در اجرای موتور هوشمند ترنسفورمر فارسی');
    }
    return {
      documents: data.documents,
      topics: data.topics,
      metrics: data.metrics,
    };
  }

  return runAnalysisPipeline(params);
}
