import { EmotionType, PreprocessingResult } from '../types/farsiInsight';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const EMOJI_LEXICON: Record<string, { meaning: string; polarity: 'positive' | 'negative' | 'neutral'; emotion?: EmotionType }> = {
  '😍': { meaning: 'عشق و رضایت شدید', polarity: 'positive', emotion: 'شادی' },
  '❤️': { meaning: 'علاقه و رضایت', polarity: 'positive', emotion: 'شادی' },
  '❤': { meaning: 'علاقه و رضایت', polarity: 'positive', emotion: 'شادی' },
  '👍': { meaning: 'تایید و رضایت', polarity: 'positive', emotion: 'شادی' },
  '👌': { meaning: 'کیفیت عالی', polarity: 'positive', emotion: 'شادی' },
  '😊': { meaning: 'خوشحالی و لبخند', polarity: 'positive', emotion: 'شادی' },
  '😁': { meaning: 'شادی زیاد', polarity: 'positive', emotion: 'شادی' },
  '🎉': { meaning: 'جشن و خوشنودی', polarity: 'positive', emotion: 'شادی' },
  '🔥': { meaning: 'عالی و هیجان‌انگیز', polarity: 'positive', emotion: 'شادی' },
  '🙏': { meaning: 'تشکر و قدردانی', polarity: 'positive', emotion: 'شادی' },
  '⭐': { meaning: 'امتیاز مثبت', polarity: 'positive' },
  '🌟': { meaning: 'درخشش و کیفیت بالا', polarity: 'positive', emotion: 'شادی' },
  '😡': { meaning: 'خشم و عصبانیت', polarity: 'negative', emotion: 'خشم' },
  '🤬': { meaning: 'خشم شدید', polarity: 'negative', emotion: 'خشم' },
  '😠': { meaning: 'نارضایتی و اخم', polarity: 'negative', emotion: 'خشم' },
  '👎': { meaning: 'عدم تایید', polarity: 'negative', emotion: 'ناامیدی' },
  '😢': { meaning: 'غم و ناراحتی', polarity: 'negative', emotion: 'غم' },
  '😭': { meaning: 'اندوه شدید', polarity: 'negative', emotion: 'غم' },
  '💔': { meaning: 'دل‌شکستگی و ناامیدی', polarity: 'negative', emotion: 'ناامیدی' },
  '😞': { meaning: 'ناامیدی', polarity: 'negative', emotion: 'ناامیدی' },
  '😔': { meaning: 'افسوس و غم', polarity: 'negative', emotion: 'غم' },
  '🤮': { meaning: 'انزجار و نفرت', polarity: 'negative', emotion: 'نفرت' },
  '🤢': { meaning: 'حالت تهوع و انزجار', polarity: 'negative', emotion: 'نفرت' },
  '😨': { meaning: 'ترس و هراس', polarity: 'negative', emotion: 'ترس' },
  '😰': { meaning: 'اضطراب و نگرانی', polarity: 'negative', emotion: 'نگرانی' },
  '😟': { meaning: 'نگرانی', polarity: 'negative', emotion: 'نگرانی' },
  '😱': { meaning: 'شوک و ترس شدید', polarity: 'negative', emotion: 'تعجب' },
  '😮': { meaning: 'تعجب', polarity: 'neutral', emotion: 'تعجب' },
  '🤯': { meaning: 'شگفتی شدید', polarity: 'neutral', emotion: 'تعجب' },
  '😐': { meaning: 'خنثی و بی‌تفاوت', polarity: 'neutral' },
  '🤔': { meaning: 'تردید و پرسش', polarity: 'neutral', emotion: 'نگرانی' },
};

export function toLatinDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

/**
 * FNV-1a fast deterministic 32-bit hash for deduplication & incremental caching
 */
export function hashText(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function normalizeArabicToPersian(text: string): string {
  return text
    .replace(/[\u064A\u0649\u06CC]/g, 'ی') // ي ى ی -> ی
    .replace(/[\u0643\u06AA]/g, 'ک') // ك ک -> ک
    .replace(/\u0629/g, 'ه') // ة -> ه
    .replace(/[\u0623\u0625\u0622]/g, 'ا') // أ إ آ -> ا (keep آ? wait: آ is standard Persian!)
    .replace(/\u0624/g, 'و') // ؤ -> و
    .replace(/\u0626/g, 'ی') // ئ -> ی
    .replace(/\u0640/g, '') // tatweel ـ
    .replace(/[\u064B-\u065F\u0670]/g, ''); // Arabic diacritics
}

function fixArabicAlefPreservePersian(text: string): string {
  return text
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u0629/g, 'ه')
    .replace(/[\u0623\u0625]/g, 'ا')
    .replace(/\u0624/g, 'و')
    .replace(/\u0640/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '');
}

/**
 * Fix common Persian spacing & ZWNJ (نیم‌فاصله) without corrupting emotional punctuation
 */
export function fixPersianSpacing(text: string): string {
  let out = text
    // Normalize ZWNJ variations and multiple ZWNJs
    .replace(/\u200c+/g, '\u200c')
    // Remove HTML tags & URLs (noise)
    .replace(/<[^>]*>/g, ' ')
    .replace(/https?:\/\/\S+|www\.\S+/gi, ' ')
    // Normalize punctuation spacing
    .replace(/\s+([،؛.!؟:»)])/g, '$1')
    .replace(/([«(])\s+/g, '$1')
    // Prefix ZWNJ: می / نمی + verb
    .replace(/(^|\s)(ن?می)\s+([آ-ی]{2,})/g, '$1$2\u200c$3')
    // Suffix ZWNJ: ها / های / تر / ترین / ام / ات / اش
    .replace(/([آ-ی]{2,})\s+(های?ی?|تری?ن?)\b/g, '$1\u200c$2')
    // Collapse excessive spaces (keep single space)
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();

  return out;
}

/**
 * Detects elongated emotional Persian words like عااااالی -> عالی
 */
export function collapseElongation(word: string): { collapsed: string; wasElongated: boolean } {
  const collapsed = word.replace(/([آ-ی])\1{2,}/g, '$1');
  return {
    collapsed,
    wasElongated: collapsed !== word,
  };
}

export function extractEmojis(text: string): PreprocessingResult['emojis'] {
  const found: PreprocessingResult['emojis'] = [];
  for (const [emoji, info] of Object.entries(EMOJI_LEXICON)) {
    if (text.includes(emoji)) {
      found.push({ emoji, ...info });
    }
  }
  return found;
}

export function preprocessPersianText(
  rawText: string,
  options: { normalizeDigitsToLatin?: boolean } = {}
): PreprocessingResult {
  const originalText = (rawText ?? '').toString();
  const trimmed = originalText.trim();

  if (!trimmed) {
    return {
      originalText,
      normalizedText: '',
      tokens: [],
      emojis: [],
      exclamationCount: 0,
      questionCount: 0,
      elongatedWords: [],
      isEmptyOrInvalid: true,
      invalidReason: 'متن خالی است',
      contentHash: hashText(''),
    };
  }

  const emojis = extractEmojis(trimmed);
  const exclamationCount = (trimmed.match(/[!！]/g) || []).length;
  const questionCount = (trimmed.match(/[؟?]/g) || []).length;

  let normalized = fixArabicAlefPreservePersian(trimmed);
  if (options.normalizeDigitsToLatin !== false) {
    normalized = toLatinDigits(normalized);
  }
  normalized = fixPersianSpacing(normalized);

  // Check if text has meaningful alphabetic content (Persian or English)
  const alphaOnly = normalized.replace(/[^آ-یa-zA-Z]/g, '');
  if (alphaOnly.length < 2 && emojis.length === 0) {
    return {
      originalText,
      normalizedText: normalized,
      tokens: [],
      emojis,
      exclamationCount,
      questionCount,
      elongatedWords: [],
      isEmptyOrInvalid: true,
      invalidReason: 'فاقد محتوای متنی معنادار (فقط عدد یا علائم)',
      contentHash: hashText(normalized),
    };
  }

  // Tokenize preserving ZWNJ words while extracting elongated words
  const rawTokens = normalized
    .replace(/[!؟?.,،؛:()«»"'\[\]{}]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const elongatedWords: string[] = [];
  const tokens: string[] = [];

  for (const tok of rawTokens) {
    // Skip pure emojis during word tokenization
    if (/^[\u2600-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF]+$/.test(tok)) continue;
    const { collapsed, wasElongated } = collapseElongation(tok);
    if (wasElongated) {
      elongatedWords.push(tok);
    }
    if (collapsed.length > 0) {
      tokens.push(collapsed);
    }
  }

  return {
    originalText,
    normalizedText: normalized,
    tokens,
    emojis,
    exclamationCount,
    questionCount,
    elongatedWords,
    isEmptyOrInvalid: false,
    contentHash: hashText(normalized.toLowerCase()),
  };
}
