import React, { useEffect, useState } from 'react';
import { Upload, FileSpreadsheet, Plus, Trash2, Download, Play, Cpu } from 'lucide-react';
import { toPersianDigits } from '../engines/preprocessing';
import {
  EngineSettings,
  ProjectData,
  RawInputRow,
  SmartModelId,
} from '../types/farsiInsight';
import { downloadSampleExcel, ParsedSpreadsheet, parseSpreadsheetFile } from '../utils/exportUtils';

interface ModelStatusItem {
  key: string;
  id: string;
  label: string;
  task: string;
  cachedOnDisk: boolean;
  loadedInMemory: boolean;
}

interface ImportDataPageProps {
  project: ProjectData;
  allProjects: ProjectData[];
  onSwitchProject: (id: string) => void;
  onCreateProject: (name: string, description: string) => void;
  onDeleteProject: (id: string) => void;
  onIngestRows: (rows: RawInputRow[], mode: 'append' | 'replace') => void;
  onUpdateSettings: (settings: EngineSettings) => void;
}

export const ImportDataPage: React.FC<ImportDataPageProps> = ({
  project,
  allProjects,
  onSwitchProject,
  onCreateProject,
  onDeleteProject,
  onIngestRows,
  onUpdateSettings,
}) => {
  const [parsedFile, setParsedFile] = useState<ParsedSpreadsheet | null>(null);
  const [textCol, setTextCol] = useState<string>('');
  const [sourceCol, setSourceCol] = useState<string>('');
  const [dateCol, setDateCol] = useState<string>('');
  const [ingestMode, setIngestMode] = useState<'append' | 'replace'>('replace');
  const [directText, setDirectText] = useState('');
  const [directSource, setDirectSource] = useState('ورود مستقیم');
  const [directDate, setDirectDate] = useState('1403/09/05');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [newProjName, setNewProjName] = useState('');
  const [newProjDesc, setNewProjDesc] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [modelsStatus, setModelsStatus] = useState<ModelStatusItem[]>([]);
  const [serverRamMb, setServerRamMb] = useState<number | null>(null);
  const [isWarming, setIsWarming] = useState(false);

  const fetchModelStatus = async () => {
    try {
      const resp = await fetch('/api/models/status');
      if (resp.ok) {
        const data = await resp.json();
        setModelsStatus(data.models || []);
        setServerRamMb(data.serverRamMb ?? null);
      }
    } catch {
      // offline or unreachable
    }
  };

  useEffect(() => {
    fetchModelStatus();
  }, [project.metrics?.lastRunAt]);

  const handleWarmupModels = async () => {
    setIsWarming(true);
    try {
      const resp = await fetch('/api/models/warmup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ smartModelId: project.settings.smartModelId }),
      });
      if (resp.ok) {
        const data = await resp.json();
        setModelsStatus(data.models || []);
        setServerRamMb(data.serverRamMb ?? null);
      }
    } finally {
      setIsWarming(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setUploadError('فایل انتخاب‌شده خالی است یا ستون معتبری ندارد.');
        return;
      }
      setParsedFile(parsed);
      const guessText =
        parsed.headers.find((h) => /متن|نظر|پیام|کامنت|text|comment|review|body/i.test(h)) ||
        parsed.headers[0];
      const guessSource =
        parsed.headers.find((h) => /منبع|کانال|پلتفرم|source|channel/i.test(h)) || '';
      const guessDate =
        parsed.headers.find((h) => /تاریخ|زمان|date|time/i.test(h)) || '';

      setTextCol(guessText);
      setSourceCol(guessSource);
      setDateCol(guessDate);
    } catch {
      setUploadError('خطا در خواندن فایل Excel یا CSV. لطفاً ساختار فایل را بررسی کنید.');
    }
  };

  const handleConfirmFileImport = () => {
    if (!parsedFile || !textCol) return;
    const rows: RawInputRow[] = parsedFile.rows.map((r, i) => ({
      id: `imp_${Date.now()}_${i + 1}`,
      text: r[textCol] || '',
      source: sourceCol ? r[sourceCol] : parsedFile.fileName,
      date: dateCol ? r[dateCol] : 'نامشخص',
    }));
    onIngestRows(rows, ingestMode);
    setParsedFile(null);
  };

  const handleDirectIngest = () => {
    const lines = directText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const rows: RawInputRow[] = lines.map((line, idx) => ({
      id: `txt_${Date.now()}_${idx + 1}`,
      text: line,
      source: directSource.trim() || 'ورود مستقیم',
      date: directDate.trim() || 'نامشخص',
    }));
    onIngestRows(rows, 'append');
    setDirectText('');
  };

  const handleCreateProj = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    onCreateProject(newProjName.trim(), newProjDesc.trim());
    setNewProjName('');
    setNewProjDesc('');
  };

  return (
    <div className="space-y-6">
      {/* Project Management + Dual Engine Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">مدیریت پروژه‌های محلی</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              تمامی داده‌ها و مدل‌های کش‌شده روی دستگاه شما نگهداری می‌شوند.
            </p>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {allProjects.map((p) => {
              const isActive = p.id === project.id;
              return (
                <div
                  key={p.id}
                  className={`p-3 flex items-center justify-between gap-4 ${isActive ? 'bg-blue-50/50' : 'bg-white'}`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{p.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {toPersianDigits(p.documents.length)} متن
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {toPersianDigits(p.topics.length)} موضوع
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {new Date(p.updatedAt).toLocaleDateString('fa-IR')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSwitchProject(p.id)}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 text-slate-700 whitespace-nowrap"
                      >
                        باز کردن
                      </button>
                    )}
                    {isActive && (
                      <span className="text-xs font-semibold text-blue-700 px-2">فعال</span>
                    )}
                    {allProjects.length > 1 && (
                      confirmDeleteId === p.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProject(p.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1 text-xs font-medium bg-rose-700 text-white rounded-md hover:bg-rose-800 whitespace-nowrap"
                          >
                            تایید حذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900"
                          >
                            انصراف
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          aria-label={`حذف پروژه ${p.name}`}
                          className="p-1.5 text-slate-400 hover:text-rose-700 rounded-md"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleCreateProj} className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
            <input
              type="text"
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="نام پروژه جدید..."
              className="flex-1 min-w-[160px] text-xs border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              value={newProjDesc}
              onChange={(e) => setNewProjDesc(e.target.value)}
              placeholder="توضیح کوتاه (اختیاری)"
              className="flex-1 min-w-[140px] text-xs border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              ساخت پروژه
            </button>
          </form>
        </div>

        {/* Light vs Smart (ParsBERT / Persian BERT + Emotion Embedder) Settings */}
        <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">انتخاب موتور تحلیل و مدل‌های تخصصی فارسی</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                انتخاب میان موتور سبک فوری و موتور هوشمند عصبی (ParsBERT و مدل‌های کوانتیزه‌شده ONNX)
              </p>
            </div>
            <Cpu className="w-5 h-5 text-blue-700 shrink-0" />
          </div>

          {/* Primary Tier Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...project.settings, engineTier: 'light' })}
              className={`text-right p-3 rounded-md transition-colors ${
                project.settings.engineTier !== 'smart'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <div className="text-xs font-bold">موتور سبک و فوری</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                قواعد فارسی + TF-IDF و NMF · زیر ۱۰۰ میلی‌ثانیه · ~۱۸ مگابایت RAM
              </div>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...project.settings, engineTier: 'smart' })}
              className={`text-right p-3 rounded-md transition-colors ${
                project.settings.engineTier === 'smart'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <div className="text-xs font-bold text-blue-800">موتور هوشمندتر (ترنسفورمر فارسی)</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                ParsBERT / Persian BERT + تشخیص معنایی ۸ هیجان و ABSA عصبی روی CPU
              </div>
            </button>
          </div>

          {project.settings.engineTier === 'smart' ? (
            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  مدل تخصصی ترنسفورمر فارسی
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'cinesense_persian_bert',
                        title: 'Persian Sentiment BERT (CineSense INT8)',
                        desc: 'دقت بسیار بالا در قطبیت فارسی و محاوره + MiniLM هیجان',
                      },
                      {
                        id: 'parsbert_mlm',
                        title: 'ParsBERT Base (HooshvareLab ONNX Q4)',
                        desc: 'مدل پایه فارسی ParsBERT استخراج‌شده + MiniLM هیجان',
                      },
                    ] as Array<{ id: SmartModelId; title: string; desc: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...project.settings, smartModelId: m.id })}
                      className={`text-right p-2.5 rounded-lg border text-xs transition-colors ${
                        project.settings.smartModelId === m.id
                          ? 'border-blue-600 bg-blue-50/60 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-semibold">{m.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {modelsStatus.length > 0 && (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                  {modelsStatus.map((ms) => (
                    <div key={ms.key} className="px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800 truncate">{ms.label}</div>
                        <div className="text-[11px] text-slate-500">{ms.task}</div>
                      </div>
                      <div className="text-[11px] shrink-0 text-slate-600 tabular-nums">
                        {ms.loadedInMemory
                          ? 'بارگذاری‌شده در حافظه'
                          : ms.cachedOnDisk
                          ? 'آماده در کش محلی'
                          : 'دانلود در اولین اجرا'}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleWarmupModels}
                  disabled={isWarming}
                  className="px-3.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  {isWarming ? 'در حال بارگذاری مدل در حافظه...' : 'پیش‌بارگذاری مدل‌ها در حافظه (برای اجرای آفلاین)'}
                </button>
                {serverRamMb !== null && (
                  <span className="text-[11px] text-slate-500 font-mono-num tabular-nums">
                    حافظه سرور: {toPersianDigits(serverRamMb)} MB
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">دقت موتور سبک</label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...project.settings, processingMode: 'light' })}
                  className={`py-2 px-3 text-xs font-medium rounded-md transition-colors ${
                    project.settings.processingMode === 'light'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  فوق‌سبک (K-Means سریع)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...project.settings, processingMode: 'accurate' })}
                  className={`py-2 px-3 text-xs font-medium rounded-md transition-colors ${
                    project.settings.processingMode === 'accurate'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  دقیق (NMF + دوگرمی)
                </button>
              </div>
            </div>
          )}

          {/* Modular Engine Toggles */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
            {[
              { key: 'enableSentiment', label: 'تحلیل قطبیت' },
              { key: 'enableEmotion', label: 'تشخیص ۸ هیجان' },
              { key: 'enableAspect', label: 'تحلیل جنبه‌ای' },
              { key: 'enableTopic', label: 'استخراج موضوعات' },
              { key: 'deduplicateTexts', label: 'حذف تکراری‌ها' },
              { key: 'maskPiiInReports', label: 'پوشش اطلاعات شخصی' },
            ].map((item) => {
              const checked = Boolean(project.settings[item.key as keyof EngineSettings]);
              return (
                <label
                  key={item.key}
                  className="flex items-center gap-2 text-xs text-slate-700 p-2 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...project.settings,
                        [item.key]: e.target.checked,
                      })
                    }
                    className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>

          {project.metrics && (
            <div className="text-xs text-slate-600 pt-2 border-t border-slate-100 tabular-nums">
              آخرین اجرا: {project.metrics.engineUsed || 'موتور سبک'} · زمان {toPersianDigits(project.metrics.durationMs)} ms · حافظه ~{toPersianDigits(project.metrics.estimatedRamMb)} MB
            </div>
          )}
        </div>
      </div>

      {/* Excel / CSV Upload & Direct Text Entry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">بارگذاری فایل Excel یا CSV</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                پشتیبانی از فرمت‌های .xlsx، .xls و .csv فارسی (UTF-8) با انتخاب ستون‌های متن، منبع و تاریخ
              </p>
            </div>
            <button
              type="button"
              onClick={downloadSampleExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              دانلود فایل اکسل نمونه فارسی
            </button>
          </div>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:border-blue-600 hover:bg-blue-50/30 transition-colors">
            <FileSpreadsheet className="w-8 h-8 text-slate-400 mb-2" />
            <span className="text-sm font-medium text-slate-800">فایل Excel یا CSV را انتخاب کنید</span>
            <span className="text-xs text-slate-500 mt-1">مناسب برای تحلیل چند صد تا چند هزار متن فارسی</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          {uploadError && (
            <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {uploadError}
            </div>
          )}

          {parsedFile && (
            <div className="space-y-4 border-t border-slate-200 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                <span>فایل: <strong>{parsedFile.fileName}</strong></span>
                <span className="tabular-nums">تعداد سطر: {toPersianDigits(parsedFile.rows.length)}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">ستون متن اصلی *</label>
                  <select
                    value={textCol}
                    onChange={(e) => setTextCol(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
                  >
                    {parsedFile.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">ستون منبع (اختیاری)</label>
                  <select
                    value={sourceCol}
                    onChange={(e) => setSourceCol(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
                  >
                    <option value="">نام فایل ({parsedFile.fileName})</option>
                    {parsedFile.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">ستون تاریخ (اختیاری)</label>
                  <select
                    value={dateCol}
                    onChange={(e) => setDateCol(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
                  >
                    <option value="">بدون تاریخ</option>
                    {parsedFile.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-medium">پیش‌نمایش متن</th>
                      <th className="py-2 px-3 font-medium">منبع</th>
                      <th className="py-2 px-3 font-medium">تاریخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedFile.rows.slice(0, 5).map((r, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 text-slate-800 max-w-md truncate">{r[textCol]}</td>
                        <td className="py-2 px-3 text-slate-500">{sourceCol ? r[sourceCol] : parsedFile.fileName}</td>
                        <td className="py-2 px-3 text-slate-500 font-mono-num">{dateCol ? r[dateCol] : 'نامشخص'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs text-slate-700">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="ingestMode"
                      checked={ingestMode === 'replace'}
                      onChange={() => setIngestMode('replace')}
                    />
                    جایگزینی با داده‌های فعلی پروژه
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="ingestMode"
                      checked={ingestMode === 'append'}
                      onChange={() => setIngestMode('append')}
                    />
                    افزودن به داده‌های فعلی
                  </label>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmFileImport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  اجرای پیش‌پردازش و تحلیل کامل
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Direct Text Entry */}
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">ورود مستقیم متن</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              هر سطر به‌عنوان یک متن مجزا در پروژه فعلی ثبت و تحلیل می‌شود.
            </p>
          </div>

          <textarea
            rows={7}
            value={directText}
            onChange={(e) => setDirectText(e.target.value)}
            placeholder="مثال:
کیفیت محصول عالی بود ولی قیمتش واقعاً غیرمنطقی است و پشتیبانی هم پاسخگو نیست.
از کیفیت خدمات خوشحالم، اما واقعاً از این همه تأخیر عصبانی هستم."
            className="w-full text-sm border border-slate-300 rounded-lg p-3 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">منبع</label>
              <input
                type="text"
                value={directSource}
                onChange={(e) => setDirectSource(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">تاریخ</label>
              <input
                type="text"
                value={directDate}
                onChange={(e) => setDirectDate(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono-num"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleDirectIngest}
            disabled={!directText.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            افزودن و تحلیل فوری متون
          </button>
        </div>
      </div>
    </div>
  );
};
