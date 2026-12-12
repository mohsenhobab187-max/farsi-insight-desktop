import * as XLSX from 'xlsx';
import { SAMPLE_FARSI_ROWS } from '../data/sampleDataset';
import { maskPii } from '../engines/privacy';
import { AnalyzedDocument, IntegratedInsights, ProjectData } from '../types/farsiInsight';

export interface ParsedSpreadsheet {
  headers: string[];
  rows: Array<Record<string, string>>;
  fileName: string;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function writeWorkbookToBrowser(wb: XLSX.WorkBook, filename: string) {
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, filename);
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheet> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', codepage: 65001 });
  const firstSheetName = workbook.SheetNames?.[0];
  if (!firstSheetName) {
    throw new Error('Empty workbook');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const headerSet = new Set<string>();
  for (const row of rawJson.slice(0, 20)) {
    Object.keys(row).forEach((k) => headerSet.add(k));
  }
  const headers = Array.from(headerSet);

  const rows = rawJson.map((r) => {
    const out: Record<string, string> = {};
    for (const h of headers) {
      out[h] = String(r[h] ?? '').trim();
    }
    return out;
  });

  return { headers, rows, fileName: file.name };
}

export function downloadSampleExcel() {
  const rows = SAMPLE_FARSI_ROWS.map((r, i) => ({
    'شناسه': r.id || `row_${i + 1}`,
    'متن نظر': r.text,
    'منبع': r.source || '',
    'تاریخ': r.date || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'نظرات فارسی');
  writeWorkbookToBrowser(wb, 'farsi_insight_sample_feedback.xlsx');
}

function formatDocsForExport(docs: AnalyzedDocument[], maskPersonalInfo: boolean) {
  return docs.map((d) => ({
    'شناسه متن': d.id,
    'متن اصلی': maskPersonalInfo ? maskPii(d.originalText) : d.originalText,
    'متن نرمال‌شده': maskPersonalInfo ? maskPii(d.normalizedText) : d.normalizedText,
    'منبع داده': d.source,
    'تاریخ': d.date,
    'تکراری': d.isDuplicate ? 'بله' : 'خیر',
    'نامعتبر': d.isInvalid ? 'بله' : 'خیر',
    'قطبیت': d.sentiment.label,
    'امتیاز اطمینان': d.sentiment.confidence,
    'توضیح تحلیل': d.sentiment.explanation,
    'هیجانات شناسایی‌شده': d.emotions
      .map((e) => `${e.emotion}${e.targetPhrase ? ` (${e.targetPhrase})` : ''}`)
      .join(' | '),
    'جنبه‌های استخراج‌شده': d.aspects.map((a) => `${a.aspect}: ${a.sentiment}`).join(' | '),
    'موضوع اختصاص‌یافته': d.topicName || 'بدون موضوع',
  }));
}

export function exportProjectToExcel(project: ProjectData, insights: IntegratedInsights) {
  const wb = XLSX.utils.book_new();
  const docRows = formatDocsForExport(project.documents, project.settings.maskPiiInReports);
  const wsDocs = XLSX.utils.json_to_sheet(docRows.length > 0 ? docRows : [{ 'پیام': 'بدون داده' }]);
  XLSX.utils.book_append_sheet(wb, wsDocs, 'متون تحلیل‌شده');

  const topicRows = project.topics.map((t) => ({
    'موضوع': t.name,
    'کلمات کلیدی': t.keywords.join('، '),
    'تعداد متن': t.docCount,
    'درصد': `${t.percentage}%`,
    'احساس غالب': t.dominantSentiment,
    'مثبت': t.sentimentBreakdown.مثبت,
    'منفی': t.sentimentBreakdown.منفی,
    'خنثی': t.sentimentBreakdown.خنثی,
    'ترکیبی': t.sentimentBreakdown.ترکیبی,
  }));
  const wsTopics = XLSX.utils.json_to_sheet(topicRows.length > 0 ? topicRows : [{ 'پیام': 'بدون موضوع' }]);
  XLSX.utils.book_append_sheet(wb, wsTopics, 'موضوعات');

  const aspectRows = insights.mostCriticizedAspects.map((a) => ({
    'جنبه': a.aspect,
    'گروه': a.group,
    'تعداد کل اشاره': a.totalMentions,
    'مثبت': a.positiveCount,
    'منفی': a.negativeCount,
    'نرخ انتقاد (%)': a.criticismRate,
  }));
  const wsAspects = XLSX.utils.json_to_sheet(aspectRows.length > 0 ? aspectRows : [{ 'پیام': 'بدون جنبه' }]);
  XLSX.utils.book_append_sheet(wb, wsAspects, 'تحلیل جنبه‌ای');

  writeWorkbookToBrowser(wb, `farsi_insight_report_${project.id}.xlsx`);
}

export function exportProjectToCsv(project: ProjectData) {
  const rows = formatDocsForExport(project.documents, project.settings.maskPiiInReports);
  const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ 'پیام': 'بدون داده' }]);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `farsi_insight_export_${project.id}.csv`);
}

export function safePrintReport() {
  try {
    window.print();
  } catch {
    // ignore if sandboxed iframe blocks print dialog
  }
}
