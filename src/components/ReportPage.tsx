import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { computeEvaluationReport } from '../engines/evaluation';
import { computeIntegratedInsights } from '../engines/integrated';
import { toPersianDigits } from '../engines/preprocessing';
import { maskPii } from '../engines/privacy';
import { ProjectData } from '../types/farsiInsight';
import { exportProjectToCsv, exportProjectToExcel, safePrintReport } from '../utils/exportUtils';
import { HorizontalDistributionList, TemporalSentimentChart } from './Charts';

interface ReportPageProps {
  project: ProjectData;
}

export const ReportPage: React.FC<ReportPageProps> = ({ project }) => {
  const [activeSubTab, setActiveSubTab] = useState<'executive' | 'architecture'>('executive');

  const validDocs = useMemo(
    () => project.documents.filter((d) => !d.isInvalid && !d.isDuplicate),
    [project.documents]
  );

  const insights = useMemo(
    () => computeIntegratedInsights(validDocs, project.topics),
    [validDocs, project.topics]
  );

  const evalReport = useMemo(
    () => computeEvaluationReport(validDocs, project.annotations),
    [validDocs, project.annotations]
  );

  const strengths = useMemo(
    () =>
      insights.mostCriticizedAspects
        .filter((a) => a.positiveCount >= a.negativeCount && a.positiveCount > 0)
        .sort((a, b) => b.positiveCount - a.positiveCount),
    [insights]
  );

  const weaknesses = useMemo(
    () =>
      insights.mostCriticizedAspects
        .filter((a) => a.negativeCount > 0)
        .sort((a, b) => b.negativeCount - a.negativeCount),
    [insights]
  );

  const posCount = validDocs.filter((d) => d.sentiment.label === 'مثبت').length;
  const negCount = validDocs.filter((d) => d.sentiment.label === 'منفی').length;
  const mixCount = validDocs.filter((d) => d.sentiment.label === 'ترکیبی').length;
  const neuCount = validDocs.filter((d) => d.sentiment.label === 'خنثی').length;

  return (
    <div className="space-y-6">
      {/* Report Action Header */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] no-print">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveSubTab('executive')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              activeSubTab === 'executive'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            گزارش تحلیلی و خروجی‌ها
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('architecture')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              activeSubTab === 'architecture'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            مستندات معماری، مدل‌های فارسی و راهنمای اجرا
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportProjectToExcel(project, insights)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            خروجی Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => exportProjectToCsv(project)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            خروجی CSV
          </button>
          <button
            type="button"
            onClick={safePrintReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            چاپ / ذخیره PDF
          </button>
        </div>
      </div>

      {activeSubTab === 'executive' ? (
        <div className="space-y-6">
          {/* Executive Report Header */}
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-3 print-break-inside-avoid">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">گزارش جامع تحلیل متون فارسی — {project.name}</h2>
              <span className="text-xs text-slate-500 tabular-nums">
                تاریخ گزارش: {new Date().toLocaleDateString('fa-IR')} · تعداد کل متون معتبر: {toPersianDigits(validDocs.length)}
              </span>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {insights.sentimentShiftSummary}{' '}
              {project.settings.maskPiiInReports &&
                'مخفی‌سازی اطلاعات شخصی احتمالی (شماره تماس، کد ملی، ایمیل و شماره کارت) در خروجی‌ها فعال است.'}
            </p>
          </div>

          {/* Statistical Summary Table */}
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4 print-break-inside-avoid">
            <h3 className="text-base font-semibold text-slate-900">جداول آماری خلاصه</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="text-xs text-slate-500">مثبت</div>
                <div className="text-xl font-bold text-emerald-700 font-mono-num tabular-nums">{toPersianDigits(posCount)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">منفی</div>
                <div className="text-xl font-bold text-red-700 font-mono-num tabular-nums">{toPersianDigits(negCount)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">ترکیبی</div>
                <div className="text-xl font-bold text-amber-700 font-mono-num tabular-nums">{toPersianDigits(mixCount)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">خنثی</div>
                <div className="text-xl font-bold text-slate-700 font-mono-num tabular-nums">{toPersianDigits(neuCount)}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
              <div>
                <h4 className="text-sm font-semibold text-slate-800 mb-3">نقاط قوت شناسایی‌شده</h4>
                {strengths.length === 0 ? (
                  <p className="text-xs text-slate-500">جنبه با غلبه مثبت شناسایی نشد.</p>
                ) : (
                  <HorizontalDistributionList
                    items={strengths.map((s) => ({
                      label: s.aspect,
                      value: s.positiveCount,
                      hint: `منفی: ${toPersianDigits(s.negativeCount)}`,
                      colorClass: 'bg-emerald-600',
                    }))}
                  />
                )}
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-800 mb-3">نقاط ضعف و اولویت‌های بهبود</h4>
                {weaknesses.length === 0 ? (
                  <p className="text-xs text-slate-500">جنبه منفی ثبت نشده است.</p>
                ) : (
                  <HorizontalDistributionList
                    items={weaknesses.map((w) => ({
                      label: w.aspect,
                      value: w.negativeCount,
                      hint: `نرخ انتقاد: ${toPersianDigits(w.criticismRate)}٪`,
                      colorClass: 'bg-red-600',
                    }))}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Trend Chart & Sample Masked Records */}
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4 print-break-inside-avoid">
            <h3 className="text-base font-semibold text-slate-900">نمودار تغییرات احساسات و کیفیت ارزیابی</h3>
            <TemporalSentimentChart data={insights.temporalTrend} />
            <div className="text-xs text-slate-600 pt-2 border-t border-slate-100 tabular-nums">
              شاخص کیفیت بر پایه {toPersianDigits(evalReport.labeledCount)} نمونه انسانی: Accuracy{' '}
              <strong>{toPersianDigits(evalReport.accuracy)}٪</strong> · Macro F1{' '}
              <strong>{toPersianDigits(evalReport.macroF1)}٪</strong> · ABSA Aspect F1{' '}
              <strong>{toPersianDigits(evalReport.absaAspectF1)}٪</strong>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-3">
            <h3 className="text-base font-semibold text-slate-900">نمونه متون گزارش (با اعمال سیاست حریم خصوصی)</h3>
            <div className="divide-y divide-slate-100">
              {validDocs.slice(0, 8).map((d) => (
                <div key={d.id} className="py-2.5 text-xs space-y-1">
                  <div className="text-slate-900">
                    {project.settings.maskPiiInReports ? maskPii(d.originalText) : d.originalText}
                  </div>
                  <div className="text-slate-500 tabular-nums">
                    قطبیت: {d.sentiment.label} · موضوع: {d.topicName || '—'} · جنبه‌ها:{' '}
                    {d.aspects.map((a) => `${a.aspect} (${a.sentiment})`).join('، ') || '—'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Technical Documentation & Persian NLP Model Architecture Reference */
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-6 text-sm text-slate-700 leading-relaxed">
          <div>
            <h2 className="text-lg font-bold text-slate-900">معماری فنی و ارزیابی مدل‌های پردازش زبان فارسی</h2>
            <p className="text-xs text-slate-500 mt-1">
              مستندات فنی مطابق بخش‌های ۳، ۱۳، ۱۷ و ۱۸ برای استقرار سبک، آفلاین و بدون نیاز به GPU
            </p>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 font-medium">موتور / وظیفه</th>
                  <th className="py-2.5 px-3 font-medium">روش فعال در این سامانه</th>
                  <th className="py-2.5 px-3 font-medium">مدل پیشنهادی پایتون (اختیاری / با ONNX)</th>
                  <th className="py-2.5 px-3 font-medium">حجم و مصرف RAM</th>
                  <th className="py-2.5 px-3 font-medium">وضعیت پشتیبانی فارسی و محدودیت‌ها</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">۱. پیش‌پردازش فارسی</td>
                  <td className="py-2.5 px-3">نرمال‌سازی ی/ک، نیم‌فاصله، حفظ ایموجی و کشیدگی</td>
                  <td className="py-2.5 px-3 font-mono-num">Hazm / Parsivar</td>
                  <td className="py-2.5 px-3 font-mono-num">~15 MB</td>
                  <td className="py-2.5 px-3">پشتیبانی کامل رسمی و محاوره‌ای؛ نیازمند حفظ نشانه‌های عاطفی</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">۲. قطبیت احساسات (۴ کلاس)</td>
                  <td className="py-2.5 px-3">تحلیل بندبه‌بند + واژه‌نامه محاوره + Naive Bayes تطبیقی</td>
                  <td className="py-2.5 px-3 font-mono-num">HooshvareLab/bert-fa-base-uncased (ParsBERT INT8 ONNX)</td>
                  <td className="py-2.5 px-3 font-mono-num">~160 MB (Quantized)</td>
                  <td className="py-2.5 px-3">ParsBERT روی نظرات دیجی‌کالا و اسنپ‌فود دقت بالایی دارد؛ برای ۴ کلاس ترکیبی نیازمند آستانه تقابلی است</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">۳. تشخیص ۸ هیجان</td>
                  <td className="py-2.5 px-3">واژه‌نامه ۸گانه فارسی + تفکیک عبارت هدف</td>
                  <td className="py-2.5 px-3 font-mono-num">ParsBERT + ArmanEmo (Fine-tuned)</td>
                  <td className="py-2.5 px-3 font-mono-num">~165 MB (INT8)</td>
                  <td className="py-2.5 px-3">دیتاست ArmanEmo دارای ۷ برچسب است؛ افزودن «نگرانی» نیازمند Fine-tuning یا واژه‌نامه تکمیلی است</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">۴. تحلیل جنبه‌ای (ABSA)</td>
                  <td className="py-2.5 px-3">استخراج بند جنبه + قطبیت مستقل هر بند + گروه‌بندی</td>
                  <td className="py-2.5 px-3 font-mono-num">ParsBERT-ABSA / قواعد ترکیبی</td>
                  <td className="py-2.5 px-3 font-mono-num">~170 MB</td>
                  <td className="py-2.5 px-3">بزرگ‌ترین خطای رایج، تعمیم احساس کل متن به همه جنبه‌هاست که در این موتور تفکیک شده است</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">۵. موضوعات پرتکرار</td>
                  <td className="py-2.5 px-3">TF-IDF + NMF (دقیق) / Spherical K-Means (سبک)</td>
                  <td className="py-2.5 px-3 font-mono-num">Scikit-learn TF-IDF + NMF / BERTopic سبک</td>
                  <td className="py-2.5 px-3 font-mono-num">~25 MB</td>
                  <td className="py-2.5 px-3">سریع روی CPU؛ مدل‌های embedding سنگین فقط به‌صورت اختیاری توصیه می‌شوند</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div className="p-4 border border-slate-200 rounded-md space-y-2">
              <h3 className="font-semibold text-slate-900 text-sm">مقایسه مصرف منابع (حالت سبک در برابر حالت دقیق)</h3>
              <ul className="space-y-1.5 list-disc pr-4 text-slate-700">
                <li><strong>حالت سبک:</strong> پردازش تک‌گرمی TF-IDF + K-Means کروی، بدون ماتریس NMF تکراری؛ مصرف رم ~۱۰ تا ۲۵ مگابایت، مناسب پردازش ۵٬۰۰۰+ متن در کمتر از ۲ ثانیه روی CPU معمولی.</li>
                <li><strong>حالت دقیق:</strong> TF-IDF یک و دوگرمی + به‌روزرسانی ضربی NMF (۲۲ تکرار) + تحلیل جمله‌واره‌ای کامل ABSA و ۸ هیجان؛ مصرف رم ~۲۰ تا ۵۰ مگابایت، قابل اجرا روی سیستم‌های ۸ گیگابایت رم بدون GPU.</li>
                <li><strong>کش افزایشی:</strong> متون بدون تغییر با هش FNV-1a شناسایی شده و مجدداً پردازش نمی‌شوند.</li>
              </ul>
            </div>

            <div className="p-4 border border-slate-200 rounded-md space-y-2">
              <h3 className="font-semibold text-slate-900 text-sm">نکات استقرار محلی و حریم خصوصی</h3>
              <ul className="space-y-1.5 list-disc pr-4 text-slate-700">
                <li><strong>ذخیره‌سازی محلی:</strong> تمامی پروژه‌ها و برچسب‌های انسانی در پایگاه داده محلی فایل‌پایه و حافظه مرورگر ذخیره می‌شوند.</li>
                <li><strong>استقلال از اینترنت:</strong> هسته سامانه پس از نصب هیچ نیازی به APIهای ابری خارجی ندارد و متن مشتریان به بیرون ارسال نمی‌شود.</li>
                <li><strong>حفاظت از داده‌های شخصی:</strong> شماره‌های موبایل، کد ملی، ایمیل و شماره کارت در گزارش‌ها به‌صورت خودکار پنهان می‌شوند.</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
