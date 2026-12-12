import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  getModelsStatus,
  runSmartNeuralAnalysis,
  warmupSmartModels,
} from './server/neuralEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'farsi_insight_projects.json');

let memoryFallbackProjects: Array<{ id: string }> = [];

function ensureDbFile(): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify({ projects: [] }, null, 2), 'utf-8');
    }
    return true;
  } catch {
    return false;
  }
}

function readProjects(): Array<{ id: string }> {
  try {
    if (!ensureDbFile()) return memoryFallbackProjects;
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed.projects) ? parsed.projects : [];
    memoryFallbackProjects = list;
    return list;
  } catch {
    return memoryFallbackProjects;
  }
}

function writeProjects(projects: Array<{ id: string }>): boolean {
  memoryFallbackProjects = projects;
  try {
    if (!ensureDbFile()) return false;
    fs.writeFileSync(DB_FILE, JSON.stringify({ projects }, null, 2), 'utf-8');
    return true;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const HOST = process.env.HOST || '0.0.0.0';

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'local-offline-ready' });
  });

  app.get('/api/models/status', (_req, res) => {
    res.json(getModelsStatus());
  });

  app.post('/api/models/warmup', async (req, res) => {
    try {
      const smartModelId = req.body?.smartModelId || 'cinesense_persian_bert';
      const status = await warmupSmartModels(smartModelId);
      res.json({ ok: true, ...status });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطا در بارگذاری مدل ترنسفورمر';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/analyze/smart', async (req, res) => {
    try {
      const result = await runSmartNeuralAnalysis(req.body);
      res.json({ ok: true, ...result });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطا در اجرای موتور هوشمند ترنسفورمر';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/api/projects', (_req, res) => {
    const projects = readProjects();
    res.json({ projects });
  });

  app.put('/api/projects/:id', (req, res) => {
    const { id } = req.params;
    const project = req.body;
    if (!project || typeof project !== 'object' || project.id !== id) {
      return res.status(400).json({ error: 'Invalid project payload' });
    }
    const projects = readProjects();
    const idx = projects.findIndex((p) => p.id === id);
    if (idx >= 0) {
      projects[idx] = project;
    } else {
      projects.unshift(project);
    }
    const savedToDisk = writeProjects(projects);
    return res.json({ ok: true, savedToDisk, project });
  });

  app.delete('/api/projects/:id', (req, res) => {
    const { id } = req.params;
    const projects = readProjects();
    const filtered = projects.filter((p) => p.id !== id);
    writeProjects(filtered);
    return res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = process.env.APP_DIST || path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Farsi Insight server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
