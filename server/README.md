# FeeState 支付与授权 API

服务运行在 Node 26，由仓库内的 `@site-kit/server@0.5.0` 提供 HTTP、SQLite、Stripe 和 Resend 接口。站点配置位于 `site.config.js`。浏览器通过同域 `/api/` 访问，SQLite 位于 `DATA_DIR/feestate.db`。购买后立即返回 JWT；其他设备通过购买邮箱获取 30 分钟有效、只可使用一次的恢复链接。数据库仅保存恢复令牌的 SHA-256 哈希。

## 本地运行

```bash
cd server
npm ci
DATA_DIR="$(mktemp -d)" LICENSE_SIGNING_SECRET="$(openssl rand -hex 32)" npm start
curl http://127.0.0.1:8787/api/health
```

未配置 `STRIPE_SECRET_KEY` 时结账关闭；未配置 `RESEND_API_KEY` 时邮箱恢复关闭。两者的开关状态在 `/api/config` 中分别为 `paymentsEnabled` 和 `restoreEnabled`，并与数据库中的运行时设置叠加。已有有效 JWT 仍可核验和刷新，只要数据库与签名密钥保留。设置在首次启动时从环境变量播种，此后以数据库为准。价格与限时优惠在后台设置；价格环境变量只提供初始值。

## 环境变量

| 变量 | 用途 / 默认值 |
|---|---|
| `PORT` | HTTP 端口，默认 `8787` |
| `DATA_DIR` | SQLite 目录，默认 `/data` |
| `STRIPE_SECRET_KEY` | Stripe 服务端密钥；空值关闭支付 |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook 验签密钥 |
| `STRIPE_PAYMENT_METHOD_CONFIGURATION` | 可选，Stripe 支付方式配置 ID，须为 `pmc_` 开头；设置后同时用于 `/api/config` 和创建 PaymentIntent |
| `LICENSE_SIGNING_SECRET` | JWT 签名密钥；启用支付或恢复时必填，至少 32 字符。用 `openssl rand -hex 32` 生成并备份 |
| `RESEND_API_KEY` | Resend 发信密钥；空值关闭恢复 |
| `MAIL_FROM` | 已验证域名的发件人；设置 `RESEND_API_KEY` 时必填 |
| `PUBLIC_SITE_URL` | 恢复链接使用的站点地址，默认 `https://feestate.com`；仅允许 HTTPS 或 HTTP localhost |
| `PRICE_PACK_CENTS` / `PRICE_PORTFOLIO_CENTS` | 美分价格，默认 `3900` / `9900` |
| `PRODUCTS_ON_SALE` | 在售商品 id，逗号分隔，默认 `pack`；可设为 `pack,portfolio`。未知 id 会被忽略并在启动时记录数量 |
| `LINK_WAITLIST_URL` / `LINK_ALERTS_URL` / `LINK_FEEDBACK_URL` | 首次播种相应链接。Compose 缺省回退到对应的 `NEXT_PUBLIC_*_URL` |
| `CORS_ORIGINS` | 允许的 Origin，逗号分隔；默认空 |
| `TRUST_PROXY` | 设 `1` 时使用 nginx 追加的最后一个 `X-Forwarded-For` 地址；仅在受控反代后使用 |
| `TOKEN_TTL_DAYS` | JWT 有效天数，默认 `90` |
| `CF_ACCESS_TEAM_DOMAIN` | Cloudflare Access team domain；未配置时所有管理 API 返回 404 |
| `CF_ACCESS_AUD` | Cloudflare Access 应用 AUD；未配置时所有管理 API 返回 404 |
| `ADMIN_EMAILS` | 可选，管理邮箱白名单，逗号分隔 |
| `ADMIN_SERVICE_TOKENS` | 可选，Cloudflare Access 服务令牌的 Client ID 清单，逗号分隔，用于 Hub |
| `SITE_RELEASE` | 清单里的镜像标签，Compose 从 `FEESTATE_TAG` 传入 |
| `GA4_PROPERTY_ID` | GA4 属性 ID；与凭据文件同时配置才启用流量数据 |
| `GA4_CREDENTIALS_FILE` | GA4 和 Search Console 共用的 Google 服务账号 JSON 在容器内的路径 |
| `GSC_SITE_URL` | Search Console 属性标识，例如 `sc-domain:feestate.com` 或 `https://feestate.com/`。与凭据路径同时配置时启用 |
| `BING_WEBMASTER_API_KEY` | Bing Webmaster Tools 的服务端 API 密钥 |
| `BING_SITE_URL` | Bing 已验证的站点地址，例如 `https://feestate.com/`。与 Bing 密钥同时配置时启用搜索和关键词数据 |
| `INDEXNOW_KEY` | IndexNow 站点验证键，8–128 个英文字母、数字或连字符。Compose 默认使用仓库中 `public/<key>.txt` 对应的键。独立运行 API 时，未配置有效键会停用提交。 |
| `PERPLEXITY_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` | 每个密钥启用对应引擎的 AI 引用采集。全部留空时停用采集 |
| `AI_CITATIONS_PERPLEXITY_MODEL` | 留空使用 `sonar`，通过同步 Sonar 接口搜索 |
| `AI_CITATIONS_OPENAI_MODEL` | 留空使用 `gpt-6-luna`，通过 Responses API 搜索 |
| `AI_CITATIONS_OPENAI_BASE_URL` | OpenAI 兼容接口的基础地址，留空或只填空白时使用 `https://api.openai.com/v1`。中转地址须为 HTTPS 绝对地址，可含版本路径，不可含用户名、密码、查询参数或片段。服务忽略末尾一个 `/` 后追加 `/responses`。地址无效时仅停用 OpenAI 引擎，启动时记录一次错误，日志省略地址。 |
| `AI_CITATIONS_GEMINI_MODEL` | 留空使用 `gemini-3.1-flash-lite`，通过 Google Search grounding 搜索 |
| `MONITOR_ALERT_EMAIL` | 可选，法条监控变更邮件收件人 |
| `MONITOR_HOUR_UTC` | 每日检查的 UTC 小时，默认 `14` |
| `BACKUP_HOUR_UTC` / `BACKUP_KEEP` | 每日本地备份的 UTC 小时及保留份数，默认 `2` / `14`，保留份数为 `0` 时关闭 |

服务端密钥不要加 `NEXT_PUBLIC_` 前缀。部署机 `/opt/feestate/.env` 应设为 `0600`。

## Stripe 与 Resend

在 Stripe Dashboard 创建 webhook endpoint `https://feestate.com/api/webhooks/stripe`，订阅 `payment_intent.succeeded`、`charge.refunded`、`charge.dispute.created`，将签名密钥写入 `STRIPE_WEBHOOK_SECRET`。

在 Resend 创建仅有**发送权限**的 API key；验证发件域名，把 Resend 提供的 SPF、DKIM 记录加到 Cloudflare DNS；把密钥写入 `RESEND_API_KEY`，把已验证域名下的发件人（例如 `FeeState <access@feestate.com>`）写入 `MAIL_FROM`。设置 `PUBLIC_SITE_URL` 后，恢复邮件发送到 `/unlock/#restore=<token>`。真实 Resend 投递尚未验证。

在 Cloudflare 前使用时，设置 `FEESTATE_REAL_IP=1` 并运行 `sudo ./deploy/install.sh --refresh-nginx`。否则 API 会把同一个 Cloudflare 边缘节点后的买家视为同一 IP，共享请求限额。安装脚本会提示警告。

## 备份与撤销

site-kit 在 `DATA_DIR/backups/` 下保存 SQLite 一致性快照，并按 `BACKUP_KEEP` 清理旧份数。后台的 `GET /api/admin/ops` 查看备份状态，`POST /api/admin/ops/backup` 手动备份。

现有 v3 数据库的接管、演练和回滚见[迁移说明](../docs/site-kit-migration.md)。`/api/config` 的 Portfolio 开关位于 `site.flags.portfolioVisible`。迁移后的后台设置以 `flags` 读写开关，GA4 落地页指标位于每行的 `events`。法条监控沿用 `FeeState monitor` 邮件标题，抓取改用和竞品页相同的 `FeeStateBot (https://feestate.com)`。

生产环境先短暂停止 API 写入，再打包整个数据卷（含 WAL 文件）：

```bash
cd /opt/feestate
docker compose stop api
docker run --rm -v feestate-data:/data:ro -v "$PWD":/backup alpine tar -C /data -czf /backup/feestate-data-backup.tar.gz .
docker compose start api
```

备份时单独安全保存 `LICENSE_SIGNING_SECRET`。直接复制 WAL 模式下的单个 `feestate.db` 文件可能遗漏事务。

```bash
DATA_DIR=/path/to/data node server/cli.js list [email]
DATA_DIR=/path/to/data node server/cli.js list [email] --show-email
DATA_DIR=/path/to/data node server/cli.js revoke <orderId>
```

`list` 默认遮盖邮箱，支持按邮箱筛选（忽略大小写和前后空白），并显示撤权原因、退款金额及相关时间。后台或 CLI 的 `revoke` 只撤销已支付且仍有效的访问权，原 JWT 的下次查验会返回 403。需要退款时，请在 Stripe Dashboard 操作。

即使是部分退款，Stripe 退款 webhook 也会撤权，并记录累计退款额。争议 webhook 记录争议时间并撤权。旧订单中标记为 `legacy` 的撤权记录按 0 美分迁移，实际退款金额需在 Stripe Dashboard 核对。

销售报表分别按付款日统计毛额、按退款记录日统计退款额，两者之差为区间净额，可为负数。撤权和争议按各自的发生日期计数。累计与近十二个月的付款笔数仅供运营参考，不能用来判定销售税门槛。

## 验证状态

| 项目 | 状态 |
|---|---|
| FeeState 配置、结账报价、找回及监控邮件、v3 迁移与旧存储重开 | 本地测试使用替身和进程内 HTTP，覆盖含 WAL 的数据库副本 |
| 真实 Stripe 支付与 webhook | 未验证 |
| 真实 Resend 投递及域名验证 | 未验证 |
| Docker `node:26-alpine` 构建与运行 | 未验证 |
