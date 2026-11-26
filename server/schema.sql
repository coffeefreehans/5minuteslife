-- Cloudflare D1 (SQLite) Schema for 5 Minutes Life Async Shared-World Multiplayer

CREATE TABLE IF NOT EXISTS dynasties_leaderboard (
  dynasty_code TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  dynasty_name TEXT NOT NULL,
  player_name TEXT NOT NULL,
  country_flag TEXT NOT NULL DEFAULT '🌍',
  generations INTEGER NOT NULL DEFAULT 1,
  net_worth INTEGER NOT NULL DEFAULT 0,
  businesses_count INTEGER NOT NULL DEFAULT 0,
  longest_age INTEGER NOT NULL DEFAULT 0,
  prestige INTEGER NOT NULL DEFAULT 100,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_networth ON dynasties_leaderboard (net_worth DESC);

CREATE TABLE IF NOT EXISTS match_pool (
  id TEXT PRIMARY KEY,
  child_name TEXT NOT NULL,
  sex TEXT NOT NULL,
  age INTEGER NOT NULL,
  occupation TEXT NOT NULL,
  appearance INTEGER NOT NULL,
  personality TEXT NOT NULL,
  family_quintile INTEGER NOT NULL,
  dynasty_name TEXT NOT NULL,
  dynasty_code TEXT NOT NULL,
  country_name TEXT NOT NULL,
  country_flag TEXT NOT NULL,
  talent_score INTEGER NOT NULL,
  published_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_match_published ON match_pool (published_at DESC);
