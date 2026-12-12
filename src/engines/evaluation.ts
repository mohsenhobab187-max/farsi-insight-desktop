import {
  AnalyzedDocument,
  ClassMetricRow,
  EvaluationReport,
  HumanAnnotation,
  SentimentLabel,
} from '../types/farsiInsight';

const SENTIMENT_CLASSES: SentimentLabel[] = ['مثبت', 'منفی', 'خنثی', 'ترکیبی'];

export function computeEvaluationReport(
  docs: AnalyzedDocument[],
  annotations: Record<string, HumanAnnotation>
): EvaluationReport {
  const docMap = new Map(docs.map((d) => [d.id, d]));

  // 1. Sentiment confusion matrix & metrics
  const matrix: number[][] = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  let sentimentCorrect = 0;
  let sentimentTotal = 0;

  let emotionCorrect = 0;
  let emotionTotal = 0;

  // ABSA separate metrics: Aspect Extraction (TP/FP/FN) + Aspect Sentiment Accuracy
  let absaLabeledCount = 0;
  let aspTP = 0;
  let aspFP = 0;
  let aspFN = 0;
  let aspSentCorrect = 0;
  let aspSentTotal = 0;

  for (const ann of Object.values(annotations)) {
    const doc = docMap.get(ann.docId);
    if (!doc) continue;

    if (ann.sentiment) {
      const trueIdx = SENTIMENT_CLASSES.indexOf(ann.sentiment);
      const predIdx = SENTIMENT_CLASSES.indexOf(doc.sentiment.label);
      if (trueIdx >= 0 && predIdx >= 0) {
        matrix[trueIdx][predIdx]++;
        sentimentTotal++;
        if (trueIdx === predIdx) sentimentCorrect++;
      }
    }

    if (ann.primaryEmotion) {
      emotionTotal++;
      if (doc.emotions.some((e) => e.emotion === ann.primaryEmotion)) {
        emotionCorrect++;
      }
    }

    if (ann.aspects && ann.aspects.length > 0) {
      absaLabeledCount++;
      const trueAspects = ann.aspects;
      const predAspects = doc.aspects;

      for (const ta of trueAspects) {
        const matchedPred = predAspects.find((pa) => pa.aspect === ta.aspect);
        if (matchedPred) {
          aspTP++;
          aspSentTotal++;
          if (matchedPred.sentiment === ta.sentiment) {
            aspSentCorrect++;
          }
        } else {
          aspFN++;
        }
      }

      for (const pa of predAspects) {
        if (!trueAspects.some((ta) => ta.aspect === pa.aspect)) {
          aspFP++;
        }
      }
    }
  }

  const perClass: ClassMetricRow[] = SENTIMENT_CLASSES.map((label, idx) => {
    const tp = matrix[idx][idx];
    const fp = matrix.reduce((acc, row, rIdx) => (rIdx !== idx ? acc + row[idx] : acc), 0);
    const fn = matrix[idx].reduce((acc, val, cIdx) => (cIdx !== idx ? acc + val : acc), 0);
    const support = matrix[idx].reduce((a, b) => a + b, 0);
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    return {
      label,
      precision: Number((precision * 100).toFixed(1)),
      recall: Number((recall * 100).toFixed(1)),
      f1: Number((f1 * 100).toFixed(1)),
      support,
    };
  });

  const activeClasses = perClass.filter((c) => c.support > 0);
  const macroPrecision =
    activeClasses.length > 0
      ? Number((activeClasses.reduce((s, c) => s + c.precision, 0) / activeClasses.length).toFixed(1))
      : 0;
  const macroRecall =
    activeClasses.length > 0
      ? Number((activeClasses.reduce((s, c) => s + c.recall, 0) / activeClasses.length).toFixed(1))
      : 0;
  const macroF1 =
    activeClasses.length > 0
      ? Number((activeClasses.reduce((s, c) => s + c.f1, 0) / activeClasses.length).toFixed(1))
      : 0;

  const absaAspectPrecision =
    aspTP + aspFP > 0 ? Number(((aspTP / (aspTP + aspFP)) * 100).toFixed(1)) : 0;
  const absaAspectRecall =
    aspTP + aspFN > 0 ? Number(((aspTP / (aspTP + aspFN)) * 100).toFixed(1)) : 0;
  const absaAspectF1 =
    absaAspectPrecision + absaAspectRecall > 0
      ? Number(((2 * absaAspectPrecision * absaAspectRecall) / (absaAspectPrecision + absaAspectRecall)).toFixed(1))
      : 0;

  const disagreementCount = docs.filter((d) => !d.isInvalid && d.sentiment.modelDisagreement).length;
  const lowConfidenceCount = docs.filter((d) => !d.isInvalid && d.sentiment.isLowConfidence).length;

  return {
    labeledCount: sentimentTotal,
    accuracy: sentimentTotal > 0 ? Number(((sentimentCorrect / sentimentTotal) * 100).toFixed(1)) : 0,
    macroPrecision,
    macroRecall,
    macroF1,
    perClass,
    confusionMatrix: {
      labels: SENTIMENT_CLASSES,
      matrix,
    },
    emotionLabeledCount: emotionTotal,
    emotionAccuracy: emotionTotal > 0 ? Number(((emotionCorrect / emotionTotal) * 100).toFixed(1)) : 0,
    absaLabeledCount,
    absaAspectPrecision,
    absaAspectRecall,
    absaAspectF1,
    absaSentimentAccuracy:
      aspSentTotal > 0 ? Number(((aspSentCorrect / aspSentTotal) * 100).toFixed(1)) : 0,
    disagreementCount,
    lowConfidenceCount,
  };
}
