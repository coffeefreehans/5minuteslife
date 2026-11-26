# 5 Minutes Life · Cloudflare Workers + D1 Async World Backend

Zero-ops serverless backend powering global leaderboards, cross-server child matchmaking, and shared daily market pulses.

## Quick Deploy

```bash
cd server
npx wrangler d1 create 5minuteslife_world
# Copy the returned database_id into wrangler.toml
npx wrangler d1 execute 5minuteslife_world --remote --file=./schema.sql
npx wrangler deploy
```

Then set `VITE_ONLINE_API_URL=https://5minuteslife-world-api.<your-subdomain>.workers.dev` in `game/.env` or paste the URL directly inside the game's **⚡ 生活大厅 → 🌐 异步大世界 → 云联机配置**.
