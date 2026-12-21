# 生产部署指南（含用户注册、Steam OpenID 与社区创意工坊）

## 1. 推荐最小成本上线架构
- **前端 Web 工作台 (`apps/web`)**：直接接入 **Vercel / Cloudflare Pages**（免费、全球 CDN），构建命令 `pnpm build:web`，输出目录 `apps/web/dist`，并将 `/api/*` 反向代理到后端域名。
- **后端 API + 数据库 (`docker-compose.yml`)**：1 台 2C4G / 4C8G 云服务器，一键运行 `PostgreSQL 16 + Redis 7 + FastAPI (内置 FFmpeg & gifsicle)`。

## 2. 一键启动生产后端
```bash
cp .env.example .env
# 编辑 .env，设置强密码、JWT_SECRET、PUBLIC_WEB_URL 与 PUBLIC_API_URL
docker compose up -d --build
```

## 3. 账号与安全说明
- **邮箱注册登录**：密码采用 `scrypt` 随机盐哈希，JWT HS256 鉴权。
- **Steam OpenID 2.0 一键登录**：访问 `/api/auth/steam/login` 自动跳转官方 Steam OpenID 授权，回调经 `check_authentication` 服务端验签，零密码托管。
- **本地开发零配置**：不设置 `DATABASE_URL` 时自动回退到 `apps/api/data/steam_diy.db`（SQLite），无需装 PostgreSQL 即可完整体验注册、登录、发布社区主题与点赞。
