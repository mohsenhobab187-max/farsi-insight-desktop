import {
  AspectMention,
  CustomAspectDef,
  CustomLexiconEntry,
  PreprocessingResult,
  SentimentLabel,
} from '../types/farsiInsight';
import { scoreClausePolarity, splitPersianClauses } from './sentiment';

export const DEFAULT_ASPECT_DEFINITIONS: CustomAspectDef[] = [
  {
    id: 'asp_quality',
    name: 'کیفیت محصول',
    group: 'محصول و کیفیت',
    keywords: ['کیفیت', 'جنس', 'ساخت', 'دوام', 'اصل', 'اورجینال', 'تقلبی', 'خراب', 'سالم', 'محصول', 'کالا', 'بسته‌بندی', 'بسته بندی'],
  },
  {
    id: 'asp_price',
    name: 'قیمت و ارزش خرید',
    group: 'مالی و قیمت',
    keywords: ['قیمت', 'هزینه', 'ارزش', 'گران', 'گرون', 'ارزان', 'ارزون', 'تعرفه', 'تخفیف', 'پول', 'عادلانه', 'منصفانه', 'غیرمنطقی', 'گرانی'],
  },
  {
    id: 'asp_support',
    name: 'پشتیبانی و خدمات',
    group: 'پشتیبانی مشتریان',
    keywords: ['پشتیبانی', 'پاسخگو', 'پاسخگویی', 'خدمات', 'کارشناس', 'اپراتور', 'برخورد', 'پیگیری', 'گارانتی', 'ضمانت', 'تلفن', 'تیکت', 'مرجوعی'],
  },
  {
    id: 'asp_delivery',
    name: 'ارسال و تحویل',
    group: 'لجستیک و ارسال',
    keywords: ['ارسال', 'تحویل', 'پیک', 'پست', 'تأخیر', 'تاخیر', 'دیر', 'به موقع', 'به‌موقع', 'زمان‌رسانی', 'سفارش', 'مرسوله'],
  },
  {
    id: 'asp_ux',
    name: 'رابط کاربری و سامانه',
    group: 'فناوری و تجربه کاربری',
    keywords: ['سایت', 'اپلیکیشن', 'اپ', 'برنامه', 'نرم‌افزار', 'نرم افزار', 'طراحی', 'رابط', 'ثبت‌نام', 'پرداخت', 'درگاه', 'باگ', 'هنگ', 'سرعت سایت'],
  },
  {
    id: 'asp_performance',
    name: 'عملکرد و کارایی',
    group: 'محصول و کیفیت',
    keywords: ['عملکرد', 'کارایی', 'سرعت', 'باتری', 'صدا', 'تصویر', 'امکانات', 'قابلیت', 'دقت', 'کارکرد', 'مفید'],
  },
];

export function extractAspectSentiments(
  prep: PreprocessingResult,
  aspectDefs: CustomAspectDef[] = DEFAULT_ASPECT_DEFINITIONS,
  customLexicon: CustomLexiconEntry[] = []
): AspectMention[] {
  if (prep.isEmptyOrInvalid) return [];

  const clauses = splitPersianClauses(prep.normalizedText);
  const results: AspectMention[] = [];

  for (const clause of clauses) {
    // Evaluate sentiment strictly inside this clause (never copy global sentiment blindly!)
    const clausePolarity = scoreClausePolarity(clause, customLexicon);

    for (const def of aspectDefs) {
      let matchedKeyword: string | null = null;
      for (const kw of def.keywords) {
        if (clause.includes(kw)) {
          matchedKeyword = kw;
          break;
        }
      }
      if (!matchedKeyword) continue;

      let sentiment: SentimentLabel = 'خنثی';
      let confidence = 0.58;

      if (clausePolarity.posScore >= 0.7 && clausePolarity.negScore >= 0.7) {
        sentiment = 'ترکیبی';
        confidence = 0.72;
      } else if (clausePolarity.posScore > clausePolarity.negScore && clausePolarity.posScore >= 0.6) {
        sentiment = 'مثبت';
        confidence = Math.min(0.95, 0.62 + clausePolarity.posScore * 0.14);
      } else if (clausePolarity.negScore > clausePolarity.posScore && clausePolarity.negScore >= 0.6) {
        sentiment = 'منفی';
        confidence = Math.min(0.95, 0.62 + clausePolarity.negScore * 0.14);
      } else {
        // Fallback: check inherent sentiment of the matched keyword itself (e.g., "تأخیر", "گران", "باگ")
        if (['تأخیر', 'تاخیر', 'گران', 'گرون', 'گرانی', 'خراب', 'باگ', 'هنگ', 'غیرمنطقی'].includes(matchedKeyword)) {
          sentiment = 'منفی';
          confidence = 0.74;
        } else {
          sentiment = 'خنثی';
          confidence = 0.55;
        }
      }

      // Avoid duplicating exact same aspect + sentiment within one doc unless distinct clauses give different polarities
      const existingSame = results.find((r) => r.aspect === def.name);
      if (existingSame) {
        if (existingSame.sentiment !== sentiment) {
          existingSame.sentiment = 'ترکیبی';
          existingSame.snippet = `${existingSame.snippet} / ${clause}`;
        }
        continue;
      }

      results.push({
        aspect: def.name,
        group: def.group,
        sentiment,
        confidence: Number(confidence.toFixed(2)),
        snippet: clause,
        matchedKeyword,
      });
    }
  }

  return results;
}
