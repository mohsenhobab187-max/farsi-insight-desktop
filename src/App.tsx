import React, { Component, ErrorInfo, ReactNode, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Upload,
  MessageSquare,
  HeartPulse,
  Layers,
  Tags,
  CheckSquare,
  FileBarChart,
  RefreshCw,
} from 'lucide-react';
import { AspectPage } from './components/AspectPage';
import { DashboardPage } from './components/DashboardPage';
import { EmotionPage } from './components/EmotionPage';
import { EvaluationPage } from './components/EvaluationPage';
import { ImportDataPage } from './components/ImportDataPage';
import { ReportPage } from './components/ReportPage';
import { SentimentPage } from './components/SentimentPage';
import { TopicPage } from './components/TopicPage';
import { DEFAULT_ASPECT_DEFINITIONS } from './engines/aspect';
import {
  executeSmartOrLightPipeline,
  getDefaultEngineSettings,
} from './engines/pipeline';
import {
  mergeTopicsInProject,
  renameTopicInProject,
  splitTopicInProject,
} from './engines/topicModeling';
import { toPersianDigits } from './engines/preprocessing';
import {
  createStarterProject,
  deleteProjectById,
  loadAllProjects,
  saveProject,
} from './services/projectStorage';
import {
  CustomAspectDef,
  CustomLexiconEntry,
  EngineSettings,
  HumanAnnotation,
  ProjectData,
  RawInputRow,
} from './types/farsiInsight';

class WorkspaceErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'خطای غیرمنتظره در نمایش صفحه' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Farsi Insight UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center p-6" dir="rtl">
          <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md w-full space-y-4 shadow-sm">
            <h1 className="text-lg font-bold text-slate-900">بروز خطای غیرمنتظره</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              در پردازش یا نمایش اطلاعات پروژه مشکلی پیش آمد. می‌توانید محیط را بازیابی کنید بدون آنکه داده‌های محلی شما از بین بروند.
            </p>
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md p-2.5 font-mono-num">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition-colors"
            >
              تلاش مجدد و بازگشت به سامانه
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const FarsiInsightEmblem: React.FC = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true" className="shrink-0">
    <rect x="1" y="1" width="26" height="26" rx="7" fill="#1E3A8A" stroke="#3B82F6" strokeOpacity="0.4" />
    <path d="M14 6L21 14L14 22L7 14L14 6Z" stroke="#E2E8F0" strokeWidth="1.6" />
    <path d="M14 9.5L17.5 14L14 18.5L10.5 14L14 9.5Z" fill="#60A5FA" />
  </svg>
);

const NAV_ITEMS = [
  { id: 'dashboard', label: 'داشبورد مدیریتی', icon: BarChart3 },
  { id: 'import', label: 'ورود داده و پروژه', icon: Upload },
  { id: 'sentiment', label: 'تحلیل احساسات', icon: MessageSquare },
  { id: 'emotions', label: 'تحلیل هیجانات', icon: HeartPulse },
  { id: 'aspects', label: 'تحلیل جنبه‌ای (ABSA)', icon: Layers },
  { id: 'topics', label: 'تحلیل موضوعات', icon: Tags },
  { id: 'evaluation', label: 'کنترل کیفیت و ارزیابی', icon: CheckSquare },
  { id: 'report', label: 'گزارش نهایی و مستندات', icon: FileBarChart },
] as const;

type NavTabId = (typeof NAV_ITEMS)[number]['id'];

function WorkspaceApp() {
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    loadAllProjects()
      .then((loaded) => {
        if (!mounted) return;
        const list = loaded.length > 0 ? loaded : [createStarterProject()];
        setProjects(list);
        setActiveProjectId(list[0].id);
        setIsLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        const starter = createStarterProject();
        setProjects([starter]);
        setActiveProjectId(starter.id);
        setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  const persistUpdatedProject = async (updated: ProjectData) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    await saveProject(updated);
  };

  const reRunPipeline = async (
    proj: ProjectData,
    overrides: Partial<ProjectData> = {},
    rawRows?: RawInputRow[],
    forceReanalyze = true
  ) => {
    setIsProcessing(true);
    setEngineError(null);
    try {
      const merged: ProjectData = { ...proj, ...overrides };
      const result = await executeSmartOrLightPipeline({
        rawRows,
        existingDocs: rawRows ? undefined : merged.documents,
        settings: merged.settings,
        customAspects: merged.customAspects,
        customLexicon: merged.customLexicon,
        annotations: merged.annotations,
        forceReanalyze,
      });

      const finalProject: ProjectData = {
        ...merged,
        documents: result.documents,
        topics: result.topics,
        metrics: result.metrics,
        updatedAt: new Date().toISOString(),
      };
      await persistUpdatedProject(finalProject);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در اجرای موتور تحلیل';
      setEngineError(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSwitchEngineTier = (tier: 'light' | 'smart') => {
    if (!activeProject || activeProject.settings.engineTier === tier) return;
    const nextSettings: EngineSettings = { ...activeProject.settings, engineTier: tier };
    reRunPipeline(activeProject, { settings: nextSettings }, undefined, true);
  };

  const handleIngestRows = async (rows: RawInputRow[], mode: 'append' | 'replace') => {
    if (!activeProject) return;
    if (mode === 'replace') {
      await reRunPipeline(activeProject, {}, rows, true);
    } else {
      const existingAsRaw: RawInputRow[] = activeProject.documents.map((d) => ({
        id: d.id,
        text: d.originalText,
        source: d.source,
        date: d.date,
      }));
      const combined = [...existingAsRaw, ...rows];
      await reRunPipeline(activeProject, {}, combined, false);
    }
    setActiveTab('dashboard');
  };

  const handleCreateProject = async (name: string, description: string) => {
    const now = new Date().toISOString();
    const newProj: ProjectData = {
      id: `proj_${Date.now()}`,
      name,
      description,
      createdAt: now,
      updatedAt: now,
      settings: getDefaultEngineSettings(),
      customAspects: DEFAULT_ASPECT_DEFINITIONS,
      customLexicon: [],
      documents: [],
      topics: [],
      annotations: {},
      metrics: null,
    };
    setProjects((prev) => [newProj, ...prev]);
    setActiveProjectId(newProj.id);
    await saveProject(newProj);
  };

  const handleDeleteProject = async (id: string) => {
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    if (activeProjectId === id && remaining[0]) {
      setActiveProjectId(remaining[0].id);
    }
    await deleteProjectById(id);
  };

  const handleUpdateSettings = (settings: EngineSettings) => {
    if (!activeProject) return;
    reRunPipeline(activeProject, { settings }, undefined, true);
  };

  const handleUpdateCustomAspects = (customAspects: CustomAspectDef[]) => {
    if (!activeProject) return;
    reRunPipeline(activeProject, { customAspects }, undefined, true);
  };

  const handleUpdateCustomLexicon = (customLexicon: CustomLexiconEntry[]) => {
    if (!activeProject) return;
    reRunPipeline(activeProject, { customLexicon }, undefined, true);
  };

  const handleSaveAnnotation = (docId: string, annotation: HumanAnnotation) => {
    if (!activeProject) return;
    const updatedAnnotations = {
      ...activeProject.annotations,
      [docId]: annotation,
    };
    const updatedProj: ProjectData = {
      ...activeProject,
      annotations: updatedAnnotations,
    };
    if (activeProject.settings.sentimentModel === 'custom_adapted') {
      reRunPipeline(updatedProj, {}, undefined, true);
    } else {
      persistUpdatedProject(updatedProj);
    }
  };

  const handleRenameTopic = (topicId: string, newName: string) => {
    if (!activeProject) return;
    const res = renameTopicInProject(activeProject.documents, activeProject.topics, topicId, newName);
    persistUpdatedProject({
      ...activeProject,
      documents: res.updatedDocs,
      topics: res.topics,
    });
  };

  const handleMergeTopics = (sourceId: string, targetId: string) => {
    if (!activeProject) return;
    const res = mergeTopicsInProject(activeProject.documents, activeProject.topics, sourceId, targetId);
    persistUpdatedProject({
      ...activeProject,
      documents: res.updatedDocs,
      topics: res.topics,
    });
  };

  const handleSplitTopic = (topicId: string) => {
    if (!activeProject) return;
    const res = splitTopicInProject(activeProject.documents, activeProject.topics, topicId);
    persistUpdatedProject({
      ...activeProject,
      documents: res.updatedDocs,
      topics: res.topics,
    });
  };

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  if (isLoading || !activeProject) {
    return (
      <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 w-full max-w-md space-y-3 shadow-sm">
          <div className="h-5 bg-slate-200 rounded w-1/2 animate-pulse" />
          <div className="h-4 bg-slate-100 rounded w-full animate-pulse" />
          <div className="h-4 bg-slate-100 rounded w-3/4 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-900 flex flex-col lg:flex-row">
      {/* Executive Midnight-Slate RTL Sidebar */}
      <aside className="w-full lg:w-[268px] shrink-0 bg-[#0B1220] text-slate-200 flex flex-col no-print">
        <div className="px-5 py-5 border-b border-slate-800/80 flex items-center gap-3">
          <FarsiInsightEmblem />
          <div className="min-w-0">
            <div className="text-base font-bold tracking-tight text-white whitespace-nowrap">
              Farsi Insight
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              تحلیل هوشمند متون فارسی
            </div>
          </div>
        </div>

        <div className="p-4 border-b border-slate-800/80 space-y-3">
          <div>
            <label htmlFor="sidebar-project" className="block text-[11px] font-medium text-slate-400 mb-1.5">
              پروژه فعال
            </label>
            <select
              id="sidebar-project"
              value={activeProject.id}
              onChange={(e) => setActiveProjectId(e.target.value)}
              className="w-full text-xs border border-slate-700 rounded-lg px-2.5 py-2 bg-slate-900 text-slate-100 truncate focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-1.5">موتور پردازش فعال</div>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handleSwitchEngineTier('light')}
                className={`py-1.5 px-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeProject.settings.engineTier !== 'smart'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                موتور سبک
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handleSwitchEngineTier('smart')}
                className={`py-1.5 px-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeProject.settings.engineTier === 'smart'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                هوشمند ParsBERT
              </button>
            </div>
          </div>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible flex-1" aria-label="منوی اصلی">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block p-4 border-t border-slate-800/80 text-[11px] text-slate-400 space-y-1">
          <div className="truncate text-slate-300">
            {activeProject.metrics?.engineUsed || 'موتور سبک فارسی'}
          </div>
          <div className="tabular-nums font-mono-num">
            {toPersianDigits(activeProject.documents.length)} متن · {toPersianDigits(activeProject.topics.length)} موضوع
          </div>
        </div>
      </aside>

      {/* Main Analytical Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Header Bar */}
        <header className="bg-white/95 backdrop-blur border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-6 sticky top-0 z-20 no-print">
          <div className="min-w-0 flex items-center gap-2.5 text-sm">
            <span className="font-bold text-slate-900 whitespace-nowrap">{currentNavMeta.label}</span>
            <span className="text-slate-300" aria-hidden="true">/</span>
            <span className="text-slate-600 truncate max-w-md">{activeProject.name}</span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {activeProject.settings.engineTier === 'smart'
                ? activeProject.settings.smartModelId === 'parsbert_mlm'
                  ? 'ParsBERT ONNX + MiniLM'
                  : 'Persian BERT + MiniLM'
                : `موتور سبک · ${activeProject.settings.processingMode === 'accurate' ? 'دقیق' : 'سریع'}`}
            </span>
            <button
              type="button"
              onClick={() => reRunPipeline(activeProject, {}, undefined, true)}
              disabled={isProcessing || activeProject.documents.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
              {isProcessing ? 'در حال پردازش...' : 'بازتحلیل کامل پروژه'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-7 max-w-[1400px] w-full mx-auto space-y-4">
          {isProcessing && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-xs text-blue-900 flex items-center justify-between gap-3">
              <span>
                {activeProject.settings.engineTier === 'smart'
                  ? 'موتور هوشمند ترنسفورمر (ParsBERT / Persian BERT و تحلیلگر معنایی هیجان) در حال پردازش متون روی CPU است. در نخستین اجرا ممکن است دانلود مدل چند ثانیه زمان ببرد...'
                  : 'در حال پیش‌پردازش و تحلیل متون فارسی...'}
              </span>
            </div>
          )}

          {engineError && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-3">
              <span>خطا در موتور هوشمند: {engineError}</span>
              <button
                type="button"
                onClick={() => handleSwitchEngineTier('light')}
                className="px-3 py-1 bg-white border border-rose-300 rounded-md text-rose-800 font-medium hover:bg-rose-100"
              >
                بازگشت به موتور سبک
              </button>
            </div>
          )}

          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'dashboard' && (
              <DashboardPage project={activeProject} onNavigate={(t) => setActiveTab(t as NavTabId)} />
            )}
            {activeTab === 'import' && (
              <ImportDataPage
                project={activeProject}
                allProjects={projects}
                onSwitchProject={setActiveProjectId}
                onCreateProject={handleCreateProject}
                onDeleteProject={handleDeleteProject}
                onIngestRows={handleIngestRows}
                onUpdateSettings={handleUpdateSettings}
              />
            )}
            {activeTab === 'sentiment' && (
              <SentimentPage
                project={activeProject}
                onUpdateSettings={handleUpdateSettings}
                onUpdateCustomLexicon={handleUpdateCustomLexicon}
              />
            )}
            {activeTab === 'emotions' && <EmotionPage project={activeProject} />}
            {activeTab === 'aspects' && (
              <AspectPage
                project={activeProject}
                onUpdateCustomAspects={handleUpdateCustomAspects}
              />
            )}
            {activeTab === 'topics' && (
              <TopicPage
                project={activeProject}
                onUpdateSettings={handleUpdateSettings}
                onRenameTopic={handleRenameTopic}
                onMergeTopics={handleMergeTopics}
                onSplitTopic={handleSplitTopic}
              />
            )}
            {activeTab === 'evaluation' && (
              <EvaluationPage
                project={activeProject}
                onSaveAnnotation={handleSaveAnnotation}
              />
            )}
            {activeTab === 'report' && <ReportPage project={activeProject} />}
          </motion.div>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <WorkspaceErrorBoundary>
      <WorkspaceApp />
    </WorkspaceErrorBoundary>
  );
}
