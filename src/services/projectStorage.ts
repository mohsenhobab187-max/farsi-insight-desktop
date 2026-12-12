import { SAMPLE_ANNOTATIONS, SAMPLE_FARSI_ROWS } from '../data/sampleDataset';
import { DEFAULT_ASPECT_DEFINITIONS } from '../engines/aspect';
import { getDefaultEngineSettings, runAnalysisPipeline } from '../engines/pipeline';
import { ProjectData } from '../types/farsiInsight';

const LOCAL_STORAGE_KEY = 'farsi_insight_projects_v1';

export function sanitizeProject(raw: Partial<ProjectData>): ProjectData {
  const now = new Date().toISOString();
  const defaults = getDefaultEngineSettings();
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `proj_${Date.now()}`,
    name: typeof raw.name === 'string' && raw.name ? raw.name : 'پروژه بدون نام',
    description: typeof raw.description === 'string' ? raw.description : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
    settings: { ...defaults, ...(raw.settings || {}) },
    customAspects:
      Array.isArray(raw.customAspects) && raw.customAspects.length > 0
        ? raw.customAspects
        : DEFAULT_ASPECT_DEFINITIONS,
    customLexicon: Array.isArray(raw.customLexicon) ? raw.customLexicon : [],
    documents: Array.isArray(raw.documents) ? raw.documents : [],
    topics: Array.isArray(raw.topics) ? raw.topics : [],
    annotations: raw.annotations && typeof raw.annotations === 'object' ? raw.annotations : {},
    metrics: raw.metrics ?? null,
  };
}

export function formatPersianDate(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return 'نامشخص';
    return d.toLocaleDateString('fa-IR');
  } catch {
    return isoString.slice(0, 10);
  }
}

export function createStarterProject(): ProjectData {
  const settings = getDefaultEngineSettings();
  const customAspects = DEFAULT_ASPECT_DEFINITIONS;
  const annotations = SAMPLE_ANNOTATIONS;
  const res = runAnalysisPipeline({
    rawRows: SAMPLE_FARSI_ROWS,
    settings,
    customAspects,
    customLexicon: [],
    annotations,
    forceReanalyze: true,
  });

  const now = new Date().toISOString();
  return {
    id: 'proj_sample_ecommerce',
    name: 'پروژه نمونه: تحلیل بازخورد مشتریان فروشگاه آنلاین',
    description:
      'مجموعه داده‌های نمونه فارسی (رسمی، نیمه‌رسمی و محاوره‌ای) شامل نظرات مشتریان از سایت، اپلیکیشن، پشتیبانی و شبکه‌های اجتماعی',
    createdAt: now,
    updatedAt: now,
    settings,
    customAspects,
    customLexicon: [],
    documents: res.documents,
    topics: res.topics,
    annotations,
    metrics: res.metrics,
  };
}

export async function loadAllProjects(): Promise<ProjectData[]> {
  try {
    const resp = await fetch('/api/projects');
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data.projects) && data.projects.length > 0) {
        const sanitized = data.projects.map((p: Partial<ProjectData>) => sanitizeProject(p));
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sanitized));
        } catch {
          // ignore localStorage quota overflow
        }
        return sanitized;
      }
    }
  } catch {
    // Fallback to localStorage if server route unreachable
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((p: Partial<ProjectData>) => sanitizeProject(p));
      }
    }
  } catch {
    // ignore corrupted local storage
  }

  const starter = createStarterProject();
  await saveProject(starter);
  return [starter];
}

export async function saveProject(project: ProjectData): Promise<void> {
  const updated = sanitizeProject({ ...project, updatedAt: new Date().toISOString() });
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    const list: ProjectData[] = raw ? JSON.parse(raw) : [];
    const idx = list.findIndex((p) => p.id === updated.id);
    if (idx >= 0) list[idx] = updated;
    else list.unshift(updated);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota error
  }

  try {
    await fetch(`/api/projects/${encodeURIComponent(updated.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
  } catch {
    // offline localStorage already updated
  }
}

export async function deleteProjectById(projectId: string): Promise<void> {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    const list: ProjectData[] = raw ? JSON.parse(raw) : [];
    localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify(list.filter((p) => p.id !== projectId))
    );
  } catch {
    // ignore
  }

  try {
    await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    });
  } catch {
    // ignore
  }
}
