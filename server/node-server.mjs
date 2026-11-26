/**
 * 5 Minutes Life · Self-Hosted Unified Official Server (Node.js 18+, Zero Native Dependencies)
 * Hosts BOTH:
 *   1. Unified Async Shared-World Multiplayer API (/api/*)
 *   2. Static Web Game Build (../game/dist or ./public) on the same port!
 *
 * Usage:
 *   PORT=8787 node node-server.mjs
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'world-db.json');

// Auto-detect built frontend directory (./public in Docker, or ../game/dist locally)
const STATIC_DIR = fs.existsSync(path.join(__dirname, 'public', 'index.html'))
  ? path.join(__dirname, 'public')
  : fs.existsSync(path.join(__dirname, '..', 'game', 'dist', 'index.html'))
    ? path.join(__dirname, '..', 'game', 'dist')
    : null;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

// ============================================================================
// PERSISTENT FILE-BACKED DATABASE (Atomic Write-Rename)
// ============================================================================
function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      return {
        leaderboard: parsed.leaderboard && typeof parsed.leaderboard === 'object' ? parsed.leaderboard : {},
        matches: Array.isArray(parsed.matches) ? parsed.matches : [],
        cards: parsed.cards && typeof parsed.cards === 'object' ? parsed.cards : {},
      };
    }
  } catch (err) {
    console.error('[DB] Failed to load existing db, starting fresh:', err.message);
  }
  return { leaderboard: {}, matches: [], cards: {} };
}

function normalizeShortCode(raw) {
  const clean = String(raw || '').trim().toUpperCase().replace(/^DY-/, '').replace(/[^A-Z0-9]/g, '');
  if (!clean) return '';
  return clean.slice(0, 8);
}

function migrateDbCodes(rawDb) {
  const nextLeaderboard = {};
  for (const [k, v] of Object.entries(rawDb.leaderboard || {})) {
    const code = normalizeShortCode(v?.dynastyCode || k);
    if (!code) continue;
    nextLeaderboard[code] = { ...v, dynastyCode: code };
  }
  const nextCards = {};
  for (const [k, v] of Object.entries(rawDb.cards || {})) {
    const code = normalizeShortCode(v?.dynastyCode || k);
    if (!code) continue;
    nextCards[code] = { ...v, dynastyCode: code };
  }
  const nextMatches = (rawDb.matches || []).map((m) => ({
    ...m,
    dynastyCode: normalizeShortCode(m.dynastyCode) || m.dynastyCode,
  }));
  return { leaderboard: nextLeaderboard, matches: nextMatches, cards: nextCards };
}

let db = migrateDbCodes(loadDb());

function saveDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

function seededRand(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sendJson(res, data, status = 200) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...CORS_HEADERS,
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 256 * 1024) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

// ============================================================================
// HTTP SERVER
// ============================================================================
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    // 0. Health Check
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, {
        ok: true,
        dynasties: Object.keys(db.leaderboard).length,
        matches: db.matches.length,
        ts: Date.now(),
      });
    }

    // 1. Daily Shared World Market Pulse
    if (pathname === '/api/world/market' && req.method === 'GET') {
      const dateKey = new Date().toISOString().slice(0, 10);
      const rng = seededRand(`official-world-market-${dateKey}`);
      const techStockTrend = Math.round((-0.12 + rng() * 0.36) * 100) / 100;
      const realEstateTrend = Math.round((-0.03 + rng() * 0.12) * 100) / 100;
      const tradeBoom = Math.round((-0.05 + rng() * 0.22) * 100) / 100;

      const headline =
        techStockTrend > 0.14
          ? '全球科技与人工智能板块强势爆发，初创公司估值普遍大涨'
          : realEstateTrend > 0.05
            ? '核心都会区楼市回暖，学区房与商业租金收益走高'
            : tradeBoom > 0.09
              ? '全球海运与跨境电商订单激增，商贸企业迎来丰收年'
              : '全球经济温和震荡，稳健实体门店与保本理财备受青睐';

      return sendJson(res, {
        dateKey,
        techStockTrend,
        realEstateTrend,
        tradeBoom,
        headline,
        source: 'cloud',
        globalStats: {
          totalLivesToday: 12000 + Object.keys(db.leaderboard).length * 15,
          startupSurvivalPct: 18 + Math.floor(rng() * 14),
          homeOwnershipBy30Pct: 24 + Math.floor(rng() * 15),
        },
      });
    }

    // 2. Global Dynasty Leaderboard
    if (pathname === '/api/leaderboard' && req.method === 'GET') {
      const entries = Object.values(db.leaderboard)
        .sort((a, b) => (b.netWorth || 0) - (a.netWorth || 0))
        .slice(0, 100);
      return sendJson(res, entries);
    }

    if (pathname === '/api/leaderboard/sync' && req.method === 'POST') {
      const b = await readJsonBody(req);
      if (!b.dynastyCode || !b.playerId) {
        return sendJson(res, { ok: false, error: 'Missing dynastyCode or playerId' }, 400);
      }
      const code = normalizeShortCode(b.dynastyCode);
      if (!code) {
        return sendJson(res, { ok: false, error: 'Invalid dynastyCode' }, 400);
      }
      const prev = db.leaderboard[code];
      db.leaderboard[code] = {
        dynastyCode: code,
        playerId: String(b.playerId).slice(0, 64),
        dynastyName: String(b.dynastyName || '无名世家').slice(0, 48),
        playerName: String(b.playerName || '旅人').slice(0, 32),
        countryFlag: String(b.countryFlag || '🌍').slice(0, 8),
        generations: Math.max(prev?.generations || 1, Number(b.generations) || 1),
        netWorth: Number(b.netWorth) || 0,
        businessesCount: Number(b.businessesCount) || 0,
        longestAge: Math.max(prev?.longestAge || 0, Number(b.longestAge) || 0),
        prestige: Math.max(prev?.prestige || 100, Number(b.prestige) || 100),
        updatedAt: Date.now(),
      };
      saveDb();
      return sendJson(res, { ok: true });
    }

    // 3. Cross-Server Matchmaking Pool
    if (pathname === '/api/matches' && req.method === 'GET') {
      const list = [...db.matches]
        .sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0))
        .slice(0, 40);
      return sendJson(res, list);
    }

    if (pathname === '/api/matches' && req.method === 'POST') {
      const b = await readJsonBody(req);
      if (!b.id || !b.childName || !b.dynastyCode) {
        return sendJson(res, { ok: false, error: 'Missing required fields' }, 400);
      }
      const record = {
        id: String(b.id).slice(0, 64),
        childName: String(b.childName).slice(0, 40),
        sex: b.sex === 'M' ? 'M' : 'F',
        age: Math.max(18, Math.min(80, Number(b.age) || 22)),
        occupation: String(b.occupation || '家族新锐').slice(0, 32),
        appearance: Math.max(1, Math.min(100, Number(b.appearance) || 75)),
        personality: String(b.personality || '家教良好').slice(0, 24),
        familyQuintile: Math.max(1, Math.min(5, Number(b.familyQuintile) || 3)),
        dynastyName: String(b.dynastyName || '无名世家').slice(0, 48),
        dynastyCode: normalizeShortCode(b.dynastyCode) || String(b.dynastyCode).slice(0, 8),
        countryName: String(b.countryName || '未知').slice(0, 32),
        countryFlag: String(b.countryFlag || '🌍').slice(0, 8),
        talentScore: Math.max(1, Math.min(100, Number(b.talentScore) || 75)),
        publishedAt: Date.now(),
      };
      db.matches = [record, ...db.matches.filter((m) => m.id !== record.id)].slice(0, 100);
      saveDb();
      return sendJson(res, { ok: true });
    }

    if (pathname.startsWith('/api/matches/') && req.method === 'DELETE') {
      const matchId = decodeURIComponent(pathname.slice('/api/matches/'.length));
      db.matches = db.matches.filter((m) => m.id !== matchId);
      saveDb();
      return sendJson(res, { ok: true });
    }

    // 4. Short Dynasty Share Cards (e.g. 8K4M2P)
    if (pathname === '/api/cards' && req.method === 'POST') {
      const b = await readJsonBody(req);
      const code = normalizeShortCode(b.dynastyCode);
      if (!code) {
        return sendJson(res, { ok: false, error: 'Missing dynastyCode' }, 400);
      }
      db.cards[code] = {
        dynastyCode: code,
        dynastyName: String(b.dynastyName || '无名世家').slice(0, 48),
        playerName: String(b.playerName || '旅人').slice(0, 32),
        countryName: String(b.countryName || '未知国度').slice(0, 32),
        countryFlag: String(b.countryFlag || '🌍').slice(0, 8),
        generations: Math.max(1, Number(b.generations) || 1),
        netWorth: Number(b.netWorth) || 0,
        topBusiness: b.topBusiness ? String(b.topBusiness).slice(0, 48) : undefined,
        topProperty: b.topProperty ? String(b.topProperty).slice(0, 48) : undefined,
        updatedAt: Date.now(),
      };
      saveDb();
      return sendJson(res, { ok: true, code });
    }

    if (pathname.startsWith('/api/cards/') && req.method === 'GET') {
      const rawCode = decodeURIComponent(pathname.slice('/api/cards/'.length));
      const code = normalizeShortCode(rawCode);
      if (!code) {
        return sendJson(res, { ok: false, error: '无效的名片码' }, 400);
      }
      const card = db.cards[code];
      if (card) {
        return sendJson(res, { ok: true, card });
      }
      const lb = db.leaderboard[code];
      if (lb) {
        return sendJson(res, {
          ok: true,
          card: {
            dynastyCode: lb.dynastyCode,
            dynastyName: lb.dynastyName,
            playerName: lb.playerName,
            countryName: '远方国度',
            countryFlag: lb.countryFlag || '🌍',
            generations: lb.generations || 1,
            netWorth: lb.netWorth || 0,
          },
        });
      }
      return sendJson(res, { ok: false, error: `未找到名片码 ${code}，请确认好友已进入平行世界同步` }, 404);
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, { ok: false, error: 'Not Found' }, 404);
    }

    // 4. Serve Built Web Game Static Files (Single-Server All-in-One!)
    if (STATIC_DIR) {
      let filePath = path.join(STATIC_DIR, pathname === '/' ? 'index.html' : pathname);
      if (!filePath.startsWith(STATIC_DIR)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(STATIC_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      const cacheControl =
        pathname.startsWith('/assets/') && ext !== '.html'
          ? 'public, max-age=31536000, immutable'
          : 'no-cache, no-store, must-revalidate';
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': cacheControl,
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    sendJson(res, { service: '5minuteslife-official-world-server', status: 'running' });
  } catch (err) {
    console.error('[Server Error]', err);
    sendJson(res, { ok: false, error: err.message || 'Internal Server Error' }, 500);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[5分钟人生 官方统一服务器] 运行中: http://${HOST}:${PORT}`);
  console.log(`[数据目录] ${DATA_DIR}`);
  console.log(`[静态网页托管] ${STATIC_DIR || '未检测到 game/dist（仅 API 模式）'}`);
});
