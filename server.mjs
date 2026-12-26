import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.KROMA_DATA_DIR || '/data');
const DATA_FILE = path.join(DATA_DIR, 'workspace.json');
const DIST_DIR = path.join(__dirname, 'dist');

/** @type {Set<import('express').Response>} */
const sseClients = new Set();

function ensureDataDir() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    return true;
  } catch (err) {
    console.error('[kroma-storage] Unable to create data directory:', err?.message || err);
    return false;
  }
}

function isValidWorkspaceState(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  if (!Array.isArray(input.categories) || !Array.isArray(input.todos)) return false;
  if (input.theme !== 'dark' && input.theme !== 'light') return false;
  if (typeof input.showCompleted !== 'boolean') return false;
  if (typeof input.todayCollapsed !== 'boolean') return false;
  return true;
}

function sanitizeWorkspaceState(input) {
  return {
    categories: input.categories,
    todos: input.todos,
    theme: input.theme === 'light' ? 'light' : 'dark',
    showCompleted: Boolean(input.showCompleted),
    todayCollapsed: Boolean(input.todayCollapsed),
  };
}

function readWorkspaceFromDisk() {
  if (!fs.existsSync(DATA_FILE)) {
    return { state: null, updatedAt: null, revision: 0 };
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  const parsed = JSON.parse(raw);
  if (parsed && typeof parsed === 'object' && parsed.state && isValidWorkspaceState(parsed.state)) {
    const updatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null;
    const revision =
      typeof parsed.revision === 'number' && Number.isFinite(parsed.revision)
        ? parsed.revision
        : updatedAt
        ? 1
        : 0;
    return {
      state: sanitizeWorkspaceState(parsed.state),
      updatedAt,
      revision,
    };
  }
  if (isValidWorkspaceState(parsed)) {
    return { state: sanitizeWorkspaceState(parsed), updatedAt: null, revision: 1 };
  }
  return { state: null, updatedAt: null, revision: 0 };
}

function writeWorkspaceToDisk(state) {
  if (!ensureDataDir()) {
    throw new Error('Storage directory is not writable');
  }
  let nextRevision = 1;
  try {
    const current = readWorkspaceFromDisk();
    if (typeof current.revision === 'number' && current.revision >= 0) {
      nextRevision = current.revision + 1;
    }
  } catch {
    nextRevision = 1;
  }
  const updatedAt = new Date().toISOString();
  const payload = JSON.stringify({ state, updatedAt, revision: nextRevision });
  const tmpFile = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, payload, 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
  return { updatedAt, revision: nextRevision };
}

function broadcastWorkspaceEvent(payload) {
  const frame = `event: workspace\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

ensureDataDir();

const app = express();
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Allow native Tauri WebViews (Linux / Android) and browsers to sync with the cloud endpoint
app.use('/api', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Cache-Control');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  const exists = fs.existsSync(DATA_FILE);
  let revision = 0;
  try {
    revision = readWorkspaceFromDisk().revision;
  } catch {
    revision = 0;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    storage: 'wasmer-volume',
    hasData: exists,
    revision,
  });
});

app.get('/api/workspace', (_req, res) => {
  try {
    const data = readWorkspaceFromDisk();
    res.setHeader('Cache-Control', 'no-store');
    res.json(data);
  } catch (err) {
    console.error('[kroma-storage] Read error:', err?.message || err);
    res.status(500).json({ error: 'Failed to read workspace storage' });
  }
});

app.get('/api/workspace/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  sseClients.add(res);

  try {
    const current = readWorkspaceFromDisk();
    res.write(`event: workspace\ndata: ${JSON.stringify(current)}\n\n`);
  } catch {
    // Ignore initial snapshot error; next heartbeat/write will recover
  }

  const pingTimer = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(pingTimer);
      sseClients.delete(res);
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(pingTimer);
    sseClients.delete(res);
  });
});

app.put('/api/workspace', (req, res) => {
  const candidate = req.body?.state ?? req.body;
  const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId : null;
  if (!isValidWorkspaceState(candidate)) {
    res.status(400).json({ error: 'Invalid workspace payload' });
    return;
  }
  try {
    const sanitized = sanitizeWorkspaceState(candidate);
    const { updatedAt, revision } = writeWorkspaceToDisk(sanitized);
    broadcastWorkspaceEvent({ state: sanitized, updatedAt, revision, clientId });
    res.json({ ok: true, updatedAt, revision });
  } catch (err) {
    console.error('[kroma-storage] Write error:', err?.message || err);
    res.status(500).json({ error: 'Failed to persist workspace storage' });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use(
  express.static(DIST_DIR, {
    maxAge: '1h',
    index: false,
  })
);

app.get('*', (_req, res) => {
  const indexPath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexPath)) {
    res.status(503).send('Application build not found');
    return;
  }
  res.sendFile(indexPath);
});

app.listen(PORT, HOST, () => {
  console.log(`Kroma Todo listening on http://${HOST}:${PORT} (data: ${DATA_FILE})`);
});
