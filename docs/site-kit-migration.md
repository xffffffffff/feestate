# FeeState API 迁移到 site-kit 0.4.0

API 使用随仓库打包的 `@site-kit/server`。商品、价格初值、外部数据源及后台清单配置集中在 `server/site.config.js`。继续使用 `feestate-data:/data`、`feestate.db` 和原 `LICENSE_SIGNING_SECRET`。v3 库保留 `user_version=3` 和旧顶层 `portfolioVisible`，首次接管添加 `kit_migrations` 核心登记及 `settings.flags`。

## 本地演练

取已经停止写入的 v3 数据库副本，保留同名 `-wal`、`-shm` 文件（如有）。先将原签名密钥安全地加载到环境，再从仓库根目录运行：

```sh
cd server
npm ci
npm test
node scripts/rehearse.js /tmp/copy/feestate.db
```

演练只打开临时复制的库，通过进程内 HTTP 检查旧格式授权、价格、开关和监控列表，比较每张表的行内容和来源文件的 SHA-256。预期只新增迁移登记和 flag 行。演练关闭备份，使用本地 Access 替身和禁用外部请求的传输层。测试用例另覆盖带 WAL 的副本和旧存储重开已迁移库。

## 回滚与前端

保留上一个发布标签的 API 镜像。需要回滚 API 时，在部署机使用原数据卷、原环境和原签名密钥执行 `FEESTATE_TAG=<旧标签> docker compose up -d --no-deps --no-build api`，然后检查本机 API 的 `/api/health` 与 `/api/config`。如需成对回滚 web 和 API，使用现有 `deploy/update.sh --rollback`。新建空库的 kit `user_version` 为 1，以上原卷回滚适用于接管的 FeeState v3 库。

旧镜像读取顶层 `portfolioVisible`，0.4.0 读取 `flags.portfolioVisible`。接管时复制初值，后续改动由当时运行的版本写到各自字段。切换版本前记录开关现值，切换后从对应后台核对并恢复；同时核对 `productsOnSale`。回滚时沿用当前库可保留迁移之后产生的订单。

公开配置从 `site.flags.portfolioVisible` 读取并回退到旧字段。后台已改用 `@site-kit/admin` 的 `AdminApp`（2026-12-09，`app/admin/`、`lib/admin/`，从 `vendor/site-kit-admin-0.4.0.tgz` 安装）。它只读写 `flags`：Portfolio 的「在售」（`productsOnSale`）与「网站上显示」（`flags.portfolioVisible`）是两个独立开关，各自保存，不再联动，也不再提示只开了一半；切换后在后台分别核对。流量落地页读 `events`（`check_started`、`checkout_started`、`purchase_completed`）。前端契约测试（`tests/contract.test.ts`、`tests/admin-contract.test.ts`、`tests/ideas.test.ts`、`tests/ai-citations.test.ts`）已改用 kit 的 `createApp({ config, … })`（`tests/kit-server.ts`）。新后台读不了旧 API 的设置格式，所以回滚必须 web 和 API 一起回。
