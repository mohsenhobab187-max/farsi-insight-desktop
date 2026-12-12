import React, { useMemo, useState } from 'react';
import { Edit3, GitMerge, Scissors, Check, X } from 'lucide-react';
import { toPersianDigits } from '../engines/preprocessing';
import { EngineSettings, ProjectData, TopicInfo } from '../types/farsiInsight';

interface TopicPageProps {
  project: ProjectData;
  onUpdateSettings: (settings: EngineSettings) => void;
  onRenameTopic: (topicId: string, newName: string) => void;
  onMergeTopics: (sourceId: string, targetId: string) => void;
  onSplitTopic: (topicId: string) => void;
}

export const TopicPage: React.FC<TopicPageProps> = ({
  project,
  onUpdateSettings,
  onRenameTopic,
  onMergeTopics,
  onSplitTopic,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [mergeSource, setMergeSource] = useState<string>('');
  const [mergeTarget, setMergeTarget] = useState<string>('');
  const [selectedTopic, setSelectedTopic] = useState<TopicInfo | null>(null);

  const activeTopic = selectedTopic
    ? project.topics.find((t) => t.id === selectedTopic.id) || project.topics[0]
    : project.topics[0];

  const topicDocs = useMemo(() => {
    if (!activeTopic) return [];
    return project.documents.filter(
      (d) => !d.isInvalid && !d.isDuplicate && d.topicId === activeTopic.id
    );
  }, [project.documents, activeTopic]);

  // Temporal comparison by topic
  const temporalComparison = useMemo(() => {
    const validDocs = project.documents.filter(
      (d) => !d.isInvalid && !d.isDuplicate && d.date !== 'نامشخص' && d.topicId
    );
    const dates = Array.from(new Set(validDocs.map((d) => d.date))).sort();
    if (dates.length < 2) return null;
    const mid = Math.ceil(dates.length / 2);
    const earlyDates = new Set(dates.slice(0, mid));

    return project.topics.map((t) => {
      const tDocs = validDocs.filter((d) => d.topicId === t.id);
      const early = tDocs.filter((d) => earlyDates.has(d.date)).length;
      const late = tDocs.length - early;
      return {
        id: t.id,
        name: t.name,
        early,
        late,
        delta: late - early,
        earlyLabel: `${dates[0]} تا ${dates[mid - 1]}`,
        lateLabel: `${dates[mid]} تا ${dates[dates.length - 1]}`,
      };
    });
  }, [project.documents, project.topics]);

  const handleStartRename = (t: TopicInfo) => {
    setEditingId(t.id);
    setEditValue(t.name);
  };

  const handleConfirmRename = (topicId: string) => {
    if (editValue.trim()) {
      onRenameTopic(topicId, editValue.trim());
    }
    setEditingId(null);
  };

  const handleExecuteMerge = () => {
    if (!mergeSource || !mergeTarget || mergeSource === mergeTarget) return;
    onMergeTopics(mergeSource, mergeTarget);
    setMergeSource('');
    setMergeTarget('');
  };

  return (
    <div className="space-y-6">
      {/* Topic Modeling Controls */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">استخراج و دسته‌بندی موضوعات پرتکرار</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            الگوریتم: {project.settings.processingMode === 'accurate' ? 'TF-IDF دوگرمی + NMF (تفکیک غیرمنفی ماتریس)' : 'TF-IDF + Spherical K-Means (حالت سبک)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="topic-k" className="text-xs font-medium text-slate-600">
              تعداد موضوعات:
            </label>
            <select
              id="topic-k"
              value={project.settings.topicCount}
              onChange={(e) => {
                const v = e.target.value === 'auto' ? 'auto' : Number(e.target.value);
                onUpdateSettings({ ...project.settings, topicCount: v });
              }}
              className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="auto">کشف خودکار تعداد بهینه</option>
              {[2, 3, 4, 5, 6, 7, 8].map((k) => (
                <option key={k} value={k}>
                  {toPersianDigits(k)} موضوع
                </option>
              ))}
            </select>
          </div>

          {project.topics.length >= 2 && (
            <div className="flex items-center gap-2 border-r border-slate-200 pr-3">
              <select
                value={mergeSource}
                onChange={(e) => setMergeSource(e.target.value)}
                className="text-xs border border-slate-300 rounded-md px-2 py-1.5 bg-white max-w-[140px]"
              >
                <option value="">موضوع مبدأ برای ادغام</option>
                {project.topics.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <span className="text-xs text-slate-500">در</span>
              <select
                value={mergeTarget}
                onChange={(e) => setMergeTarget(e.target.value)}
                className="text-xs border border-slate-300 rounded-md px-2 py-1.5 bg-white max-w-[140px]"
              >
                <option value="">موضوع مقصد</option>
                {project.topics.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleExecuteMerge}
                disabled={!mergeSource || !mergeTarget || mergeSource === mergeTarget}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
              >
                <GitMerge className="w-3.5 h-3.5" />
                ادغام
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Topics List & Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] divide-y divide-slate-100">
          {project.topics.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              موضوعی استخراج نشده است. از فعال بودن موتور موضوعات و وجود حداقل چند متن معتبر اطمینان حاصل کنید.
            </div>
          ) : (
            project.topics.map((t) => {
              const isSelected = activeTopic?.id === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setSelectedTopic(t)}
                  className={`p-4 cursor-pointer transition-colors space-y-2 ${
                    isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    {editingId === t.id ? (
                      <div className="flex items-center gap-1.5 flex-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="text-sm border border-blue-500 rounded px-2 py-1 flex-1"
                        />
                        <button
                          type="button"
                          onClick={() => handleConfirmRename(t.id)}
                          className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                          aria-label="ذخیره نام"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-1 text-slate-500 hover:bg-slate-100 rounded"
                          aria-label="انصراف"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="font-semibold text-sm text-slate-900">{t.name}</div>
                    )}

                    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <span className="text-xs text-slate-600 font-mono-num tabular-nums">
                        {toPersianDigits(t.docCount)} متن ({toPersianDigits(t.percentage)}٪)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStartRename(t)}
                        title="تغییر نام موضوع"
                        className="p-1 text-slate-400 hover:text-slate-900 rounded"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {t.docCount >= 4 && (
                        <button
                          type="button"
                          onClick={() => onSplitTopic(t.id)}
                          title="تفکیک این موضوع به دو زیرموضوع"
                          className="p-1 text-slate-400 hover:text-blue-700 rounded"
                        >
                          <Scissors className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-slate-600">
                    <span className="text-slate-500">کلمات کلیدی: </span>
                    {t.keywords.join(' · ')}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-mono-num tabular-nums">
                    <span>احساس غالب: <strong className="text-slate-800">{t.dominantSentiment}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-700">مثبت: {toPersianDigits(t.sentimentBreakdown.مثبت)}</span>
                    <span className="text-red-700">منفی: {toPersianDigits(t.sentimentBreakdown.منفی)}</span>
                    <span className="text-amber-700">ترکیبی: {toPersianDigits(t.sentimentBreakdown.ترکیبی)}</span>
                    <span className="text-slate-600">خنثی: {toPersianDigits(t.sentimentBreakdown.خنثی)}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sample Texts for Selected Topic */}
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            {activeTopic ? `متون نمونه در موضوع «${activeTopic.name}»` : 'نمونه متون موضوع'}
          </h3>
          <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
            {topicDocs.map((d) => (
              <div key={d.id} className="py-2.5 space-y-1">
                <p className="text-xs text-slate-800 leading-relaxed">{d.originalText}</p>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  قطبیت: {d.sentiment.label} · منبع: {d.source} · {d.date}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Temporal Comparison Table */}
      {temporalComparison && temporalComparison.length > 0 && (
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3">
          <h3 className="text-base font-semibold text-slate-900">مقایسه موضوعات در دو بازه زمانی</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 font-medium">موضوع</th>
                  <th className="py-2 font-medium text-left">بازه نخست ({temporalComparison[0].earlyLabel})</th>
                  <th className="py-2 font-medium text-left">بازه دوم ({temporalComparison[0].lateLabel})</th>
                  <th className="py-2 font-medium text-left">تغییر فراوانی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {temporalComparison.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 font-medium text-slate-900">{row.name}</td>
                    <td className="py-2 text-left font-mono-num tabular-nums">{toPersianDigits(row.early)}</td>
                    <td className="py-2 text-left font-mono-num tabular-nums">{toPersianDigits(row.late)}</td>
                    <td
                      className={`py-2 text-left font-mono-num tabular-nums ${
                        row.delta > 0 ? 'text-blue-700' : row.delta < 0 ? 'text-slate-600' : 'text-slate-500'
                      }`}
                    >
                      {row.delta > 0 ? `+${toPersianDigits(row.delta)}` : toPersianDigits(row.delta)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
