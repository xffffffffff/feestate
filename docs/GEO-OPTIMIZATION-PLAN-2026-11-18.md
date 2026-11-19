# FeeState GEO 优化方案

2026-11-18 · 整合 `docs/GEO-AUDIT-REPORT.md`（下称 A，45.5 分）、`GEO-AUDIT-REPORT2.md`（B，53 分）、`GEO-AUDIT-REPORT3.md`（C，50 分），并对照源码、线上页面、官方文档和法条原文逐条审核。

## 1. 结论

1. **现在不该追分数。** 三份报告的量表不同，同一维度差很多（可引用性 41、76、57，C 的正文还写 88）。网站 11 月 17 日才上线，AI 不引用、搜索没结果，主要是时间问题，不能说明内容差。
2. **最优先的是修会误导读者的内容。** 这是法律类网站，AI 一旦摘走错误表述，比不被引用更糟。审核确认有 5 处要在推广前改：审核署名范围过宽、漏了已生效的 §30、芝加哥和 Cook County 押金期限写得不准、1 月 1 日当天被直接判为适用、广告披露摘要写过头。
3. **其次是让每条结论能被单独引用、能点到原文。** 26 页里只有 3 页正文有外部来源链接，而把 `Cite` 组件改成链接，一次就能覆盖全站大部分法条引用。
4. **llms.txt、FAQPage 这类“AI 专用”做法不是重点。** Google 明确说不需要专用文件和标记，也不要求把内容切碎。
5. **时间窗口：** 距 2027-01-01 还有 6 周。P0 要赶在 12 月中那波推广之前完成。

## 2. 三份报告的审核结果

| 报告 | 可取之处 | 需要纠正或谨慎的地方 |
|---|---|---|
| **A** | 最有价值。独家发现 §30、押金起算点、前端与无 JS 价格不一致，1 月 1 日问题也说得最细 | 建议给 Portfolio 做可索引页，和“上线时隐藏”的决定冲突。给的广告披露英文句少了 “clearly and conspicuously”。押金部分漏了 Cook County 的 48 小时规则。首页 LCP 数字不能作为依据（见 §3） |
| **B** | 独家发现审核署名问题、检查清单口径、广告检查器不逐项查申请费、逐项页内链不足。元数据统计准确 | 署名问题说窄了，不止 10 个逐项页。平台分（如 Gemini 33）没有可复核依据 |
| **C** | 指出线上条款写成 “FeeState is operated by FeeState”、首页没有硬事实、产品结构化数据缺失 | 错误最多，见下表。P0 排序偏向 llms.txt 和 Schema，漏掉了所有法律内容问题 |

## 3. 冲突裁决

| 争议 | 裁决 | 依据 |
|---|---|---|
| llms.txt：C 列 P0，A、B 列低优先级 | **P2** | Google 文档说 Search 不使用也忽略它。对其他工具可能有用，成本低，但不值得排在前面 |
| FAQPage：C 说待定，并称 2023 年起仅限政府和健康站 | **不做** | C 的信息已过时。Google 的 FAQ 富结果已于 2026-05-07 全面停止展示，文档也已删除 |
| 首页 LCP 4.66 秒、TTFB 2.4 秒以上（A、B）与 TTFB 0.7 秒（C） | **都不作依据，先测** | 本机到站点解析为 `198.18.x.x`，走代理，从伦敦节点出口，TLS 握手就占 1.9 到 2.3 秒。A 记录的 1.86 秒与此吻合，所以这些数字很可能反映的是审计网络。要从美国网络和真实用户数据重测 |
| 压缩：A 写 gzip，C 写 Brotli | **没有问题** | 线上支持 Brotli。A 的客户端只请求了 gzip |
| 渲染：C 写“服务端渲染” | **纠正** | 实际是静态导出，所以运行时价格进不了静态 HTML，这一点影响 Offer 标记 |
| Offer 标 $19.90（C） | **先修价格，再加标记** | 线上 API 是 $19.90，但无 JS 的 HTML 只有 $39。现在加会造成标记和可见内容不一致 |
| 收费类别 11 项还是 10 项 | **1 项上限 + 10 项禁止** | §35(c)(1) 是附例外的上限，(c)(2)–(11) 是十项禁止。Product Hunt 的 “11 prohibited fee types” 要改，`PLAN-v3.1.md` 第 7 节的「11 类被禁费用一览」也要改 |
| C 建议写死“≤6 单元豁免”“$50 上限” | **不能这样简写** | 豁免要同时满足业主自住，$50 有第三方背景调查例外 |
| 公司名：C 写 “Windx Ltd” | **待你确认** | 仓库里只有 “Windx”，没有 “Ltd”。线上显示 FeeState，源码默认值是 Windx，说明线上环境变量设成了 FeeState |

## 4. 优化方案

### P0：推广前必须完成（建议 11 月 24 日前）

**P0-1 审核署名改为按页显示**（来源 B，范围比 B 说的更大）
- 现状：所有内容页都显示 “Read in full against the statute and reviewed by an attorney (not licensed in Illinois)”，来自 `app/(site)/[state]/[slug]/page.tsx:96`。但律师审核范围只列了规则与结果文案、第一页与文档模板、芝加哥和 Cook County 条款、销售条款与隐私页。`content/il/items-detail.ts:4` 和方案文档都写明 10 个逐项页未经律师审阅，FAQ 的新条目也是。HB 3564 概览、租客页、清单等页是否在范围内，记录里看不出来。
- 改法：给每页加审核状态字段，署名按页显示实际范围。未覆盖的页只写 AI 辅助核对。方法页列出逐页范围。
- 验收：10 个逐项页不再出现 “reviewed by an attorney”，`tests/review.test.ts` 增加逐页断言。**需要你确认律师实际看过哪些页。**

**P0-2 补上 §30 可复用筛查报告**（来源 A，已核实）
- 现状：全站没有提到。765 ILCS 705/30 已生效，合格报告下房东不得收报告访问费或申请筛查费，这会改变“我能不能收 $40”的答案。
- 改法：加到申请费页、FAQ、清单和申请费结果卡。结果卡只加提示，不改判定状态。
- 文案草稿：

  > If an applicant provides a reusable tenant screening report that meets 765 ILCS 705/30, you may not charge that applicant a fee to access the report or an application screening fee. The report must have been prepared within the previous 30 days by a consumer credit reporting agency at the applicant's request and expense, be available to you directly or through a qualifying third-party site, be free for you to access and use, and include the screening criteria you consistently use.

- §30 和 §35(c)(1) 的关系法条没有明说。如要写，必须标 “Our reading”。

**P0-3 修正押金期限**（来源 A，Codex 补充了 48 小时）
- `rules/il/local.json:29`（芝加哥）改为：

  > The deposit and any interest due are returned within 45 days after the tenant moves out, or within 7 days after the tenant gives notice of termination under § 5-12-110(g). Damage deductions need an itemized statement with estimated or actual costs within 30 days. If costs are estimated, paid receipts (or proof of actual cost for work by the landlord's employees) follow within 30 days after the estimate is provided (§ 5-12-080(d)).

- `rules/il/local.json:65`（Cook County）同样补“先估价、30 天内补收据”，依据 § 42-811(C)(2)，并加上：火灾或灾损终止后 48 小时内退还押金（§ 42-806(E)(4)）。
- `rules/il/local.json:82` 的主链接换成县政府 2026-06 的 PDF，20-3562 是案卷号，不是条号。
- 两地 $60、$35 的滞纳金算例正确，不用改。

**P0-4 单独处理 2027 年 1 月 1 日**（来源 A、B）
- 现状：§35(e) 写的是 “entered into after the effective date”。`components/checker/IntakeForm.tsx:75` 只有 “On or after”，`engine/applicability.ts:71` 直接给出 “§35 applies to this lease”。
- 改法：选项拆成“1 月 1 日之后”“1 月 1 日当天”“之前”。当天的标题改为按审慎口径筛查，报告和导出同步。引擎里已有 `boundary` 逻辑可复用。
- 文案统一：`pages-disclosure.tsx:14,16,126,128`、`pages-law.tsx:15,292,294`、`pages-phase2.tsx:377` 的 “from January 1” 改成 “entered into after January 1, 2027”。清单 `pages-phase2.tsx:274,336` 可保留“1 月 1 日或之后”，但要说明这是审慎做法。

**P0-5 修正广告披露摘要**（来源 A，已核实）
- `content/il/pages-disclosure.tsx:126` 的描述同时流向 meta、OG、Twitter、Article 和州入口卡片，改为：

  > For covered Illinois residential leases, clearly and conspicuously disclose non-optional fees in the listing or on a page linked when it is posted. State whether rent includes utilities in the lease disclosure or listing.

- `pages-law.tsx:29-30` 也有同样的简写，一并改。

**P0-6 公开真实运营主体**（来源 C，需要你决定）
- 线上条款写 “FeeState is operated by FeeState, a company based in the United Kingdom”，读者无法判断卖方是谁。
- 如果卖方是英国注册公司，英国 2015 年 Trading Disclosures 条例要求网站披露注册名称、注册地、公司编号和注册办公地址。具体适用情况请和你的会计师或律师确认。
- 改法：设置 `NEXT_PUBLIC_SELLER_NAME` 和 `NEXT_PUBLIC_SELLER_DETAILS`，页脚加一行卖方信息。

**P0-7 统一价格**（来源 A，已核实）
- 无 JS 的 `/il/landlord-pack/` 只显示 $39，浏览器里是 $19.90，促销到 2027-01-01 00:00 CST。
- 改法：构建时读取公开的 `/api/config`，失败时回退 `lib/site.ts:72`，静态页写出原价、活动价和截止时间，运行时继续以后端为准。1 月 1 日的更新要包含一次重新构建。

**P0-8 确认收录（由你操作）**
- Search Console 已接入。查看首页、`/il/`、`/il/hb-3564/`、`/il/application-fee/`、`/il/banned-fees/` 的收录状态，确认 sitemap 已提交。
- 开通 Bing Webmaster Tools 并提交 sitemap。

### P1：提升可引用性（建议 12 月 5 日前）

| 编号 | 改动 | 位置 | 验收 |
|---|---|---|---|
| P1-1 | `Cite` 改成指向官方来源的链接，每页末尾加 Sources。§35 用 ILCS 页并附 Public Act PDF 备用 | `content/il/pages-law.tsx:7` | 21 篇文章都有可点击的一手来源 |
| P1-2 | 10 个逐项页开头补州别、日期和豁免，见下方模板；描述缩到约 160 字符，最长的现在 324 | `content/il/pages-phase2.tsx:30` | 单独摘出首段不丢适用条件 |
| P1-3 | FAQ 中以 “No.”、“$50”、“Not in this law” 开头的回答，把主语写回首句。不为凑分拉长 | `content/il/pages-ref.tsx` | 每个答案脱离标题仍能看懂 |
| P1-4 | 按页维护真实修改日期。现在逐项页 11 月 17 日才写，却显示 11 月 15 日 | 各页 `updated`，`app/sitemap.ts:21` | 可见日期、`dateModified`、`lastmod` 一致，不批量刷新 |
| P1-5 | 逐项页至少再加一个相关入口，现在正文入链只有被禁费用页 | 申请费页、FAQ、两个地方页、逐项页互链 | 每页至少 2 个正文入链 |
| P1-6 | 静态 HTML 去掉隐藏的 Portfolio。现在 `/il/` 卡片和全站页脚都有 | `app/(site)/[state]/page.tsx:37`，`components/SiteChrome.tsx:52` | 关闭时 HTML 中没有链接，后台开启后能显示 |
| P1-7 | 清单的页序条目加链接，说明 §35(b) 的“第一页”仍未定 | `content/il/pages-phase2.tsx:305` | 与第一页披露页口径一致 |
| P1-8 | 广告检查器运行前说明申请费需人工核对 | `components/ListingChecker.tsx:44`，`pages-disclosure.tsx` 的 limits 一节 | 用户运行前能看到 |
| P1-9 | 首页加 Illinois 事实段，由规则数据生成 | `app/(site)/page.tsx` | 含适用日期、豁免两条件、$50 及例外、十项禁止 |
| P1-10 | 结构化数据：首页 `WebSite` + 带 `@id` 的 `Organization`，文章引用同一 `@id`，`/il/` 加 `WebApplication`。价格修好后加 `Product`/`Offer` | 根布局、文章模板 | HTML 可解析，字段与可见内容一致 |
| P1-11 | 缩短过长标题，先改申请费、芝加哥、Cook County | 各页 `title` | 主题和辖区在前 60 字符内 |

逐项页开头模板（不改写规则摘要，避免丢限定语）：

> {rule.summary} This applies to Illinois residential leases entered into after January 1, 2027; units in owner-occupied premises with six or fewer units are exempt.

首页事实段草稿：

> Illinois: 765 ILCS 705/35 applies to residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. It caps application fees at $50, with one third-party background check exception, prohibits ten specified fees, each with its own scope, and requires non-optional fees on the first page of the lease and in the listing or an accompanying web link.

### P2：有余力再做（12 月中前后）

- **公开示例报告页**（A、B 都提到）：固定虚构输入，由引擎在构建时生成，含州法、芝加哥、Cook County 场景。这是别人没有的内容，在 P2 里优先做。新页要同步加入 `content/il/menu.ts`（如适用）和 `deploy/smoke.txt`。
- **About / 编辑说明页**：运营主体、内容维护方式、审核范围、纠错入口。署名不得写成 Illinois attorney。
- **OG 分享图**：全站 0/26，可用 `output/brand/` 素材。
- **llms.txt**：由规则和页面数据生成，只列规范页面，避免手写法律结论后过期。
- **性能**：有美国网络或真实用户数据后再判断。HTML 边缘缓存、HSTS、CSP 响应头属于部署和安全事项，确需改动时派给 Codex。

### 站外（由你执行，P0 完成后开始）

1. 把 Product Hunt 文案改成 “$50 application fee cap plus ten prohibited fees”。
2. 12 月中按原分发计划发 Reddit、协会和房东社区，内容用被禁费用表和示例报告，先看各社区的自我推广规则。
3. 联系写过 HB 3564 的律所、法律援助和行业协会，争取资源链接。
4. `sameAs` 只放你确认归属的主页，请提供 Product Hunt、Indie Hackers、F6S 的准确链接。

### 监测

- 每两周记录一次：Search Console 的 Search Generative AI 报告（看展示量）、Bing AI Performance（看引用，预览版，是否对本站开放待确认）、Cloudflare 里已验证爬虫的访问。
- 固定 12 个问题，在 ChatGPT、Perplexity、Gemini、Copilot、Google AI Mode 人工复测，记录日期、回答、来源 URL 和表述是否准确。
- 1 月中做一次完整复盘。**不用审计工具的总分当目标。**

## 5. 明确不做

- 不加 FAQPage、HowTo 标记。
- 不为提高评分把内容切碎或拉长。
- 不做可索引的 Portfolio 页，物业版仍隐藏。
- 不写无来源的“受影响房东数”。
- 不在来源未确认时加 `sameAs`。
- 不公开 IDHR 邮件原文或收件人，也不照抄邮件里的 750/27。

## 6. 实施规矩

- 改规则要同时改 `rules/il/*.json` 的版本和 `lastVerified`、`rules/il/cases.json`、`content/il/changelog.ts`。
- P0-2、P0-3、P0-4 的新文案都没经过律师审核，上线时署名按未审核处理，并列入伊利诺伊执照律师的审核清单。
- 收尾顺序：类型检查、测试、构建。

## 7. 核实情况

| 内容 | 怎么核实的 | 状态 |
|---|---|---|
| 页面、元数据、JSON-LD、内链、价格、Portfolio、署名 | 读源码、扫描 `out/`、抓线上 HTML 和 `/api/config` | 已核实 |
| §30 | Codex（gpt-6.2-astra，xhigh）核对，我用 ILGA 检索结果独立确认了核心句和四项条件 | 已核实，实施时再对一次全文 |
| §35(b)、(c)、(e) | Codex 核对，与仓库已有的 11 月 15、16 日核对记录一致 | 已核实 |
| Cook County 押金和 48 小时 | Codex 核对，我直接提取县政府 PDF 文本确认 | 已核实 |
| 芝加哥七天起算点 | Codex 核对，官方法典检索结果确认 | 已核实 |
| 芝加哥“先估价、后补收据” | Codex 和报告 A 结论一致，官方页面对我返回 403 | **我未亲自读到原文，实施前要再核** |
| Google FAQ、llms.txt、生成式 AI 报告 | 读 Google 官方文档 | 已核实 |
| 真实收录、AI 引用次数、美国用户性能 | 没有后台数据 | **未验证** |

来源：[Google Search 更新记录](https://developers.google.com/search/updates) · [Google 生成式 AI 优化指南](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) · [Search Console 生成式 AI 报告](https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports) · [Bing AI Performance](https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/) · [765 ILCS 705/30](https://ilga.gov/legislation/ilcs/fulltext?DocName=076507050K30) · [P.A. 104-0479](https://ilga.gov/Documents/Legislation/PublicActs/104/PDF/104-0479.pdf) · [Chicago §5-12-080](https://codelibrary.amlegal.com/codes/chicago/latest/chicago_il/0-0-0-2639124) · [Cook County RTLO 全文](https://www.cookcountyil.gov/sites/g/files/ywwepo161/files/documents/2026-06/Cook%20County%20RTLO%20Code%20Section%2020-3562_20260611.pdf) · [英国 Trading Disclosures 条例](https://www.legislation.gov.uk/uksi/2015/17)
