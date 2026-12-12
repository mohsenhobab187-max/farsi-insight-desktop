import { EmotionDetection, EmotionType, PreprocessingResult } from '../types/farsiInsight';
import { collapseElongation } from './preprocessing';
import { splitPersianClauses } from './sentiment';

interface EmotionRule {
  emotion: EmotionType;
  keywords: string[];
}

export const ALL_EMOTIONS: EmotionType[] = [
  'خشم',
  'شادی',
  'غم',
  'ترس',
  'نفرت',
  'تعجب',
  'نگرانی',
  'ناامیدی',
];

const EMOTION_LEXICON: EmotionRule[] = [
  {
    emotion: 'خشم',
    keywords: [
      'عصبانی',
      'عصبانیت',
      'خشمگین',
      'خشم',
      'کفرم',
      'اعصابم',
      'شرم‌آور',
      'شرم آور',
      'بی‌احترامی',
      'بی احترامی',
      'توهین',
      'گند',
      'مسخره',
      'غیرقابل تحمل',
      'غیر قابل تحمل',
      'داغون',
      'کلافه',
      'عصبی',
      'آبروریزی',
      'کلاهبرداری',
      'بی‌مسئولیت',
      'بی مسئولیت',
      'لج',
      'پاسخگو نیست',
    ],
  },
  {
    emotion: 'شادی',
    keywords: [
      'خوشحالم',
      'خوشحال',
      'شادم',
      'شادی',
      'راضیم',
      'راضی‌ام',
      'راضی هستم',
      'عالی',
      'عالیه',
      'فوق‌العاده',
      'فوق العاده',
      'لذت',
      'محشر',
      'معرکه',
      'دمتون گرم',
      'ممنون',
      'سپاسگزارم',
      'عشق',
      'بهترین',
      'خوشنود',
      'دلچسب',
      'خوشبختانه',
      'حظ',
    ],
  },
  {
    emotion: 'غم',
    keywords: [
      'غمگین',
      'ناراحت',
      'ناراحتم',
      'غم',
      'اندوه',
      'افسوس',
      'دلگیر',
      'دلم شکست',
      'حیف',
      'متاسفم',
      'متأسفم',
      'غصه',
      'دلتنگ',
      'گریه',
      'تلخ',
      'سخت گذشت',
    ],
  },
  {
    emotion: 'ترس',
    keywords: [
      'ترس',
      'می‌تارسیدم',
      'می‌ترسم',
      'میترسم',
      'ترسناک',
      'وحشتناک',
      'وحشت',
      'هراس',
      'خطرناک',
      'خطر',
      'تهدید',
      'نشدنی',
      'بترسم',
      'لرزیدم',
    ],
  },
  {
    emotion: 'نفرت',
    keywords: [
      'متنفرم',
      'متنفر',
      'نفرت',
      'حالم به هم',
      'چندش',
      'انزجار',
      'آشغال',
      'به‌دردنخور',
      'به درد نمیخوره',
      'بدرد نخور',
      'کثیف',
      'مشمئز',
      'بیزارم',
      'بیزار',
    ],
  },
  {
    emotion: 'تعجب',
    keywords: [
      'تعجب',
      'متعجب',
      'شگفت‌زده',
      'شگفت زده',
      'عجیب',
      'باورنکردنی',
      'باورم نمیشه',
      'باورم نمی‌شه',
      'شوکه',
      'واقعاً؟',
      'مگه میشه',
      'مگه می‌شه',
      'چطور ممکنه',
      'غیرمنتظره',
    ],
  },
  {
    emotion: 'نگرانی',
    keywords: [
      'نگران',
      'نگرانم',
      'نگرانی',
      'اضطراب',
      'مضطرب',
      'استرس',
      'دلشوره',
      'مشکوک',
      'بلاتکلیف',
      'مردد',
      'تردید',
      'نمی‌دونم چی میشه',
      'نمیدونم چی میشه',
      'مطمئن نیستم',
      'پیگیری',
    ],
  },
  {
    emotion: 'ناامیدی',
    keywords: [
      'ناامید',
      'ناامیدکننده',
      'ناامیدی',
      'مایوس',
      'مأیوس',
      'پشیمون',
      'پشیمونم',
      'پشیمان',
      'بی‌فایده',
      'بی فایده',
      'حیف پول',
      'حیف وقت',
      'افتضاح',
      'دلسرد',
      'خسته شدم',
      'انتظار نداشتم',
      'تضعیف',
      'تأخیر',
      'تاخیر',
    ],
  },
];

// Target extraction helper: finds the subject/noun phrase in the clause (e.g. "کیفیت خدمات", "تأخیر", "قیمت")
const TARGET_STOPWORDS = new Set([
  'از', 'به', 'در', 'با', 'برای', 'که', 'این', 'آن', 'همه', 'واقعا', 'واقعاً',
  'خیلی', 'بسیار', 'اما', 'ولی', 'هستم', 'هست', 'بود', 'شد', 'است', 'من', 'ما',
  'هم', 'اینکه', 'دیگه', 'دیگه‌', 'فقط', 'اصلا', 'اصلاً', 'شده', 'بودم',
]);

function extractTargetFromClause(clause: string, matchedTerms: string[]): string | undefined {
  let cleaned = clause;
  for (const term of matchedTerms) {
    cleaned = cleaned.split(term).join(' ');
  }
  cleaned = cleaned
    .replace(/[،.!؟؛:()«»]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = cleaned
    .split(' ')
    .filter((w) => w.length >= 2 && !TARGET_STOPWORDS.has(w));
  if (words.length === 0) return undefined;
  return words.slice(0, 3).join(' ');
}

export function detectPersianEmotions(prep: PreprocessingResult): EmotionDetection[] {
  if (prep.isEmptyOrInvalid) return [];

  const clauses = splitPersianClauses(prep.normalizedText);
  const emotionMap = new Map<EmotionType, EmotionDetection>();

  for (const clause of clauses) {
    const normClause = clause
      .split(/\s+/)
      .map((w) => collapseElongation(w).collapsed)
      .join(' ');

    for (const rule of EMOTION_LEXICON) {
      const matched: string[] = [];
      for (const kw of rule.keywords) {
        if (normClause.includes(kw)) {
          matched.push(kw);
        }
      }

      if (matched.length > 0) {
        const target = extractTargetFromClause(normClause, matched);
        const rawScore = Math.min(0.98, 0.52 + matched.length * 0.16);
        const existing = emotionMap.get(rule.emotion);
        if (!existing || rawScore > existing.score) {
          emotionMap.set(rule.emotion, {
            emotion: rule.emotion,
            score: Number(rawScore.toFixed(2)),
            matchedTerms: existing ? [...new Set([...existing.matchedTerms, ...matched])] : matched,
            targetPhrase: target || existing?.targetPhrase,
            clauseText: clause,
          });
        }
      }
    }
  }

  // Factor in emojis mapped to emotions
  for (const em of prep.emojis) {
    if (em.emotion) {
      const existing = emotionMap.get(em.emotion);
      if (existing) {
        existing.score = Number(Math.min(0.99, existing.score + 0.12).toFixed(2));
        existing.matchedTerms = [...new Set([...existing.matchedTerms, em.emoji])];
      } else {
        emotionMap.set(em.emotion, {
          emotion: em.emotion,
          score: 0.68,
          matchedTerms: [em.emoji],
          clauseText: prep.normalizedText.slice(0, 80),
        });
      }
    }
  }

  return Array.from(emotionMap.values()).sort((a, b) => b.score - a.score);
}
