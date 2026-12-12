import React, { useMemo, useState } from 'react';
import { ALL_EMOTIONS } from '../engines/emotion';
import { toPersianDigits } from '../engines/preprocessing';
import { EmotionType, ProjectData } from '../types/farsiInsight';
import { HorizontalDistributionList } from './Charts';

interface EmotionPageProps {
  project: ProjectData;
}

export const EmotionPage: React.FC<EmotionPageProps> = ({ project }) => {
  const [selectedEmotion, setSelectedEmotion] = useState<EmotionType | 'همه'>('همه');

  const validDocs = useMemo(
    () => project.documents.filter((d) => !d.isInvalid && !d.isDuplicate),
    [project.documents]
  );

  const emotionStats = useMemo(() => {
    const counts = new Map<EmotionType, number>(ALL_EMOTIONS.map((e) => [e, 0]));
    for (const d of validDocs) {
      for (const em of d.emotions) {
        counts.set(em.emotion, (counts.get(em.emotion) ?? 0) + 1);
      }
    }
    return ALL_EMOTIONS.map((emotion) => ({
      emotion,
      count: counts.get(emotion) ?? 0,
    })).sort((a, b) => b.count - a.count);
  }, [validDocs]);

  const multiEmotionDocsCount = useMemo(
    () => validDocs.filter((d) => d.emotions.length > 1).length,
    [validDocs]
  );

  const filteredDocs = useMemo(() => {
    if (selectedEmotion === 'همه') {
      return validDocs.filter((d) => d.emotions.length > 0);
    }
    return validDocs.filter((d) => d.emotions.some((e) => e.emotion === selectedEmotion));
  }, [validDocs, selectedEmotion]);

  return (
    <div className="space-y-6">
      {/* Summary & Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">توزیع ۸ هیجان اصلی در متون فارسی</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                تشخیص هم‌زمان چند هیجان در هر جمله با انتساب عبارت هدف (مانند شادی از کیفیت و خشم از تأخیر)
              </p>
            </div>
            <span className="text-xs text-slate-600 tabular-nums">
              متون چند‌هیجانی: {toPersianDigits(multiEmotionDocsCount)} مورد
            </span>
          </div>

          <HorizontalDistributionList
            items={emotionStats.map((s) => ({
              label: s.emotion,
              value: s.count,
              hint: `${toPersianDigits(
                validDocs.length > 0 ? Number(((s.count / validDocs.length) * 100).toFixed(1)) : 0
              )}٪ از متون`,
              colorClass:
                s.emotion === 'شادی'
                  ? 'bg-emerald-600'
                  : s.emotion === 'خشم' || s.emotion === 'نفرت'
                  ? 'bg-red-600'
                  : s.emotion === 'نگرانی' || s.emotion === 'ترس'
                  ? 'bg-amber-600'
                  : 'bg-blue-700',
            }))}
          />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">کارت شفافیت مدل تشخیص هیجان</h2>
          <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
            <p>
              <strong>پوشش واقعی ۸ برچسب:</strong> برخلاف مدل‌های ۶‌کلاسه انگلیسی (Ekman) که برچسب‌های نگرانی و ناامیدی را به‌صورت مصنوعی اضافه می‌کنند، موتور Farsi Insight از واژه‌نامه بومی ۸‌گانه فارسی همراه با تحلیل جمله‌واره‌ای استفاده می‌کند.
            </p>
            <p>
              <strong>انتساب هیجان به علت:</strong> هر متن بر اساس بندهای تقابلی («اما»، «ولی»، «،») تفکیک می‌شود تا هیجان هر بخش به موضوع مرتبط خودش متصل شود.
            </p>
            <p>
              <strong>تعداد فراوانی هر هیجان:</strong>
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {emotionStats.map((st) => (
                <button
                  key={st.emotion}
                  type="button"
                  onClick={() =>
                    setSelectedEmotion((prev) => (prev === st.emotion ? 'همه' : st.emotion))
                  }
                  className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs transition-colors ${
                    selectedEmotion === st.emotion
                      ? 'border-blue-700 bg-blue-50 text-blue-900 font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{st.emotion}</span>
                  <span className="font-mono-num tabular-nums">{toPersianDigits(st.count)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Emotion Sample Texts */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold text-slate-900">
            نمونه متون مرتبط {selectedEmotion !== 'همه' ? `با هیجان «${selectedEmotion}»` : 'با همه هیجانات'}
          </div>
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSelectedEmotion('همه')}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                selectedEmotion === 'همه'
                  ? 'bg-white text-slate-900 shadow-sm font-medium'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              همه
            </button>
            {ALL_EMOTIONS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setSelectedEmotion(em)}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                  selectedEmotion === em
                    ? 'bg-white text-slate-900 shadow-sm font-medium'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredDocs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              متنی برای این هیجان در پروژه فعلی شناسایی نشده است.
            </div>
          ) : (
            filteredDocs.map((doc) => (
              <div key={doc.id} className="p-4 space-y-2 hover:bg-slate-50/70">
                <p className="text-sm text-slate-900 leading-relaxed">{doc.originalText}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  {doc.emotions.map((em) => (
                    <span key={em.emotion} className="font-medium text-slate-800">
                      <span
                        className={
                          em.emotion === 'شادی'
                            ? 'text-emerald-700'
                            : em.emotion === 'خشم' || em.emotion === 'نفرت'
                            ? 'text-red-700'
                            : 'text-blue-700'
                        }
                      >
                        {em.emotion}
                      </span>
                      {em.targetPhrase && ` مرتبط با «${em.targetPhrase}»`}
                      {' · '}
                      <span className="text-slate-500 font-mono-num tabular-nums">
                        شدت {toPersianDigits(Math.round(em.score * 100))}٪
                      </span>
                    </span>
                  ))}
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500">{doc.source}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
