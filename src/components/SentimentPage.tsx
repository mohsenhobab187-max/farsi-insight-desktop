import React, { useMemo, useState } from 'react';
import { Search, Plus, Trash2 } from 'lucide-react';
import { toPersianDigits } from '../engines/preprocessing';
import {
  CustomLexiconEntry,
  EngineSettings,
  ProjectData,
  SentimentLabel,
} from '../types/farsiInsight';

interface SentimentPageProps {
  project: ProjectData;
  onUpdateSettings: (settings: EngineSettings) => void;
  onUpdateCustomLexicon: (entries: CustomLexiconEntry[]) => void;
}

const SENTIMENT_TEXT_COLOR: Record<SentimentLabel, string> = {
  مثبت: 'text-emerald-700',
  منفی: 'text-red-700',
  خنثی: 'text-slate-700',
  ترکیبی: 'text-amber-700',
};

export const SentimentPage: React.FC<SentimentPageProps> = ({
  project,
  onUpdateSettings,
  onUpdateCustomLexicon,
}) => {
  const [search, setSearch] = useState('');
  const [sentimentFilter, setSentimentFilter] = useState<SentimentLabel | 'همه'>('همه');
  const [sourceFilter, setSourceFilter] = useState('همه');
  const [onlyLowConf, setOnlyLowConf] = useState(false);
  const [showNormalized, setShowNormalized] = useState(false);

  const [newTerm, setNewTerm] = useState('');
  const [newPolarity, setNewPolarity] = useState<'positive' | 'negative'>('positive');

  const sources = useMemo(() => {
    const s = new Set(project.documents.map((d) => d.source));
    return ['همه', ...Array.from(s)];
  }, [project.documents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return project.documents.filter((d) => {
      if (sentimentFilter !== 'همه' && d.sentiment.label !== sentimentFilter) return false;
      if (sourceFilter !== 'همه' && d.source !== sourceFilter) return false;
      if (onlyLowConf && !d.sentiment.isLowConfidence) return false;
      if (q) {
        const hay = `${d.originalText} ${d.normalizedText} ${d.sentiment.explanation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [project.documents, search, sentimentFilter, sourceFilter, onlyLowConf]);

  const handleAddTerm = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTerm.trim();
    if (!clean) return;
    const updated = [
      ...project.customLexicon.filter((x) => x.term !== clean),
      { term: clean, polarity: newPolarity, weight: 1.6 },
    ];
    onUpdateCustomLexicon(updated);
    setNewTerm('');
  };

  const labeledCount = Object.values(project.annotations).filter((a) => a.sentiment).length;

  return (
    <div className="space-y-6">
      {/* Model Selector & Custom Lexicon Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">انتخاب موتور و مدل تحلیل قطبیت احساسات</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                موتور فعال: <strong>{project.metrics?.engineUsed || 'موتور سبک فارسی'}</strong> · امتیاز اطمینان، شاخص داخلی مدل است و لزوماً احتمال کالیبره‌شده نیست.
              </p>
            </div>
          </div>

          {/* Engine Tier Switcher */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...project.settings,
                  engineTier: 'light',
                  sentimentModel: 'general_persian',
                })
              }
              className={`text-right p-2.5 rounded-md transition-colors ${
                project.settings.engineTier !== 'smart' &&
                project.settings.sentimentModel === 'general_persian'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <div className="text-xs font-semibold">موتور سبک (عمومی فارسی)</div>
              <div className="text-[11px] text-slate-500 mt-0.5">قواعد نحوی و واژه‌نامه محاوره</div>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...project.settings,
                  engineTier: 'light',
                  sentimentModel: 'custom_adapted',
                })
              }
              className={`text-right p-2.5 rounded-md transition-colors ${
                project.settings.engineTier !== 'smart' &&
                project.settings.sentimentModel === 'custom_adapted'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <div className="text-xs font-semibold">
                تطبیق‌یافته ({toPersianDigits(labeledCount)} برچسب)
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Naive Bayes روی برچسب‌های شما</div>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...project.settings,
                  engineTier: 'smart',
                })
              }
              className={`text-right p-2.5 rounded-md transition-colors ${
                project.settings.engineTier === 'smart'
                  ? 'bg-white text-blue-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <div className="text-xs font-semibold">موتور هوشمند ParsBERT / BERT</div>
              <div className="text-[11px] text-slate-500 mt-0.5">مدل عصبی ONNX کوانتیزه‌شده</div>
            </button>
          </div>

          {project.settings.engineTier === 'smart' && (
            <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
              <span className="text-slate-600 font-medium">مدل عصبی فعال:</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...project.settings, smartModelId: 'cinesense_persian_bert' })
                }
                className={`px-3 py-1 rounded-md border ${
                  project.settings.smartModelId !== 'parsbert_mlm'
                    ? 'border-blue-600 bg-blue-50 text-blue-900 font-semibold'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Persian Sentiment BERT (CineSense)
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...project.settings, smartModelId: 'parsbert_mlm' })
                }
                className={`px-3 py-1 rounded-md border ${
                  project.settings.smartModelId === 'parsbert_mlm'
                    ? 'border-blue-600 bg-blue-50 text-blue-900 font-semibold'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                ParsBERT Base (HooshvareLab ONNX)
              </button>
            </div>
          )}
        </div>

        {/* Custom Lexicon Builder */}
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">واژه‌نامه اختصاصی دامنه</h2>
          <form onSubmit={handleAddTerm} className="flex gap-2">
            <input
              type="text"
              value={newTerm}
              onChange={(e) => setNewTerm(e.target.value)}
              placeholder="عبارت تخصصی (مثلاً: باگ، خوش‌قول)"
              className="flex-1 text-xs border border-slate-300 rounded-md px-2.5 py-1.5"
            />
            <select
              value={newPolarity}
              onChange={(e) => setNewPolarity(e.target.value as 'positive' | 'negative')}
              className="text-xs border border-slate-300 rounded-md px-2 py-1.5 bg-white"
            >
              <option value="positive">مثبت</option>
              <option value="negative">منفی</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              افزودن
            </button>
          </form>

          {project.customLexicon.length > 0 ? (
            <div className="divide-y divide-slate-100 max-h-24 overflow-y-auto border border-slate-200 rounded-md">
              {project.customLexicon.map((entry) => (
                <div key={entry.term} className="px-3 py-1.5 flex items-center justify-between text-xs">
                  <span className="text-slate-800">
                    {entry.term}{' '}
                    <span className={entry.polarity === 'positive' ? 'text-emerald-700' : 'text-red-700'}>
                      ({entry.polarity === 'positive' ? 'مثبت' : 'منفی'})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCustomLexicon(project.customLexicon.filter((x) => x.term !== entry.term))
                    }
                    className="text-slate-400 hover:text-red-700"
                    aria-label={`حذف ${entry.term}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              در صورت نیاز به اصطلاحات خاص کسب‌وکار خود، واژگان مثبت یا منفی را اینجا اضافه کنید تا تحلیل بلافاصله به‌روزرسانی شود.
            </p>
          )}
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو در متن یا توضیح تحلیل..."
              className="w-full text-xs border border-slate-300 rounded-md pr-9 pl-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['همه', 'مثبت', 'منفی', 'ترکیبی', 'خنثی'] as const).map((lbl) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setSentimentFilter(lbl)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  sentimentFilter === lbl
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
          >
            {sources.map((s) => (
              <option key={s} value={s}>{s === 'همه' ? 'همه منابع' : s}</option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyLowConf}
              onChange={(e) => setOnlyLowConf(e.target.checked)}
              className="rounded border-slate-300 text-blue-700"
            />
            فقط موارد اطمینان پایین / نیازمند بازبینی
          </label>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowNormalized((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              showNormalized
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {showNormalized ? 'نمایش متن نرمال‌شده فعال است' : 'مقایسه متن اصلی و نرمال‌شده'}
          </button>
        </div>
      </div>

      {/* Results List / Table */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>فهرست متون تحلیل‌شده ({toPersianDigits(filtered.length)} مورد)</span>
          <span>موتور پیش‌پردازش: حفظ نشانه‌های عاطفی، ایموجی و کشیدگی حروف</span>
        </div>

        <div className="divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              متنی مطابق با فیلتر انتخاب‌شده یافت نشد.
            </div>
          ) : (
            filtered.map((doc) => (
              <div key={doc.id} className="p-4 hover:bg-slate-50/70 transition-colors space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className={`font-semibold text-sm ${SENTIMENT_TEXT_COLOR[doc.sentiment.label]}`}>
                      {doc.sentiment.label}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums font-mono-num">
                      اطمینان: {toPersianDigits(Math.round(doc.sentiment.confidence * 100))}٪
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>منبع: {doc.source}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{doc.date}</span>
                    {doc.isDuplicate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 font-medium">متن تکراری</span>
                      </>
                    )}
                    {doc.sentiment.isLowConfidence && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 font-medium">نیازمند بررسی انسانی</span>
                      </>
                    )}
                  </div>

                  {/* 4-class score summary */}
                  <div className="text-[11px] text-slate-500 font-mono-num tabular-nums">
                    مثبت {toPersianDigits(Math.round(doc.sentiment.classScores.مثبت * 100))}٪
                    {' / '}
                    منفی {toPersianDigits(Math.round(doc.sentiment.classScores.منفی * 100))}٪
                    {' / '}
                    ترکیبی {toPersianDigits(Math.round(doc.sentiment.classScores.ترکیبی * 100))}٪
                    {' / '}
                    خنثی {toPersianDigits(Math.round(doc.sentiment.classScores.خنثی * 100))}٪
                  </div>
                </div>

                <p className="text-sm text-slate-900 leading-relaxed">{doc.originalText}</p>

                {showNormalized && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 space-y-1">
                    <div>
                      <span className="font-semibold text-slate-900">متن نرمال‌شده: </span>
                      {doc.normalizedText || '—'}
                    </div>
                    {(doc.preprocessing.emojis.length > 0 || doc.preprocessing.elongatedWords.length > 0) && (
                      <div className="text-slate-500">
                        {doc.preprocessing.emojis.length > 0 && (
                          <span>
                            ایموجی‌های استخراج‌شده:{' '}
                            {doc.preprocessing.emojis.map((e) => `${e.emoji} (${e.meaning})`).join('، ')}
                          </span>
                        )}
                        {doc.preprocessing.elongatedWords.length > 0 && (
                          <span className="mr-3">
                            کشیدگی احساسی: {doc.preprocessing.elongatedWords.join('، ')}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="text-xs text-slate-600">
                  <span className="font-medium text-slate-700">علت طبقه‌بندی: </span>
                  {doc.sentiment.explanation}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
