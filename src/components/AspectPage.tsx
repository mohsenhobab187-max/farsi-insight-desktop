import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toPersianDigits } from '../engines/preprocessing';
import { AnalyzedDocument, CustomAspectDef, ProjectData, SentimentLabel } from '../types/farsiInsight';

interface AspectPageProps {
  project: ProjectData;
  onUpdateCustomAspects: (aspects: CustomAspectDef[]) => void;
}

interface AspectAgg {
  aspect: string;
  group: string;
  total: number;
  positive: number;
  negative: number;
  neutral: number;
  mixed: number;
  posSamples: Array<{ doc: AnalyzedDocument; snippet: string }>;
  negSamples: Array<{ doc: AnalyzedDocument; snippet: string }>;
}

export const AspectPage: React.FC<AspectPageProps> = ({ project, onUpdateCustomAspects }) => {
  const [selectedAspect, setSelectedAspect] = useState<string | null>(null);
  const [groupFilter, setGroupFilter] = useState<string>('همه');

  // Custom aspect creation form state
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState('جنبه‌های اختصاصی');
  const [newKeywords, setNewKeywords] = useState('');

  const validDocs = useMemo(
    () => project.documents.filter((d) => !d.isInvalid && !d.isDuplicate),
    [project.documents]
  );

  const aspectStats = useMemo(() => {
    const map = new Map<string, AspectAgg>();
    for (const def of project.customAspects) {
      map.set(def.name, {
        aspect: def.name,
        group: def.group,
        total: 0,
        positive: 0,
        negative: 0,
        neutral: 0,
        mixed: 0,
        posSamples: [],
        negSamples: [],
      });
    }

    for (const d of validDocs) {
      for (const m of d.aspects) {
        const cur = map.get(m.aspect) ?? {
          aspect: m.aspect,
          group: m.group,
          total: 0,
          positive: 0,
          negative: 0,
          neutral: 0,
          mixed: 0,
          posSamples: [],
          negSamples: [],
        };
        cur.total++;
        if (m.sentiment === 'مثبت') {
          cur.positive++;
          if (cur.posSamples.length < 6) cur.posSamples.push({ doc: d, snippet: m.snippet });
        } else if (m.sentiment === 'منفی') {
          cur.negative++;
          if (cur.negSamples.length < 6) cur.negSamples.push({ doc: d, snippet: m.snippet });
        } else if (m.sentiment === 'خنثی') {
          cur.neutral++;
        } else {
          cur.mixed++;
        }
        map.set(m.aspect, cur);
      }
    }

    return Array.from(map.values())
      .filter((a) => groupFilter === 'همه' || a.group === groupFilter)
      .sort((a, b) => b.total - a.total);
  }, [validDocs, project.customAspects, groupFilter]);

  const groups = useMemo(() => {
    const g = new Set(project.customAspects.map((a) => a.group));
    return ['همه', ...Array.from(g)];
  }, [project.customAspects]);

  const activeAgg = useMemo(
    () => aspectStats.find((a) => a.aspect === selectedAspect) || aspectStats[0] || null,
    [aspectStats, selectedAspect]
  );

  const handleAddAspect = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const kws = newKeywords
      .split(/[،,]/)
      .map((k) => k.trim())
      .filter(Boolean);
    if (!cleanName || kws.length === 0) return;

    const newDef: CustomAspectDef = {
      id: `asp_custom_${Date.now()}`,
      name: cleanName,
      group: newGroup.trim() || 'جنبه‌های اختصاصی',
      keywords: kws,
    };
    onUpdateCustomAspects([...project.customAspects, newDef]);
    setNewName('');
    setNewKeywords('');
  };

  const handleUpdateAspectGroup = (aspectId: string, groupName: string) => {
    onUpdateCustomAspects(
      project.customAspects.map((a) => (a.id === aspectId ? { ...a, group: groupName } : a))
    );
  };

  const SENTIMENT_LABEL_STYLE: Record<SentimentLabel, string> = {
    مثبت: 'text-emerald-700',
    منفی: 'text-red-700',
    خنثی: 'text-slate-600',
    ترکیبی: 'text-amber-700',
  };

  return (
    <div className="space-y-6">
      {/* Group Filter & Table */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">تحلیل احساسات مبتنی بر جنبه (ABSA)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              تفکیک احساس هر بند متن برای جنبه‌های مختلف؛ بدون تعمیم کورکورانه قطبیت کل نظر به همه جنبه‌ها
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {groups.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                  groupFilter === g
                    ? 'bg-white text-slate-900 shadow-sm font-medium'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 font-medium">جنبه</th>
                <th className="py-2.5 font-medium">گروه دسته‌بندی</th>
                <th className="py-2.5 font-medium text-left">تعداد نظرات مرتبط</th>
                <th className="py-2.5 font-medium text-left">مثبت</th>
                <th className="py-2.5 font-medium text-left">منفی</th>
                <th className="py-2.5 font-medium text-left">خنثی / ترکیبی</th>
                <th className="py-2.5 font-medium">توزیع احساس</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {aspectStats.map((row) => {
                const posPct = row.total > 0 ? (row.positive / row.total) * 100 : 0;
                const negPct = row.total > 0 ? (row.negative / row.total) * 100 : 0;
                const isSelected = activeAgg?.aspect === row.aspect;
                return (
                  <tr
                    key={row.aspect}
                    onClick={() => setSelectedAspect(row.aspect)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 font-medium text-slate-900">{row.aspect}</td>
                    <td className="py-2.5 text-xs text-slate-600">{row.group}</td>
                    <td className="py-2.5 text-left font-mono-num tabular-nums">{toPersianDigits(row.total)}</td>
                    <td className="py-2.5 text-left font-mono-num tabular-nums text-emerald-700">
                      {toPersianDigits(row.positive)}
                    </td>
                    <td className="py-2.5 text-left font-mono-num tabular-nums text-red-700">
                      {toPersianDigits(row.negative)}
                    </td>
                    <td className="py-2.5 text-left font-mono-num tabular-nums text-slate-600">
                      {toPersianDigits(row.neutral + row.mixed)}
                    </td>
                    <td className="py-2.5 w-44">
                      {row.total > 0 ? (
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex">
                          <div className="bg-emerald-600 h-full" style={{ width: `${posPct}%` }} />
                          <div className="bg-red-600 h-full" style={{ width: `${negPct}%` }} />
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">بدون اشاره</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Aspect Positive & Negative Samples */}
      {activeAgg && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-emerald-800">
              نمونه عبارات مثبت برای «{activeAgg.aspect}» ({toPersianDigits(activeAgg.positive)})
            </h3>
            {activeAgg.posSamples.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">عبارت مثبتی برای این جنبه ثبت نشده است.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {activeAgg.posSamples.map((s, idx) => (
                  <div key={idx} className="py-2.5 space-y-1">
                    <div className="text-sm font-medium text-slate-900">«{s.snippet}»</div>
                    <div className="text-xs text-slate-500">
                      متن کامل: {s.doc.originalText} · {s.doc.source}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-red-800">
              نمونه عبارات منفی برای «{activeAgg.aspect}» ({toPersianDigits(activeAgg.negative)})
            </h3>
            {activeAgg.negSamples.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">عبارت منفی برای این جنبه ثبت نشده است.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {activeAgg.negSamples.map((s, idx) => (
                  <div key={idx} className="py-2.5 space-y-1">
                    <div className="text-sm font-medium text-slate-900">«{s.snippet}»</div>
                    <div className="text-xs text-slate-500">
                      متن کامل: {s.doc.originalText} · {s.doc.source}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Custom Aspect Manager & Multi-Aspect Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">تعریف جنبه اختصاصی و گروه‌بندی</h3>
          <form onSubmit={handleAddAspect} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">نام جنبه جدید</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثلاً: بسته‌بندی و ظاهر"
                  className="w-full text-xs border border-slate-300 rounded-md px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">گروه دسته‌بندی</label>
                <input
                  type="text"
                  value={newGroup}
                  onChange={(e) => setNewGroup(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-md px-2.5 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">کلیدواژه‌های مرتبط (با ویرگول جدا کنید)</label>
              <input
                type="text"
                value={newKeywords}
                onChange={(e) => setNewKeywords(e.target.value)}
                placeholder="جعبه، کارتن، بسته‌بندی، روکش، ضربه"
                className="w-full text-xs border border-slate-300 rounded-md px-2.5 py-1.5"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800"
            >
              <Plus className="w-3.5 h-3.5" />
              افزودن جنبه و بازتحلیل
            </button>
          </form>

          <div className="border-t border-slate-100 pt-3 divide-y divide-slate-100 max-h-48 overflow-y-auto">
            {project.customAspects.map((def) => (
              <div key={def.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900">{def.name}</div>
                  <div className="text-slate-500 truncate">{def.keywords.join('، ')}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="text"
                    value={def.group}
                    onChange={(e) => handleUpdateAspectGroup(def.id, e.target.value)}
                    aria-label={`گروه ${def.name}`}
                    className="w-32 text-[11px] border border-slate-200 rounded px-2 py-1 text-slate-700"
                  />
                  {project.customAspects.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCustomAspects(project.customAspects.filter((a) => a.id !== def.id))
                      }
                      className="text-slate-400 hover:text-red-700"
                      aria-label={`حذف جنبه ${def.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Multi-Aspect Document Examples */}
        <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3">
          <h3 className="text-base font-semibold text-slate-900">نمونه متون دارای چند جنبه هم‌زمان</h3>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {validDocs
              .filter((d) => d.aspects.length >= 2)
              .slice(0, 8)
              .map((d) => (
                <div key={d.id} className="py-3 space-y-2">
                  <p className="text-sm text-slate-900">{d.originalText}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    {d.aspects.map((a, idx) => (
                      <span key={idx}>
                        <span className="font-medium text-slate-800">{a.aspect}: </span>
                        <span className={`font-semibold ${SENTIMENT_LABEL_STYLE[a.sentiment]}`}>
                          {a.sentiment}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};
