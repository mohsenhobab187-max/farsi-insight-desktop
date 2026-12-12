import { AnalyzedDocument, IntegratedInsights, SentimentLabel, TopicInfo } from '../types/farsiInsight';

export interface IntegratedFilter {
  source?: string;
  topicId?: string;
  sentiment?: SentimentLabel | 'همه';
  dateFrom?: string;
  dateTo?: string;
}

export function filterDocuments(
  docs: AnalyzedDocument[],
  filter: IntegratedFilter
): AnalyzedDocument[] {
  return docs.filter((d) => {
    if (d.isInvalid) return false;
    if (filter.source && filter.source !== 'همه' && d.source !== filter.source) return false;
    if (filter.topicId && filter.topicId !== 'همه' && d.topicId !== filter.topicId) return false;
    if (filter.sentiment && filter.sentiment !== 'همه' && d.sentiment.label !== filter.sentiment) return false;
    if (filter.dateFrom && d.date && d.date < filter.dateFrom) return false;
    if (filter.dateTo && d.date && d.date > filter.dateTo) return false;
    return true;
  });
}

export function computeIntegratedInsights(
  docs: AnalyzedDocument[],
  topics: TopicInfo[]
): IntegratedInsights {
  const validDocs = docs.filter((d) => !d.isInvalid && !d.isDuplicate);

  // 1. Aspect criticism ranking
  const aspectStats = new Map<
    string,
    { group: string; neg: number; pos: number; total: number }
  >();
  for (const d of validDocs) {
    for (const a of d.aspects) {
      const cur = aspectStats.get(a.aspect) ?? { group: a.group, neg: 0, pos: 0, total: 0 };
      cur.total++;
      if (a.sentiment === 'منفی') cur.neg++;
      if (a.sentiment === 'مثبت') cur.pos++;
      aspectStats.set(a.aspect, cur);
    }
  }

  const mostCriticizedAspects = Array.from(aspectStats.entries())
    .map(([aspect, st]) => ({
      aspect,
      group: st.group,
      negativeCount: st.neg,
      positiveCount: st.pos,
      totalMentions: st.total,
      criticismRate: Number(((st.neg / Math.max(1, st.total)) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.negativeCount - a.negativeCount || b.criticismRate - a.criticismRate);

  // 2. Topic stats across emotions and polarities
  const topicDocsMap = new Map<string, AnalyzedDocument[]>();
  for (const d of validDocs) {
    if (!d.topicId) continue;
    const arr = topicDocsMap.get(d.topicId) ?? [];
    arr.push(d);
    topicDocsMap.set(d.topicId, arr);
  }

  const angerTopics: IntegratedInsights['angerTopics'] = [];
  const joyTopics: IntegratedInsights['joyTopics'] = [];
  const negativeCommonTopics: IntegratedInsights['negativeCommonTopics'] = [];
  const contradictoryTopics: IntegratedInsights['contradictoryTopics'] = [];

  const totalNegatives = validDocs.filter(
    (d) => d.sentiment.label === 'منفی' || d.sentiment.label === 'ترکیبی'
  ).length || 1;

  for (const t of topics) {
    const tDocs = topicDocsMap.get(t.id) ?? [];
    if (tDocs.length === 0) continue;

    let angerCount = 0;
    let joyAndPosCount = 0;
    let negCount = 0;
    let posCount = 0;
    let mixedCount = 0;

    for (const d of tDocs) {
      if (d.emotions.some((e) => e.emotion === 'خشم')) angerCount++;
      if (d.emotions.some((e) => e.emotion === 'شادی') || d.sentiment.label === 'مثبت') joyAndPosCount++;
      if (d.sentiment.label === 'منفی') negCount++;
      if (d.sentiment.label === 'مثبت') posCount++;
      if (d.sentiment.label === 'ترکیبی') mixedCount++;
    }

    angerTopics.push({
      topicId: t.id,
      topicName: t.name,
      angerCount,
      angerRate: Number(((angerCount / tDocs.length) * 100).toFixed(1)),
      totalDocs: tDocs.length,
    });

    joyTopics.push({
      topicId: t.id,
      topicName: t.name,
      joyAndPosCount,
      satisfactionRate: Number(((joyAndPosCount / tDocs.length) * 100).toFixed(1)),
      totalDocs: tDocs.length,
    });

    negativeCommonTopics.push({
      topicId: t.id,
      topicName: t.name,
      negativeCount: negCount + mixedCount,
      shareOfNegatives: Number((((negCount + mixedCount) / totalNegatives) * 100).toFixed(1)),
    });

    const minPolar = Math.min(posCount, negCount);
    const contradictionScore = Number(
      (((mixedCount * 1.5 + minPolar * 2) / tDocs.length) * 100).toFixed(1)
    );
    contradictoryTopics.push({
      topicId: t.id,
      topicName: t.name,
      mixedCount,
      posCount,
      negCount,
      contradictionScore,
    });
  }

  angerTopics.sort((a, b) => b.angerCount - a.angerCount || b.angerRate - a.angerRate);
  joyTopics.sort((a, b) => b.satisfactionRate - a.satisfactionRate || b.joyAndPosCount - a.joyAndPosCount);
  negativeCommonTopics.sort((a, b) => b.negativeCount - a.negativeCount);
  contradictoryTopics.sort((a, b) => b.contradictionScore - a.contradictionScore);

  // Combine aspect criticism + negative topics into top dissatisfaction reasons
  const topDissatisfactionReasons: IntegratedInsights['topDissatisfactionReasons'] = [
    ...mostCriticizedAspects
      .filter((a) => a.negativeCount > 0)
      .slice(0, 4)
      .map((a) => ({
        label: `جنبه «${a.aspect}»`,
        count: a.negativeCount,
        negativeRate: a.criticismRate,
        type: 'aspect' as const,
      })),
    ...negativeCommonTopics
      .filter((t) => t.negativeCount > 0)
      .slice(0, 3)
      .map((t) => ({
        label: `موضوع «${t.topicName}»`,
        count: t.negativeCount,
        negativeRate: t.shareOfNegatives,
        type: 'topic' as const,
      })),
  ].sort((a, b) => b.count - a.count);

  // Temporal trend
  const dateMap = new Map<string, { pos: number; neg: number; neu: number; mix: number; total: number }>();
  for (const d of validDocs) {
    const key = d.date && d.date !== 'نامشخص' ? d.date : 'بدون تاریخ';
    const cur = dateMap.get(key) ?? { pos: 0, neg: 0, neu: 0, mix: 0, total: 0 };
    cur.total++;
    if (d.sentiment.label === 'مثبت') cur.pos++;
    else if (d.sentiment.label === 'منفی') cur.neg++;
    else if (d.sentiment.label === 'خنثی') cur.neu++;
    else cur.mix++;
    dateMap.set(key, cur);
  }

  const temporalTrend = Array.from(dateMap.entries())
    .filter(([date]) => date !== 'بدون تاریخ')
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, c]) => ({
      date,
      total: c.total,
      positive: c.pos,
      negative: c.neg,
      neutral: c.neu,
      mixed: c.mix,
      netScore: Number((((c.pos - c.neg) / Math.max(1, c.total)) * 100).toFixed(1)),
    }));

  let sentimentShiftSummary = 'داده زمانی کافی برای مقایسه روند وجود ندارد.';
  if (temporalTrend.length >= 2) {
    const first = temporalTrend[0];
    const last = temporalTrend[temporalTrend.length - 1];
    const diff = Number((last.netScore - first.netScore).toFixed(1));
    if (diff > 5) {
      sentimentShiftSummary = `روند بهبود احساسات: شاخص خالص رضایت از ${first.netScore}٪ در ${first.date} به ${last.netScore}٪ در ${last.date} افزایش یافته است (+${diff} واحد).`;
    } else if (diff < -5) {
      sentimentShiftSummary = `هشدار افت احساسات: شاخص خالص رضایت از ${first.netScore}٪ در ${first.date} به ${last.netScore}٪ در ${last.date} کاهش یافته است (${diff} واحد).`;
    } else {
      sentimentShiftSummary = `ثبات نسبی احساسات در طول زمان (تغییر خالص ${diff} واحد بین ${first.date} و ${last.date}).`;
    }
  }

  return {
    topDissatisfactionReasons,
    angerTopics,
    joyTopics,
    negativeCommonTopics,
    mostCriticizedAspects,
    temporalTrend,
    sentimentShiftSummary,
    contradictoryTopics,
  };
}
