# FeeState 首次切换到部署协议 2

本手册用于已经在 `/opt/feestate` 运行的站点。先保留旧镜像和数据备份，补齐服务器配置，手工快进检出，再启动新发布脚本。容器切换可以沿用现有宿主机 nginx；接管 nginx 文件是另一个可单独回退的操作。

下文「旧」指迁移前的 Git 版本 `a474cb855c2d`（例如 `git show a474cb855c2d:deploy/update.sh`），「新」指本次迁移的工作树。命令在 VPS 用拥有检出的部署用户运行，需要 root 的命令已写出 `sudo`。

## 服务器配置对照

表中是本站示例值。旧站端口、分支、保留数、真实 IP 或 AOP 已定制时，填**线上有效值**。旧脚本可从进程环境取配置，新脚本从检出根目录的 `.env` 取部署设置。旧 `FEESTATE_DIR` 是示例中的路径说明，旧脚本本身根据脚本位置找仓库；新脚本会校验实际路径。见旧 `deploy/lib.sh:15,33,64,74`、新 `deploy/lib.sh:62–105,121–129`。

| 原名或原来取值处 | 新名 | FeeState 值 |
|---|---|---|
| 固定项目名 | `SITE_SLUG` | `feestate` |
| 固定域名 | `SITE_DOMAIN` | `feestate.com` |
| 固定 www 跳转 | `SITE_WWW` | `1` |
| `FEESTATE_DIR` | `SITE_DIR` | `/opt/feestate` |
| `FEESTATE_BRANCH` | `SITE_BRANCH` | `main` |
| `FEESTATE_PORT` | `SITE_PORT` | `18080` |
| `FEESTATE_API_PORT` | `SITE_API_PORT` | `18081` |
| `FEESTATE_KEEP_IMAGES` | `SITE_KEEP_IMAGES` | `3` |
| `FEESTATE_REAL_IP` | `SITE_REAL_IP` | `0`，原先启用了就填 `1` |
| `FEESTATE_AOP_CA` | `SITE_AOP_CA` | 空，已启用则沿用宿主机 CA 绝对路径 |
| 系统 nginx 主配置 | `SITE_NGINX_CONF` | 空，非标准 master 填其实用主配置的绝对路径 |
| Compose 中固定的 `TZ` | `SITE_TZ` | `America/Chicago` |
| `FEESTATE_TAG`（脚本导出） | `SITE_TAG` | 发布时通常为 12 位 Git SHA；独立 Compose 命令缺省镜像标签为 `latest` |
| 固定 web 构建目录 | `SITE_WEB_CONTEXT` | 由 `build.sh` 设置为临时目录 |
| `FEESTATE_DEPLOY_USER` / `FEESTATE_SKIP_RESOURCE_CHECK` | `SITE_DEPLOY_USER` / `SITE_SKIP_RESOURCE_CHECK` | 进程级选项，默认检出属主 / `0`，日常无需设置 |

`SITE_TAG`、`SITE_WEB_CONTEXT` 和测试钩子不写入生产配置。协议 2 要求逐行、单一的 `KEY=value`，拒绝重复键、跨行值和 shell 命令。带字面量美元符号的服务端密钥可用单引号，部署字段使用字面值。部署用户须能读取该文件，组与其他用户均无权限。见新 `deploy/dotenv.awk:8–38`、`deploy/lib.sh:66–84`。

## 仓库与有效值

- Compose 保留项目 `feestate`、容器 `feestate-web` / `feestate-api`、卷键及卷名 `feestate-data`、挂载点 `/data`。SQLite 文件仍为 `/data/feestate.db`。卷上的 Compose 项目及逻辑卷标签都与旧配置相符。镜像与容器共用 `com.feestate.managed=true` 标签。两个回环端口、内存/CPU/PID 限额、全部 capability drop、禁止提权、健康检查和日志轮转均沿用。见 `docker-compose.yml:1–58,108–120`、`server/site.config.js:121`。
- Web 用 `build.sh` 临时归档已提交的前端文件，从服务器配置抽取所有公开键生成 `.env.production`。只有临时的 Docker 忽略规则放行该文件。Dockerfile 保留 Node 26、先复制 vendor 再 `npm ci`、内存设置、`npm test && npm run build` 和 UID 101 的 nginx。原来的公开 ARG/ENV 会遮住 Next 的 dotenv 值，已经移除；两个 Dockerfile 的固定 LABEL 改由 Compose 在构建时添加。API 以 UID 1000 运行，复制本站入口、配置及存在时的 `src/`，保留本地 tarball 和 tzdata，可按需增加 `openssh-client`。移除了旧宿主机模板和它的渲染基准。见 `deploy/build.sh:16–35,45–51`、`Dockerfile:7–26`、`server/Dockerfile:1–25`。
- **Web 可能变化的值**。以前 Compose 只传 11 个公开构建参数，且可来自调用 shell。现在取生产 `.env` 中每一个 `NEXT_PUBLIC_*`，仅在 shell 里设置的旧公开值须转入文件。原名单为 `NEXT_PUBLIC_` 加 `SITE_URL`、`API_BASE`、`ANALYTICS_SRC`、`ANALYTICS_DOMAIN`、`FEEDBACK_URL`、`WAITLIST_URL`、`ALERTS_URL`、`STRIPE_PUBLISHABLE_KEY`、`SUPPORT_EMAIL`、`SELLER_NAME`、`SELLER_DETAILS`。缺省站址和 API 路径由应用提供。尤其检查原名单之外的 `NEXT_PUBLIC_GTM_ID`（缺省取 `GTM-P8M9JSH3`，显式空串关闭）和 `NEXT_PUBLIC_UNLOCK_ALL`（生产须缺省或为 `0`，设为 `1` 会解锁付费工具）。此前从未放行的其他公开键也可能生效。见旧 `Dockerfile:15–38`、新 `deploy/dotenv.awk:34–38`、`lib/site.ts:9,18,105,116`、`next.config.ts:12–13`。
- **API 可能变化的值**。`TZ` 取 `SITE_TZ`，`SITE_RELEASE` 从 `FEESTATE_TAG` 改取 `SITE_TAG`。其余旧显式字段保留原值与回退规则，包括三个 `LINK_*_URL` 向相应 `NEXT_PUBLIC_*_URL` 回退、价格 3900/9900 分、在售 `pack`、监控 14 UTC、备份 2 UTC/14 份、令牌 90 天和 `PUBLIC_SITE_URL=https://feestate.com`。显式字段照旧优先于 `env_file`，`PORT=8787`、`DATA_DIR=/data`、`TRUST_PROXY=1` 固定。新增 `HUB_SSH_KEY_FILE`、`HUB_SSH_KNOWN_HOSTS_FILE` 指向只读挂载点，默认绑定 `/dev/null`。`env_file` 还把其余原先没有列出的服务器键传入 API，例如 `HUB_ACCESS_CLIENT_ID`、`HUB_ACCESS_CLIENT_SECRET`、部署键或已有的 Node 运行时选项。其实际影响取决于现场配置。见旧 `docker-compose.yml:58–105`、新 `docker-compose.yml:54–107`。
- **IndexNow**。键为空或未设置时，API 仍使用已发布的 `7dca9709f82e6412dff4ce915061f477`。有有效自定义键时 `build.sh` 另外生成同名验证文件。源码测试检查仓库中唯一的原键，最终静态镜像也复制暂存目录的验证文件，旧冒烟 URL 和新验证 URL 均可访问。换键需重建 web 和 API。见 `tests/seo-content.test.ts:157–165`、`deploy/build.sh:27–35`、`deploy/smoke.txt:46`。

## 首发命令

**1. 记录正在服务的版本，核对卷并做冷备份。** 确认没有其他发布或中控台任务。以下为 Bash 命令。备份目录只创建一次，以免重试时覆盖回退依据。冷备份期间只有 API 短暂停写；用现有 API 镜像里的 tar 读取卷。备份含客户数据，应另存到受控的异机备份，并单独保管原签名密钥。

```bash
(
  set -eu
  umask 077
  cd /opt/feestate
  test "$(id -u)" != 0
  test -O .
  test -O .env
  id -nG | tr ' ' '\n' | grep -qx docker
  test -z "$(git status --porcelain)"
  b="$HOME/site-backups/feestate/pre-protocol-2"
  mkdir -p "$(dirname "$b")"
  mkdir -m 700 "$b"
  web=$(docker inspect -f '{{.Config.Image}}' feestate-web)
  api=$(docker inspect -f '{{.Config.Image}}' feestate-api)
  tag=${web#feestate-web:}
  test "$web" = "feestate-web:$tag" && test "$api" = "feestate-api:$tag" || exit 1
  test "$(docker inspect -f '{{.State.Running}}' feestate-web)" = true
  test "$(docker inspect -f '{{.State.Running}}' feestate-api)" = true
  for svc in web api; do
    image="feestate-$svc:$tag"
    test "$(docker inspect -f '{{.Image}}' "feestate-$svc")" = "$(docker image inspect -f '{{.Id}}' "$image")"
  done
  test "$(docker volume inspect -f '{{index .Labels "com.docker.compose.project"}}/{{index .Labels "com.docker.compose.volume"}}' feestate-data)" = feestate/feestate-data
  test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' feestate-api)" = feestate-data
  git rev-parse --verify "$tag^{commit}" > "$b/release-sha"
  git rev-parse HEAD > "$b/checkout-sha"
  printf '%s\n' "$tag" > "$b/image-tag"
  if test -f .deploy/state; then cp -p .deploy/state "$b/state"; fi
  if test -f .deploy/nginx-template.sha256; then cp -p .deploy/nginx-template.sha256 "$b/"; fi
  docker compose -p feestate stop api
  trap 'docker compose -p feestate start api' EXIT
  docker run --rm --network none --read-only --user 0:0 --entrypoint tar \
    -v feestate-data:/data:ro "$api" -C /data -czf - . > "$b/volume.tar.gz"
  tar -tzf "$b/volume.tar.gz" | grep -Fx './feestate.db' >/dev/null
)
```

任一检查失败，先查明旧容器/镜像标签、真实发布提交和挂载卷，再继续。若其标签为 `latest` 等非提交名，应从旧发布记录核实实际 SHA 并保留不可变的旧镜像对。冷备份成功后确认 API 恢复健康。

**2. 在原配置中增加上表的站点键。** 保留原来的 `FEESTATE_*`、业务值和签名密钥，用于当前服务及紧急回退。若旧发布依靠外层脚本导出变量，先把实际使用的部署、公开构建及业务值对照写入文件。调用 Compose 的 shell 中同名变量仍可能覆盖插值，发布应使用预期的部署用户环境。沿用真实端口和加固选项，核对所有 `NEXT_PUBLIC_*` 都可以公开，生产不启用预览解锁。不要用示例覆盖现有文件。

```bash
cd /opt/feestate
chmod 600 .env
"${EDITOR:-vi}" .env
chmod 600 .env
```

**3. 手工快进后才启动新脚本。** 此时发布提交应已进入远端的部署分支。旧 `update.sh` 在进程中载入旧 lib，快进后仍只导出 `FEESTATE_TAG` 并直接 `docker compose build`。没有新站点键会被 Compose 拒绝；即使补了键，它仍没准备临时上下文，web 回退目录 `deploy/nginx` 没有 Dockerfile，镜像标签还会误用 `latest`。旧脚本也可能尝试校验已删除的旧模板。见旧 `deploy/update.sh:17,129–161`、新 `docker-compose.yml:1–18`、`deploy/build.sh:11–26`。

```bash
(
  set -eu
  cd /opt/feestate
  branch=main                       # 若线上使用其他分支，改为实际 SITE_BRANCH
  test "$(git branch --show-current)" = "$branch"
  test -z "$(git status --porcelain)"
  git fetch --prune origin
  git merge --ff-only "origin/$branch"
  test "$(cat deploy/PROTOCOL)" = 2
  grep -Fxq 'name: ${SITE_SLUG:?set SITE_SLUG}' docker-compose.yml
  test -x deploy/build.sh
  test -x deploy/update.sh
  LC_ALL=C awk -f deploy/dotenv.awk .env
  test "$(awk -v get=SITE_SLUG -f deploy/dotenv.awk .env)" = feestate
  docker compose -p feestate --env-file .env -f docker-compose.yml config -q
  # 固定刚刚快进、已核对的提交；普通 ./deploy/update.sh 还会再 fetch 一次。
  ./deploy/update.sh --ref "$(git rev-parse HEAD)"
)
```

构建检查需要 Docker Engine、Compose v2、BuildKit、Git、curl 和 ss/netstat，资源门槛为约 1.5 GiB 可用内存及 3 GiB 磁盘。部署用户拥有检出、能访问只读 Git 远端、能使用 Docker（docker 组相当于 root）。`.deploy/` 由脚本创建或沿用，须可写；保留历史状态与锁。见 `deploy/update.sh:75–95`、`deploy/lib.sh:150–187,517–545`。

**4. 验收实际服务。** 使用已配置的两个回环端口。以下 curl 均在 VPS 执行，公网 HTTPS 请求经过 Cloudflare。首页和 `/il/` 期望 200、普通页面 `X-Frame-Options: SAMEORIGIN`；`/il` 应为 301，带相对 `Location: /il/`。不存在的路径期望 404。

```bash
cd /opt/feestate
web_port=$(awk -v get=SITE_PORT -f deploy/dotenv.awk .env)
api_port=$(awk -v get=SITE_API_PORT -f deploy/dotenv.awk .env)
docker inspect -f '{{.Name}} {{.Config.Image}} {{.State.Health.Status}}' feestate-web feestate-api
docker port feestate-web 8080/tcp
docker port feestate-api 8787/tcp
docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}} -> {{.Destination}}{{end}}{{end}}' feestate-api
cat .deploy/state
tail .deploy/feestate-deploy.log
curl -sI "http://127.0.0.1:$web_port/il"
curl -sI "http://127.0.0.1:$web_port/__nope__"
curl -fsS "http://127.0.0.1:$api_port/api/health"
curl -fsS "http://127.0.0.1:$api_port/api/config"
curl -sI https://feestate.com/
curl -sI https://feestate.com/il/
curl -sI https://feestate.com/api/health
curl -fsS -D - https://feestate.com/api/health
curl -sI http://feestate.com/il/
curl -sI https://www.feestate.com/il/
```

`curl -I` 发 HEAD。API 路由仅实现 **GET**，直达 API 的 HEAD 通常为 404，边缘也可能改用 GET；健康验收以 GET 200 且含 `"ok":true` 为准（0.8.0 包内 `src/app.js:265,391`）。核对 `/api/config` 中已保存的价格、商品、链接和支付状态。检查 `cf-ray`、`cf-cache-status`、`Cache-Control` 与 XFO。HTML 应 `no-cache`，指纹静态资源应只有一条一年 `immutable`。Cloudflare 对 `/api/*` 设置 Bypass，检查健康接口未出现 `HIT`，常见为 `DYNAMIC` 或 `BYPASS`；具体边缘状态取决于现场规则。HTTP 与 www 应跳到同路径的 `https://feestate.com`。若有历史订单，在受 Access 保护的后台核对记录。

## 回退到迁移前的镜像和检出

两版状态目录均为 `/opt/feestate/.deploy`，状态文件均为 `state`，有 `current_sha`、`current_tag`、`prev_sha`、`prev_tag`、`deployed_at`。锁均为 `lock`（flock）或 `lock.d`（mkdir）。旧日志 `deploy.log` 可留作历史，新日志为 `feestate-deploy.log`。新构建另存每标签及当前公开配置摘要。见旧 `deploy/update.sh:40–55,68–79,223–234`、新 `deploy/update.sh:48–63,87–99,259–282`。

首发从运行中的**两个容器**读标签。只有 HEAD、web 标签、API 标签都等于目标才跳过；旧 state 格式相同，state 缺失或缺键时读取为空，均可发布。构建失败继续服务旧版；切换、健康或冒烟失败则尝试以旧 web 标签重启两张同标签旧镜像，保留原卷。脚本会先恢复到进入新脚本时的 HEAD，因此手工快进后这仍是新提交。自动回退要求原容器在运行、旧镜像对均在；重启失败只报错，没有第二轮健康验收。务必复查容器标签、健康和 GET。见新 `deploy/lib.sh:136`、`deploy/update.sh:115–150,164–175,195–216,248–256`。

**刚刚成功首发时，`./deploy/update.sh --rollback` 可以切回旧容器**。它读取实际 `prev_tag` 并跳过构建，且清理时保护该标签。但手工快进使 `prev_sha` 记录为新提交，运行镜像会与检出和记录的 `current_sha` 不符。此时 `--rebuild` 会重建错误提交，普通更新也可能误判已是最新。进一步发布还会移动上一版指针。全量回退请用第 1 步保存的 SHA 和标签；镜像回滚不会撤销 SQLite 的新写入。见新 `deploy/update.sh:119–146,183–189,267–273,284–294`。

紧急恢复流量时，在协议 2 检出上执行以下命令。整段用同一部署用户，暂停中控台任务，保留原生产配置。然后执行下段使旧代码、镜像别名与发布记录重新一致。

```bash
(
  set -eu
  cd /opt/feestate
  b="$HOME/site-backups/feestate/pre-protocol-2"
  tag=$(cat "$b/image-tag")
  docker image inspect "feestate-web:$tag" "feestate-api:$tag" >/dev/null
  SITE_TAG="$tag" docker compose -p feestate --env-file .env -f docker-compose.yml up -d --no-build --pull never web api
  docker inspect -f '{{.Name}} {{.Config.Image}}' feestate-web feestate-api
)
```

```bash
(
  set -eu
  cd /opt/feestate
  test -z "$(git status --porcelain)"
  b="$HOME/site-backups/feestate/pre-protocol-2"
  tag=$(cat "$b/image-tag")
  sha=$(cat "$b/release-sha")
  git switch --detach "$sha"
  FEESTATE_TAG="$tag" docker compose -p feestate up -d --no-build --pull never web api
  docker inspect -f '{{.Name}} {{.Config.Image}} {{.State.Health.Status}}' feestate-web feestate-api
  # 等两个容器均 healthy，再核对旧版两份冒烟清单。
  for c in feestate-web feestate-api; do
    for i in $(seq 1 30); do
      [ "$(docker inspect -f '{{.State.Health.Status}}' "$c")" = healthy ] && break
      sleep 2
    done
    test "$(docker inspect -f '{{.State.Health.Status}}' "$c")" = healthy
  done
  for svc in web api; do
    if [ "$svc" = web ]; then internal=8080; list=deploy/smoke.txt
    else internal=8787; list=deploy/smoke-api.txt; fi
    addr=$(docker port "feestate-$svc" "$internal/tcp")
    while read -r path expected rest; do
      case "$path" in ''|'#'*) continue ;; esac
      test "$(curl -sS -m 10 -o /dev/null -w '%{http_code}' "http://$addr$path")" = "$expected"
    done < "$list"
  done
  docker tag "feestate-web:$tag" feestate-web:latest
  docker tag "feestate-api:$tag" feestate-api:latest
  # 保存协议 2 记录供排错。旧 state 缺失时保持缺失。
  history=$(mktemp -d "$b/recovery.XXXXXX")
  for f in state public-env.sha256; do
    if test -f ".deploy/$f"; then mv ".deploy/$f" "$history/"; fi
  done
  if test -f "$b/state"; then cp -p "$b/state" .deploy/state; fi
)
```

恢复后再做公网验收。备份的旧 state 如与实际旧镜像不符，以现场记录的 SHA 和镜像为准，在处理历史记录前停用自动发布。保留数据卷及签名密钥；只有数据库确实损坏且确认如何处理备份之后的新订单时，才另行停写恢复数据。日后重新迁移前用 `git switch main`（或原部署分支）回到分支，从手工快进步骤继续。若已经接管宿主机 nginx，可继续代理原端口；要连日志策略也一起还原，按下节恢复旧文件。

## 宿主机 nginx 的接管

**首发可以继续使用旧代理。** 端口、域名和证书路径都沿用时，发布容器不需要刷新宿主机。新 `update.sh` 仅在已有 `.deploy/nginx-template.sha256` 且哈希不同时提醒刷新，能读取证书时还可能检查证书有效期和本机实际提供的指纹。新模板的日志保护、今后的模板刷新及卸载管理才需要接管。见新 `deploy/update.sh:65–73,158–181`。

| 线上布局 | 旧安装脚本的活动文件 | 新安装脚本的活动文件 |
|---|---|---|
| Debian | `/etc/nginx/sites-enabled/feestate.com.conf` → `sites-available/feestate.com.conf` | 同目录的 `feestate.conf` 链接及目标 |
| conf.d | `/etc/nginx/conf.d/feestate.com.conf` | `/etc/nginx/conf.d/feestate.conf` |

以上均继续使用 `/etc/nginx/ssl/feestate.com/{origin.pem,origin.key}`。新脚本按 slug 和首行管理标识认领文件；只从冲突检查中排除自己的新路径。旧文件仍被 include 时，它会报告域名或证书目录已被其他配置占用，退出 4。把旧文件直接改名为 `feestate.conf` 也会因缺少管理标识被拒绝。不要让两份同时随 reload 生效。见旧 `deploy/install.sh:39,455–488`、旧 `deploy/lib.sh:15–17,123–133`，新 `deploy/install.sh:40–46,209–229`、新 `deploy/lib.sh:121–128,192–213,295–305,330–350`。

**渲染差异。** 用 `feestate.com`、www 开启、原端口及同一证书路径对两版实际渲染函数做过 diff。IPv4 默认配置，以及开启 IPv6、真实 IP 和 AOP 的配置，均只增加管理标识与以下日志指令。

| 位置 | 旧 | 新 |
|---|---|---|
| HTTP 及 HTTPS www 跳转块 | 继承访问日志 | `access_log off` |
| HTTPS 主站的 `/api/` | 写本站访问与错误日志 | `access_log off`、`error_log /dev/null`，避免把 URL 中的凭据写入宿主机日志 |
| 主站网页 | `/var/log/nginx/feestate.{access,error}.log` | 同路径 |

相同设置下，HTTP/www 的 301 仍保留完整请求 URI，IPv6 监听仍取决于现有 `[::]:443`；开启真实 IP 时三块均仅信任清单中的 Cloudflare CIDR 并读取 `CF-Connecting-IP`；AOP 仅作用于两个 HTTPS 块。Host、X-Real-IP、X-Forwarded-For、X-Forwarded-Proto、上游端口、30 秒超时及 API 的 256k 请求体限制一致。两版宿主机模板均未添加响应安全头或缓存规则。见旧 `deploy/nginx/feestate.conf.template:7–52`、新 `deploy/nginx/site.conf.template:8–60`、新 `deploy/install.sh:559–598`。

**接管命令（可安排单独维护窗口）。** 先确认本机没有并发 reload 或自动重写配置的任务，核对已安装文件没有必须保留的手工定制。以下命令针对旧安装脚本创建的两种标准布局，假定活动主配置通过通配符加载站点文件。若主配置逐字 include 旧文件，先备份该主配置，在原 `http` 上下文将该条改成同目录只匹配本站新旧文件的 `feestate*.conf`，核实实际匹配范围并对正确 master 执行配置测试；不要留下指向已移走文件的硬编码 include。其他定制布局应先查清有效 include、证书归属及 80/443 监听进程。

```bash
(
  set -eu
  cd /opt/feestate
  b="$HOME/site-backups/feestate/pre-protocol-2"
  main=$(awk -v get=SITE_NGINX_CONF -f deploy/dotenv.awk .env)
  args=()
  if [ -n "$main" ]; then args=(-c "$main"); fi
  sudo nginx "${args[@]}" -t
  # 只显示活动的旧站点文件名。恰好命中下列一项才继续。
  active=$(sudo nginx "${args[@]}" -T 2>/dev/null | sed -nE 's@^# configuration file (/etc/nginx/(sites-enabled|conf\.d)/feestate\.com\.conf):$@\1@p')
  case "$active" in
    /etc/nginx/sites-enabled/feestate.com.conf)
      test -L "$active"
      test "$active" -ef /etc/nginx/sites-available/feestate.com.conf
      new=/etc/nginx/sites-enabled/feestate.conf
      available=/etc/nginx/sites-available/feestate.conf ;;
    /etc/nginx/conf.d/feestate.com.conf)
      test -f "$active" && test ! -L "$active" || exit 1
      new=/etc/nginx/conf.d/feestate.conf
      available=$new ;;
    *) echo '请核对活动 nginx 主配置、include 和旧文件路径。' >&2; exit 1 ;;
  esac
  for path in "$new" "$available" "$b/nginx-old-entry"; do
    if sudo test -e "$path" || sudo test -L "$path"; then echo "路径已占用 $path" >&2; exit 1; fi
  done
  printf '%s\n' "$active" > "$b/nginx-active-path"
  printf '%s\n' "$main" > "$b/nginx-main"
  sudo cp -L -p "$active" "$b/nginx-old-render.conf"
  # 移出 include 范围。Debian 只移走启用链接，原目标文件仍在。
  sudo mv "$active" "$b/nginx-old-entry"
  # 这两步之间不 reload，旧 workers 继续服务。失败即执行下方恢复步骤。
  sudo ./deploy/install.sh --check
  sudo ./deploy/install.sh --refresh-nginx
)
```

`--check` 检查基线 `nginx -t/-T`、活动 master、目录/链接/证书归属、域名冲突、端口以及 Docker 资源归属等。刷新校验可读可解析的 AOP CA 和已有 Origin 文件，渲染、测试、确认实际 include 后 reload，核对服务端证书指纹、对比其他站点快照。刷新不会轮换证书或发布容器，也不运行完整 HTTP 端到端检查。新配置语法失败会恢复**新目标位置**之前的文件；手动移走的旧入口仍须自行放回。缺 include、reload 或指纹失败可能留下已写入或已激活的配置。证书错误会造成 525/526；AOP 配错会拒绝回源，错误端口会返回 502，漏掉真实 IP 会让买家共享边缘节点的限额。核对其他站点快照并重复公网验收。见新 `deploy/install.sh:51–55,166–175,177–229,278–298,601–653,678–725,747–769`。

**nginx 恢复。** 对照 `$b/nginx-active-path` 和 `$b/nginx-old-render.conf`。以下命令仅移动本次已生成且标记匹配的新活动入口，恢复旧入口后测试、再 reload。已改过精确 include 的主配置须先恢复为能加载旧入口的形式；`args` 必须针对实际监听进程。使用自定义 master 时若 `-s reload` 不成功，核实该 master 的 PID/配置后使用它自身的 reload 方式。

```bash
(
  set -eu
  cd /opt/feestate
  b="$HOME/site-backups/feestate/pre-protocol-2"
  active=$(cat "$b/nginx-active-path")
  case "$active" in
    /etc/nginx/sites-enabled/feestate.com.conf|/etc/nginx/conf.d/feestate.com.conf) ;;
    *) exit 1 ;;
  esac
  new="${active%/*}/feestate.conf"
  sudo test -e "$b/nginx-old-entry" || sudo test -L "$b/nginx-old-entry"
  if sudo test -e "$active" || sudo test -L "$active"; then exit 1; fi
  if sudo test -e "$new" || sudo test -L "$new"; then
    test "$(sudo head -n 1 "$new")" = '# Managed site: feestate feestate.com'
    sudo mv "$new" "$b/nginx-protocol-2-entry"
  fi
  sudo mv "$b/nginx-old-entry" "$active"
  main=$(cat "$b/nginx-main")
  args=()
  if [ -n "$main" ]; then args=(-c "$main"); fi
  sudo nginx "${args[@]}" -t
  sudo nginx "${args[@]}" -s reload
  if test -f "$b/nginx-template.sha256"; then cp -p "$b/nginx-template.sha256" .deploy/; fi
)
```

Debian 如要再接管，先核实并归档此次留下的未启用 `sites-available/feestate.conf`；已恢复的旧入口继续运行。

## 容器内 nginx

这是随 web 镜像切换的部分。旧 `deploy/nginx/container.conf:9–57` 对照新 `deploy/nginx/container.conf:5–16,18–46,49–77`。

| 请求 | 旧策略 | 协议 2 镜像 |
|---|---|---|
| 普通页面、静态资源和路由数据 | `X-Frame-Options: DENY` | `SAMEORIGIN`，允许本站嵌入；以 `/embed/` 开头时省略该头，可跨站嵌入 |
| 页面查找 | 默认静态文件/目录索引 | `try_files $uri $uri.html $uri/ =404`，同时支持平面 HTML 和目录导出；保留相对跳转和真实 404 |
| WebVTT | 没有专用规则 | `.vtt` 按文件存在性返回或 404，`text/vtt; charset=utf-8`，可 gzip，`no-cache` |
| 缓存和其他头 | HTML、RSC 为 `no-cache`，指纹资源缓存一年 | 保留原策略，RSC 仍 `noindex`，`nosniff`、原有 Referrer-Policy、`/healthz`、内部 404 页和 gzip 门槛沿用。匹配字幕规则的文件使用字幕缓存策略 |

## FeeState 运营和可选中控台

- **订单和邮件。** 原 `LICENSE_SIGNING_SECRET` 关系到已有买家的 JWT，独立安全保存。Stripe webhook 为 `https://feestate.com/api/webhooks/stripe`，订阅 `payment_intent.succeeded`、`charge.refunded`、`charge.dispute.created`。缺少 Stripe 密钥时健康检查仍可能通过，但结账关闭。Resend 使用仅发送权限的 key、已验证的发件域名及 Cloudflare SPF/DKIM；示例发件人为 `FeeState <access@feestate.com>`。跨设备恢复链接 30 分钟有效、一次性，未配 Resend 时找回可返回 503。订单查询用 `docker compose exec api node cli.js list`，默认遮盖邮箱；撤销前核实订单号。见旧 `deploy/README.md:132–151`。
- **后台及站长数据。** Access 保护 `/admin*` 和 `/api/admin/*`，保留 team domain、AUD 和需要的 `ADMIN_EMAILS`。后台独立校验 JWT，未配置时管理接口返回 404。GA4 在属性中给服务账号 Viewer，Search Console 在相应属性给同一邮箱查看搜索效果的权限，启用相应 Google API。`GSC_SITE_URL` 取 `sc-domain:feestate.com` 或已验证的完整 URL 前缀；仅配置 GSC 时 GA4 属性号可留空。Bing 的 API key 和已验证 URL 须配套。旧 `deploy/README.md:100–122`。
- **私有文件。** 沿用检出外的 `/etc/feestate`（root:root，0700），Google JSON 为 `/etc/feestate/ga4.json`（1000:1000，0400），对应 `GA4_CREDENTIALS_HOST_PATH`。容器只读挂载到 `GA4_CREDENTIALS_FILE=/run/secrets/ga4.json`。未启用时源为 `/dev/null`。受限部署用户可能无法遍历此 root 目录，已有挂载仍由 Docker 提供，保留原来的管理员轮换方式。Origin 私钥另在 `/etc/nginx/ssl/feestate.com/origin.key`（root，0600）。使用本站的 `github-feestate` 只读 SSH Host 别名和 `IdentitiesOnly yes`。旧 `deploy/README.md:104–120,198–211,235–245`。
- **监控和缓存。** 法条监控默认每日 14 UTC，首次建立基线；邮件告警需要 `MONITOR_ALERT_EMAIL` 和 Resend。AI 引用按启用的引擎计费，默认每周，距上次非中断运行至少 20 小时才可手动再跑。在 `/admin/` 查看进度与引用。保留原有模型或 relay 配置；三个供应商 key 皆空即停用。IndexNow 定期提交新增或 lastmod 已变的网址。SQLite 的每日备份默认 2 UTC，保留 14 份，还应保存异机副本。Cloudflare 保持 Full (strict)、Always Use HTTPS、Respect Existing Headers，关闭 Rocket Loader；延续既有 TLS、HSTS 和 AOP 策略。AOP 先确认 Cloudflare 侧已启用匹配的客户端证书，源站用 origin-pull CA；真实 IP 只信任仓库内的 Cloudflare CIDR。旧 `deploy/README.md:60–65,124–140,163–174`。
- **协议 2 中控台（按需）。** 本地发布无需配置中控台。远程配置命令需要目标 VPS 有 Python ≥3.7（标准库）。用部署用户在本站根目录按下例安装，每台机器的每个部署用户一次。调度器与解析器安装在 `~/.local/bin/`，自动方式在 `~/.ssh/authorized_keys` 写入受限公钥，禁止 PTY 和转发。对照安装输出与中控台的 SSH host key 类型、SHA256 指纹后再绑定 slug。通常能直接发现 `/opt/feestate`；其他路径可登记在 `~/.config/site-kit/sites`。检出目录、`.env`、可执行的 `deploy/update.sh` 均属部署用户。仅中控台主机需要出站 SSH 客户端、私钥和 known_hosts。受管站要给中控台访问后台，再在 Access 加 Service Auth 策略，并将其 Client ID 列入 `ADMIN_SERVICE_TOKENS`。远程修改会保留最近 10 份私密配置备份（`.deploy/env-backups/` 为 0700、文件为 0600）。远程上传 Google JSON 还要求部署用户 UID 1000 及目标可写。见新 `deploy/remote.sh:15–41,64–76,96–139,194–198,378–404,429–447`、`deploy/README.md:133–161`。

```bash
cd /opt/feestate
python3 -c 'import sys; sys.exit(sys.version_info < (3, 7))'
# 在 Servers → Add 复制完整命令，替换以下公钥占位符。
./deploy/remote.sh --install --hub-key 'ssh-ed25519 <中控台公钥的Base64部分> site-kit-hub'
```

手工安装用 `./deploy/remote.sh --install`，再把输出中的占位符换成指定公钥并将整行加入 authorized_keys。以后常规发布用 `./deploy/update.sh`，同一发布修改公开配置后用 `./deploy/update.sh --rebuild`。在维护窗口以外保持 git 工作区干净，密钥、冷备份和数据库均放在版本控制之外。
