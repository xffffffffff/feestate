# 静态站点与 API 部署

<!-- 本模板源自 FeeState。 -->

```text
部署用户 → Git 远程 → update.sh → 同一版本的 web 与 api 镜像
                                        ↓ 健康检查、回环冒烟
浏览器 → Cloudflare → 宿主机 nginx（TLS，SITE_DOMAIN）
                         ├─ /api/ → 127.0.0.1:SITE_API_PORT → <slug>-api:8787 → <slug>-data
                         └─ /     → 127.0.0.1:SITE_PORT     → <slug>-web:8080 → out/
```

每站独占一个 Compose 项目、两个宿主机回环端口和一个 slug。宿主机 nginx 只增加 `<slug>.conf`，Debian 布局再加一个同名软链。证书放在 `/etc/nginx/ssl/<SITE_DOMAIN>/`。脚本只 reload nginx，保留现有 nginx.conf、Docker 服务、防火墙及 SELinux 设置。镜像清理按镜像名和 `com.<slug>.managed=true` 标签过滤，不做全局 prune。

## 拷入新站仓库

在 site-kit 的三个包各装好依赖后，用 `scripts/new-site.sh` 将示例、部署文件和打包产物生成到新建或空目录。默认启用 www，单独部署子域名时加 `--www 0`。

```bash
scripts/new-site.sh ../guides --slug guides --name "Guide Store" --domain guides.example.com --www 0
```

打包使用 Node.js、npm 和 rsync，在临时副本中运行包测试和构建。结账组件来自相邻的 `../stripe-pay-sheet` 仓库，也可用 `STRIPE_PAY_SHEET_TARBALL=/绝对路径/stripe-pay-sheet-0.1.0.tgz` 提供已打包版本。生成后，在新站根目录与 `server/` 各跑一次 `npm install`，执行 `git init -b main`，再从 `.env.example` 创建并填写 `.env`。示例有演示商品，中控台接入时清空演示商品（`products: []`）。

手工接入时在新站仓库根目录执行，`SITE_KIT` 指向 site-kit。

```bash
SITE_KIT=/Users/x/Documents/网站/site-kit
cp -R "$SITE_KIT/deploy" ./deploy
cp deploy/templates/Dockerfile ./Dockerfile
cp deploy/templates/server.Dockerfile ./server/Dockerfile
cp deploy/templates/docker-compose.yml ./docker-compose.yml
cp deploy/templates/.dockerignore ./.dockerignore
cp deploy/templates/.env.example ./.env.example
mkdir -p server/src
```

将 `/.env`、`/.env.production`、`/.deploy/` 加入新站的 `.gitignore`。把模板、上述五个目标文件及以下应用文件纳入版本控制。GA4 JSON、Origin 私钥、服务端秘密放在版本库之外。

- 根项目有 `package.json` 和 `package-lock.json`。Docker 构建依次执行 `npm ci`、`npm test`、`npm run build`，Next.js 使用 `output: 'export'` 生成 `out/`。在 `deploy/smoke.txt` 增加关键页面与预期状态码，每行一条。
- `server/` 包含 `package.json`、锁文件、`vendor/*.tgz`、`site.config.js`、`index.js`、`cli.js`。`package.json` 使用 `file:vendor/<包名>.tgz` 依赖 `@site-kit/server`。入口从包导入 `startServer` 并调用 `startServer(config)`；要加本站自己的接口时，在同一 HTTP 服务里先处理自己的路由，其余请求交给 site-kit 的 `createApp`。本站自己的模块放 `server/src/`，`server/Dockerfile` 会把整个目录拷进镜像，没有模块也要保留这个目录。CLI 调用 `runCli(config, process.argv.slice(2))`。
- API 以 `node` 用户运行 `node index.js`。Compose 挂载 `<slug>-data:/data` 并设置 `PORT=8787`、`DATA_DIR=/data`、`TRUST_PROXY=1`。库文件名取站点的 `dbFile`。

## 首次安装

1. **Cloudflare Day 0**。将域名 NS 切到 Cloudflare。在 SSL/TLS 的 Origin Server 为本站创建 Origin Certificate，并妥善保存证书和私钥。默认填写 `<SITE_DOMAIN>` 与 `*.<SITE_DOMAIN>`。`SITE_WWW=0` 时只需覆盖 `SITE_DOMAIN`，例如用 `windx.co.uk` 和 `*.windx.co.uk` 的证书覆盖 `centre.windx.co.uk`。
2. **准备宿主机**。使用已有且基线正常的 nginx、Docker Engine 和 Compose v2，准备 Git、curl、OpenSSL，以及能列出 TCP 监听端口的 ss 或 netstat。部署用户拥有检出目录和只读 Git 凭据，并有 docker 组权限（等同 root）。本机构建预检要求约 1.5 GiB 可用内存和 3 GiB 可用磁盘。

   常用做法是直接用登录用户（如 `ubuntu`）当部署用户：它拥有 `/opt/<slug>`、在 docker 组里、`~/.ssh` 里有本站专用的只读 deploy key（`~/.ssh/config` 用 Host 别名加 `IdentitiesOnly yes`，不影响机器上别的仓库）。日常发布不加 `sudo`（`update.sh` 拒绝以 root 运行），只有 `install.sh`、`uninstall.sh` 这类改 nginx 和证书的命令加 `sudo`。
3. **配置站点**。以部署用户将新站克隆到 `/opt/<slug>` 或自选目录。在检出根目录执行下列命令，填写实际身份、域名与空闲端口。

```bash
install -m 600 .env.example .env
"${EDITOR:-vi}" .env
sudo ./deploy/install.sh --check
sudo ./deploy/install.sh
```

`.env` 是脚本与 Compose 共用的配置。必须填写 `SITE_SLUG`、`SITE_DOMAIN`、`SITE_BRANCH`、`SITE_PORT`、`SITE_API_PORT`、`SITE_KEEP_IMAGES`、`SITE_REAL_IP`。slug 使用小写字母、数字和内部连字符。域名填小写主机名，两个端口分别取 1–65535 且互异。`SITE_WWW` 默认 `1`，设为 `0` 时 nginx 只为 `SITE_DOMAIN` 提供服务，预检只检查这个名字的冲突。更改后运行 `sudo ./deploy/install.sh --refresh-nginx`。`SITE_DIR` 留空使用 `/opt/<slug>`，自定义值必须指向本检出目录。每行一个唯一的 `KEY=value`，允许单行引号和注释，站点身份和路径填写字面值。带 `$` 的服务端密钥可用单引号避免 Compose 插值。不要用 shell 执行整份 `.env`。安装后保持 slug、域名及检出路径稳定。

`--check` 只读，检查宿主机、资源、域名和端口冲突、同名文件及容器归属，并列出本站会继承的 nginx 指令。正式安装时可粘贴证书和私钥（私钥输入隐藏，最多三次），也可用 `sudo ./deploy/install.sh --cert-file /path/origin.pem --key-file /path/origin.key`。脚本校验 PEM、公私钥配对、有效期和域名 SAN。SAN 可使用精确主机名，或使用至少含两个标签的父域名通配符，且通配符只匹配一层。`*.co.uk` 无法覆盖 `windx.co.uk`。`SITE_WWW=1` 时缺少 www 覆盖会提示。30 天内到期或非 Cloudflare 签发也会提示。证书轮换沿用同一命令，旧文件带时间戳备份，私钥权限为 0600。

脚本在写配置前运行 `nginx -t`，渲染后复测，并用 `nginx -T` 确认主配置已加载本站文件才 reload。新配置导致测试失败时恢复旧配置并复测基线。首次发布后，脚本在本机以本站域名连接 443，核对证书指纹、首页的 200，以及 `/api/health` 的 200 和响应体中的 `"ok":true`。启用 AOP 时仍核对指纹，两个请求预期返回 400。验收时查看 **Other sites: before vs after**，对比其他站点的配置哈希、文件修改时间、nginx master PID、HTTP 状态及证书指纹。

4. **启用边缘代理**。为 `SITE_DOMAIN` 添加指向源站的 A 记录并开启代理。`SITE_WWW=1` 时也添加指向 `SITE_DOMAIN` 的代理 CNAME。源站证书就位后，SSL/TLS 模式必须设为 **Full (strict)**。Flexible 使用 HTTP 回源，而源站 80 端口会重定向至 HTTPS，导致 301 无限循环。启用 Always Use HTTPS，用 `curl -I https://<SITE_DOMAIN>/` 确认返回 200 并含 `cf-ray`，再验证 HTTP 和已启用的 www 跳转到站点的 HTTPS 地址并保留路径。

### 443 由其他程序启动的 nginx 监听时

运行 `sudo ss -ltnp 'sport = :443'`，用 `ps -o pid,args -p <pid>` 在列出的进程中找到 `nginx: master process`。若主进程带有 `-c <路径>`（例如 sing-box 全家桶启动的 `nginx -c /etc/sing-box/nginx.conf`），就在 `.env` 填写 `SITE_NGINX_CONF=<该路径>`。也可直接按 `sudo ./deploy/install.sh --check` 给出的路径填写。

先运行 `sudo ./deploy/install.sh` 写入本站文件。如果脚本提示缺少 include 并退出，在上述主配置的 `http { }` 中手动加入它打印的那一行。本站使用 Debian 布局时是 `include /etc/nginx/sites-enabled/<slug>.conf;`，使用 conf.d 时是 `include /etc/nginx/conf.d/<slug>.conf;`。提前引用尚未创建的文件会导致 `nginx -t` 失败。加好后再次运行 `sudo ./deploy/install.sh`。其他程序重装时可能覆盖主配置并移除该行。部署用户可读取 Origin 证书时，`update.sh` 会在源站证书指纹不符时提醒重新预检。

## 缓存、真实 IP 与 AOP

Cloudflare 的 Browser Cache TTL 尊重源站响应头。HTML 和 Next 路由数据使用 `no-cache`，带指纹的 `/_next/static/` 资源可缓存一年。为 `/api/*` 设置缓存绕过，尤其是支付、令牌、找回与管理接口；避免对整站启用覆盖这些响应头的 Cache Everything 规则。

`/video/` 下的视频、字幕和海报会同名更新，使用 `Cache-Control: no-cache`，浏览器可通过 ETag 重新验证。容器 nginx 以 `text/vtt; charset=utf-8` 返回 WebVTT 字幕，以 `video/mp4` 返回 MP4 视频，并支持按字节范围读取视频。

| .env 设置 | 宿主机行为 |
|---|---|
| `SITE_REAL_IP=0` 或 `1` | 默认示例为 0。设为 1 时只在本站的 server 块信任随模板提供的 Cloudflare IPv4/IPv6 CIDR，并读取 `CF-Connecting-IP`。代理开启后建议设为 1，否则同一边缘节点的买家共享 API 的 IP 限额。更新地址表时与 Cloudflare 公布的 IPv4/IPv6 清单核对。 |
| `SITE_AOP_CA=` 或 CA 绝对路径 | 留空关闭 Authenticated Origin Pulls。先在 Cloudflare 启用对应客户端证书，再填写验证该证书的 CA 文件路径。本站的 HTTPS server 块启用客户端验证。 |

更改端口时先运行 `./deploy/update.sh --force` 重新部署两个容器，再刷新宿主机配置。模板、真实 IP 或 AOP 变更执行 `sudo ./deploy/install.sh --refresh-nginx`。开启 AOP 后，无客户端证书的源站直连检查预期返回 400；成功页面须经 Cloudflare 验收。

## 发布、回滚与冒烟

以部署用户从新站根目录运行。两个镜像通常以 12 位 Git 短 SHA 标记。相同提交强制重建会增加独立后缀，保留此前的镜像对。发布日志在 `.deploy/<slug>-deploy.log`，发布记录和锁也在 `.deploy/`。

| 命令 | 行为 |
|---|---|
| `./deploy/update.sh` | fetch 并快进到 `SITE_BRANCH`；构建、切换两个容器，然后依次检查健康、web 冒烟、API 冒烟。已运行目标版本时跳过。 |
| `./deploy/update.sh --ref <sha或tag>` | 发布指定提交。指定的 SHA 已在本机时跳过 fetch。 |
| `./deploy/update.sh --force` | 同一提交也重新构建并发布。更改公开构建值或 API 环境变量后可用此命令。 |
| `./deploy/update.sh --rebuild` | 使用当前 `.env` 重建正在运行的提交，切换到新标签。无需 fetch，也不移动检出。保留原来的代码回滚点，即使连续重建也能回到上一个代码版本。 |
| `./deploy/update.sh --rollback` | 使用记录的上一版镜像对和提交；保留 SQLite 卷。数据库内容和宿主机上的 .env 维持当前值。 |
| `./deploy/update.sh --no-build --ref <sha>` | 使用已装入本机的两个对应镜像。 |
| `./deploy/update.sh --discard-local` | 显式丢弃检出中的本地更改和未忽略的未跟踪文件，再发布。 |

构建失败时旧服务继续运行。切换、健康或冒烟失败时恢复原检出与旧镜像对；首次发布没有旧版本时停止新服务。API 冒烟清单验证 `/api/health`、`/api/config`。更新不触碰宿主机 nginx。回滚后应核对旧代码与当前库结构兼容。

web 的构建入口是 `build.sh`，`update.sh` 会调用它。它为本次构建创建临时目录，用 `git archive` 提取已提交的前端文件并排除 `server/` 和 dotenv 文件，再从根 `.env` 中提取 `NEXT_PUBLIC_*` 到临时 `.env.production`。根目录原有的 `.env.production` 不参与构建。Docker 忽略规则进一步排除私钥、secrets、.npmrc、dotenv 等，最终 web 镜像仅复制静态导出与 nginx 配置。所有带公开前缀的值均可被浏览器读到。API 通过 Compose 的 `env_file: .env` 获得运行时设置。

构建会将所有非空的 `NEXT_PUBLIC_*` 和 `INDEXNOW_KEY` 按键名排序，计算解析后内容的 SHA-256，写入 `.deploy/public-env.<tag>.sha256`。发布和回滚都在健康与冒烟检查通过后才更新 `.deploy/public-env.sha256`。中控台用它判断前端是否需要重建。没有对应哈希的旧版或外部镜像，只要有非空公开值就会显示待重建。

在构建机预制镜像时，准备相同提交、目标 CPU 架构及生产公开值，按构建机路径填写 `SITE_DIR`。以下命令均在检出根目录执行，示例中请替换 SSH 主机别名。将同一标签的哈希文件一起复制到宿主机检出的 `.deploy/`，再切换镜像。

```bash
./deploy/build.sh
slug=$(awk -v get=SITE_SLUG -f deploy/dotenv.awk .env)
tag=$(git rev-parse --short=12 HEAD)
docker save "$slug-web:$tag" "$slug-api:$tag" | ssh deploy-host docker load
# 在宿主机检出目录执行 ./deploy/update.sh --no-build --ref <对应提交>
```

### 升级站点依赖和部署脚本

在开发机的 site-kit 目录执行。先预览，再执行升级。

```bash
scripts/upgrade-site.sh --dry-run ../my-site
scripts/upgrade-site.sh ../my-site
```

升级会重新打包 site-kit 的三个包，更新两个 `package.json` 内已有的 site-kit 本地依赖，清理对应的旧包，刷新通用 `deploy/` 文件。自定义冒烟清单和站点自行添加的文件会保留。输出会列出五个模板与站点现有文件的差异摘要。按需合并这些差异，在根目录与 `server/` 各跑一次 `npm install` 更新锁文件，验证后提交推送，再以部署用户执行 `./deploy/update.sh`。若 nginx 模板有变更，在宿主机执行 `sudo ./deploy/install.sh --refresh-nginx`。

## 从 Gitea 拉代码，推送后自动发布

代码放在家里 NAS 的 Gitea 上，各台 VPS 通过 Tailscale 拉取。每台 VPS 跑一个 `site-kit-webhook` 服务，只监听本机的 Tailscale 地址：Gitea 收到推送后调用它，它在对应站点目录运行 `./deploy/update.sh`，流程与手工发布完全相同（构建失败旧版继续运行，健康或冒烟失败自动回滚）。

```text
Mac ──git push──▶ Gitea（NAS :3000，Tailscale 100.121.107.99）──Webhook，WireGuard 内──▶ VPS 的 site-kit-webhook
                     ▲                                                     │ 签名、来源、仓库、分支都对上
                     └──────────── git fetch（HTTP，Tailscale 内）◀── deploy/update.sh
```

安全由三层叠加：请求只走 Tailscale（WireGuard 加密，服务拒绝监听公网或局域网地址）；只接受 `allow_from` 里的地址（Gitea 所在 NAS 的 Tailscale IP）；请求体必须带用共享密钥算出的 HMAC-SHA256 签名（`X-Gitea-Signature`），重放的投递 ID 会被忽略。请求内容不会进入任何命令行，匹配到的推送只是唤醒该站点的 `update.sh`，代码由 `update.sh` 自己从 Git 远程取。发布进行中又来的推送合并成发布结束后的一次。

### 1. Gitea 准备

Gitea 装在 NAS（局域网 `192.168.100.198`，Tailscale `100.121.107.99`），网页和 Git 都走 `3000` 端口，用户 `anis`。下面的 Git 地址都用 HTTP：VPS 经 Tailscale 访问，链路由 WireGuard 加密；Mac 在家里用局域网地址。

1. 在 Gitea 登录 `anis`，为每个仓库建同名空库（只有自己能连到 Gitea 时可设为公开，私有更稳妥）（如 `anis/site-kit`，不要勾选初始化 README）。在 Mac 上把 Gitea 设为 `origin`，原来的 GitHub 改名为 `github` 留作备份，然后推送全部分支和标签（第一次会要求输入 Gitea 用户名和密码，macOS 钥匙串会记住）：

   ```bash
   git remote rename origin github
   git remote add origin http://192.168.100.198:3000/anis/site-kit.git
   git push -u origin --all && git push origin --tags
   ```

   想继续在 GitHub 留一份异地副本，可在 Gitea 仓库「设置 → 仓库 → 镜像设置」加推送镜像，而不是在 Mac 上推两次。
2. Gitea 默认禁止 Webhook 发往内网地址。在 Gitea 的 `app.ini` 加入下面一段并重启 Gitea，只放行 Tailscale 网段（也可以只写各台 VPS 的 Tailscale IP，用逗号分隔）：

   ```ini
   [webhook]
   ALLOWED_HOST_LIST = 100.64.0.0/10
   ```

   Gitea 跑在 Docker 里时，`app.ini` 一般在数据卷的 `gitea/conf/app.ini`。容器发出的请求经 NAS 主机的 Tailscale 出去，VPS 看到的来源就是 NAS 的 Tailscale IP。
3. 仓库设为公开时跳过这一步和第 2 节里存令牌的三行：Gitea 只在局域网和 Tailscale 里，公开仓库不用登录就能拉。仓库是私有时，建一个只用来拉代码的 Gitea 用户 `deploy`（站点管理 → 用户账户 → 创建），在每个仓库「设置 → 协作者」把它加为**只读**。以 `deploy` 登录，在「设置 → 应用 → 生成新的令牌」创建令牌，权限只给 `repository: 读取`。每台 VPS 用各自的令牌，名字写上 VPS（如 `de`、`jp`、`us`），某台出问题时只吊销那一个。不要用 `anis` 的令牌：它能读写你所有的仓库。

### 2. 让 VPS 从 Gitea 拉

在每台 VPS 上以部署用户操作。先确认能经 Tailscale 连到 Gitea（应返回版本号）：

```bash
curl -s http://100.121.107.99:3000/api/v1/version
```

把令牌存进只有部署用户能读的文件，再让检出改从 Gitea 拉（检出目录以中控台为例）：

```bash
mkdir -p ~/.config/site-kit && chmod 700 ~/.config/site-kit
read -rsp 'Gitea 令牌: ' t; echo
(umask 077; printf 'http://deploy:%s@100.121.107.99%%3a3000\n' "$t" >~/.config/site-kit/gitea-credentials); unset t
git -C /opt/site-kit config credential.helper "store --file=$HOME/.config/site-kit/gitea-credentials"
git -C /opt/site-kit remote set-url origin http://100.121.107.99:3000/anis/site-kit.git
git -C /opt/site-kit fetch origin && git -C /opt/site-kit status -sb
```

令牌只在这个文件里，不出现在 `git remote -v` 或日志中。同一台 VPS 的其他仓库照做，`credential.helper` 指向同一个文件即可。此后 `./deploy/update.sh`、中控台的 **Update** 和 Webhook 都从 Gitea 拉。确认无误后，可删掉 GitHub 上原来的 deploy key。

### 3. 安装 Webhook 服务

服务器需要 Python 3.7 以上、systemd 和已登录的 Tailscale。在站点检出根目录执行，`--allow-from` 填 Gitea 所在 NAS 的 Tailscale IP：

```bash
sudo ./deploy/webhook.sh --install --allow-from <NAS 的 Tailscale IP>
```

脚本把程序装到 `/usr/local/lib/site-kit/webhook.py`，配置和密钥放在 `/etc/site-kit/`（root 所有，仅部署用户可读），写入并启动 `site-kit-webhook.service`（以检出目录的属主运行），然后打印要填进 Gitea 的地址。同一台机器上的其他站点在各自目录再执行一次 `sudo ./deploy/webhook.sh --install` 即可加入，不用再写 `--allow-from`；所有站点共用一个服务、一个端口（默认 `9878`，可用 `--port` 改）和一个密钥。仓库名默认取自 `origin` 的地址，分支取 `.env` 的 `SITE_BRANCH`，同一仓库里的多个站点（如 site-kit 里的 `centre/`）各自登记。

在 Gitea 仓库「设置 → Web 钩子 → 添加 Web 钩子 → Gitea」：

| 字段 | 值 |
|---|---|
| 目标 URL | 安装时打印的 `http://<VPS 的 Tailscale IP>:9878/hooks/gitea` |
| HTTP 方法 / 内容类型 | `POST` / `application/json` |
| 密钥 | `sudo ./deploy/webhook.sh --show-secret` 的输出 |
| 触发条件 | 推送事件；分支过滤填 `SITE_BRANCH`（如 `main`） |

保存后点「测试推送」，再看：

```bash
sudo ./deploy/webhook.sh --status
```

会显示服务状态、登记的站点、最近的日志和本站最后一次发布的输出（完整输出在 `.deploy/webhook-last.log`）。

| 命令 | 行为 |
|---|---|
| `sudo ./deploy/webhook.sh --install [--allow-from IP…] [--port N] [--repo 用户/仓库]` | 安装或更新服务，登记本站；再次运行会刷新程序并更新本站登记 |
| `sudo ./deploy/webhook.sh --remove` | 取消本站的自动发布，其他站点不受影响 |
| `sudo ./deploy/webhook.sh --status` | 状态、登记、日志 |
| `sudo ./deploy/webhook.sh --show-secret` | 打印共享密钥 |
| `sudo ./deploy/webhook.sh --uninstall` | 删除服务、配置和密钥；Gitea 里的钩子需另删 |

换密钥：删除 `/etc/site-kit/webhook.secret`，再运行一次 `--install`，并把新密钥填回每个仓库的钩子。

**排错**。Gitea 的「最近推送记录」显示每次请求的响应：`202 queued` 表示已排队发布；`401` 是密钥不一致；`403` 是来源不在 `allow_from`（Gitea 走了别的出口，核对 NAS 的 Tailscale IP）；连不上时先在 NAS 上运行 `curl -s -X POST http://<VPS 的 Tailscale IP>:9878/hooks/gitea`，应返回 `401 bad signature`，再看 Gitea 的 `ALLOWED_HOST_LIST`。`200 no site follows` 表示推送的仓库或分支没有登记。发布本身失败时看 `.deploy/webhook-last.log`，处理方法与手工运行 `update.sh` 相同。Tailscale 的 ACL 若有限制，需允许 NAS 访问各 VPS 的 `tcp:9878`，以及各 VPS 访问 NAS 的 `tcp:3000`。

## 部署中控台

中控台以普通 site-kit 站点部署在德国 VPS 的 `centre.windx.co.uk`，与已有站点共用 sing-box 的 nginx。按上面的手工 include 步骤接入，设置 `SITE_DOMAIN=centre.windx.co.uk`、`SITE_WWW=0`，并分配一对独立的回环端口。

用中控台自己的 Cloudflare Access 应用保护整个主机名，填写该应用的 `CF_ACCESS_TEAM_DOMAIN`、`CF_ACCESS_AUD` 和管理员邮箱。`ADMIN_SERVICE_TOKENS` 在中控台必须留空。中控台向其他站点发请求所用的服务令牌填入 `HUB_ACCESS_CLIENT_ID` 与 `HUB_ACCESS_CLIENT_SECRET`。

### 局域网模式（免登录）

中控台也可以装在家里的局域网、不经 Cloudflare（hub 合约 v1.4 的 3.10，步骤见 `centre/README.md`）。在 `.env` 加 `HUB_LAN_ADDRESS=<服务器的局域网 IPv4>`，并保留 `SITE_KIT_ROLE=hub` 和管理员邮箱：

- 地址必须在 `10.0.0.0/8`、`172.16.0.0/12` 或 `192.168.0.0/16` 内，且 `SITE_KIT_ROLE=hub`，否则脚本以退出码 2 停止，不做任何改动。
- web 端口发布在 `<HUB_LAN_ADDRESS>:<SITE_PORT>`，不再是 `127.0.0.1`；API 端口仍只在回环。绑定地址由脚本决定，`.env` 无法改变普通站点的绑定。冒烟测试按这个地址访问 web 端口。
- 中控台的 web 容器自己把 `/api/` 转给 API 容器，所以不需要宿主机 nginx 和证书。`install.sh` 在局域网模式下拒绝运行（退出码 2），直接用 `./deploy/update.sh` 发布。
- 加上、去掉或改了 `HUB_LAN_ADDRESS` 后运行 `./deploy/update.sh`：即使没有新提交，它也会用现有镜像重建容器，把 web 端口挪到新地址。
- 能连上这个地址的人，等同于已登录的管理员。路由器上不要转发这个端口。

### 在 Servers 页面接入服务器

先手工在**中控台自己的实际 `.env`** 加入 `SITE_KIT_ROLE=hub`，并设置 `API_EXTRA_PACKAGES=openssh-client`。若镜像尚无 SSH 工具，执行 `./deploy/update.sh --force`。角色标记让调度器拒绝对中控台执行 `set-env`、`set-file` 和 `rebuild`。中控台首次使用时自行生成 ed25519 密钥。密钥不进日常备份，恢复后如生成新密钥，需要重新执行各服务器的安装命令。

1. 在 **Servers → Add** 填写服务器名称、主机、SSH 端口和部署用户名。该用户须能读 Git 远程、操作 Docker、直接运行 `./deploy/update.sh`。协议 2 的配置命令需要服务器安装 Python 3.7 以上版本，只使用标准库。
2. 复制页面给出的安装命令。登录目标 VPS，以部署用户在任一已升级到协议 2 的站点根目录执行 `./deploy/remote.sh --install --hub-key '页面给出的整行公钥'`。同一台机器同一部署用户只需执行一次。脚本将调度器和解析器安装到 `~/.local/bin/`，在 `~/.ssh/authorized_keys` 中保留一条标记为 `site-kit-hub` 的受限公钥，并打印服务器主机密钥指纹。
3. 在 **Check host key** 中逐项对比网页与安装终端显示的密钥类型及 SHA256 指纹。只确认一致的项，若不一致先核对主机和端口。
4. 点击 **Test** 查看发现的站点，再给各站选择服务器和 slug 完成绑定。提示旧调度器时，重新执行页面给出的安装命令。若只有个别站点报 `site_outdated`，升级这些站点自己的 `deploy/`。

调度器先读 `~/.config/site-kit/sites`，每行填写 `<slug> <检出目录绝对路径>`，再扫描 `/opt/<slug>`。空行、注释、缺失或无效的目录会跳过，同名站点优先采用登记表。目录、`.env` 和可执行的 `deploy/update.sh` 都要归部署用户所有，且 `.env` 能解析、`SITE_SLUG` 匹配。

**手工备用方式**。运行 `./deploy/remote.sh --install`，将输出占位符替换为中控台公钥的前两列，整行加入 `authorized_keys`。手工核实主机指纹后，把专用私钥和 known_hosts 放在中控台检出目录外，确保 UID 1000 可读。设置 `HUB_SSH_KEY_HOST_PATH`、`HUB_SSH_KNOWN_HOSTS_HOST_PATH`，重新发布中控台并在站点注册项中配置 SSH。

### 在 Integrations 页面管理配置

选中站点和服务，填写要更改的字段，点击 **Test**，确认后用 **Save and apply**。密钥留空表示保留，停用请用 **Turn off**。仅更改公开前端值时不单独重启 API。其他设置会强制重建当前标签的 API 容器，并检查健康状态和 `deploy/smoke-api.txt`。失败时恢复旧配置并重新创建 API。公开值或 IndexNow 键变化后中控台会接着发起重建，仍显示待重建时可点 **Rebuild**。

受限 SSH 只接受以下命令。除 `hello` 外均以 `<slug> ` 开头。

| 命令 | 用途 |
|---|---|
| `hello` | 返回协议号和可用站点目录。 |
| `status`、`update`、`rollback` | 查看运行与备份状态、发布或回滚。 |
| `config-status` | 只读查看设置状态、Google 账号邮箱、配置时间和前端是否过期。密钥至少 12 字符才显示末四位。 |
| `set-env` | 标准输入首行为 `site-kit-env 1`，随后 1–40 行 `KEY=value`，共不超过 64 KiB。只接受第三方配置白名单，`KEY=` 表示清空。 |
| `set-file google` | 从标准输入接收最多 64 KiB 的服务账号 JSON，空输入解除挂载。默认文件为 `~/.config/site-kit/<slug>/ga4.json`，属主为部署用户，权限 0400。部署用户不是 UID 1000 时，上传一律写到默认文件，并用 ACL 只给部署用户和 UID 1000（容器里的 API）读权限，服务器需装 `acl`（`setfacl`）。原路径所在目录部署用户管不了（如 root 的 `/etc/<slug>/`）时，同样改写默认文件并更新 `.env` 里的路径，原文件不动。写入并重启后检查 API 能读到并解析这个文件，不行就还原。解除挂载时保留自定义路径的文件。 |
| `rebuild` | 运行 `./deploy/update.sh --rebuild`，保留代码回滚点。 |

调度器在修改 `.env` 前将原文件备份到 `.deploy/env-backups/<UTC时间>.env`，保留最新 10 份。目录权限 0700，文件权限 0600。备份含旧密钥，勿提交、粘贴到日志或放入公开目录。若 Stripe 或 Resend 已启用且签名密钥为空，`set-env` 会生成一次 `LICENSE_SIGNING_SECRET`，已有密钥保持不变。

## 服务端配置与支付

`.env.example` 内列出部署、公开构建与服务端变量。价格按 `PRICE_<ID>_CENTS`，商品 id 转大写且连字符转下划线。外部链接按 `LINK_<KEY>_URL`，如 `signUp` 对应 `LINK_SIGN_UP_URL`。两类变量仅用于首次播种，之后以数据库为准。`PUBLIC_SITE_URL` 默认取 `server/site.config.js` 的 `siteUrl`。`INDEXNOW_KEY` 留空停用。填入有效键后重新构建，脚本在临时 web 目录自动生成 `public/<key>.txt`，仓库已有的同名文件会保留。

- Stripe webhook 地址为 `https://<SITE_DOMAIN>/api/webhooks/stripe`。订阅 `payment_intent.succeeded`、`charge.refunded`、`charge.dispute.created`，填写 `STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`。用 `openssl rand -hex 32` 生成并单独备份 `LICENSE_SIGNING_SECRET`。
- 找回邮件使用 `RESEND_API_KEY` 和已验证域名下的 `MAIL_FROM`。Cloudflare Access 应保护 `/admin*` 和 `/api/admin/*`，填写 team domain 与 AUD，API 会校验 Access JWT。
  要让中控台访问，在 `.env` 的 `ADMIN_SERVICE_TOKENS` 填中控台服务令牌的 Client ID，并在本站 Access 应用中添加一条选中该令牌的 Service Auth 策略。部署会自动将 API 镜像标签传给 `SITE_RELEASE`，供后台清单显示。
- GA4 和 Search Console 可共用服务账号。最简单是在中控台「服務設定」上传，文件由调度器管理。手工放置时，将 JSON 保存于检出之外，如 `/etc/<slug>/ga4.json`，属主 UID 1000、权限 0400。填写 `GA4_CREDENTIALS_HOST_PATH`，容器通过只读挂载 `/run/secrets/ga4.json` 读取。未启用时挂载源为 `/dev/null`。Bing、AI 引用及监控按需填写示例中的运行时变量。
- 订单查询使用 `docker compose exec api node cli.js list`，撤销使用 `docker compose exec api node cli.js revoke <orderId>`。

## 备份和卸载

API 在数据卷的 `DATA_DIR/backups/` 内生成每日 SQLite 快照和密钥副本。以部署用户运行以下命令，将快照归档到 `~/site-backups/<slug>`，无需暂停 API。把生成的归档再用 `scp` 下载到本地或复制到异机备份存储。

```bash
slug=your-site
(umask 077; mkdir -p "$HOME/site-backups/$slug" && docker run --rm -v "$slug-data:/data:ro" alpine tar -C /data -czf - backups >"$HOME/site-backups/$slug/backups-$(date -u +%Y%m%dT%H%M%SZ).tar.gz")
```

以部署用户从检出根目录执行。下例在子 shell 内暂停 API 写入，将 SQLite 卷完整归档到检出之外，并在退出时启动 API。备份目录仅部署用户可读。

```bash
(
  set -eu
  umask 077
  slug=$(awk -v get=SITE_SLUG -f deploy/dotenv.awk .env)
  backup="$HOME/site-backups/$slug"
  mkdir -p "$backup"
  docker volume inspect "$slug-data" >/dev/null
  docker compose -p "$slug" stop api
  trap 'docker compose -p "$slug" start api' EXIT
  docker run --rm -v "$slug-data:/data:ro" alpine tar -C /data -czf - . \
    >"$backup/$slug-data-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
)
```

`sudo ./deploy/uninstall.sh` 移除本站 nginx 配置、容器和自有镜像，保留证书、检出与数据卷。`--purge-cert` 同时删除本站证书目录，`--purge` 再删除本站检出，两者均保留数据卷。只有 `--purge-data` 删除 `<slug>-data`，还需在终端单独输入 `DELETE DATA`。`--yes` 仅跳过普通卸载确认。Cloudflare 侧的 DNS、证书及策略由管理员管理。

如果曾在主配置中手动添加本站的 include，卸载前先移除该行，以免文件删除后 `nginx -t` 失败。

## 退出码

| 码 | 含义 |
|---|---|
| 0 | 成功或已在目标版本 |
| 1 | 发布、构建、健康、冒烟或安装后 HTTPS 验证失败，刷新 nginx 后实际提供的证书指纹不符，工作区有更改，或另一个发布持锁 |
| 2 | 配置、权限、依赖、资源或 nginx 基线问题，监听 443（回退至 80）的进程或主配置不符 |
| 3 | Origin 证书或 AOP CA 不合要求，或无证书且无法交互 |
| 4 | 域名、端口、站点文件或 Docker 资源归属冲突 |
| 5 | 站点配置未通过 nginx 测试、主配置未包含本站文件，或 reload 失败 |
| 64 | SSH 调度器收到无效命令或调用参数，或调用者是 root |
| 65 | SSH 调度器无法使用检出、缺少当前发布或镜像、路径不合要求、服务器缺少 `python3` 或 `setfacl`（`acl` 包）、站点部署脚本过旧（`site_outdated`）或尝试修改中控台自身（`hub_self`） |
| 66 | SSH 调度器拒绝输入，例如键不在白名单、格式不符、字段冲突、JSON 无效或超出大小限制 |

## 验证状态

从仓库根目录运行 `bash deploy/tests/run.sh`。测试使用真实的本地 Git 检出与 OpenSSL 证书，Docker、nginx、curl、端口监听均使用桩。环境禁止运行 Git 时可用 `SITE_TEST_STUB_VCS=1 bash deploy/tests/run.sh`，由 Python 快照替身在临时目录模拟发布版本。覆盖两种 nginx 布局、证书粘贴、开关渲染、发布失败与回滚，以及两个 slug 共用一台宿主机时的隔离。

开发机没有 Docker、nginx、ShellCheck。两个 Dockerfile 和 Compose **没有在真实 Docker 上构建或启动**，宿主机和容器内的配置 **没有在真实 nginx 上运行**。尚未验证真实 HTTP 缓存头、代理链与 AOP 握手、Stripe webhook 或邮件投递。首次上线需在目标主机运行只读预检，并实际核对两个容器的健康状态、回环绑定、重定向、静态页面、API、缓存响应头以及其他站点的安装前后对比。
