# FeeState

按州做的房东收费规则自查工具。首发州：伊利诺伊（HB 3564 / 765 ILCS 705/35，2027-01-01 生效）。方案见 `PLAN-v3.1.md`。

Next.js 静态导出（`output: 'export'`）。只有支付与验权走一个小后端（`server/`）；检查器、Listing 检查、文档生成全部在浏览器里运行，费用清单只存在浏览器 localStorage。

## 本地开发

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 规则、文档、物业版、Word 导出的测试（Vitest）
npm run build      # 产出 out/
npm run preview    # 用接近线上 nginx 的行为预览 out/（补斜杠 301、真 404），端口 4173
./deploy/tests/run.sh   # 部署脚本的桩测试，不需要 Docker 和 nginx
```

Node 版本见 `.nvmrc`（26）。

## 目录

| 路径 | 内容 |
|---|---|
| `rules/il/*.json` | 规则数据：`meta`（法条、生效日、来源）、`rules`（每条带 `source`、版本、`lastVerified`、关联测试）、`purposes`（用途 → 判定）、`synonyms`（名称词表，只触发追问）、`cases`（回归用例） |
| `engine/` | 不依赖 UI 的纯 TypeScript：适用性、五态判定、汇总与报告文本、文本提取、Listing 检查 |
| `components/` | 检查器三步流程、整改报告、Listing 检查、第一页草稿预览 |
| `content/il/` | 内容页（TSX）与 `changelog.ts`（更新日志、复核状态） |
| `app/` | 路由：`/`、`/[state]/`、`/[state]/[slug]/`、`/privacy/`、`sitemap.xml`、`robots.txt`、404 |
| `deploy/` | Docker Compose + 宿主机 nginx 反代 + Cloudflare 的安装、发布、卸载脚本，见 `deploy/README.md`。2026-12-17 起是 site-kit 的部署协议 2，由 `upgrade-site.sh` 原样同步（本站只改 `smoke.txt`、`smoke-api.txt`）；本站的部署设定在根目录 `docker-compose.yml`、`Dockerfile`、`server/Dockerfile`、`.env.example`；从旧 `FEESTATE_*` 切换的步骤见 `docs/deploy-protocol-2.md` |

## 页面（首发 8 页 + 2）

| URL | 页面 |
|---|---|
| `/il/` | 费用检查器（工具即落地页） |
| `/il/hb-3564/` | 法律总览 |
| `/il/banned-fees/` | 被禁费用总表（可搜索）+ 非禁项 |
| `/il/application-fee/` | $50 申请费专题 |
| `/il/first-page-disclosure/` | 第一页披露要求 + 草稿预览 |
| `/il/listing-disclosure/` | Listing 披露要求 + 检查工具 |
| `/il/faq/` | FAQ / 辟谣 |
| `/il/methodology/` | 方法说明、复核状态、更新日志 |
| `/`、`/privacy/` | 品牌首页（各州索引）、隐私页 |

## 二阶段新增（2026-11-16）

| URL | 内容 |
|---|---|
| `/il/first-page-disclosure/` | 第一页披露**正式版生成器**：当事人与房屋信息、费用分组与合计、公用事业声明、可选费用单列、签收栏、页序选择。免费可打印；Word 版在个人包里 |
| `/il/landlord-pack/` | $39 个人包：第一页披露 Word 版、租约费用附件、披露文案包、芝加哥与 Cook County 要点卡，全部按用户的费用清单填好 |
| `/il/portfolio/` | **（上线时隐藏，页面不构建，见 PLAN S15）** $99 物业版：多物业工作台、跨物业问题汇总、一份费用清单套用到多处、待办追踪、CSV 审查记录、项目文件导出导入 |
| `/il/chicago-rlto/`、`/il/cook-county-rtlo/` | 地方叠加页，由 `rules/il/local.json` 生成 |
| `/il/<逐项 slug>/` | (c)(2)–(11) 十个逐项页，由规则 JSON 加 `content/il/items-data.ts` 生成 |
| `/il/compliance-checklist/`、`/il/tenants/` | 可打印清单、租客页 |
| `/checkout/` | 结账页（Stripe） |
| `/unlock/` | 邮箱找回购买（Restore a purchase）；也负责收尾未完成的订单 |

**地方规则已进判定**（`rules/il/local.json`）：芝加哥滞纳金公式 § 5-12-140(h)、押金存放与退还 § 5-12-080/081；Cook County 滞纳金 § 42-804(F)(9)、押金 1.5 倍上限 § 42-811、move-in 费逐项清单。入口新增「月租金」，只用于算地方上限。地方层只会把结果变严，不会放宽（有不变量测试）。

**第一页页序**：IDHR 答复前是开放问题。答复来了改 `rules/il/firstPagePolicy.ts` 一个文件（`status`、`note`、各选项的 `official`），生成器、页面文案、文档页脚都从这里读。

**付费与验权（后端验权 + 邮箱找回）**

- 契约在 `docs/payments-api.md`（v2），前后端都以它为准。后端在 `server/`（Node、SQLite、Stripe、Resend，由 Codex 实现），前端是 `components/Checkout.tsx`、`lib/payments.ts`、`lib/entitlements.ts`。`tests/contract.test.ts` 让前端客户端直接对着后端跑（Stripe 和发信用替身），两边对契约的理解不一致时这里会红。
- 结账是**盖在当前页上的弹窗**（`components/CheckoutHost.tsx`，挂在全站布局里）：购买按钮调用 `openCheckout()`，或在任何页面地址后加 `?buy=pack`；旧地址 `/checkout/?product=pack` 会跳到个人包页并打开弹窗。物业版隐藏期间只有一个方案，不显示方案选择。弹窗内：左栏选方案、填邮箱、选支付方式，右栏是金额明细、条款和支付按钮。版式参照 X 订阅结账页，文案和品牌是我们自己的。
- **展示哪些支付方式完全由 Stripe 决定**：钱包按钮按买家设备是否支持显示，其余方式按 Stripe 后台为该金额、币种、国家启用的显示。前端代码里不出现任何支付方式的名字；要增减支付方式，在 Stripe 后台开关，不用改代码、不用重新发布。卡号只进 Stripe 的输入框，不经过本站表单和服务器。
- **付款后本浏览器立即解锁**，买家不需要输入或保管任何东西。没有账号、没有密码、没有密钥。
- **换浏览器或设备**：在 `/unlock/`（Restore a purchase）输入付款邮箱，服务器经 Resend 发一封带一次性链接的邮件（30 分钟有效、只能用一次），点开即解锁。无论邮箱下有没有购买，接口回答都一样，不泄露谁买过。
- 浏览器里存的是服务器签名的令牌（默认 90 天，临期自动续）。每次打开付费工具都向 `/api/entitlements` 确认；退款或拒付后服务器吊销，工具随即锁回。后端连不上时，最近 7 天内验证过的继续可用。
- 价格以服务器为准，前端只传商品 id。
- **仍然存在的局限**：付费工具的代码在浏览器里运行，改页面脚本的人仍能绕过。买家结账时把邮箱打错，就没法在别的设备找回，只能靠 Stripe 的支付流水人工查。

上架步骤：

1. Stripe 后台拿到 publishable key、secret key，建 webhook（地址和事件见 `server/README.md`），拿到 webhook secret。
2. Resend：验证发信域名（SPF、DKIM 记录加到 Cloudflare DNS），建一个只有发信权限的 API key。
3. 填服务器 `/opt/feestate/.env`（权限 600）：`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`、`STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`、`LICENSE_SIGNING_SECRET`（`openssl rand -hex 32`）、`RESEND_API_KEY`、`MAIL_FROM`、`FEESTATE_REAL_IP=1`（不开的话，限流会把同一个 Cloudflare 节点后面的所有买家算成一个人）。
4. 重新发布。没填 publishable key 时，购买按钮显示「Not on sale yet」，结账页的支付区是空白占位。

本地预览用 `.env.local` 里的 `NEXT_PUBLIC_UNLOCK_ALL=1` 打开全部付费工具；这个变量不会进 Docker 构建。

**线上状态**：用户告知 2026-11-17 网站已部署，真实 Stripe 支付与 Resend 发信已在线上走通（本仓库没有记录具体测试项）。本地自动化测试：后端 40 项、前后端契约 8 项（含在前端 147 项内）。物业版上线时隐藏：`lib/site.ts` 的 `PRODUCTS.portfolio.live = false`，后端 `PRODUCTS_ON_SALE` 默认只卖 `pack`。

**安全与部署**：页面带 CSP（`app/layout.tsx` 生成 `<meta>`，按环境变量里的分析脚本域名放行）；容器加 `X-Frame-Options`；宿主机可选开启真实客户端 IP 与 Authenticated Origin Pulls（见 `deploy/README.md`）；`.github/workflows/ci.yml` 跑测试、类型检查、构建、部署脚本测试和 shellcheck。

**法条二次核对**：2026-11-15 由 Codex 对照 ILGA 已颁布 PDF 复核，改正了 5 处（见 `content/il/changelog.ts` 的 2026-11-15.2）。2026-11-17 合作律师（非伊利诺伊执照）通读了已颁布文本，并审核了规则与结果文案、第一页与文档模板、芝加哥与 Cook County 条款、销售条款与隐私页，未提出修改。伊利诺伊执照律师审核尚未做。

## 管理后台（2026-11-17）

- 地址 `/admin/`，静态页面，用 Astryx 组件库（`@astryxdesign/core` + `theme-neutral`）加 Recharts 图表。界面来自 `@site-kit/admin` 的 `AdminApp`（从 `vendor/site-kit-admin-0.8.1.tgz` 安装）。代码：`app/admin/`、`lib/admin/`（`console.ts` 后台设置，须与 `server/site.config.js` 的 `admin` 一致，`tests/admin-contract.test.ts` 守着；`vocabulary.ts` 词表；`inventory.ts` 页面清单）。构建时另出 `/admin/inventory.json` 与 `/admin/vocabulary.json` 给中心后台读。接口契约：site-kit 的 `docs/api/admin-api.md`（v1.6；本仓库 `docs/admin-api.md` v1.10 只作切换前的记录）；后端是 `@site-kit/server`，FeeState 的配置在 `server/site.config.js`（Codex）。
- **登录只靠 Cloudflare Access**：在 Cloudflare Zero Trust 给 `/admin*` 和 `/api/admin/*` 建 Access 应用，后端校验 Access 的 JWT（`CF_ACCESS_TEAM_DOMAIN`、`CF_ACCESS_AUD`，可选 `ADMIN_EMAILS`）。没配这两项时后台接口一律 404，页面显示「未配置」。远程 API `/api/remote/*`（site-kit 0.7.0 起）不经过 Access：程序带后台「API access」页生成的令牌（`Authorization: Bearer skt_…`）调用，权限等同 `/api/admin/*`，只有令牌本身不能管理；没生成令牌时一律拒绝，同一地址 10 分钟内错 20 次锁定。Access 应用不要盖住 `/api/remote/*`。
- 功能：概览（销量、退款与净额、近 12 个月付款笔数（只是运营数字，不是税务门槛）、法条变更、开关状态）；流量（读 GA4 Data API，需服务账号 `GA4_PROPERTY_ID`、`GA4_CREDENTIALS_FILE`）；订单与销售（列表、搜索、撤销访问权；撤权不算退款，退款以 Stripe 报来的金额为准）；法条监控（每日检查 6 个页面，变更出 diff，可标记已审阅，`MONITOR_ALERT_EMAIL` 收提醒）；开关与设置（总销售、邮箱找回、物业版上架、全站横幅、外部表单链接、**价格与限时优惠**：价格以服务器为准，优惠按开始、结束时间自动生效与失效，下单时按当时的有效价扣款；环境变量 PRICE_*_CENTS 只做初始值）。
- **补页建议（Page ideas，2026-11-20，契约 v1.3）**：后端只取数据——Search Console 搜索词（`GSC_SITE_URL`，与 GA4 共用服务账号）、Bing Webmaster 搜索词与关键词研究（`BING_WEBMASTER_API_KEY`、`BING_SITE_URL`）、GA4 落地页的检查/结账/购买事件、竞品页面的标题与问题（清单在 `server/site.config.js` 的 `competitorSources`，每周读一次，只存提纲不存正文）。候选页由 `@site-kit/admin` 的引擎按固定规则在浏览器里算（词表 `lib/admin/vocabulary.ts`，本站页面清单 `lib/admin/inventory.ts` 在构建时生成），不调用 AI。每条建议列出数据依据和分数构成，可记 Planned / Later / Rejected / Done 与备注（存后端），可导出 Markdown。2026-11-20 起（契约 v1.4）按类型分标签页切换，另有「上升搜索」（Google 本期新出现或展示翻倍的词，同时以趋势系数抬高相关建议的分数；上一周期没有数据时不计）和「Google 收录」（Search Console 网址检查，每页每天最多查一次；未收录、Google 另选规范网址的页面会出现在「优化现有页」）。竞品页面的导航、页脚类通用问句不计入。建议不会自动发布或改文案；选中后照常走规则、用例、更新日志、菜单、smoke 与署名流程。流量页另有「落地页」表（含 AI 助手带来的会话）。
- **IndexNow（2026-11-20，契约 v1.5）**：后端在 API 启动约一分钟后和之后每天读一次站点地图，把新增或 `lastmod` 变化的网址提交给 IndexNow（Bing 及共享协议的搜索引擎，不含 Google）；密钥文件 `public/<key>.txt`，后台「Page ideas → IndexNow」可看最近几次提交并手动触发。
- **AI 引用（AI citations，2026-11-26，契约 v1.7）**：后端每周把 58 个固定问题（`server/site.config.js` 的 `aiQuestions`；有本站对应页的配上目标页，没有的目标页为空、照样问，用来看该补什么页）分别问 Perplexity、OpenAI、Gemini 的 API（各自带网页搜索，密钥 `PERPLEXITY_API_KEY`、`OPENAI_API_KEY`、`GEMINI_API_KEY`，没配的跳过；OpenAI 可用 `AI_CITATIONS_OPENAI_BASE_URL` 改走兼容的中转地址，契约 v1.8），记下每个回答引用的网址、所用模型、引擎报告的搜索词和回答原文；再按竞品页面的抓取规则把被引用的外站页面读一遍，只记它提没提到、链没链到 FeeState。后台「AI citations」（`@site-kit/admin` 的同名分区与引擎，FeeState 的官方来源设置在 `lib/admin/console.ts`）显示：各引擎引用本站/目标页/首推/点名的数量和与上周同题同模型的对比、按运行的走势、被引域名排名、要争取的页面（被 2 个以上回答引用且没提 FeeState，政府网站和官方法典不算，契约 v1.8；可一键加进竞品页面）、本站被引页面、逐题结果与回答原文（标明未经核对）、引擎的搜索词，可导出 Markdown。API 回答不等于各家 App 里看到的；回答原文只在后台看，不进网站。手动运行每 20 小时最多一次（按次计费）。
- **运行时开关**：网站各页通过 `/api/config` 读开关（`lib/siteConfig.ts`），改了约一分钟内生效，不用重新构建。物业版页面现在始终构建，开关关闭时显示「暂未提供」；搜索收录仍看构建时的 `PRODUCTS.portfolio.live`（为 false 时该页 noindex、不进站点地图）。
- **样式隔离**：网站页面在路由分组 `app/(site)/`（地址不变），它的 `layout.tsx` 加载 `app/globals.css`、结账弹窗、横幅和统计；后台在 `app/admin/`，只加载组件库样式。新增网站页面放进 `app/(site)/`。

## 统计（Google Tag Manager）

- 容器 `GTM-P8M9JSH3`（`lib/site.ts` 的 `GTM_ID`，可用 `NEXT_PUBLIC_GTM_ID` 覆盖或置空关闭），由 `components/Analytics.tsx` 在浏览器里加载，GA4 在容器里配置。
- 按地区设置同意状态（2026-11-17 起）：欧洲经济区、英国、瑞士默认 analytics_storage=denied（无 Cookie）；其他地区（含美国）默认 granted，GA 设置 `_ga` Cookie。广告类同意在所有地区都是 denied。隐私页与此一致，改其一必须同改另一。不在 `/unlock/`（地址里可能有一次性令牌）、`/admin/`、本地地址加载。
- 在无法访问 Google 的网络里（例如中国大陆不开代理），GTM 加载失败，这类访问不会被统计。
- 工具事件（`lib/analytics.ts`）以 `dataLayer.push({event})` 发出，要在 GTM 里建一个 GA4 事件代码、触发条件为这几个自定义事件名，后台的「Tool events」才有数。

## 改规则时

1. 改 `rules/il/*.json`，同步提高 `meta.json` 的 `version` 与 `lastVerified`，以及被改规则自己的 `version` / `lastVerified`。
2. 在 `rules/il/cases.json` 增改用例，并把用例 id 写进对应规则的 `tests`。测试会校验每条规则都有用例、每个 id 都存在。
3. 在 `content/il/changelog.ts` 记一条更新日志。
4. `npm test`。构建镜像时测试不过则构建失败，线上不受影响。

判定原则（测试里有不变量守着）：

- 名称不定罪也不放行：只给名称、没选用途，一律是「信息不足」。
- 名称指向被禁类别而所选用途不同，先判「信息不足」，用户确认后才放行。
- 没有「合规」状态；绿色只代表「当前检查未发现问题」，并带限定语。
- 芝加哥 / Cook County 的押金、move-in 费、late fee 不给绿色（地方规则未覆盖）。

## 环境变量

构建期变量见 `.env.example`。`NEXT_PUBLIC_*` 会进入客户端包，只放公开值。分析脚本、反馈表单、候补名单的地址留空时，对应脚本和按钮不会出现，隐私页文案也会随之变化。

## 人工审核状态

审核状态只记在 `content/il/changelog.ts` 的 `REVIEW_STEPS`，方法页的表格和每页署名都从这里生成。只有真的做过才能标 `done`。

- 已完成（2026-11-17）：对照已颁布文本的人工通读；合作律师（非伊利诺伊执照）审核规则、结果文案、文档、地方条款、销售条款与隐私页。
- 未做：伊利诺伊执照律师审核。做了之后把对应步骤（`by: 'attorney_il'`）标 `done`，署名才会写 "Reviewed by an Illinois attorney"。
- 以后改规则、改条款，或接入新的分析脚本、表单，要重新请人看相应部分。
