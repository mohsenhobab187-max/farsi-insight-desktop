import React, { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { ALL_EMOTIONS } from '../engines/emotion';
import { computeEvaluationReport } from '../engines/evaluation';
import { toPersianDigits } from '../engines/preprocessing';
import {
  EmotionType,
  HumanAnnotation,
  ProjectData,
  SentimentLabel,
} from '../types/farsiInsight';

interface EvaluationPageProps {
  project: ProjectData;
  onSaveAnnotation: (docId: string, annotation: HumanAnnotation) => void;
}

const SENTIMENT_OPTIONS: SentimentLabel[] = ['مثبت', 'منفی', 'خنثی', 'ترکیبی'];

export const EvaluationPage: React.FC<EvaluationPageProps> = ({
  project,
  onSaveAnnotation,
}) => {
  const validDocs = useMemo(
    () => project.documents.filter((d) => !d.isInvalid && !d.isDuplicate),
    [project.documents]
  );

  const report = useMemo(
    () => computeEvaluationReport(validDocs, project.annotations),
    [validDocs, project.annotations]
  );

  const [selectedDocId, setSelectedDocId] = useState<string>(validDocs[0]?.id || '');
  const [queueFilter, setQueueFilter] = useState<'all' | 'low_conf' | 'disagreement' | 'unlabeled'>('all');

  const queueDocs = useMemo(() => {
    return validDocs.filter((d) => {
      if (queueFilter === 'low_conf') return d.sentiment.isLowConfidence;
      if (queueFilter === 'disagreement') return d.sentiment.modelDisagreement;
      if (queueFilter === 'unlabeled') return !project.annotations[d.id]?.sentiment;
      return true;
    });
  }, [validDocs, queueFilter, project.annotations]);

  const activeDoc =
    validDocs.find((d) => d.id === selectedDocId) || queueDocs[0] || validDocs[0];

  const activeAnn: HumanAnnotation = activeDoc
    ? project.annotations[activeDoc.id] || {
        docId: activeDoc.id,
        aspects: [],
        updatedAt: new Date().toISOString(),
      }
    : { docId: '', updatedAt: '' };

  const [absaPickAspect, setAbsaPickAspect] = useState(
    project.customAspects[0]?.name || 'کیفیت محصول'
  );
  const [absaPickSentiment, setAbsaPickSentiment] = useState<SentimentLabel>('مثبت');

  const updateAnnotationField = (patch: Partial<HumanAnnotation>) => {
    if (!activeDoc) return;
    onSaveAnnotation(activeDoc.id, {
      ...activeAnn,
      ...patch,
      docId: activeDoc.id,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddGoldAspect = () => {
    if (!activeDoc) return;
    const current = activeAnn.aspects || [];
    const filtered = current.filter((a) => a.aspect !== absaPickAspect);
    updateAnnotationField({
      aspects: [...filtered, { aspect: absaPickAspect, sentiment: absaPickSentiment }],
    });
  };

  return (
    <div className="space-y-6">
      {/* Evaluation KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="text-xs text-slate-500">نمونه‌های برچسب‌گذاری‌شده</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono-num tabular-nums">
            {toPersianDigits(report.labeledCount)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            از مجموع {toPersianDigits(validDocs.length)} متن
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="text-xs text-slate-500">دقت قطبیت (Accuracy)</div>
          <div className="mt-1.5 text-2xl font-bold text-blue-700 font-mono-num tabular-nums">
            {toPersianDigits(report.accuracy)}٪
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Macro F1: {toPersianDigits(report.macroF1)}٪
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="text-xs text-slate-500">Precision / Recall کلان</div>
          <div className="mt-1.5 text-xl font-bold text-slate-900 font-mono-num tabular-nums">
            {toPersianDigits(report.macroPrecision)}٪ / {toPersianDigits(report.macroRecall)}٪
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">میانگین ۴ کلاس</div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="text-xs text-slate-500">دقت استخراج جنبه (ABSA F1)</div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-700 font-mono-num tabular-nums">
            {toPersianDigits(report.absaAspectF1)}٪
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Precision {toPersianDigits(report.absaAspectPrecision)}٪ · Recall {toPersianDigits(report.absaAspectRecall)}٪
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="text-xs text-slate-500">دقت احساس جنبه (ABSA)</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono-num tabular-nums">
            {toPersianDigits(report.absaSentimentAccuracy)}٪
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            ارزیابی بر پایه {toPersianDigits(report.absaLabeledCount)} متن
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="text-xs text-slate-500">نیازمند بازبینی انسانی</div>
          <div className="mt-1.5 text-2xl font-bold text-amber-700 font-mono-num tabular-nums">
            {toPersianDigits(report.lowConfidenceCount)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            اختلاف مدل‌ها: {toPersianDigits(report.disagreementCount)}
          </div>
        </div>
      </div>

      {/* Confusion Matrix & Per-Class Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">شاخص‌های تفکیکی هر کلاس احساس</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 font-medium">کلاس</th>
                  <th className="py-2 font-medium text-left">Precision</th>
                  <th className="py-2 font-medium text-left">Recall</th>
                  <th className="py-2 font-medium text-left">F1 Score</th>
                  <th className="py-2 font-medium text-left">تعداد نمونه</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.perClass.map((row) => (
                  <tr key={row.label}>
                    <td className="py-2.5 font-semibold text-slate-900">{row.label}</td>
                    <td className="py-2.5 text-left font-mono-num tabular-nums">{toPersianDigits(row.precision)}٪</td>
                    <td className="py-2.5 text-left font-mono-num tabular-nums">{toPersianDigits(row.recall)}٪</td>
                    <td className="py-2.5 text-left font-mono-num tabular-nums font-semibold">{toPersianDigits(row.f1)}٪</td>
                    <td className="py-2.5 text-left font-mono-num tabular-nums">{toPersianDigits(row.support)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-xs text-slate-600 pt-2 border-t border-slate-100 tabular-nums">
            دقت تشخیص هیجان اصلی (بر پایه {toPersianDigits(report.emotionLabeledCount)} برچسب):{' '}
            <strong className="text-slate-900">{toPersianDigits(report.emotionAccuracy)}٪</strong>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">ماتریس درهم‌ریختگی (Confusion Matrix)</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-center border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-right font-medium">برچسب واقعی \ پیش‌بینی</th>
                  {report.confusionMatrix.labels.map((lbl) => (
                    <th key={lbl} className="py-2 font-medium">{lbl}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.confusionMatrix.labels.map((trueLbl, rIdx) => (
                  <tr key={trueLbl}>
                    <td className="py-2.5 text-right font-semibold text-slate-800">{trueLbl}</td>
                    {report.confusionMatrix.matrix[rIdx].map((val, cIdx) => (
                      <td
                        key={cIdx}
                        className={`py-2.5 font-mono-num tabular-nums ${
                          rIdx === cIdx && val > 0
                            ? 'bg-emerald-50 text-emerald-800 font-bold'
                            : val > 0
                            ? 'bg-red-50 text-red-800 font-medium'
                            : 'text-slate-400'
                        }`}
                      >
                        {toPersianDigits(val)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Human Labeling & Review Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">صف بررسی و برچسب‌گذاری دستی</h3>
            <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
              {[
                { id: 'all', label: 'همه' },
                { id: 'low_conf', label: 'اطمینان پایین' },
                { id: 'disagreement', label: 'اختلاف مدل‌ها' },
                { id: 'unlabeled', label: 'برچسب‌نخورده' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setQueueFilter(t.id as typeof queueFilter)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                    queueFilter === t.id
                      ? 'bg-white text-slate-900 shadow-sm font-medium'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
            {queueDocs.map((doc) => {
              const hasLabel = Boolean(project.annotations[doc.id]?.sentiment);
              const isSelected = activeDoc?.id === doc.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedDocId(doc.id)}
                  className={`w-full text-right p-3.5 transition-colors block ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs text-slate-900 line-clamp-2">{doc.originalText}</div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>
                      مدل: {doc.sentiment.label} ({toPersianDigits(Math.round(doc.sentiment.confidence * 100))}٪)
                    </span>
                    <span className="flex items-center gap-1">
                      {hasLabel && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />}
                      {doc.sentiment.isLowConfidence && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Document Annotation Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-5">
          {activeDoc ? (
            <>
              <div className="space-y-2 pb-4 border-b border-slate-100">
                <div className="text-xs text-slate-500 tabular-nums">
                  شناسه: {activeDoc.id} · منبع: {activeDoc.source} · پیش‌بینی سیستم: <strong>{activeDoc.sentiment.label}</strong>
                  {activeDoc.sentiment.secondaryModelLabel && (
                    <> · مدل ثانویه: <strong>{activeDoc.sentiment.secondaryModelLabel}</strong></>
                  )}
                </div>
                <p className="text-base text-slate-900 leading-relaxed font-medium">
                  {activeDoc.originalText}
                </p>
                <div className="text-xs text-slate-600">
                  توضیح سیستم: {activeDoc.sentiment.explanation}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    برچسب انسانی قطبیت احساسات
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {SENTIMENT_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updateAnnotationField({ sentiment: opt })}
                        className={`py-2 text-xs font-medium rounded-md border transition-colors ${
                          activeAnn.sentiment === opt
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    برچسب انسانی هیجان اصلی
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {ALL_EMOTIONS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => updateAnnotationField({ primaryEmotion: em as EmotionType })}
                        className={`py-1.5 text-xs font-medium rounded-md border transition-colors ${
                          activeAnn.primaryEmotion === em
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    برچسب‌گذاری جنبه و احساس (برای ارزیابی ABSA)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={absaPickAspect}
                      onChange={(e) => setAbsaPickAspect(e.target.value)}
                      className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
                    >
                      {project.customAspects.map((a) => (
                        <option key={a.id} value={a.name}>{a.name}</option>
                      ))}
                    </select>
                    <select
                      value={absaPickSentiment}
                      onChange={(e) => setAbsaPickSentiment(e.target.value as SentimentLabel)}
                      className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
                    >
                      {SENTIMENT_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddGoldAspect}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                    >
                      ثبت جنبه واقعی
                    </button>
                  </div>

                  {activeAnn.aspects && activeAnn.aspects.length > 0 && (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                      {activeAnn.aspects.map((a) => (
                        <div key={a.aspect} className="px-3 py-1.5 flex items-center justify-between text-xs">
                          <span>
                            {a.aspect}: <strong>{a.sentiment}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateAnnotationField({
                                aspects: activeAnn.aspects?.filter((x) => x.aspect !== a.aspect),
                              })
                            }
                            className="text-red-700 hover:underline"
                          >
                            حذف
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">متنی برای برچسب‌گذاری موجود نیست.</p>
          )}
        </div>
      </div>
    </div>
  );
};
