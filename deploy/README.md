# 部署与运维（feestate.com）

对应方案 `PLAN-v3.1.md` 附录 A。架构：

```text
本地改代码 ── git push ──▶ Git 远程（私有仓库）
                              │  服务器 update.sh：git fetch → ff-only → 构建 → 切换 → 冒烟
                              ▼
Cloudflare（Full strict）──443──▶ 宿主机 nginx（server_name feestate.com，Origin 证书）
                                       │ proxy_pass http://127.0.0.1:18080
                                       ▼
                         容器 feestate-web（nginx-unprivileged :8080，服务 out/）
                                       │ /api/ → 127.0.0.1:18081
                                       ▼
                         容器 feestate-api（Node 26 :8787，SQLite 数据卷）
```

**硬约束：不影响这台机器上的其他站点。** 脚本只新增一个 nginx 配置文件（Debian 系再加一个软链）、一个证书目录；只 `reload` 不 `restart`；不改 `nginx.conf`、不代装或重启 Docker、不改防火墙和 SELinux、不做全局 prune。

## 验证状态（如实记录）

| 项目 | 状态 |
|---|---|
| 脚本逻辑（预检、证书校验与粘贴、配置渲染、端口冲突、双服务失败回滚、卸载及数据卷保留、真实 IP 与 AOP 开关） | 已用桩程序测试，`bash deploy/tests/run.sh` 133 项通过 |
| `Dockerfile` / `server/Dockerfile` / `docker-compose.yml` | **未实际构建**：开发机没有 Docker；`node:26-alpine` 中的 `node:sqlite` 尚未实测 |
| `deploy/nginx/container.conf`、宿主机模板 | **未用真实 nginx 跑过** `nginx -t` 和请求级检查；`/api/` 反代、真实 IP、AOP 仅经桩测试 |
| API 测试 | `cd server && npm test` 在本地 35 项通过，使用假 Stripe 与假邮件服务；未调用真实外部服务 |
| 真实 Stripe 支付、webhook 与 Resend 投递 | 未验证 |
| 真实服务器（系统、nginx 布局、内存、SELinux、Docker） | 未验证，先跑 `install.sh --check` |
| shellcheck | 开发机未安装，未跑 |

所以第一次上服务器务必按下面的顺序来，`--check` 先行。

## 首次安装

Day 0（Cloudflare，手动）：

1. 域名 NS 切到 Cloudflare（生效有延迟，先做）。
2. SSL/TLS → Origin Server → Create Certificate，主机名填 `feestate.com` 和 `*.feestate.com`。私钥只显示一次，存进密码管理器，不要放仓库、不要贴聊天。

服务器上：

```bash
# 1. 以部署用户克隆到 /opt/feestate（只读 deploy key，见下文）
git clone git@github-feestate:<owner>/feestate.git /opt/feestate
cd /opt/feestate
cp .env.example .env        # 按需修改；.env 不入库

# 2. 只读预检：什么都不改，列出问题与会被继承的 nginx 全局指令
sudo ./deploy/install.sh --check

# 3. 正式安装：无证书时会提示粘贴证书与私钥（私钥不回显）
sudo ./deploy/install.sh
```

也可以非交互提供证书：`sudo ./deploy/install.sh --cert-file origin.pem --key-file origin.key`。

安装过程：预检 → 证书检查/粘贴 → 渲染 nginx 配置并 `nginx -t` + reload → 以部署用户跑一次 `update.sh` → 经本机 nginx 端到端验证 → 对比安装前后其他站点（配置哈希、文件 mtime、nginx master PID、各站点状态码与证书指纹）。

安装成功后再做 Cloudflare 的后半段：

4. DNS：`feestate.com` A 记录指向源站（代理开启）；`www` CNAME 到 `feestate.com`（代理开启）。
5. SSL/TLS 模式设为 **Full (strict)**（必须在源站证书就位之后，否则 526）。
6. Always Use HTTPS 开；最低 TLS 1.2；Rocket Loader 关；Browser Cache TTL 选 Respect Existing Headers；HSTS 先不开。
7. `curl -I https://feestate.com/il/` 应返回 200 并带 `cf-ray` 头。

## 日常发布

```bash
# 本地
npm test && npm run build
git push

# 服务器（部署用户，不是 root）
/opt/feestate/deploy/update.sh
```

`update.sh` 先构建 web 与 api 两个同一短 SHA 镜像，再一起切换；任一容器健康检查或冒烟失败都把两个容器换回旧标签，并把检出恢复到原提交。SQLite 数据卷不会随发布或回滚删除。它不碰宿主机 nginx。

| 命令 | 作用 |
|---|---|
| `update.sh` | 拉取、快进、构建、切换、冒烟 |
| `update.sh --ref <sha\|tag>` | 发布指定提交 |
| `update.sh --rollback` | 回到上一个版本 |
| `update.sh --no-build --ref <sha>` | 使用 `docker load` 进来的镜像（服务器内存不够构建时） |
| `update.sh --discard-local` | 先丢弃服务器检出里的本地改动 |
| `update.sh --force` | 已是最新也重新构建并发布 |

服务器内存不够时的备选：

```bash
# 本地
FEESTATE_TAG=$(git rev-parse --short=12 HEAD) docker compose build
docker save feestate-web:$(git rev-parse --short=12 HEAD) feestate-api:$(git rev-parse --short=12 HEAD) | ssh <host> docker load
ssh <host> /opt/feestate/deploy/update.sh --no-build --ref $(git rev-parse HEAD)
```

web 冒烟清单在 `deploy/smoke.txt`，API 清单在 `deploy/smoke-api.txt`，每行「路径 期望状态码」；API 通过本机 `FEESTATE_API_PORT` 请求 `/api/health` 和 `/api/config`。

## 管理后台、GA4 与法条监控

在 Cloudflare Zero Trust 建 Access 自托管应用，保护 `/admin*` 和 `/api/admin/*`，策略只允许店主邮箱。把 team domain（例如 `team.cloudflareaccess.com`）和应用 AUD 分别填入 `.env` 的 `CF_ACCESS_TEAM_DOMAIN`、`CF_ACCESS_AUD`；可用 `ADMIN_EMAILS` 增加服务端邮箱白名单。后端会独立验证 Access JWT；缺少任一配置时管理 API 全部返回 404。

在 Google Cloud 创建用于 GA4 Data API 的服务账号，把该账号加入 GA4 属性并授予 **Viewer**，填写 `GA4_PROPERTY_ID`。将服务账号 JSON 上传到宿主机的检出目录 `/opt/feestate` 之外，再执行以下命令。把 `<上传的json>` 替换为上传文件的实际路径。

```bash
sudo install -d -m 700 -o root -g root /etc/feestate
sudo install -m 400 -o 1000 -g 1000 <上传的json> /etc/feestate/ga4.json
```

密钥放在 `/etc/feestate`，可以避免未跟踪文件阻止 `update.sh` 部署、被 `--discard-local` 清理，或被 web 镜像的 `COPY . .` 复制到构建层。Compose 将单个文件只读挂载到容器内。API 以 `node`（UID 1000）运行，因此文件属主设为 1000，权限设为 `400`。容器从挂载点读取文件，无需遍历宿主机目录，`/etc/feestate` 可保持 root 所有、权限 `700`。

启动 API 容器前，在服务器 `.env` 填入以下两项。

```dotenv
GA4_CREDENTIALS_HOST_PATH=/etc/feestate/ga4.json
GA4_CREDENTIALS_FILE=/run/secrets/ga4.json
```

在同一个 Google Cloud 项目启用 **Google Search Console API**。由属性所有者在 Search Console 选择目标属性，打开「设置 → 用户和权限 → 添加用户」，输入上述 JSON 中的 `client_email`，授予可查看搜索效果的权限。在服务器 `.env` 填写 `GSC_SITE_URL`，域名属性填 `sc-domain:feestate.com`，网址前缀属性填已验证且以 `/` 结尾的完整前缀，例如 `https://feestate.com/`。使用 Search Console 中的原始值。只启用 Search Console 时也按上述方式挂载同一份服务账号 JSON，`GA4_PROPERTY_ID` 可留空。

在 Bing Webmaster Tools 添加并验证站点，在「设置 → API 访问 → API 密钥」生成密钥。在服务器 `.env` 填写 `BING_WEBMASTER_API_KEY`，并把已验证的完整站点地址填入 `BING_SITE_URL`。从部署目录执行 `docker compose up -d --no-deps api` 使新环境生效，打开管理后台的页面选题查看两个来源是否返回数据。

要采集 AI 引用，在服务器 `/opt/feestate/.env` 填写要启用的引擎密钥 `PERPLEXITY_API_KEY`、`OPENAI_API_KEY` 或 `GEMINI_API_KEY`。全部留空即可停用。可用 `AI_CITATIONS_PERPLEXITY_MODEL`、`AI_CITATIONS_OPENAI_MODEL` 和 `AI_CITATIONS_GEMINI_MODEL` 分别指定支持网页搜索的模型。留空时依次使用 `sonar`、`gpt-6-luna` 和 `gemini-3.1-flash-lite`。默认直连 OpenAI。如使用支持 Responses API 网页搜索的中转服务，将 `AI_CITATIONS_OPENAI_BASE_URL` 设为其 HTTPS 基础地址（例如 `https://relay.example/v1`），`OPENAI_API_KEY` 填中转服务的密钥，`AI_CITATIONS_OPENAI_MODEL` 填该服务提供的模型。在 `/opt/feestate` 执行 `docker compose up -d --no-deps api` 使配置生效。

打开 `/admin/` 的 **AI citations** 查看引擎配置、运行进度、引用页面和逐题回答。API 启动约 5 分钟后检查是否到期，此后每小时检查一次。每轮向每个启用的引擎询问题库中的所有问题，自动采集间隔为 7 天。手动运行同样产生供应商费用，距上次非中断运行至少需 20 小时。

IndexNow 会在 API 启动约 60 秒后读取站点地图，之后每天检查一次，也可通过管理接口手动触发。首次提交本站网址，之后仅在网址新增或 `lastmod` 变化时通知 Bing 等参与引擎。Google 不支持 IndexNow，继续通过站点地图发现页面。Compose 默认使用仓库自带的验证键。换键时，将 `.env` 的 `INDEXNOW_KEY` 设为新值，把 `public/<旧键>.txt` 改名为 `public/<新键>.txt`，文件内只写新键，然后重新构建并部署网站、重新创建 API 容器。

如需法条变更提醒，填写 `MONITOR_ALERT_EMAIL`；每日检查时间由 `MONITOR_HOUR_UTC` 指定，默认 14 UTC。需要已配置的 Resend 发件人及密钥才能发告警。首次检查建立基线，不发送变更邮件；后台可手动检查并审阅事件。管理设置首次由环境变量播种，此后数据库为准。

## 支付配置与数据

把 `/opt/feestate/.env` 设为 `chmod 600 /opt/feestate/.env`。`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` 和 `NEXT_PUBLIC_API_BASE=/api` 是公开构建值；`STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`、`LICENSE_SIGNING_SECRET`、`RESEND_API_KEY` 是服务端密钥，绝不可加 `NEXT_PUBLIC_` 前缀。JWT 签名密钥用 `openssl rand -hex 32` 生成并独立安全备份；丢失后旧 JWT 无法验证。`PRICE_PACK_CENTS=3900`、`PRICE_PORTFOLIO_CENTS=9900`、`PRODUCTS_ON_SALE=pack`、`CORS_ORIGINS=`、`TOKEN_TTL_DAYS=90` 配置在运行时传给 API。`FEESTATE_API_PORT=18081` 是宿主机回环端口。`TRUST_PROXY=1` 由 Compose 固定传入。

在 Stripe Dashboard 注册 webhook `https://feestate.com/api/webhooks/stripe`，订阅 `payment_intent.succeeded`、`charge.refunded`、`charge.dispute.created`。将 webhook signing secret 放入 `.env`。缺少 Stripe secret 时 API 仍提供健康与配置接口，但结账关闭。

在 Resend 创建**仅有发送权限**的 API key，验证发件域名，并把 Resend 要求的 SPF/DKIM 记录加到 Cloudflare DNS。把密钥填入 `RESEND_API_KEY`，已验证域名下的发件人填入 `MAIL_FROM`（如 `FeeState <access@feestate.com>`），`PUBLIC_SITE_URL=https://feestate.com`。购买后当前浏览器立即获授权；其他设备调用恢复接口，由邮件获得 30 分钟有效、一次性的链接。未配置 Resend 密钥时恢复接口返回 503。真实投递尚未验证。

使用 Cloudflare 时应设置 `FEESTATE_REAL_IP=1` 并运行 `sudo ./deploy/install.sh --refresh-nginx`。若启用了 Stripe 或 Resend 而未启用此项，nginx 会把 Cloudflare 边缘节点地址作为客户端地址传给 API；同一节点后的买家共享支付和恢复接口的 IP 限额。安装脚本会给出警告。仅启用 Stripe 而未启用 Resend 时，安装脚本也会警告买家无法在另一设备恢复购买。

SQLite 数据保存在命名卷 `feestate-data`。备份前短暂停止 API 写入，打包后再启动：

```bash
cd /opt/feestate
docker compose stop api
docker run --rm -v feestate-data:/data:ro -v "$PWD":/backup alpine tar -C /data -czf /backup/feestate-data-backup.tar.gz .
docker compose start api
```

备份包和 `LICENSE_SIGNING_SECRET` 请分开安全保存。恢复前先停止 API，核对目标卷与文件，并用备份覆盖该卷。按订单 ID 撤销购买：`node server/src/cli.js revoke <orderId>`；`node server/src/cli.js list [email]` 查询购买，默认遮盖邮箱，传 `--show-email` 才显示完整地址。

## 改了 nginx 模板之后

`update.sh` 发现模板变化只会提示。手动执行：

```bash
sudo ./deploy/install.sh --refresh-nginx
```

## 可选的源站加固

两个选项都默认关闭。设置写在服务器的 `/opt/feestate/.env`；每次修改后执行 `sudo ./deploy/install.sh --refresh-nginx`。开关只改本项目的 `feestate.com.conf`，不改 nginx 全局配置或其他站点文件。

| `.env` 变量 | 启用 | 关闭 |
|---|---|---|
| `FEESTATE_REAL_IP` | `FEESTATE_REAL_IP=1` | 删除该行或设为 `0`，再执行 `sudo ./deploy/install.sh --refresh-nginx` |
| `FEESTATE_AOP_CA` | `FEESTATE_AOP_CA=/etc/nginx/ssl/feestate.com/origin-pull-ca.pem` | 删除该行，再执行 `sudo ./deploy/install.sh --refresh-nginx` |

`FEESTATE_REAL_IP=1` 从仓库内 `deploy/nginx/cloudflare-ips.txt` 读取 Cloudflare 公布的 IPv4、IPv6 CIDR，在**本项目的三个 server 块内**写入 `set_real_ip_from` 和 `real_ip_header CF-Connecting-IP`。它只改变这些块中的访问日志客户端地址与 `$remote_addr`（包括传给容器的 `X-Real-IP`）；不会改变其他站点的地址识别。列表更新时先对照 [IPv4 公布页](https://www.cloudflare.com/ips-v4) 和 [IPv6 公布页](https://www.cloudflare.com/ips-v6) 重新核对，再刷新配置。即使宿主机没有 IPv6 监听，也保留 IPv6 信任段：CIDR 本身不创建监听口。

`FEESTATE_AOP_CA` 指向**已放在服务器上的、nginx 可读取的绝对路径**。它是验证 Cloudflare 到源站的**客户端证书**所用的 CA，不是 `origin.pem`（后者供 Cloudflare 验证源站）。使用全局 AOP 时，从 [Cloudflare 的 Global Authenticated Origin Pulls 指南](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/set-up/global/)下载其中的 authenticated origin pull PEM；若使用 zone 或 hostname 级自有客户端证书，则放置签发该客户端证书的 CA。脚本不会下载 CA。设置路径后脚本先检查文件存在且 `openssl` 能解析，失败以退出码 3 结束，部署文件不变；路径请使用无空格、无 nginx 配置特殊字符的绝对路径。

启用前先在 Cloudflare 侧为这个域名开启相匹配的 Authenticated Origin Pulls，确认 CA 与 Cloudflare 实际发送的客户端证书匹配，再刷新 nginx。CA 选错、Cloudflare 侧未开启或证书不匹配，会使 Cloudflare 到源站的请求失败，可能出现 4xx。关闭时删除 `.env` 中的 `FEESTATE_AOP_CA` 并刷新；CA 文件本身由管理员管理。两个 HTTPS server 块都会要求客户端证书，HTTP 跳转块不要求。全局 AOP 的客户端证书由 Cloudflare 账户共用；需要限定到自己的账户时应使用 zone 或 hostname 级自有证书。

## 持续集成

`.github/workflows/ci.yml` 在 push 和 pull request 上运行：根项目的 `npm ci`、`npm test`、`npx tsc --noEmit`、`npm run build`，服务端的 `cd server && npm ci && npm test`，部署桩测试，以及针对 `deploy/*.sh` 和 `deploy/tests/run.sh` 的 ShellCheck（warning 级）。CI 不部署，也不使用服务器密钥。

## 证书轮换

在 Cloudflare 生成新的 Origin 证书后重跑 `sudo ./deploy/install.sh`，选择不沿用现有证书并粘贴新的；或用 `--cert-file/--key-file`。旧文件会改名为 `*.bak.<时间戳>` 保留。`install.sh` 和 `update.sh` 都会在证书 30 天内到期时警告。

证书检查规则：

| 检查 | 不通过时 |
|---|---|
| 证书、私钥可解析；私钥未加密 | 拒绝 |
| 证书与私钥是一对（公钥 SHA-256 一致） | 拒绝 |
| SAN 含 `feestate.com`（只有 `*.feestate.com` 不算） | 拒绝 |
| 未过期 | 拒绝 |
| SAN 覆盖 `www.feestate.com` | 警告（www 会 526） |
| 30 天内到期 | 警告 |
| 签发方不是 Cloudflare | 警告 |

粘贴最多重试 3 次；任何一次失败都不会留下半截文件。

## Git 与 deploy key

服务器使用只读 deploy key，用专用 Host 别名隔离，不影响这台机器上的其他 SSH 配置：

```text
# ~/.ssh/config（部署用户）
Host github-feestate
    HostName github.com
    User git
    IdentityFile ~/.ssh/feestate_deploy
    IdentitiesOnly yes
```

`main` 即线上。服务器上不改代码；仓库里不允许出现证书、私钥、`.env`（`.gitignore` 已兜底）。

## 卸载

```bash
sudo ./deploy/uninstall.sh              # 移除 nginx 配置、容器、自家镜像
sudo ./deploy/uninstall.sh --purge-cert # 同时删除证书目录
sudo ./deploy/uninstall.sh --purge      # 再删除 /opt/feestate
sudo ./deploy/uninstall.sh --purge-data --yes # 另行确认后删除 SQLite 数据卷
```

默认保留 `feestate-data` 数据卷，即使使用 `--purge` 也是如此。删除数据卷必须显式加 `--purge-data`，并在终端单独输入 `DELETE DATA`；`--yes` 不跳过这项确认。

## 退出码

| 码 | 含义 |
|---|---|
| 0 | 成功，或已是最新 |
| 1 | 一般失败：构建、冒烟、工作区不干净（发布失败已自动回滚） |
| 2 | 前置条件不满足：缺 docker/nginx/git/openssl、权限、nginx 基线本身有错、内存或磁盘不足 |
| 3 | 证书问题：缺失且无法交互、连续 3 次校验失败 |
| 4 | 冲突：`server_name` 已被占用、端口被占用 |
| 5 | 我方配置导致 `nginx -t` 失败（已移除并复测） |

## 路径

| 项 | 位置 |
|---|---|
| 仓库 | `/opt/feestate`（属主为部署用户，该用户在 `docker` 组） |
| 主机私有配置 | `/opt/feestate/.env`、`/opt/feestate/.deploy/`（state、lock、deploy.log） |
| 证书 | `/etc/nginx/ssl/feestate.com/{origin.pem,origin.key}`（私钥 0600 root） |
| nginx 配置 | Debian 系 `sites-available/feestate.com.conf` + 软链；RHEL 系 `conf.d/feestate.com.conf` |
| nginx 日志 | `/var/log/nginx/feestate.{access,error}.log` |
| 容器 / 镜像 | `feestate-web`、`feestate-api` / 各自的 `<git 短 sha>` 镜像；`latest` 指向当前版本 |
| SQLite 数据卷 | `feestate-data`，默认卸载保留 |

## 服务器上的验收（T1–T9）

桩测试覆盖不了的部分，上线前在真机上过一遍：

- **T1** 全新安装后：`/il` → 301 → `/il/`（相对 Location，不带端口）；`/`、`/il/` 返回 200；不存在的路径返回 **404 状态码**；`_next/static/*` 只有一条 `Cache-Control: public, max-age=31536000, immutable`；HTML 为 `no-cache`；文本资源 gzip 生效；`http://` 与 `www.` 都 301 到 `https://feestate.com`。
- **T2** 重跑 `install.sh`：证书沿用、nginx 不 reload。
- **T6 / T7** 一次正常发布；一次故意让构建或冒烟失败，确认旧版本持续服务。
- **T8** `install.sh` 末尾的「Other sites: before vs after」必须显示 identical。
- **T9** 重启 Docker 或整机后两个容器自动恢复；`ss -ltn` 显示 18080 和 18081 都只监听 `127.0.0.1`。

## 排错

| 现象 | 先看 |
|---|---|
| 502 | `docker ps`、`docker logs feestate-web`、`docker logs feestate-api`；SELinux enforcing 时执行 `setsebool -P httpd_can_network_connect 1` |
| 526 | Cloudflare 是 Full (strict) 但源站证书不对或过期：重跑 `install.sh` |
| `update.sh` 报 another deploy is running | 确认没有发布在跑后删除 `.deploy/lock.d` |
| 构建被拒绝（内存不足） | 用上面的本地构建 + `--no-build` 流程 |

## 测试钩子（仅测试用，生产禁止设置）

`FEESTATE_TEST_MODE=1`、`NGINX_ROOT`、`CERT_DIR`、`FEESTATE_PASTE_SRC`、`NGINX_BIN`、`DOCKER_BIN`、`CURL_BIN`、`SS_BIN`、`FEESTATE_NGINX_TEMPLATE`。用法见 `deploy/tests/run.sh`。
