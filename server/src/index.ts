/**
 * Cloudflare Workers + D1 Async Shared-World API for "5 Minutes Life"
 * Endpoints:
 *   GET  /api/world/market       - Daily shared global market pulse
 *   GET  /api/leaderboard        - Top 50 global dynasties
 *   POST /api/leaderboard/sync   - Upsert player dynasty stats
 *   GET  /api/matches            - Latest 30 cross-server marriage listings
 *   POST /api/matches            - Publish adult unmarried child for cross-dynasty marriage
 */

export interface Env {
  DB: D1Database;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

function seededRand(seedStr: string): () => number {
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // 0. Health Check & Live Stats
    if (url.pathname === '/api/health' && request.method === 'GET') {
      const [dynRow, matchRow] = await Promise.all([
        env.DB.prepare('SELECT COUNT(*) as cnt FROM dynasties_leaderboard').first<{ cnt: number }>(),
        env.DB.prepare('SELECT COUNT(*) as cnt FROM match_pool').first<{ cnt: number }>(),
      ]);
      return json({
        ok: true,
        dynasties: dynRow?.cnt ?? 0,
        matches: matchRow?.cnt ?? 0,
        ts: Date.now(),
      });
    }

    // 1. Daily Shared World Market Pulse
    if (url.pathname === '/api/world/market' && request.method === 'GET') {
      const now = new Date();
      const dateKey = now.toISOString().slice(0, 10);
      const rng = seededRand(`cf-world-market-${dateKey}`);
      const techStockTrend = Math.round((-0.12 + rng() * 0.36) * 100) / 100;
      const realEstateTrend = Math.round((-0.03 + rng() * 0.12) * 100) / 100;
      const tradeBoom = Math.round((-0.05 + rng() * 0.22) * 100) / 100;

      const countRow = await env.DB.prepare('SELECT COUNT(*) as cnt FROM dynasties_leaderboard').first<{ cnt: number }>();
      const headline =
        techStockTrend > 0.14
          ? '全球科技与人工智能板块强势爆发，初创公司估值普遍大涨'
          : realEstateTrend > 0.05
            ? '核心都会区楼市回暖，学区房与商业租金收益走高'
            : tradeBoom > 0.09
              ? '全球海运与跨境电商订单激增，商贸企业迎来丰收年'
              : '全球经济温和震荡，稳健实体门店与保本理财备受青睐';

      return json({
        dateKey,
        techStockTrend,
        realEstateTrend,
        tradeBoom,
        headline,
        source: 'cloud',
        globalStats: {
          totalLivesToday: 12000 + (countRow?.cnt ?? 0) * 15,
          startupSurvivalPct: 18 + Math.floor(rng() * 14),
          homeOwnershipBy30Pct: 24 + Math.floor(rng() * 15),
        },
      });
    }

    // 2. Global Leaderboard
    if (url.pathname === '/api/leaderboard' && request.method === 'GET') {
      const { results } = await env.DB.prepare(
        `SELECT dynasty_code as dynastyCode, dynasty_name as dynastyName, player_name as playerName,
                country_flag as countryFlag, generations, net_worth as netWorth,
                businesses_count as businessesCount, longest_age as longestAge, prestige
         FROM dynasties_leaderboard
         ORDER BY net_worth DESC
         LIMIT 50`
      ).all();
      return json(results ?? []);
    }

    if (url.pathname === '/api/leaderboard/sync' && request.method === 'POST') {
      const body = (await request.json()) as Record<string, unknown>;
      if (!body.dynastyCode || !body.playerId) {
        return json({ ok: false, error: 'Missing dynastyCode or playerId' }, 400);
      }
      await env.DB.prepare(
        `INSERT INTO dynasties_leaderboard
         (dynasty_code, player_id, dynasty_name, player_name, country_flag, generations, net_worth, businesses_count, longest_age, prestige, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
         ON CONFLICT(dynasty_code) DO UPDATE SET
           dynasty_name = excluded.dynasty_name,
           player_name = excluded.player_name,
           country_flag = excluded.country_flag,
           generations = MAX(dynasties_leaderboard.generations, excluded.generations),
           net_worth = excluded.net_worth,
           businesses_count = excluded.businesses_count,
           longest_age = MAX(dynasties_leaderboard.longest_age, excluded.longest_age),
           prestige = MAX(dynasties_leaderboard.prestige, excluded.prestige),
           updated_at = excluded.updated_at`
      )
        .bind(
          String(body.dynastyCode),
          String(body.playerId),
          String(body.dynastyName ?? '无名世家'),
          String(body.playerName ?? '旅人'),
          String(body.countryFlag ?? '🌍'),
          Number(body.generations ?? 1),
          Number(body.netWorth ?? 0),
          Number(body.businessesCount ?? 0),
          Number(body.longestAge ?? 0),
          Number(body.prestige ?? 100),
          Date.now()
        )
        .run();
      return json({ ok: true });
    }

    // 3. Cross-Server Matchmaking Pool
    if (url.pathname === '/api/matches' && request.method === 'GET') {
      const { results } = await env.DB.prepare(
        `SELECT id, child_name as childName, sex, age, occupation, appearance, personality,
                family_quintile as familyQuintile, dynasty_name as dynastyName, dynasty_code as dynastyCode,
                country_name as countryName, country_flag as countryFlag, talent_score as talentScore,
                published_at as publishedAt
         FROM match_pool
         ORDER BY published_at DESC
         LIMIT 30`
      ).all();
      return json(results ?? []);
    }

    if (url.pathname === '/api/matches' && request.method === 'POST') {
      const b = (await request.json()) as Record<string, unknown>;
      if (!b.id || !b.childName || !b.dynastyCode) {
        return json({ ok: false, error: 'Missing required fields' }, 400);
      }
      await env.DB.prepare(
        `INSERT OR REPLACE INTO match_pool
         (id, child_name, sex, age, occupation, appearance, personality, family_quintile,
          dynasty_name, dynasty_code, country_name, country_flag, talent_score, published_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`
      )
        .bind(
          String(b.id),
          String(b.childName),
          String(b.sex ?? 'F'),
          Number(b.age ?? 22),
          String(b.occupation ?? '家族新锐'),
          Number(b.appearance ?? 75),
          String(b.personality ?? '家教良好'),
          Number(b.familyQuintile ?? 3),
          String(b.dynastyName ?? '无名世家'),
          String(b.dynastyCode),
          String(b.countryName ?? '未知'),
          String(b.countryFlag ?? '🌍'),
          Number(b.talentScore ?? 75),
          Date.now()
        )
        .run();
      return json({ ok: true });
    }

    if (url.pathname.startsWith('/api/matches/') && request.method === 'DELETE') {
      const matchId = decodeURIComponent(url.pathname.slice('/api/matches/'.length));
      if (!matchId) return json({ ok: false, error: 'Missing match id' }, 400);
      await env.DB.prepare('DELETE FROM match_pool WHERE id = ?1').bind(matchId).run();
      return json({ ok: true });
    }

    return json({ ok: false, error: 'Not Found' }, 404);
  },
};
