import {
  CustomLexiconEntry,
  HumanAnnotation,
  PreprocessingResult,
  SentimentLabel,
  SentimentModelType,
  SentimentResult,
} from '../types/farsiInsight';
import { collapseElongation } from './preprocessing';

interface LexiconRule {
  phrase: string;
  score: number; // positive > 0, negative < 0
}

// Comprehensive Persian formal, semi-formal, and colloquial sentiment lexicon
const POSITIVE_PHRASES: LexiconRule[] = [
  { phrase: 'فوق العاده', score: 2.0 },
  { phrase: 'فوق‌العاده', score: 2.0 },
  { phrase: 'بی نظیر', score: 2.0 },
  { phrase: 'بی‌نظیر', score: 2.0 },
  { phrase: 'حرف نداره', score: 1.9 },
  { phrase: 'دمتون گرم', score: 1.8 },
  { phrase: 'دست مریزاد', score: 1.7 },
  { phrase: 'بسیار عالی', score: 2.0 },
  { phrase: 'خیلی عالی', score: 2.0 },
  { phrase: 'خیلی خوب', score: 1.6 },
  { phrase: 'بسیار خوب', score: 1.6 },
  { phrase: 'ارزش خرید', score: 1.3 },
  { phrase: 'پیشنهاد میکنم', score: 1.4 },
  { phrase: 'پیشنهاد می‌کنم', score: 1.4 },
  { phrase: 'توصیه میکنم', score: 1.4 },
  { phrase: 'توصیه می‌کنم', score: 1.4 },
  { phrase: 'راضی هستم', score: 1.5 },
  { phrase: 'راضیم', score: 1.5 },
  { phrase: 'راضی‌ام', score: 1.5 },
  { phrase: 'خوشحالم', score: 1.5 },
  { phrase: 'خوشنودم', score: 1.4 },
  { phrase: 'سپاسگزارم', score: 1.3 },
  { phrase: 'ممنونم', score: 1.2 },
  { phrase: 'متشکرم', score: 1.2 },
  { phrase: 'عالیه', score: 1.8 },
  { phrase: 'عالی', score: 1.7 },
  { phrase: 'محشر', score: 1.8 },
  { phrase: 'معرکه', score: 1.8 },
  { phrase: 'شگفت انگیز', score: 1.7 },
  { phrase: 'شگفت‌انگیز', score: 1.7 },
  { phrase: 'مطلوب', score: 1.2 },
  { phrase: 'مناسب', score: 1.0 },
  { phrase: 'ارزشمند', score: 1.3 },
  { phrase: 'کارآمد', score: 1.3 },
  { phrase: 'حرفه ای', score: 1.4 },
  { phrase: 'حرفه‌ای', score: 1.4 },
  { phrase: 'دقیق', score: 1.1 },
  { phrase: 'سریع', score: 1.1 },
  { phrase: 'روان', score: 1.1 },
  { phrase: 'باکیفیت', score: 1.5 },
  { phrase: 'با کیفیت', score: 1.5 },
  { phrase: 'خوش برخورد', score: 1.4 },
  { phrase: 'خوش‌برخورد', score: 1.4 },
  { phrase: 'محترمانه', score: 1.3 },
  { phrase: 'پاسخگو', score: 1.3 },
  { phrase: 'به موقع', score: 1.3 },
  { phrase: 'به‌موقع', score: 1.3 },
  { phrase: 'لذت بردم', score: 1.6 },
  { phrase: 'لذت‌بخش', score: 1.5 },
  { phrase: 'باحال', score: 1.3 },
  { phrase: 'خوب', score: 1.1 },
  { phrase: 'خوبه', score: 1.2 },
  { phrase: 'مفید', score: 1.1 },
  { phrase: 'عشق', score: 1.5 },
  { phrase: 'دوست داشتم', score: 1.4 },
  { phrase: 'دوست‌داشتنی', score: 1.4 },
  { phrase: 'رضایت', score: 1.3 },
  { phrase: 'تمیز', score: 1.1 },
  { phrase: 'شیک', score: 1.2 },
  { phrase: 'زیبا', score: 1.2 },
  { phrase: 'عالیست', score: 1.7 },
  { phrase: 'بهترین', score: 1.7 },
  { phrase: 'عادلانه', score: 1.2 },
  { phrase: 'منصفانه', score: 1.2 },
  { phrase: 'سالم', score: 1.0 },
  { phrase: 'راحت', score: 1.1 },
  { phrase: 'مرتب', score: 1.0 },
];

const NEGATIVE_PHRASES: LexiconRule[] = [
  { phrase: 'به درد نمیخوره', score: -1.9 },
  { phrase: 'به درد نمی‌خوره', score: -1.9 },
  { phrase: 'بدرد نمیخوره', score: -1.9 },
  { phrase: 'بدرد نخور', score: -1.9 },
  { phrase: 'حیف پول', score: -1.9 },
  { phrase: 'کلاهبرداری', score: -2.2 },
  { phrase: 'آشغال', score: -2.1 },
  { phrase: 'گند زدن', score: -2.0 },
  { phrase: 'گند زده', score: -2.0 },
  { phrase: 'افتضاح', score: -2.0 },
  { phrase: 'فاجعه', score: -2.0 },
  { phrase: 'شرم آور', score: -1.9 },
  { phrase: 'شرم‌آور', score: -1.9 },
  { phrase: 'بی کیفیت', score: -1.7 },
  { phrase: 'بی‌کیفیت', score: -1.7 },
  { phrase: 'غیرمنطقی', score: -1.5 },
  { phrase: 'غیر منطقی', score: -1.5 },
  { phrase: 'غیرحرفه ای', score: -1.6 },
  { phrase: 'غیرحرفه‌ای', score: -1.6 },
  { phrase: 'پشیمونم', score: -1.7 },
  { phrase: 'پشیمان', score: -1.6 },
  { phrase: 'ناراضی', score: -1.6 },
  { phrase: 'نارضایتی', score: -1.6 },
  { phrase: 'عصبانی', score: -1.7 },
  { phrase: 'خشمگین', score: -1.8 },
  { phrase: 'کلافه', score: -1.5 },
  { phrase: 'کلافه‌کننده', score: -1.6 },
  { phrase: 'کلافه کننده', score: -1.6 },
  { phrase: 'خسته کننده', score: -1.4 },
  { phrase: 'خسته‌کننده', score: -1.4 },
  { phrase: 'کنده', score: -1.2 },
  { phrase: 'کند', score: -1.1 },
  { phrase: 'ضعیفه', score: -1.4 },
  { phrase: 'ضعیف', score: -1.4 },
  { phrase: 'داغونه', score: -1.8 },
  { phrase: 'داغون', score: -1.8 },
  { phrase: 'خرابه', score: -1.6 },
  { phrase: 'خراب', score: -1.6 },
  { phrase: 'خطا میده', score: -1.4 },
  { phrase: 'خطا می‌ده', score: -1.4 },
  { phrase: 'هنگ میکنه', score: -1.5 },
  { phrase: 'هنگ می‌کنه', score: -1.5 },
  { phrase: 'ایراد', score: -1.2 },
  { phrase: 'مشکل', score: -1.2 },
  { phrase: 'باگ', score: -1.3 },
  { phrase: 'تأخیر', score: -1.4 },
  { phrase: 'تاخیر', score: -1.4 },
  { phrase: 'دیر', score: -1.1 },
  { phrase: 'گرونه', score: -1.3 },
  { phrase: 'گران', score: -1.3 },
  { phrase: 'گرون', score: -1.3 },
  { phrase: 'گرانی', score: -1.3 },
  { phrase: 'بی احترام', score: -1.7 },
  { phrase: 'بی‌احترام', score: -1.7 },
  { phrase: 'توهین', score: -1.9 },
  { phrase: 'بد', score: -1.3 },
  { phrase: 'بده', score: -1.3 },
  { phrase: 'بدتر', score: -1.5 },
  { phrase: 'بدترین', score: -1.9 },
  { phrase: 'ناامید', score: -1.6 },
  { phrase: 'ناامیدکننده', score: -1.7 },
  { phrase: 'مایوس', score: -1.6 },
  { phrase: 'مأیوس', score: -1.6 },
  { phrase: 'نامناسب', score: -1.3 },
  { phrase: 'ناکارآمد', score: -1.4 },
  { phrase: 'بی فایده', score: -1.5 },
  { phrase: 'بی‌فایده', score: -1.5 },
  { phrase: 'وقت تلف کردن', score: -1.6 },
  { phrase: 'اذیت', score: -1.4 },
  { phrase: 'سردرگم', score: -1.2 },
  { phrase: 'نگران', score: -1.2 },
  { phrase: 'وحشتناک', score: -1.9 },
  { phrase: 'مخرب', score: -1.7 },
  { phrase: 'زشت', score: -1.4 },
  { phrase: 'تکراری', score: -0.9 },
  { phrase: 'قطع', score: -1.1 },
  { phrase: 'قطعی', score: -1.3 },
  { phrase: 'هنگ', score: -1.4 },
  { phrase: 'کرش', score: -1.5 },
  { phrase: 'دروغ', score: -1.8 },
  { phrase: 'غلط', score: -1.3 },
  { phrase: 'متاسفم', score: -1.3 },
  { phrase: 'متأسفم', score: -1.3 },
  { phrase: 'حیف', score: -1.3 },
  { phrase: 'بی مسئولیت', score: -1.7 },
  { phrase: 'بی‌مسئولیت', score: -1.7 },
  { phrase: 'پاسخگو نیست', score: -1.7 },
  { phrase: 'جواب نمیدن', score: -1.6 },
  { phrase: 'جواب نمی‌دن', score: -1.6 },
];

const NEGATION_MARKERS = [
  'نه',
  'نیست',
  'نیستم',
  'نیستی',
  'نیستند',
  'نیستیم',
  'نبود',
  'نبوده',
  'نشد',
  'نشده',
  'نمی‌شود',
  'نمیشه',
  'نمی‌شه',
  'نکرد',
  'نکرده',
  'ندارد',
  'نداره',
  'ندارند',
  'اصلا',
  'اصلاً',
  'هیچ',
  'فاقد',
  'بدون',
];

const INTENSIFIERS: Record<string, number> = {
  خیلی: 1.35,
  بسیار: 1.35,
  واقعا: 1.3,
  واقعاً: 1.3,
  شدیدا: 1.45,
  شدیداً: 1.45,
  کاملا: 1.3,
  کاملاً: 1.3,
  نهایت: 1.35,
  بی‌نهایت: 1.45,
  فوق‌العاده: 1.5,
  عمیقا: 1.3,
  عمیقاً: 1.3,
  نسبتا: 0.75,
  نسبتاً: 0.75,
  کمی: 0.65,
  اندکی: 0.65,
  یه: 0.9,
  کلا: 1.2,
  کلاً: 1.2,
};

export const CONTRAST_CONJUNCTIONS_REGEX = /\s+(?:اما|ولی|البته|هرچند|با این حال|ولی خب|اما خب|فقط|جز اینکه)\s+/;

export function splitPersianClauses(text: string): string[] {
  // Split on Persian comma, semicolon, period, exclamation, or contrast conjunctions
  const primaryParts = text
    .split(/[،؛.!؟\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const clauses: string[] = [];
  for (const part of primaryParts) {
    const subParts = part
      .split(/\s+(?=(?:اما|ولی|البته|هرچند|با این حال|فقط)\s+)/)
      .map((s) => s.trim())
      .filter(Boolean);
    clauses.push(...subParts);
  }
  return clauses.length > 0 ? clauses : [text];
}

export interface ClausePolarityScore {
  clause: string;
  posScore: number;
  negScore: number;
  matchedPos: string[];
  matchedNeg: string[];
  negatedTerms: string[];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function scoreClausePolarity(
  clause: string,
  customLexicon: CustomLexiconEntry[] = []
): ClausePolarityScore {
  // Normalize elongations in clause for matching
  const words = clause.split(/\s+/).map((w) => collapseElongation(w).collapsed);
  const normClause = words.join(' ');

  let posScore = 0;
  let negScore = 0;
  const matchedPos: string[] = [];
  const matchedNeg: string[] = [];
  const negatedTerms: string[] = [];

  // Check intensifier multiplier in clause
  let multiplier = 1.0;
  for (const w of words) {
    if (INTENSIFIERS[w]) {
      multiplier = Math.max(multiplier, INTENSIFIERS[w]);
    }
  }

  // Merge custom lexicon
  const allPos: LexiconRule[] = [
    ...POSITIVE_PHRASES,
    ...customLexicon.filter((c) => c.polarity === 'positive').map((c) => ({ phrase: c.term, score: c.weight })),
  ];
  const allNeg: LexiconRule[] = [
    ...NEGATIVE_PHRASES,
    ...customLexicon.filter((c) => c.polarity === 'negative').map((c) => ({ phrase: c.term, score: -Math.abs(c.weight) })),
  ];

  // Track already matched character spans so longer phrases take precedence
  const usedRanges: Array<[number, number]> = [];
  const overlaps = (start: number, end: number) =>
    usedRanges.some(([s, e]) => !(end <= s || start >= e));

  const checkNegationAround = (matchStart: number, matchEnd: number, phrase: string): boolean => {
    // If phrase itself already contains negation (e.g. "پاسخگو نیست"), do not invert again
    if (NEGATION_MARKERS.some((n) => phrase.includes(n))) return false;
    const after = normClause.slice(matchEnd, matchEnd + 22);
    const before = normClause.slice(Math.max(0, matchStart - 16), matchStart);
    const hasNegAfter = new RegExp(`^\\s*(?:هم\\s+)?(?:${NEGATION_MARKERS.map(escapeRegExp).join('|')})(?:\\s|$)`).test(after);
    const hasNegBefore = new RegExp(`(?:^|\\s)(?:${NEGATION_MARKERS.map(escapeRegExp).join('|')})\\s*$`).test(before);
    return hasNegAfter || hasNegBefore;
  };

  // Match all phrases sorted by length descending
  const combined = [
    ...allPos.map((r) => ({ ...r, kind: 'pos' as const })),
    ...allNeg.map((r) => ({ ...r, kind: 'neg' as const })),
  ].sort((a, b) => b.phrase.length - a.phrase.length);

  for (const rule of combined) {
    const regex = new RegExp(`(?:^|\\s|[،.])(${escapeRegExp(rule.phrase)})(?:\\s|[،.!؟]|$)`, 'g');
    let match: RegExpExecArray | null;
    while ((match = regex.exec(normClause)) !== null) {
      const termStart = match.index + match[0].indexOf(match[1]);
      const termEnd = termStart + match[1].length;
      if (overlaps(termStart, termEnd)) continue;
      usedRanges.push([termStart, termEnd]);

      const isNegated = checkNegationAround(termStart, termEnd, rule.phrase);
      if (rule.kind === 'pos') {
        if (isNegated) {
          negScore += Math.abs(rule.score) * 0.9 * multiplier;
          negatedTerms.push(`نفی «${rule.phrase}»`);
          matchedNeg.push(`عدم/نفی ${rule.phrase}`);
        } else {
          posScore += rule.score * multiplier;
          matchedPos.push(rule.phrase);
        }
      } else {
        if (isNegated) {
          // Negating a negative (e.g., "بد نیست", "ناراضی نیستم") -> mild positive
          posScore += Math.abs(rule.score) * 0.55;
          negatedTerms.push(`نفی «${rule.phrase}»`);
          matchedPos.push(`نفی ${rule.phrase}`);
        } else {
          negScore += Math.abs(rule.score) * multiplier;
          matchedNeg.push(rule.phrase);
        }
      }
    }
  }

  return {
    clause,
    posScore,
    negScore,
    matchedPos,
    matchedNeg,
    negatedTerms,
  };
}

/**
 * Trained Naive Bayes / Term-Weighting secondary model using user-labeled annotations
 */
export interface AdaptedNaiveBayesModel {
  trainedCount: number;
  classCounts: Record<SentimentLabel, number>;
  wordWeights: Record<string, Record<SentimentLabel, number>>;
}

export function trainAdaptedSentimentModel(
  docs: Array<{ id: string; tokens: string[] }>,
  annotations: Record<string, HumanAnnotation>
): AdaptedNaiveBayesModel {
  const classCounts: Record<SentimentLabel, number> = {
    مثبت: 0,
    منفی: 0,
    خنثی: 0,
    ترکیبی: 0,
  };
  const wordWeights: Record<string, Record<SentimentLabel, number>> = {};
  let trainedCount = 0;

  const docMap = new Map(docs.map((d) => [d.id, d.tokens]));

  for (const ann of Object.values(annotations)) {
    if (!ann.sentiment) continue;
    const tokens = docMap.get(ann.docId);
    if (!tokens) continue;
    trainedCount++;
    classCounts[ann.sentiment]++;
    for (const tok of tokens) {
      if (tok.length < 2) continue;
      if (!wordWeights[tok]) {
        wordWeights[tok] = { مثبت: 0, منفی: 0, خنثی: 0, ترکیبی: 0 };
      }
      wordWeights[tok][ann.sentiment] += 1;
    }
  }

  return { trainedCount, classCounts, wordWeights };
}

function predictAdaptedModel(
  tokens: string[],
  baseScores: Record<SentimentLabel, number>,
  model: AdaptedNaiveBayesModel
): SentimentLabel {
  if (model.trainedCount < 3) {
    const entries = Object.entries(baseScores) as Array<[SentimentLabel, number]>;
    entries.sort((a, b) => b[1] - a[1]);
    return entries[0][0];
  }

  const labels: SentimentLabel[] = ['مثبت', 'منفی', 'خنثی', 'ترکیبی'];
  const vocabSize = Math.max(20, Object.keys(model.wordWeights).length);
  const totalWordsPerClass: Record<SentimentLabel, number> = {
    مثبت: 0,
    منفی: 0,
    خنثی: 0,
    ترکیبی: 0,
  };
  for (const wMap of Object.values(model.wordWeights)) {
    for (const lbl of labels) totalWordsPerClass[lbl] += wMap[lbl];
  }

  const logScores: Record<SentimentLabel, number> = { مثبت: 0, منفی: 0, خنثی: 0, ترکیبی: 0 };
  for (const lbl of labels) {
    const prior = (model.classCounts[lbl] + 0.5) / (model.trainedCount + 2);
    let score = Math.log(prior) + Math.log(Math.max(0.05, baseScores[lbl])) * 1.15;
    for (const tok of tokens) {
      const wEntry = model.wordWeights[tok];
      if (!wEntry) continue;
      const count = wEntry[lbl] ?? 0;
      score += Math.log((count + 0.5) / (totalWordsPerClass[lbl] + vocabSize * 0.5)) * 0.45;
    }
    logScores[lbl] = score;
  }

  return (Object.entries(logScores) as Array<[SentimentLabel, number]>).sort((a, b) => b[1] - a[1])[0][0];
}

export function analyzePersianSentiment(
  prep: PreprocessingResult,
  options: {
    modelType?: SentimentModelType;
    customLexicon?: CustomLexiconEntry[];
    adaptedModel?: AdaptedNaiveBayesModel;
  } = {}
): SentimentResult {
  if (prep.isEmptyOrInvalid) {
    return {
      label: 'خنثی',
      confidence: 0.5,
      classScores: { مثبت: 0.05, منفی: 0.05, خنثی: 0.85, ترکیبی: 0.05 },
      explanation: 'متن فاقد محتوای تحلیلی کافی است.',
      isLowConfidence: true,
    };
  }

  const clauses = splitPersianClauses(prep.normalizedText);
  let totalPos = 0;
  let totalNeg = 0;
  const allMatchedPos: string[] = [];
  const allMatchedNeg: string[] = [];
  const allNegations: string[] = [];

  for (const clause of clauses) {
    const scored = scoreClausePolarity(clause, options.customLexicon);
    totalPos += scored.posScore;
    totalNeg += scored.negScore;
    allMatchedPos.push(...scored.matchedPos);
    allMatchedNeg.push(...scored.matchedNeg);
    allNegations.push(...scored.negatedTerms);
  }

  // Factor in emotional emojis & elongation cues
  for (const em of prep.emojis) {
    if (em.polarity === 'positive') {
      totalPos += 0.9;
      allMatchedPos.push(`ایموجی ${em.emoji}`);
    } else if (em.polarity === 'negative') {
      totalNeg += 0.9;
      allMatchedNeg.push(`ایموجی ${em.emoji}`);
    }
  }

  if (prep.elongatedWords.length > 0 && (totalPos > 0 || totalNeg > 0)) {
    if (totalPos >= totalNeg) totalPos *= 1.15;
    else totalNeg *= 1.15;
  }
  if (prep.exclamationCount >= 2) {
    if (totalPos > totalNeg) totalPos += 0.25;
    else if (totalNeg > totalPos) totalNeg += 0.25;
  }

  const hasContrast = CONTRAST_CONJUNCTIONS_REGEX.test(prep.normalizedText);

  // Softmax-style raw score distribution across the 4 classes
  const mixedSignal =
    totalPos >= 0.9 && totalNeg >= 0.9
      ? Math.min(totalPos, totalNeg) * (hasContrast ? 1.85 : 1.35)
      : 0.05;

  const neutralSignal = totalPos < 0.7 && totalNeg < 0.7 ? 1.45 : 0.22;

  const rawPos = Math.max(0.05, totalPos - (mixedSignal > 0.8 ? totalNeg * 0.35 : 0));
  const rawNeg = Math.max(0.05, totalNeg - (mixedSignal > 0.8 ? totalPos * 0.35 : 0));

  const expPos = Math.exp(Math.min(4, rawPos));
  const expNeg = Math.exp(Math.min(4, rawNeg));
  const expNeu = Math.exp(Math.min(4, neutralSignal));
  const expMix = Math.exp(Math.min(4, mixedSignal));
  const sumExp = expPos + expNeg + expNeu + expMix;

  const classScores: Record<SentimentLabel, number> = {
    مثبت: Number((expPos / sumExp).toFixed(3)),
    منفی: Number((expNeg / sumExp).toFixed(3)),
    خنثی: Number((expNeu / sumExp).toFixed(3)),
    ترکیبی: Number((expMix / sumExp).toFixed(3)),
  };

  let label: SentimentLabel = 'خنثی';
  if (totalPos >= 0.9 && totalNeg >= 0.9 && (hasContrast || Math.min(totalPos, totalNeg) / Math.max(totalPos, totalNeg) >= 0.45)) {
    label = 'ترکیبی';
  } else if (totalPos > totalNeg && totalPos >= 0.75) {
    label = 'مثبت';
  } else if (totalNeg > totalPos && totalNeg >= 0.75) {
    label = 'منفی';
  } else {
    label = 'خنثی';
  }

  // Secondary model comparison
  const secondaryLabel = options.adaptedModel
    ? predictAdaptedModel(prep.tokens, classScores, options.adaptedModel)
    : undefined;

  if (options.modelType === 'custom_adapted' && secondaryLabel && options.adaptedModel && options.adaptedModel.trainedCount >= 3) {
    label = secondaryLabel;
  }

  const confidence = Number(Math.min(0.97, Math.max(0.38, classScores[label] * 1.15)).toFixed(2));
  const modelDisagreement = Boolean(secondaryLabel && secondaryLabel !== label);
  const isLowConfidence = confidence < 0.62 || modelDisagreement;

  // Build concise Persian explanation
  const reasons: string[] = [];
  if (allMatchedPos.length > 0) {
    reasons.push(`نشانه‌های مثبت: ${[...new Set(allMatchedPos)].slice(0, 3).join('، ')}`);
  }
  if (allMatchedNeg.length > 0) {
    reasons.push(`نشانه‌های منفی: ${[...new Set(allMatchedNeg)].slice(0, 3).join('، ')}`);
  }
  if (allNegations.length > 0) {
    reasons.push(`اثر نفی: ${[...new Set(allNegations)].slice(0, 2).join('، ')}`);
  }
  if (hasContrast && label === 'ترکیبی') {
    reasons.push('وجود ربط تقابلی (اما/ولی) همراه با دو قطب احساسی');
  }
  if (reasons.length === 0) {
    reasons.push('نبود واژگان عاطفی پرقدرت؛ لحن توصیفی یا خنثی');
  }

  return {
    label,
    confidence,
    classScores,
    explanation: reasons.join(' | '),
    secondaryModelLabel: secondaryLabel,
    modelDisagreement,
    isLowConfidence,
  };
}
