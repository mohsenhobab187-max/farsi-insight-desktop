export type SentimentLabel = 'مثبت' | 'منفی' | 'خنثی' | 'ترکیبی';

export type EmotionType =
  | 'خشم'
  | 'شادی'
  | 'غم'
  | 'ترس'
  | 'نفرت'
  | 'تعجب'
  | 'نگرانی'
  | 'ناامیدی';

export type ProcessingMode = 'light' | 'accurate';

export type EngineTier = 'light' | 'smart';

export type SmartModelId = 'cinesense_persian_bert' | 'parsbert_mlm';

export type SentimentModelType = 'general_persian' | 'custom_adapted';

export interface CustomAspectDef {
  id: string;
  name: string;
  group: string;
  keywords: string[];
}

export interface CustomLexiconEntry {
  term: string;
  polarity: 'positive' | 'negative';
  weight: number;
}

export interface EngineSettings {
  engineTier: EngineTier;
  smartModelId: SmartModelId;
  processingMode: ProcessingMode;
  sentimentModel: SentimentModelType;
  enableSentiment: boolean;
  enableEmotion: boolean;
  enableAspect: boolean;
  enableTopic: boolean;
  topicCount: number | 'auto';
  normalizeDigitsToLatin: boolean;
  deduplicateTexts: boolean;
  maskPiiInReports: boolean;
}

export interface RawInputRow {
  id?: string;
  text: string;
  source?: string;
  date?: string;
}

export interface PreprocessingResult {
  originalText: string;
  normalizedText: string;
  tokens: string[];
  emojis: Array<{ emoji: string; meaning: string; polarity: 'positive' | 'negative' | 'neutral'; emotion?: EmotionType }>;
  exclamationCount: number;
  questionCount: number;
  elongatedWords: string[];
  isEmptyOrInvalid: boolean;
  invalidReason?: string;
  contentHash: string;
}

export interface SentimentResult {
  label: SentimentLabel;
  confidence: number;
  classScores: Record<SentimentLabel, number>;
  explanation: string;
  secondaryModelLabel?: SentimentLabel;
  modelDisagreement?: boolean;
  isLowConfidence: boolean;
  engineUsed?: string;
}

export interface EmotionDetection {
  emotion: EmotionType;
  score: number;
  matchedTerms: string[];
  targetPhrase?: string;
  clauseText?: string;
}

export interface AspectMention {
  aspect: string;
  group: string;
  sentiment: SentimentLabel;
  confidence: number;
  snippet: string;
  matchedKeyword: string;
}

export interface AnalyzedDocument {
  id: string;
  originalText: string;
  normalizedText: string;
  contentHash: string;
  source: string;
  date: string;
  isDuplicate: boolean;
  duplicateOfId?: string;
  isInvalid: boolean;
  invalidReason?: string;
  preprocessing: {
    emojis: PreprocessingResult['emojis'];
    exclamationCount: number;
    questionCount: number;
    elongatedWords: string[];
  };
  sentiment: SentimentResult;
  emotions: EmotionDetection[];
  aspects: AspectMention[];
  topicId: string | null;
  topicName: string | null;
  topicConfidence: number;
}

export interface TopicInfo {
  id: string;
  name: string;
  keywords: string[];
  docCount: number;
  percentage: number;
  sentimentBreakdown: Record<SentimentLabel, number>;
  dominantSentiment: SentimentLabel;
  sampleDocIds: string[];
  isCustomEdited?: boolean;
}

export interface HumanAnnotation {
  docId: string;
  sentiment?: SentimentLabel;
  primaryEmotion?: EmotionType;
  aspects?: Array<{
    aspect: string;
    sentiment: SentimentLabel;
  }>;
  updatedAt: string;
}

export interface ConfusionMatrixData {
  labels: string[];
  matrix: number[][];
}

export interface ClassMetricRow {
  label: string;
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface EvaluationReport {
  labeledCount: number;
  accuracy: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  perClass: ClassMetricRow[];
  confusionMatrix: ConfusionMatrixData;
  emotionLabeledCount: number;
  emotionAccuracy: number;
  absaLabeledCount: number;
  absaAspectPrecision: number;
  absaAspectRecall: number;
  absaAspectF1: number;
  absaSentimentAccuracy: number;
  disagreementCount: number;
  lowConfidenceCount: number;
}

export interface ProcessingMetrics {
  mode: ProcessingMode;
  totalProcessed: number;
  skippedUnchanged: number;
  duplicatesDetected: number;
  invalidDetected: number;
  durationMs: number;
  estimatedRamMb: number;
  lastRunAt: string;
  engineUsed?: string;
}

export interface ProjectData {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  settings: EngineSettings;
  customAspects: CustomAspectDef[];
  customLexicon: CustomLexiconEntry[];
  documents: AnalyzedDocument[];
  topics: TopicInfo[];
  annotations: Record<string, HumanAnnotation>;
  metrics: ProcessingMetrics | null;
}

export interface IntegratedInsights {
  topDissatisfactionReasons: Array<{ label: string; count: number; negativeRate: number; type: 'aspect' | 'topic' }>;
  angerTopics: Array<{ topicId: string; topicName: string; angerCount: number; angerRate: number; totalDocs: number }>;
  joyTopics: Array<{ topicId: string; topicName: string; joyAndPosCount: number; satisfactionRate: number; totalDocs: number }>;
  negativeCommonTopics: Array<{ topicId: string; topicName: string; negativeCount: number; shareOfNegatives: number }>;
  mostCriticizedAspects: Array<{ aspect: string; group: string; negativeCount: number; positiveCount: number; totalMentions: number; criticismRate: number }>;
  temporalTrend: Array<{ date: string; total: number; positive: number; negative: number; neutral: number; mixed: number; netScore: number }>;
  sentimentShiftSummary: string;
  contradictoryTopics: Array<{ topicId: string; topicName: string; mixedCount: number; posCount: number; negCount: number; contradictionScore: number }>;
}
