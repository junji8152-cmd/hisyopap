const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    return { notes: [], tasks: [], reflections: [] };
  }
  const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  if (!data.reflections) data.reflections = [];
  return data;
}

// ISO週番号 (例: 2026-W29) を算出
function getWeekKey(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function sendJSON(res, statusCode, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let chunks = '';
    req.on('data', (chunk) => (chunks += chunk));
    req.on('end', () => {
      if (!chunks) return resolve({});
      try {
        resolve(JSON.parse(chunks));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

function serveStatic(req, res, urlPath) {
  const filePath = urlPath === '/' ? '/index.html' : urlPath;
  const fullPath = path.join(PUBLIC_DIR, filePath);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not Found');
    }
    const ext = path.extname(fullPath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  try {
    if (pathname === '/api/notes' && req.method === 'GET') {
      const data = loadData();
      return sendJSON(res, 200, data.notes);
    }

    if (pathname === '/api/notes' && req.method === 'POST') {
      const body = await readBody(req);
      const title = (body.title || '').toString().trim();
      const content = (body.content || '').toString().trim();
      if (!title || !content) {
        return sendJSON(res, 400, { error: 'title and content are required' });
      }
      const data = loadData();
      const note = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        title,
        content,
        createdAt: new Date().toISOString(),
      };
      data.notes.unshift(note);
      saveData(data);
      return sendJSON(res, 201, note);
    }

    const noteIdMatch = pathname.match(/^\/api\/notes\/([^/]+)$/);
    if (noteIdMatch && req.method === 'DELETE') {
      const id = noteIdMatch[1];
      const data = loadData();
      const idx = data.notes.findIndex((n) => n.id === id);
      if (idx === -1) return sendJSON(res, 404, { error: 'not found' });
      data.notes.splice(idx, 1);
      saveData(data);
      return sendJSON(res, 200, { ok: true });
    }

    if (pathname === '/api/tasks' && req.method === 'GET') {
      const data = loadData();
      return sendJSON(res, 200, data.tasks);
    }

    if (pathname === '/api/tasks' && req.method === 'POST') {
      const body = await readBody(req);
      const title = (body.title || '').toString().trim();
      if (!title) {
        return sendJSON(res, 400, { error: 'title is required' });
      }
      const data = loadData();
      const task = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        title,
        done: false,
        createdAt: new Date().toISOString(),
      };
      data.tasks.unshift(task);
      saveData(data);
      return sendJSON(res, 201, task);
    }

    const taskIdMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
    if (taskIdMatch && req.method === 'PATCH') {
      const id = taskIdMatch[1];
      const body = await readBody(req);
      const data = loadData();
      const task = data.tasks.find((t) => t.id === id);
      if (!task) return sendJSON(res, 404, { error: 'not found' });
      if (typeof body.done === 'boolean') task.done = body.done;
      saveData(data);
      return sendJSON(res, 200, task);
    }

    if (taskIdMatch && req.method === 'DELETE') {
      const id = taskIdMatch[1];
      const data = loadData();
      const idx = data.tasks.findIndex((t) => t.id === id);
      if (idx === -1) return sendJSON(res, 404, { error: 'not found' });
      data.tasks.splice(idx, 1);
      saveData(data);
      return sendJSON(res, 200, { ok: true });
    }

    if (pathname === '/api/reflections' && req.method === 'GET') {
      const data = loadData();
      const sorted = [...data.reflections].sort((a, b) => (a.weekKey < b.weekKey ? 1 : -1));
      return sendJSON(res, 200, sorted);
    }

    if (pathname === '/api/reflections' && req.method === 'POST') {
      const body = await readBody(req);
      const comment = (body.comment || '').toString().trim();
      if (!comment) {
        return sendJSON(res, 400, { error: 'comment is required' });
      }
      const now = new Date();
      const weekKey = getWeekKey(now);
      const data = loadData();
      let reflection = data.reflections.find((r) => r.weekKey === weekKey);
      if (reflection) {
        reflection.comment = comment;
        reflection.updatedAt = now.toISOString();
      } else {
        reflection = {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          weekKey,
          comment,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
        data.reflections.unshift(reflection);
      }
      saveData(data);
      return sendJSON(res, 201, reflection);
    }

    if (req.method === 'GET') {
      return serveStatic(req, res, pathname);
    }

    sendJSON(res, 404, { error: 'not found' });
  } catch (err) {
    sendJSON(res, 500, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`秘書アプリが起動しました: http://localhost:${PORT}`);
});
