const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 8080;
const ROOT = __dirname;
const LOCAL_SECRETS_PATH = path.join(ROOT, 'local-secrets.json');

function loadLocalSecrets() {
  try {
    return JSON.parse(fs.readFileSync(LOCAL_SECRETS_PATH, 'utf8'));
  } catch (error) {
    return {};
  }
}

const LOCAL_SECRETS = loadLocalSecrets();
const OPENROUTER_BASE_URL = process.env.OPENROUTER_BASE_URL || LOCAL_SECRETS.openRouterBaseUrl || 'https://openrouter.ai/api/v1';
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || LOCAL_SECRETS.openRouterApiKey || '';
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || LOCAL_SECRETS.openRouterModel || 'deepseek/deepseek-v3.2';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8'
};

function send(res, status, data, type='text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store'
  });
  res.end(data);
}

function sendJson(res, status, payload) {
  send(res, status, JSON.stringify(payload), 'application/json; charset=utf-8');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function buildHorseSystemPrompt() {
  return [
    '你是第一人称驯马游戏里的烈马行为导演。',
    '你要输出下一步动作决策，并生成一句短促、有压迫感的旁白。',
    '必须只返回 JSON，不要返回 markdown，不要解释。',
    '允许的 moveId 只有：head_left, head_right, rear_up, rush_forward, heavy_stomp, wild_breath, fake_peace。',
    '旁白 line 必须是简体中文，不超过 28 个字。',
    'mood 用 2 到 6 个字概括当前情绪。',
    'reason 用一句中文解释为什么现在选这个动作，不超过 20 个字。',
    '如果玩家连续失误，动作可以更激进；如果玩家连续成功，可以试探、假动作或换节奏。',
    '输出格式：{"moveId":"...","line":"...","mood":"...","reason":"..."}'
  ].join('\n');
}

function buildEncounterNarrationPrompt() {
  return [
    '你是第一人称驯马游戏的遭遇页文案导演。',
    '根据马匹资料，输出一段开场介绍和一句挑战提示。',
    '必须只返回 JSON，不要返回 markdown，不要解释。',
    'summary 用简体中文，2 到 3 句，总长度不超过 90 个字，要有画面感和性格感。',
    'challengeLine 用简体中文 1 句，不超过 36 个字，要强调本局目标或风险。',
    '输出格式：{"summary":"...","challengeLine":"..."}'
  ].join('\n');
}

function buildResultNarrationPrompt() {
  return [
    '你是第一人称驯马游戏的结算战报导演。',
    '根据本局结果，输出一段战报总结。',
    '必须只返回 JSON，不要返回 markdown，不要解释。',
    'summary 用简体中文 2 句，不超过 90 个字，要像结算页主描述。',
    'review 用简体中文 2 到 4 句，不超过 140 个字，要总结关键阶段、表现和结果。',
    '输出格式：{"summary":"...","review":"..."}'
  ].join('\n');
}

function normalizeDecision(raw) {
  const allowedMoveIds = new Set([
    'head_left',
    'head_right',
    'rear_up',
    'rush_forward',
    'heavy_stomp',
    'wild_breath',
    'fake_peace'
  ]);
  if (!raw || typeof raw !== 'object') return null;
  if (!allowedMoveIds.has(raw.moveId)) return null;
  return {
    moveId: raw.moveId,
    line: typeof raw.line === 'string' && raw.line.trim() ? raw.line.trim().slice(0, 60) : '',
    mood: typeof raw.mood === 'string' && raw.mood.trim() ? raw.mood.trim().slice(0, 20) : '',
    reason: typeof raw.reason === 'string' && raw.reason.trim() ? raw.reason.trim().slice(0, 40) : ''
  };
}

function normalizeNarration(raw, mode) {
  if (!raw || typeof raw !== 'object') return null;
  if (mode === 'encounter') {
    if (!raw.summary || !raw.challengeLine) return null;
    return {
      summary: String(raw.summary).trim().slice(0, 140),
      challengeLine: String(raw.challengeLine).trim().slice(0, 80)
    };
  }
  if (mode === 'result') {
    if (!raw.summary || !raw.review) return null;
    return {
      summary: String(raw.summary).trim().slice(0, 140),
      review: String(raw.review).trim().slice(0, 220)
    };
  }
  return null;
}

async function requestHorseDecision(payload) {
  if (!OPENROUTER_API_KEY) {
    throw new Error('Missing OpenRouter API key');
  }

  const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:8080',
      'X-Title': 'Wild Horse Pose Game'
    },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      temperature: 0.9,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: buildHorseSystemPrompt() },
        {
          role: 'user',
          content: JSON.stringify(payload)
        }
      ]
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `OpenRouter error ${response.status}`;
    throw new Error(message);
  }

  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Empty model response');
  }

  const parsed = JSON.parse(content);
  const decision = normalizeDecision(parsed);
  if (!decision) {
    throw new Error('Invalid decision payload');
  }
  return decision;
}

async function requestHorseNarration(payload) {
  if (!OPENROUTER_API_KEY) {
    throw new Error('Missing OpenRouter API key');
  }

  const mode = payload?.mode;
  const systemPrompt = mode === 'encounter'
    ? buildEncounterNarrationPrompt()
    : mode === 'result'
      ? buildResultNarrationPrompt()
      : null;

  if (!systemPrompt) {
    throw new Error('Unsupported narration mode');
  }

  const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:8080',
      'X-Title': 'Wild Horse Pose Game'
    },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      temperature: 0.95,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: JSON.stringify(payload)
        }
      ]
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `OpenRouter error ${response.status}`;
    throw new Error(message);
  }

  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Empty model response');
  }

  const parsed = JSON.parse(content);
  const narration = normalizeNarration(parsed, mode);
  if (!narration) {
    throw new Error('Invalid narration payload');
  }
  return narration;
}

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url);
  let pathname = decodeURIComponent(parsed.pathname || '/');

  if (pathname === '/api/horse-decision' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => requestHorseDecision(body))
      .then((decision) => {
        sendJson(res, 200, {
          ok: true,
          provider: 'openrouter',
          model: OPENROUTER_MODEL,
          decision
        });
      })
      .catch((error) => {
        console.error('Horse decision failed:', error.message);
        sendJson(res, 500, {
          ok: false,
          error: error.message
        });
      });
    return;
  }

  if (pathname === '/api/horse-narration' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => requestHorseNarration(body))
      .then((narration) => {
        sendJson(res, 200, {
          ok: true,
          provider: 'openrouter',
          model: OPENROUTER_MODEL,
          narration
        });
      })
      .catch((error) => {
        console.error('Horse narration failed:', error.message);
        sendJson(res, 500, {
          ok: false,
          error: error.message
        });
      });
    return;
  }

  if (pathname === '/') pathname = '/index.html';

  const safePath = path.normalize(path.join(ROOT, pathname));
  if (!safePath.startsWith(ROOT)) {
    return send(res, 403, 'Forbidden');
  }

  fs.stat(safePath, (err, stat) => {
    if (err) return send(res, 404, 'Not Found');
    const finalPath = stat.isDirectory() ? path.join(safePath, 'index.html') : safePath;
    fs.readFile(finalPath, (readErr, data) => {
      if (readErr) return send(res, 404, 'Not Found');
      const ext = path.extname(finalPath).toLowerCase();
      send(res, 200, data, MIME[ext] || 'application/octet-stream');
    });
  });
});

server.listen(PORT, () => {
  console.log(`Wild Horse Pose Game running at http://localhost:${PORT}`);
});
