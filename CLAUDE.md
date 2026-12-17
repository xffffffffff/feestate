# FeeState — 给接手会话的说明

按州做的房东收费规则自查站，首发伊利诺伊（765 ILCS 705/35，2027-01-01 生效）。
Next.js 静态导出 + 一个只管支付与验权的小后端。代码已写完一、二阶段，**已部署上线**（用户告知，2026-11-17）。物业版（$99）上线时隐藏，见 `PLAN-v3.1.md` S15。

先读这三份，再动手：

- `PLAN-v3.1.md` 顶部的「实施同步记录」和末尾的「附录 C」：做了什么、与原方案哪里不同、什么没验证。
- `README.md`：目录、页面、命令、付费与验权的说明。
- `docs/payments-api.md`：前后端接口契约。改支付相关的东西，先改它。

## 常用命令

```bash
npm test                  # 前端与引擎测试（Vitest），含对后端的契约测试
npx tsc --noEmit          # 类型检查
npm run build             # 产出 out/；改完必须跑，用户的预览读的是 out/
bash deploy/tests/run.sh  # 部署脚本桩测试
(cd server && npm test)   # 后端测试
```

改完代码的收尾顺序：类型检查 → 测试 → 构建。三样都过了才算完。

## 必须遵守

- **不要在后台启动任何网站或服务**（`npm run preview`、`next dev`、后端都不行）。用户自己在终端跑 `npm run preview`，地址 `http://localhost:4173`。它直接读磁盘上的 `out/`，所以重新 `npm run build` 后刷新即可。连不上就请用户启动。
- 用内置浏览器验证时，往 localStorage 写的测试数据用完要清掉（键名 `feestate:il:v1`、`feestate:il:portfolio:v1`、`feestate:licenses:v3`、`feestate:pending-order:v1`）。
- 已是 git 仓库（远端 `origin` 在 GitHub）。只在用户明确要求时提交或推送；不要切分支、不要改写历史。
- `deploy/` 自 2026-12-17 起是 site-kit 的部署协议 2（`deploy/PROTOCOL`），由 `../site-kit/scripts/upgrade-site.sh` 原样同步，除 `smoke.txt`、`smoke-api.txt` 外不要手改；`deploy/` 下的文件不得出现 “feestate” 字样（site-kit 部署测试 T11）。本站的部署设定在根目录 `docker-compose.yml`、`Dockerfile`、`server/Dockerfile`、`.dockerignore`、`.env.example`（`SITE_*` 变量，旧的 `FEESTATE_*` 已不用）；升级后脚本会列出这些文件与模板的差异，要并入的改动交给 Codex。服务器从旧方式切换的步骤见 `docs/deploy-protocol-2.md`。
- **后端（`server/`）和部署脚本（`deploy/`）由 Codex 负责**。要改就按 `~/.claude` 记忆里的命令派给它，并划清它能动的文件；它的结果要自己跑测试、看 diff 后再采纳。
- **Gemini 只做只读审查**（照 site-kit 的分工，用户 2026-12-17 要求加进来）：不写任何文件，做独立的第二遍审查（Codex 改的 `server/`、`deploy/`，接口契约，大的前端改动）和 Google 相关的问题。写任务书 `.gemini-runs/task-<名字>.md`，运行 `.gemini-runs/run.sh <名字>`（默认 `gemini-4-carbon-high`，大任务十来分钟，放后台跑），答复在 `result-<名字>.md`，过程日志 `log-*` 不进 git。它碰不到本仓库，只读 `~/.cache/feestate-gemini/` 里的快照：git 不忽略的文件，没有 `.git`、`.env.local`、`marketing/`，没有符号链接；`_review/` 放 git status、未提交的 diff 和最近的提交，要它看某段提交就设 `GEMINI_RANGE=<范围>`。终端只许 `ls`、`wc`，**不给任何 git 命令**：`git diff --no-index` 能读任意文件（2026-12-17 用探针在 site-kit 的设置下读到了仓库外的文件），`--output` 能写文件。改 `run.sh` 的权限后，要用探针（快照外放一个带随机串的文件，让它读、搜、用命令读、写文件）重新验证，探针文件用完删掉。它的结论和 Codex 的一样，自己核对后再采纳，并告诉用户哪些结论来自 Gemini；法律内容上它的说法只是线索，不能当来源，法条仍以成文法原文为准。只有 Claude 提交。
- 本机没有 Docker、nginx、shellcheck；`ilga.gov` 从这里连不上（Codex 能连）。不要假装验证过。

## 法律内容的规矩

这是 YMYL 内容，写错有后果。

- 只写成文法里有的东西。早期草案的条款（滞纳金上限、宽限期、move-in 费禁令、押金上限、$20 申请费）一律不得写成现行规定。
- 成文没说的，写「本条未规定」或标明是我们的解释，不要写成法定结论。
- 改规则要同时改：`rules/il/*.json`（版本号、`lastVerified`）、`rules/il/cases.json`（回归用例）、`content/il/changelog.ts`（更新日志）。
- 不出现「保证合规」「法律认证」这类措辞。没有「合规」状态。例外（用户 2026-11-24 同意）：`/il/hb-3564-compliance/` 的标题、H1、描述把 “compliance” 当任务名称用（对应搜索 “HB 3564 compliance for landlords”）；仍不得出现 compliant、ensure/guarantee compliance 或任何表示“已合规”的说法。
- 第一页披露与 Safer Homes 摘要的页序：IDHR 已于 2026-11-16 邮件答复——摘要必须附在租约最前面，摘要法不禁止把费用页放在紧随其后的租约正文第 1 页；IDHR 不解释 §35。注意法条：首页附摘要的规定在 765 ILCS 752/20（Summary of Rights for Safer Homes Act），每页底部要租客签名；IDHR 邮件引的 750/27（Safe Homes Act）是另一部法、另一件事，网站上不要照抄。生成器只保留这一种页序，文档一律不加 DRAFT。§35(b) 的「第一页」是否指这一页，仍待总检察长或法院。伊州执照律师 2026-11-19 的意见：摘要现为 4 页，费用页通常是第 5 页，属过渡安排；费用页标题用中性的 *Schedule of Non-Optional Rental Fees*，页面上不写「page 1」，也不写是否适用或豁免（这些只留在房东看的报告和文案包里）；页序和未决问题在下载、打印前说明（`firstPagePolicy.ts` 的 `deliveryNote`）。再有答复时改 `rules/il/firstPagePolicy.ts`，并同步改 `content/il/pages-disclosure.tsx` 的 conflict 一节（那段是手写的）。邮件原文和收件人姓名不得出现在网站上。

## 判定引擎的不变量（有测试守着，别绕开）

- 只给费用名称、没选用途 → 一律「信息不足」。名称不定罪也不放行。
- 名称指向被禁类别而所选用途不同 → 先「信息不足」，用户确认后才放行。
- 绿色只表示「当前检查未发现问题」，结果里带限定语。
- 地方规则层只能把结果变严，不能放宽。
- 被判禁止的费用不出现在任何披露文档里。
- 伊州律师 2026-11-21 书面答复后加的：申请费要先回答 §30（可重复使用的筛查报告）问题，未答或未定不给绿；按次收费的费用要有触发条件才算完成、才进文档，且不进任何合计；可退押金在第一页单列、不进费用合计；租客造成损坏按实际成本的（`lease_term`）不进任何费用表；绿色结果旁边带律师给的那句 “Based on your answers, this check found no issue under the provisions listed below.”（`FeeResult.qualifier`）。

## 支付与验权

- 结账页显示哪些支付方式**完全由 Stripe 决定**，前端代码里不写任何支付方式的名字。
- 卡号只能进 Stripe 的输入框。不要在本站表单里放任何能输入卡号的字段。
- 没有账号、没有密钥。付款邮箱是唯一身份；换设备用 Resend 发的一次性链接找回。
- 价格以后端为准，前端只传商品 id。构建时 `next.config.ts` 读一次 `/api/config`，把现价和促销写进静态 HTML（`lib/buildPrices.ts`）；浏览器加载后仍以 `/api/config` 为准。改价或促销结束后要重新构建，静态页才同步。
- 运营主体和卖方写在 `lib/site.ts`（`SELLER_NAME`、`SELLER_ADDRESS`），条款、隐私页、页脚共用。
- 本地预览靠 `.env.local` 的 `NEXT_PUBLIC_UNLOCK_ALL=1` 打开付费工具，线上不会有这个变量。
- 真实 Stripe 支付与 Resend 发信：用户告知 2026-11-17 已在线上走通（本仓库没有测试记录，会话里也没有亲自验证）。2026-11-21 用户换浏览器找回时收不到邮件，当时公开 DNS 里 feestate.com 没有 Resend 的 DKIM 与 `send` 记录（windx.uk 有）；用户修复后成功找回（用户告知）。注意：`/api/restore/request` 发信失败也照样回 200（防枚举），只在日志留 `restore email failed <状态码>`。再收不到，先查 `docker logs feestate-api` 和 Resend 的域名验证。
- Stripe 收据的名称、图标、颜色、客服邮箱来自 Stripe 账户的 Branding 与 Public details（2026-11-21 已改为 FeeState、`mail@feestate.com`）；收据上的商品行来自 PaymentIntent 的 `description`（契约 v2.4）。
- 销售税：**暂不代收**（用户决定，2026-11-17：外国卖家在美国要有 nexus 才有代收义务，现阶段销量远未到各州经济 nexus 门槛）。代码里没有计税逻辑。结账页不显示 Tax 一行（用户决定，2026-11-19：不计税时不显示），条款「we do not add tax at checkout」保持不变，不要改。将来要接时按 `docs/stripe-tax-plan-2026-11-17.md`（$39 含税价）实施。伊利诺伊对远程零售商的 200 笔门槛已自 2026-01-01 取消（IDOR 公告 FY 2026-12，2026-11-19 核实），公告所述只剩前 12 个月 $100k 销售额一项，且针对有形动产；本站数字产品是否适用、在哪些州登记，要请税务顾问判断。后台的订单笔数只是运营数字，不要再写成法定门槛。

## 管理后台与运行时开关

- 后台 `/admin/`（`app/admin/`、`lib/admin/`）是 `@site-kit/admin` 的 `AdminApp`（2026-12-09 起；2026-12-17 升到 0.8.1，从 `vendor/site-kit-admin-0.8.1.tgz` 安装；0.8.0 起后台可切换 English / 繁體中文；后台界面改动在 site-kit 里做，再重新打包），用 Astryx 组件库，**只在后台用**；网站页面不引入它。网站页面都在 `app/(site)/` 下，网站样式由 `app/(site)/layout.tsx` 加载，新页面放这里。
- 接口契约是 site-kit 的 `docs/api/admin-api.md`（本仓库 `docs/admin-api.md` 只作切换前的记录），后端是 `@site-kit/server`，FeeState 的配置在 `server/site.config.js`，由 Codex 负责。`lib/admin/console.ts` 必须与 `server/site.config.js` 的 `admin` 一致（`tests/admin-contract.test.ts` 守着）。回滚时 web 和 api 要一起回：新后台读不了旧 API 的设置格式。后台登录只靠 Cloudflare Access，后端校验 JWT，不要加任何绕过开关。例外（用户 2026-12-11 同意，site-kit 0.7.0 起）：远程 API `/api/remote/*` 凭后台「API access」页生成的令牌调用，等同 `/api/admin/*` 的全部读写（含订单邮箱、价格、横幅），不经过 Access；site-kit 没有关闭它的开关。没生成令牌时一律拒绝。令牌只在 `/admin/` 里生成，只给中控台或用户自己的脚本，泄露立即撤销；Access 应用只能保护 `/admin*` 与 `/api/admin/*`，不要盖住 `/api/remote/*`。
- 横幅另有构建时快照：`next.config.ts` 构建时读一次 `/api/config`，把当前横幅写进静态 HTML（`lib/buildBanner.ts`），首屏就有；浏览器加载后仍以 `/api/config` 为准。后台改了横幅要重新构建，静态页才同步。
- 横幅、表单链接、物业版可见、在售商品是**运行时设置**（`lib/siteConfig.ts` 读 `/api/config`），不要再写成构建时常量。
- 后台「Page ideas」（`@site-kit/admin` 的引擎；FeeState 的词表 `lib/admin/vocabulary.ts`、页面清单 `lib/admin/inventory.ts`）只出建议、不写内容。「Google searches」标签（2026-11-24）逐行列出 Search Console 的搜索词与落地页、展示、点击、CTR、排名，写明它进了哪条建议或为什么没进，并按 `searchVerdict` 的固定规则判断该页要不要优化（规则见契约同一节）；建议里的标题是中性的工作标题，不写「合法/违法/禁止」这类结论。`lib/admin/inventory.ts` 只能在服务端用（构建时在 `app/admin/page.tsx` 与 `app/admin/inventory.json/` 生成），别在 client 组件里直接 import。新增指南页后，若它是某个费用名称、主题或地方的专页，在 `lib/admin/inventory.ts` 的 `DEDICATED` 里登记，否则报告会继续建议做这一页。
- 后台「AI citations」（2026-11-26，契约 `docs/admin-api.md` v1.7「AI citations」）：后端每周把固定问题问三家 AI 引擎的 API，只为记录它们引用哪些页面；回答原文只在后台看（标明未经核对），**不得进网站、不得当作内容来源**（AI 回答可能把草案条款说成现行法）。问题清单在 `server/site.config.js` 的 `aiQuestions`（Codex 负责）；改措辞要换新 id，周对比只比同题同模型；本站还没有对应页的问题目标页为 `null`、照样问（用户 2026-11-26），后台「Per question」可只看这些题，用来决定补什么页。计算在 `@site-kit/admin` 的引擎（`tests/ai-citations.test.ts` 用 FeeState 的设置跑一遍）。新增指南页后，若有对应的固定问题，把该问题的 `target` 改成新页。OpenAI 可经兼容中转（`AI_CITATIONS_OPENAI_BASE_URL`，契约 v1.8，用户 2026-11-26 要求）；密钥只放服务器 `.env`，不进仓库。
- 统计用 GTM（`components/Analytics.tsx`）。同意按地区：EEA、英国、瑞士默认 denied（无 Cookie），其他地区 analytics_storage granted（设 `_ga` Cookie），广告类一律 denied；隐私页写的是同一套，改其一必须同改另一。不得在 `/unlock/` 加载；事件不带任何用户输入。

## 界面约定

- 站点文案是英文（面向伊利诺伊房东）；和用户沟通、运维文档、方案文档用中文。
- 样式只有一个文件 `app/globals.css`，没有 CSS 框架。颜色用文件顶部的变量。
- 页眉导航的数据在 `content/il/menu.ts`；新增指南页要加进去，否则 `tests/menu.test.ts` 会失败。
- 新增页面要同时加进 `deploy/smoke.txt`。
- **收费专题页和地方页都要有直达检查器的入口**（用户 2026-11-24）：页面上一个 `components/CheckerCta.tsx` 按钮，正文里的检查器链接和侧栏 “Open the fee checker” 都用 `checkerHref()`。映射在 `lib/checkerPrefill.ts`，新增这类页面要在那里登记，`tests/checker-prefill.test.ts` 守着：
  - 收费专题页（单项收费页、费用指南页、申请费页）登记在 `CHECKER_PREFILL`，链接带 `?fee=<页面 slug>`：检查器往清单里加这一项，只预选该页能确定的用途大类，决定结果的那一问留给用户；清单为空时一并加上申请费、押金、滞纳金三项常用费用（金额留空，用户删掉不收的）。
  - 地方页（芝加哥、Cook County）登记在 `LOCAL_PREFILL`，链接带 `?loc=<location>`：“Where is the property?” 还没答时直接选中该地；已答成别处时不覆盖，提示里给“Switch to …”按钮。
  - 检查器读完参数就从地址里去掉，刷新不会重复。
- Cloudflare 缓存（2026-11-23 用户让改成按前缀）：规则 “FeeState | Public sitemap pages - revalidate at origin” 匹配 feestate.com 上不带查询字符串的 GET/HEAD，路径以 `/il/` 开头，或是 `/`、`/about/`、`/privacy/`、`/terms/`；符合缓存条件，边缘 TTL 按源站头。HTML 是 `no-cache`，所以 Cloudflare 每次回源验证（响应头 `cf-cache-status: REVALIDATED`）。`/il/` 下的新页面自动生效，不用改规则；在 `/il/` 以外新增顶层页面时，要请用户把路径加进这条规则。排在它前面的 “Bypass API, admin, checkout and unlock” 不要动，`/il/` 下也不要放不能缓存的东西。改动后用 `curl -sI https://feestate.com/<路径>` 看 `cf-cache-status`：首次 `MISS`、之后 `REVALIDATED` 即正常，`DYNAMIC` 表示没被规则覆盖。
- **新增页面都要配图或动画**（用户 2026-11-23）：至少一张，放在讲到那件事的段落旁边，做法照四个费用指南页（`components/FeeFigures.tsx`，样式在 globals.css 的 “Fee guide figures” 一节）。
  - 用 HTML/CSS/SVG 画，不用截图，也不做 MP4。“视频”指 `components/LoopFigure.tsx` 的 CSS 循环动画：有暂停按钮、滚出屏幕即停、减少动态效果和打印时显示最终画面；时间线用同一节里的 `fig-in-N`。
  - 内容取自规则数据、真实文档模板（`content/il/fee-figures.ts` 从生成器截取费用页）或页面上已核对过的文字，不得在图里新增法律结论；本站做法要写明是 FeeState 的做法。用到编造数据的，图注以 Fictional example 开头。
  - 每张图是一个完整的 `<figure>`：画面包在 `data-nontext` 里（`lib/plainText.ts` 不把它放进 `llms-full.txt`），图注 `figcaption` 要放进去；画面整体 `role="img"` 加完整的 `aria-label`，里面不放可聚焦的链接。
  - 做完在桌面和手机宽度都截图看过：先 `npm run build`，再 `node scripts/check-figures.mjs <页面 slug…>`（Playwright 直接读 `out/`，不启动服务器；截图默认存到系统临时目录，可用 `SHOTS_DIR` 指定；有页面报错、手机横向滚动或页面没有图时退出码非 0）。
  - `tests/fee-figures.test.ts` 守着：设了 `published`（2026-11-23 及以后）的指南页没有 `<figure>` 就失败。新页面上线本来就要设 `published`。
- **YouTube 视频**（2026-12-04 起）：首页和 `/il/hb-3564/` 嵌了 100 秒介绍视频（https://youtu.be/jklgXkg-iFw ，频道 https://www.youtube.com/@feestate_W ）。数据在 `content/il/video.ts`，播放器 `components/VideoBlock.tsx`：先显示本站的封面图（`public/media/video/`），点了才从 youtube-nocookie.com 加载，点之前不向 YouTube 发任何请求。CSP（`app/layout.tsx` 的 frame-src）、隐私页 `#videos` 一条、`lib/video.ts` 三处说的是同一件事，改一处要同改另两处。页面放视频时同时设 `ContentPage.video`（输出 VideoObject 和章节 Clip，`tests/video.test.ts` 守着）。视频源文件在 `marketing/youtube/`，整个目录不进 git。
- 首页“怎么用”的演示是 HTML/CSS 动画（`components/CheckerDemo.tsx`，样式在 globals.css 的 “Checker demo” 一节），文字取自规则数据；检查器卡片样式大改时同步改它的外观。首页的费用附件截图由 `scripts/capture-home-media.mjs` 生成（Playwright 驱动本机 Chrome；先按 `NEXT_PUBLIC_UNLOCK_ALL=0` 构建并请用户开预览，脚本不启动服务），文件在 `public/media/home/`，尺寸写进 `content/il/home-media.json`。文档模板改了要重跑，跑完恢复正常构建。素材只用虚构数据并标 Fictional example，不得拍到 Portfolio、支付界面或横幅。
- 法条引用用 `Cite`，链接规则在 `content/il/citations.ts`；结构化数据共用 `lib/structuredData.ts`。`/llms.txt` 和 `/llms-full.txt` 由页面数据生成（`content/llms.ts`；全文由 `lib/plainText.ts` 从页面组件取文字），不要手写法律结论。
- 搜索摘要（2026-11-20 GEO 审计后）：标题用 `pageTitle()`，加「 · FeeState」超过 60 字符就不加后缀；描述不超过 160 字符（`tests/seo-content.test.ts` 守着）。Article 带 `datePublished`（`page.published`，缺省为上线日 `SITE_LAUNCHED`，署名行同步显示）、`image`、`about`（州法条，加上 `page.aboutLaws` 里的地方条例）。页面有 `faqs`（纯文本、与页面所示逐字一致）时输出 FAQPage；单项收费页的问答每条 40–80 词、带款项。
- IndexNow：`public/<key>.txt` 是公开密钥文件，必须与服务器 `INDEXNOW_KEY` 一致（compose 默认就是它）；后端按站点地图的 `lastmod` 只提交新增或变化的网址。所以改了页面正文就要更新该页 `updated`，否则 Bing 不会被告知。新页面上线时给它设 `published`。
- `'use client'` 文件里导出的普通常量，服务端组件拿不到值。共享数据放非 client 模块（例：`lib/products.ts`）。
- 生成的文档（第一页披露、附件、文案包、要点卡）共用 `engine/documents.ts` 的块模型，屏幕、打印、Word 三种输出都从它来。改内容改这里，不要分别改三处。
- 第一页披露打印必须在一页内：`components/DocPreview.tsx` 在打印前量高并缩放，改版式后要重新量。

## 还开着的事

见 `PLAN-v3.1.md` 附录 C。网站已部署。2026-11-17 合作律师（**非伊利诺伊执照**）通读了已颁布文本，并审核了规则与结果文案、第一页与文档模板、芝加哥与 Cook County 条款、销售条款与隐私页，未提出修改。方法页据此显示（`content/il/changelog.ts` 的 `REVIEW_STEPS`）。页面顶部一行只写发布日期、伊州律师审核日期和 how we check（用户决定，2026-11-21）；2026-11-26 起写作 “Reviewed by an Illinois-licensed attorney on November 26, 2026”（整站审核，见本节末），不再有 “in part”。AI 辅助核对只写在方法页的检查记录（`REVIEW_STEPS`）和更新日志里，页面顶部、关于页、`llms-full.txt` 每页那一行都不写（用户 2026-11-21）；但不得因此暗示内容经过律师审核。整站审核之前各轮审核覆盖了什么、其间改过什么，列在方法页 `#review-by-page` 的表里（同文件 `attorneyReviewRows`，数据来自 `ILLINOIS_REVIEW_BY_PAGE` 与 `ATTORNEY_REVIEW_BY_PAGE`），表上方一段说明整站审核。2026-11-19 一位**伊利诺伊执照律师**书面回答了审阅包里的问题（租客文件、申请费合计与收据、同月滞纳金合计、芝加哥与 Cook 排除、Cook 告知义务、结账与隐私措辞），用户同意据此署名（2026-11-20）。当时署名只出现在 `ILLINOIS_REVIEW_BY_PAGE` 列出的页面、只说它覆盖的那部分内容；2026-11-26 整站审核后不再按页区分。网站不写这位律师的姓名（具名署名需另付费，用户 2026-11-21），只写 “Illinois-licensed attorney”。结账同意文字与隐私页（审阅包第 8、9 题）律师认为基本没问题，另一位顾问也已确认维持现状（用户告知 2026-11-21），不改。2026-11-21 同一位伊州律师书面回答了第二轮问题（Q10–Q30，问题清单在 Claude Docs：https://claude.ai/artifact/5CSMRx74Yju5FnB3Q8R2Ne ，答复 PDF 由用户保存），据此改为规则 2026-11-21.1（见 `PLAN-v3.1.md` S25，含未落实的答复）。`ILLINOIS_REVIEW_BY_PAGE` 按答复日期分组，现在只作整站审核之前的记录。律师在 Q28 提醒：律师审核的说法要能拿出审核人、执照、日期、版本和范围，网站不写姓名，这些留在用户手里。

**整站审核（2026-11-26）**：用户告知同一位伊州律师审核了当天线上的整站（规则 2026-11-23.1；含此前没有律师审核的页面、各轮答复后与 11-23、11-24 的改动、检查器规则与结果文字、条款、隐私页与结账同意），认为基本没问题、维持现状。用户要求网站写成已由伊州律师审核，「部分审核」「改后未再审」一律不再出现。记录是 `REVIEW_STEPS` 里 `wholeSite: true` 的那一步，页顶、方法页、关于页都从它生成；更新日志里 11-26 及以前写「未经律师审核」的句子已改为 “reviewed by an Illinois-licensed attorney on November 26, 2026”（`tests/review.test.ts` 守着）。之后的规矩：① 新页面 `published` 晚于审核日，页顶自动不写审核；审核当天、审核之后才上线的页面（`published` 等于审核日）登记在 `changelog.ts` 的 `PUBLISHED_AFTER_REVIEW`，否则会误写成已审核（2026-11-26 的 move-in-fee、utility-fee、pet-fee 就是这样）。② 改了页面正文照常把 `updated` 改成当天；晚于审核日的，页顶自动加 “Updated …, after that review”，不要为了去掉这句不改 `updated`。③ 规则版本不等于该步的 `rulesVersion` 时，方法页自动注明之后的规则改动未经律师审核。④ 11-26 以后的更新日志照实写改动未经律师审核；再审后加一条新的 `wholeSite` 记录。⑤ 付费后才能下载的 Landlord Pack 文档与隐藏的物业版：2026-12-06 的审阅清单里用户标为已审、无修改（律师是否看了实际生成的文档，清单上没写）；物业版的审核不写进网站。 ⑥ 律师只审了部分页面时，在 `REVIEW_STEPS` 加一步 `pages: [slug…]`（不设 `wholeSite`）：这些页页顶写该日期，其余页不变，方法页与关于页自动加一句（`laterPageReviews`）；整站审核时才用 `wholeSite`。审核后改过、律师又审了这些改动的旧页也列进 `pages`（2026-12-06 的 hb-3564），页顶改写新日期、不再有 “after that review”。2026-12-03 用户告知伊州律师审了整站审核后新增的 move-in-fee、utility-fee、pet-fee、renters-insurance 四页及 11-26 加到旧页上的链接，没有问题（`PLAN-v3.1.md` S29）。当天把线上与本地构建逐页比过 `<main>` 正文：只差审核那一行和随构建环境变化的部分（本地解锁、在售商品、客服邮箱）。2026-12-06 用户告知伊州律师审了 12-03 之后新增与改动的全部内容（审阅清单：https://claude.ai/artifact/74nVTL9mM4dNhauu9MqZxs ），九项都没有问题：late-fee-calculator、cook-county-security-deposit、rental-fee-glossary 三页，hb-3564 的视频与法条标题两句，视频及其 YouTube 文字，隐私页 Videos 一条，新页链接，Landlord Pack 文档，物业版（`PLAN-v3.1.md` S31）。清单是把 12-03 版与当时版本逐页比 `<main>` 正文后列的。
