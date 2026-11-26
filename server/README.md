# 5 Minutes Life · 官方统一服务器（前后端一体化 Docker 部署）

所有 Web、Android APK、iOS 客户端统一连接同一个官方服务器：**`https://5minlife.followaigc.com`**。
玩家端不暴露任何开发者 API 地址配置项，断网时自动降级本地镜像模式。

## 生产环境架构（VPS `45.205.28.210`）

- **运行模式**：独立 Docker 容器 `5minlife-app`（`node:22-alpine`），零外部 npm 依赖，单进程同时提供：
  - 前端静态站点托管（`/app/public` ← `game/dist`，`/assets/*` 长缓存，`index.html` 禁缓存）
  - 全服多人共享 API（`/api/health`、`/api/world/market`、`/api/leaderboard`、`/api/matches` 等，响应头 `Cache-Control: no-store`）
  - 原子落盘持久化数据（`/opt/5minlife/data/world-db.json`）
- **网络接入**：加入边缘 Nginx（`exportai-nginx`）所在的外部 Docker 网络 `geo-net`，不占用宿主机端口。
- **反代与 HTTPS**：
  - 边缘配置：`/opt/exportai/nginx/conf.d/5minlife.followaigc.com.conf` → `proxy_pass http://5minlife-app:8787`
  - SSL 证书：Let's Encrypt（`/etc/letsencrypt/live/5minlife.followaigc.com/`，webroot 自动续期）
  - DNS：Cloudflare `A` 记录 `5minlife.followaigc.com → 45.205.28.210`（橙云代理开启）

## 日常更新发布步骤

```bash
# 1. 本地构建前端
cd game && npx tsc --noEmit && npm run build

# 2. 打包 node-server.mjs + game/dist 上传至服务器并重启容器
# （数据卷 /opt/5minlife/data 会完整保留）
ssh -p 2223 -i ~/.ssh/frd-deploy root@45.205.28.210 \
  "docker compose -f /opt/5minlife/compose.yml restart"
```

## 常用运维命令

```bash
ssh -p 2223 -i ~/.ssh/frd-deploy root@45.205.28.210
docker ps | grep 5minlife-app
docker logs --tail 50 5minlife-app
curl -s https://5minlife.followaigc.com/api/health
```
