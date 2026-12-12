import React, { useMemo, useState } from 'react';
import { computeIntegratedInsights, filterDocuments, IntegratedFilter } from '../engines/integrated';
import { toPersianDigits } from '../engines/preprocessing';
import { ProjectData, SentimentLabel } from '../types/farsiInsight';
import {
  DivergingAspectChart,
  HorizontalDistributionList,
  SentimentCompositionBar,
  TemporalSentimentChart,
} from './Charts';

interface DashboardPageProps {
  project: ProjectData;
  onNavigate: (tab: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ project, onNavigate }) => {
  const [filter, setFilter] = useState<IntegratedFilter>({
    source: 'همه',
    topicId: 'همه',
    sentiment: 'همه',
  });

  const uniqueSources = useMemo(() => {
    const s = new Set(project.documents.filter((d) => !d.isInvalid).map((d) => d.source));
    return ['همه', ...Array.from(s)];
  }, [project.documents]);

  const filteredDocs = useMemo(
    () => filterDocuments(project.documents, filter).filter((d) => !d.isDuplicate),
    [project.documents, filter]
  );

  const insights = useMemo(
    () => computeIntegratedInsights(filteredDocs, project.topics),
    [filteredDocs, project.topics]
  );

  const stats = useMemo(() => {
    const total = filteredDocs.length;
    const counts: Record<SentimentLabel, number> = {
      مثبت: 0,
      منفی: 0,
      خنثی: 0,
      ترکیبی: 0,
    };
    const emotionCounts = new Map<string, number>();

    for (const d of filteredDocs) {
      counts[d.sentiment.label]++;
      for (const e of d.emotions) {
        emotionCounts.set(e.emotion, (emotionCounts.get(e.emotion) ?? 0) + 1);
      }
    }

    const pct = (n: number) => (total > 0 ? Number(((n / total) * 100).toFixed(1)) : 0);

    const emotionsRanked = Array.from(emotionCounts.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);

    return {
      total,
      counts,
      pctPos: pct(counts.مثبت),
      pctNeg: pct(counts.منفی),
      pctNeu: pct(counts.خنثی),
      pctMix: pct(counts.ترکیبی),
      emotionsRanked,
    };
  }, [filteredDocs]);

  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);

  const relationalQuestions = [
    { id: 'q1', title: 'پرتکرارترین دلایل نارضایتی' },
    { id: 'q2', title: 'موضوعات مولد خشم' },
    { id: 'q3', title: 'موضوعات مرتبط با شادی' },
    { id: 'q4', title: 'موضوعات مشترک نظرات منفی' },
    { id: 'q5', title: 'پراانتقادترین جنبه‌ها' },
    { id: 'q6', title: 'تغییرات احساسات در زمان' },
    { id: 'q7', title: 'موضوعات دارای تناقض' },
  ];

  if (project.documents.length === 0) {
    return (
      <div className="bg-white border border-slate-200/90 rounded-xl p-12 text-center space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h2 className="text-lg font-bold text-slate-900">هنوز متنی در این پروژه وارد نشده است</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          برای شروع تحلیل احساسات، تشخیص هیجانات، تحلیل جنبه‌ای و کشف موضوعات، یک فایل اکسل یا CSV بارگذاری کنید یا متن‌های فارسی خود را مستقیماً وارد نمایید.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('import')}
          className="px-5 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition-colors"
        >
          ورود داده‌های فارسی
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Global Filter Bar */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="dash-source" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              منبع داده:
            </label>
            <select
              id="dash-source"
              value={filter.source || 'همه'}
              onChange={(e) => setFilter((f) => ({ ...f, source: e.target.value }))}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {uniqueSources.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="dash-topic" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              موضوع:
            </label>
            <select
              id="dash-topic"
              value={filter.topicId || 'همه'}
              onChange={(e) => setFilter((f) => ({ ...f, topicId: e.target.value }))}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="همه">همه موضوعات</option>
              {project.topics.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="dash-sentiment" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              قطبیت:
            </label>
            <select
              id="dash-sentiment"
              value={filter.sentiment || 'همه'}
              onChange={(e) => setFilter((f) => ({ ...f, sentiment: e.target.value as SentimentLabel | 'همه' }))}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="همه">همه</option>
              <option value="مثبت">مثبت</option>
              <option value="منفی">منفی</option>
              <option value="خنثی">خنثی</option>
              <option value="ترکیبی">ترکیبی</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500 tabular-nums">
          نمایش {toPersianDigits(stats.total)} متن یکتا از {toPersianDigits(project.documents.length)} رکورد
          {project.metrics && (
            <>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>زمان {toPersianDigits(project.metrics.durationMs)} میلی‌ثانیه</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>حافظه ~{toPersianDigits(project.metrics.estimatedRamMb)} مگابایت</span>
            </>
          )}
        </div>
      </div>

      {/* Primary KPI Strip + Composition Bar */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-6 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-100">
          <div className="pt-2 lg:pt-0 lg:pl-4">
            <div className="text-xs text-slate-500">تعداد کل متون تحلیل‌شده</div>
            <div className="mt-1.5 text-3xl font-bold text-slate-900 tabular-nums font-mono-num">
              {toPersianDigits(stats.total)}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              تکراری حذف‌شده: {toPersianDigits(project.metrics?.duplicatesDetected ?? 0)}
            </div>
          </div>

          <div className="pt-2 lg:pt-0 lg:px-4">
            <div className="text-xs text-slate-500">نظرات مثبت</div>
            <div className="mt-1.5 text-3xl font-bold text-emerald-700 tabular-nums font-mono-num">
              {toPersianDigits(stats.pctPos)}٪
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {toPersianDigits(stats.counts.مثبت)} متن
            </div>
          </div>

          <div className="pt-2 lg:pt-0 lg:px-4">
            <div className="text-xs text-slate-500">نظرات منفی</div>
            <div className="mt-1.5 text-3xl font-bold text-rose-700 tabular-nums font-mono-num">
              {toPersianDigits(stats.pctNeg)}٪
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {toPersianDigits(stats.counts.منفی)} متن
            </div>
          </div>

          <div className="pt-2 lg:pt-0 lg:px-4">
            <div className="text-xs text-slate-500">احساس دوگانه / ترکیبی</div>
            <div className="mt-1.5 text-3xl font-bold text-amber-700 tabular-nums font-mono-num">
              {toPersianDigits(stats.pctMix)}٪
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {toPersianDigits(stats.counts.ترکیبی)} متن
            </div>
          </div>

          <div className="pt-2 lg:pt-0 lg:pr-4">
            <div className="text-xs text-slate-500">نظرات خنثی</div>
            <div className="mt-1.5 text-3xl font-bold text-slate-700 tabular-nums font-mono-num">
              {toPersianDigits(stats.pctNeu)}٪
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {toPersianDigits(stats.counts.خنثی)} متن
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <SentimentCompositionBar
            positive={stats.counts.مثبت}
            mixed={stats.counts.ترکیبی}
            neutral={stats.counts.خنثی}
            negative={stats.counts.منفی}
          />
        </div>
      </div>

      {/* Main Analytics Grid: Temporal Trend + Emotions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">روند تغییرات احساسات در طول زمان</h2>
            <p className="text-xs text-slate-500 mt-0.5">{insights.sentimentShiftSummary}</p>
          </div>
          <TemporalSentimentChart data={insights.temporalTrend} />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">توزیع ۸ هیجان</h2>
            <button
              type="button"
              onClick={() => onNavigate('emotions')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              جزئیات هیجانات
            </button>
          </div>
          <HorizontalDistributionList
            items={stats.emotionsRanked.map((e) => ({
              label: e.label,
              value: e.value,
              colorClass:
                e.label === 'شادی'
                  ? 'bg-emerald-600'
                  : e.label === 'خشم' || e.label === 'نفرت'
                  ? 'bg-rose-600'
                  : e.label === 'نگرانی' || e.label === 'ترس'
                  ? 'bg-amber-600'
                  : 'bg-blue-700',
            }))}
            emptyText="هیچ هیجانی در زیرمجموعه فیلترشده یافت نشد."
          />
        </div>
      </div>

      {/* Secondary Grid: Diverging Aspect Balance + Top Topics + Dissatisfaction */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">توازن مثبت و منفی جنبه‌ها</h2>
            <button
              type="button"
              onClick={() => onNavigate('aspects')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              تحلیل جنبه‌ای
            </button>
          </div>
          <DivergingAspectChart items={insights.mostCriticizedAspects.slice(0, 6)} />
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">موضوعات پرتکرار</h2>
            <button
              type="button"
              onClick={() => onNavigate('topics')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              مدیریت موضوعات
            </button>
          </div>
          <HorizontalDistributionList
            items={project.topics.slice(0, 6).map((t) => ({
              label: t.name,
              value: t.docCount,
              hint: `${toPersianDigits(t.percentage)}٪`,
              colorClass:
                t.dominantSentiment === 'مثبت'
                  ? 'bg-emerald-600'
                  : t.dominantSentiment === 'منفی'
                  ? 'bg-rose-600'
                  : 'bg-slate-600',
            }))}
          />
        </div>

        <div className="lg:col-span-3 bg-white border border-slate-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <h2 className="text-base font-semibold text-slate-900 mb-4">کانون‌های نارضایتی</h2>
          <HorizontalDistributionList
            items={insights.topDissatisfactionReasons.slice(0, 5).map((r) => ({
              label: r.label,
              value: r.count,
              hint: `${toPersianDigits(r.negativeRate)}٪`,
              colorClass: 'bg-rose-600',
            }))}
            emptyText="مورد نارضایتی قابل توجهی ثبت نشده است."
          />
        </div>
      </div>

      {/* Engine 6: Integrated Relational Analysis Q&A Explorer */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900">تحلیل ترکیبی و پاسخ به پرسش‌های کلیدی</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تلفیق خودکار خروجی‌های قطبیت، ۸ هیجان، تحلیل جنبه‌ای و موضوعات برای کشف روابط پنهان در داده‌ها
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg mb-4">
          {relationalQuestions.map((q, idx) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setActiveQuestionIdx(idx)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeQuestionIdx === idx
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {q.title}
            </button>
          ))}
        </div>

        <div className="border-t border-slate-100 pt-4">
          {activeQuestionIdx === 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 font-medium">عامل نارضایتی</th>
                    <th className="py-2 font-medium">نوع</th>
                    <th className="py-2 font-medium text-left">تعداد نظرات منفی</th>
                    <th className="py-2 font-medium text-left">نرخ منفی / سهم</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {insights.topDissatisfactionReasons.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-2.5 font-medium text-slate-900">{item.label}</td>
                      <td className="py-2.5 text-slate-600 text-xs">{item.type === 'aspect' ? 'جنبه' : 'موضوع'}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num text-rose-700">{toPersianDigits(item.count)}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num">{toPersianDigits(item.negativeRate)}٪</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeQuestionIdx === 1 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 font-medium">موضوع</th>
                    <th className="py-2 font-medium text-left">تعداد متون همراه با خشم</th>
                    <th className="py-2 font-medium text-left">نرخ خشم در موضوع</th>
                    <th className="py-2 font-medium text-left">کل متون موضوع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {insights.angerTopics.map((t) => (
                    <tr key={t.topicId} className="hover:bg-slate-50">
                      <td className="py-2.5 font-medium text-slate-900">{t.topicName}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num text-rose-700">{toPersianDigits(t.angerCount)}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num">{toPersianDigits(t.angerRate)}٪</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num">{toPersianDigits(t.totalDocs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeQuestionIdx === 2 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 font-medium">موضوع</th>
                    <th className="py-2 font-medium text-left">متون دارای شادی / رضایت</th>
                    <th className="py-2 font-medium text-left">نرخ رضایت</th>
                    <th className="py-2 font-medium text-left">کل متون موضوع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {insights.joyTopics.map((t) => (
                    <tr key={t.topicId} className="hover:bg-slate-50">
                      <td className="py-2.5 font-medium text-slate-900">{t.topicName}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num text-emerald-700">{toPersianDigits(t.joyAndPosCount)}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num">{toPersianDigits(t.satisfactionRate)}٪</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num">{toPersianDigits(t.totalDocs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeQuestionIdx === 3 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 font-medium">موضوع مشترک در نظرات منفی</th>
                    <th className="py-2 font-medium text-left">تعداد نظرات منفی/ترکیبی</th>
                    <th className="py-2 font-medium text-left">سهم از کل نارضایتی‌ها</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {insights.negativeCommonTopics.map((t) => (
                    <tr key={t.topicId} className="hover:bg-slate-50">
                      <td className="py-2.5 font-medium text-slate-900">{t.topicName}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num">{toPersianDigits(t.negativeCount)}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num">{toPersianDigits(t.shareOfNegatives)}٪</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeQuestionIdx === 4 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 font-medium">جنبه</th>
                    <th className="py-2 font-medium">گروه</th>
                    <th className="py-2 font-medium text-left">انتقاد منفی</th>
                    <th className="py-2 font-medium text-left">تعریف مثبت</th>
                    <th className="py-2 font-medium text-left">نرخ انتقاد</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {insights.mostCriticizedAspects.map((a) => (
                    <tr key={a.aspect} className="hover:bg-slate-50">
                      <td className="py-2.5 font-medium text-slate-900">{a.aspect}</td>
                      <td className="py-2.5 text-xs text-slate-600">{a.group}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num text-rose-700">{toPersianDigits(a.negativeCount)}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num text-emerald-700">{toPersianDigits(a.positiveCount)}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num">{toPersianDigits(a.criticismRate)}٪</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeQuestionIdx === 5 && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-800">{insights.sentimentShiftSummary}</p>
              <TemporalSentimentChart data={insights.temporalTrend} />
            </div>
          )}

          {activeQuestionIdx === 6 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 font-medium">موضوع</th>
                    <th className="py-2 font-medium text-left">متون ترکیبی</th>
                    <th className="py-2 font-medium text-left">مثبت</th>
                    <th className="py-2 font-medium text-left">منفی</th>
                    <th className="py-2 font-medium text-left">شاخص تناقض</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {insights.contradictoryTopics.map((t) => (
                    <tr key={t.topicId} className="hover:bg-slate-50">
                      <td className="py-2.5 font-medium text-slate-900">{t.topicName}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num text-amber-700">{toPersianDigits(t.mixedCount)}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num text-emerald-700">{toPersianDigits(t.posCount)}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num text-rose-700">{toPersianDigits(t.negCount)}</td>
                      <td className="py-2.5 text-left tabular-nums font-mono-num">{toPersianDigits(t.contradictionScore)}٪</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
