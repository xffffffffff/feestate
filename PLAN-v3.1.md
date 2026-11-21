# FeeState 伊利诺伊房东费用检查工具 — 落地方案 v3.1

- 制定日期：2026-11-15（v3.1：在 v3 基础上新增部署开发规格——Docker Compose + 宿主机 nginx 反代 + Cloudflare 证书检查；规格见附录 A，仅文档，尚无代码）
- 状态：**一、二阶段代码已落地，已部署上线**（用户告知，2026-11-17；物业版上线时隐藏，见 S15）。正文仍是 v3.1 的规划原文；实现与原文不一致的地方用「〔2026-11-16 实施同步〕」就地标注，汇总见下一节，未验证项见附录 C
- 一句话定位：Illinois landlords — check every fee against the 2027 rental fee law, free, and your fee list stays in your browser.
- 机会来源：第十三轮选词第 1 名。法律为 HB 3564 → Public Act 104-0479，写入《Landlord and Tenant Act》新第 35 条（765 ILCS 705/35）；配套法 HB 5234（Public Act 104-0514）于 2026-06-26 随即生效，把 HB 3564 的生效日由 2026-07-01 改为 **2027-01-01**（PA 104-0479 第 99 条原文仍印着 2026-07-01，引用时须同时注明 PA 104-0514，页面上的生效日以 ILGA 为准）。

## 实施同步记录（v3.1 落地后，2026-11-16）

这一节记录落地过程中**与 v3.1 原文不同的决定**。原文保留不删，方便对照。

| # | 位置 | 实际做法 | 依据 |
|---|---|---|---|
| S1 | 2.1 规则 3 | **更正**：第三方背景调查费的首年驱逐禁令不以逾期为条件，按时寄账单也适用（成文「Under no circumstances」） | Codex 对照已颁布 PDF 复核 |
| S2 | 2.1 规则 5、8、10 | **更正**：(c)(10) 的标准是租客「in no way contributed」；豁免位于 (e)；(f) 的救济是 monetary relief | 同上 |
| S3 | 2.1 规则 1、2 | **更正**：费用广告披露在 (b)(1)，utilities 在 (b)(2)；(b)(1) 对申请费没有例外；成文未定义「non-optional」；第一页的措辞是 explicitly contained | 同上 |
| S4 | 2.3、3.1 | 地方规则**已进判定**：芝加哥 RLTO 滞纳金公式与押金存放；Cook County RTLO 滞纳金、押金 1.5 倍上限、move-in 费逐项清单。入口新增「月租金」 | 用户指令「落二阶段」；条款由 Codex 核对 |
| S5 | 3.1 第 3 项 | 第一页披露由「草稿预览」**改为正式版生成器**，页序未定时文档保持 DRAFT 标记 | 用户指令：已询问 IDHR，先做出来，答复后再优化 |
| S6 | 8 | **$39 个人包已实现**（不再暂缓）；**$99 物业版已实现**（未等访谈与候补名单阈值） | 用户指令 |
| S7 | 4.1、4.4 | 付费由「Stripe Payment Link」改为**自建结账页（Stripe Elements）+ 后端验权**。网站仍是静态导出，新增独立后端 `server/` 只管支付与授权 | 用户指令 |
| S8 | 3.3、4.3 | 仍无账号。**以付款邮箱为唯一身份**：付款后本浏览器立即解锁，换设备用 Resend 发的一次性链接找回。曾短暂实现过访问码、许可证密钥两种方案，均已删除 | 用户指令 |
| S9 | 8 待决项 | 收款主体定为 **Windx（英国）**；退款政策定为**原则上不退**（重复扣款或确实无法使用除外）；新增销售条款页 `/terms/` | 用户决定 |
| S10 | 6 | 首发 8 页之外已做：10 个逐项页、芝加哥页、Cook County 页、可打印清单、租客页、两个产品页、结账页、找回页、条款页。逐项页没有等 GSC 信号 | 用户指令「落二阶段」 |
| S11 | 4.4、附录 A | 部署新增 `api` 容器、数据卷、`/api/` 反代；可选真实客户端 IP 与 Authenticated Origin Pulls；CSP；CI 工作流 | 落地需要 |
| S12 | 2.4 | 「模型交叉复核」已做一轮（Codex，读的是 ILGA 已颁布 PDF）；**人工通读与律师审核仍未做** | — |
| S13 | 3.1 第 3 项、S5 | **第一页披露一律不加 DRAFT 标记**（免费生成器、个人包；打印、Word、复制文本都不带）。未决项（未分类费用、超限、页序未选等）仍在屏幕上列出，提示「使用前先处理」。开关为 `rules/il/firstPagePolicy.ts` 的 `markDraft: false` | 用户决定（2026-11-16） |
| S14 | 3.1 第 3 项、S5 | **IDHR 答复已落地**（2026-11-16 邮件）：摘要须附在租约最前（法条为 765 ILCS 752/20，每页底部租客签名；邮件误引 750/27，已由 Codex 对照 ILGA 更正）；摘要法不禁止费用页紧随其后作为租约正文第 1 页；IDHR 不解释 §35。生成器删去「费用页在前、摘要另给」与「未决定」两个选项，只剩摘要在前；旧数据自动迁移。政策状态仍为 pending（§35(b) 的「第一页」未经总检察长或法院确认） | IDHR 邮件；用户指令「按清单改」 |
| S15 | 8、3.2 | **物业版（$99）上线时先不上**：`lib/site.ts` 里 `PRODUCTS.portfolio.live = false`，页面 `/il/portfolio/` 不构建，页眉、结账页、条款、隐私页、找回页都不出现；代码保留，改回 true 即恢复（同时把 `/il/portfolio/ 200` 加回 `deploy/smoke.txt`）。后端按契约 v2.1 的 `PRODUCTS_ON_SALE`（默认 `pack`）拒绝停售商品下单（`product_unavailable`），已买的不受影响；由 Codex 实现，后端测试 40 项 | 用户决定（2026-11-16） |
| S16 | 2.4、附录 C | **已部署上线**；对照已颁布文本的人工通读与律师审核已完成，但律师**非伊利诺伊执照**，审核范围：规则与结果文案、第一页与文档模板、地方条款、销售条款与隐私页，未提出修改。署名写 “reviewed by an attorney (not licensed in Illinois)”；伊利诺伊执照律师审核保留为待办 | 用户告知（2026-11-17） |
| S17 | 4.4、8 | **管理后台**（`/admin/`，Astryx 组件库）：概览、流量（GA4 Data API）、订单与销售、法条变更监控（每日抓取 6 个页面）、开关与设置（销售、找回、物业版、横幅、表单链接）。登录只靠 Cloudflare Access。开关改为运行时生效（`/api/config`）。网站接入 GTM（`GTM-P8M9JSH3`），GA 以无 Cookie 方式运行，隐私页相应改写（**未经律师审阅**）。契约 `docs/admin-api.md`；后端由 Codex 实现 | 用户指令（2026-11-17） |
| S18 | 4.3 | **统计同意改为按地区**：EEA、英国、瑞士默认拒绝（无 Cookie），其他地区（含美国）默认同意，GA 设置 `_ga` Cookie；隐私页的 Cookie 说法随之改变（**未经律师审阅**）。原因：全部默认拒绝时 GA4 报表看不到访客 | 用户决定（2026-11-17） |
| S19 | 2.1、3.1、4.4、附录 C | **按 2026-11-19 复审修正**：①判定加「合计」一层（同一申请的申请费对 $50、芝加哥/Cook 同月滞纳金、Cook 押金上限），房东可声明「从不一起收」（按组签名，增删改价后失效）；非可选费缺金额或频次不再给绿。②入口新增「地方条例是否覆盖本物业」，不确定按覆盖测算，选「不覆盖」只按州法查并提示仍适用的条款。③文档只写检查器已确认的费用，未确认、超限、缺字段、未答可选性的一律不进收费表与合计，列在屏幕上；附件第 5 节读检查器结果；文档按适用范围写开头一句；第一页带交付说明（存在 Word 属性里，不印在页上）。④广告检查并列显示费用本身的检查结果。⑤结账：比对服务器回传的商品、金额、币种，不一致不扣款并请买家重新同意；确认付款前就保存订单号，结果不明先查状态、不重复下单；快捷付款与普通按钮共用同一段同意文字；停售不自动换商品。⑥找回页链接一律整页跳转。⑦后台撤权、退款、争议分开记录；删除 150/200 笔税务提醒（IDOR FY 2026-12：200 笔门槛已于 2026-01-01 取消）。⑧配置按焦点与已知变化时刻刷新，横幅可设结束时间，倒计时按芝加哥日期。契约：支付 v2.3、后台 v1.2；后端由 Codex 实现。法律相关文案改在律师审核之后，**未经律师审阅**；§30 可复用筛查报告的追问未做 | 复审意见（Codex）+ 用户指令「全部修改」（2026-11-19） |
| S20 | 附录 C | **Cook County 改用法典编号**：RTLO 编入 Cook County Code ch. 42, art. IV 后为 §§ 42-101–42-116，网站全部引用随之改号；火灾或意外事故终止后 48 小时退押金原引 (E)(4) 有误，签署本为 (f)，现引 § 42-106(f)(4)；§ 42-102(b) 改按原文写（招租材料与申请材料、申请费／信用查询费／留房费之前）。原链接的县政府「2026-06」PDF 实为 2021-01-25 的替代草案，已换成 Municode 法典链接。未经律师审阅 | Codex 联网核对 + 本机对照签署本（2026-11-19） |
| S21 | 2.1、3.1、附录 C | **按伊州执照律师书面意见修改**（意见 2026-11-19，第 1–7 题）：①第一页改名 *Schedule of Non-Optional Rental Fees*，租客文件（第一页、附件）不再写是否适用或豁免，只留在房东报告和文案包；删掉「page 1」页脚，下载／打印前说明页序（摘要 4 页在前、费用页紧随其后通常为第 5 页、尚无官方确认）及 752/25 签收证据推定；待处理费用提示「交付前写进第一页或停收，否则租客可不付」。②申请费：收费高于第三方收据改判「禁止」（收据只支持其自身金额）；§30 提醒放在申请费结果第一条。③滞纳金按「同一个月租金」合计，勾选框用律师原句；芝加哥、Cook 页面与要点卡另列救济条款（芝加哥 § 5-12-140 末段、§ 5-12-180；Cook § 42-104(g)）。④地方覆盖「不覆盖」拆成两答：住所被排除（按排除类别列出仍适用义务：芝加哥 § 5-12-020(a) 业主自住六户及以下仍适用 § 5-12-130(j)、§ 5-12-160，(b) 类只保留 § 5-12-160；Cook 凡按 § 42-102(a) 排除都要做 § 42-102(b) 告知，§ 42-102(c) 所列住所另保留 § 42-113 防换锁）与 Cook 市镇自有条例（§ 42-101(d)，说明未检查该市镇规则）。⑤Cook § 42-102(b) 用律师给的原文。⑥豁免说明加 LLC（805 ILCS 180/5-1(c)、30-1(a)）与 Cook § 42-102(b) 提示。新增法律内容的条文 2026-11-20 由 Codex 联网核对。第 8、9 题（结账同意、隐私页）律师认为基本没问题，用户另请顾问确认维持现状的风险，暂不改。用户同意按页署名「Illinois-licensed attorney」，只列该页被覆盖的内容（`ILLINOIS_REVIEW_BY_PAGE`） | 伊州律师书面意见 + 用户指令（2026-11-20） |
| S22 | 6、附录 C | **后台「补页建议」（Page ideas）**：数据源为 Search Console 搜索词、Bing 搜索词与关键词研究、GA4 落地页的检查/结账/购买事件、7 个竞品页面的提纲（免费路线）；候选页按固定规则在后台浏览器里算（`lib/seo/`），不调用 AI，每条列出数据依据与分数构成，记录 Planned/Later/Rejected/Done，可导出 Markdown。只出建议，不自动发布；选中后照常走规则、用例、更新日志与署名流程。契约 admin v1.3；后端由 Codex 实现。上线前需在服务器配 GA4（Traffic 目前未连上）、GSC 服务账号、Bing API 密钥；真实数据下的效果**未验证** | 用户指令（2026-11-20） |
| S23 | 附录 C | **补页建议 v1.4**：后台改为按类型的标签页；新增「上升搜索」（用 GSC 上一周期数据，趋势系数进入分数）与「Google 收录」（URL Inspection API，后端缓存 24 小时、并发 4、15 秒预算）；未收录与规范网址被改选的页面进入「优化现有页」；竞品页面导航/页脚类问句不再计入。密钥位置改为检出目录外的 `/etc/feestate/ga4.json`（属主 uid 1000、权限 400），`secrets/` 加入 `.gitignore` 与 `.dockerignore`。按订单记录来源页**不做**：需改隐私页，与「隐私页暂不改」冲突（用户 2026-11-20 决定）。后端由 Codex 实现 | 用户指令（2026-11-20） |
| S24 | 6、附录 C | **GEO 审计剩余项**（HSTS 用户已在 Cloudflare 开启）：标题超 60 字符时不加品牌后缀，4 个标题、8 条描述改短；Article 加 `datePublished`（署名行显示发布日期，缺省为上线日 2026-11-17）、`image`、`about`（765 ILCS 705/35，芝加哥与 Cook 页另加各自条例）；FAQ 页与 10 个单项收费页输出 FAQPage；单项收费页 20 条问答改写为 40–80 词、可单独引用，未加入成文法以外的结论，Codex 联网对照法条核实；新增 `/llms-full.txt`（从页面组件生成全文）。**IndexNow**：公开密钥文件 + 后端按站点地图 lastmod 提交（契约 v1.5，Codex 实现）。以上未经律师审阅 | 用户指令（2026-11-20） |

**分工**：后端（`server/`）、部署加固、法条与地方条例核对由 Codex 完成，Claude 负责前端、规则引擎、契约（`docs/payments-api.md`）与审查。

---

## 修订记录（v3 → v3.1，2026-11-15）

| # | 位置 | 修订 | 来源 |
|---|---|---|---|
| 1 | 2.1 规则 1 | 删除「与租金总额一并披露」：成文 (b) 并无此要求，并列只是版式选择 | 对照 ILGA 页面核实 |
| 2 | 2.1 规则 3 | 「待核」两项清零：14 天内未开账单及收据则该第三方背景调查费被免除；该费用在租约第一年内不得作为驱逐依据。不得扩大解释到所有申请费 | ILGA 页面核实；Codex 同结论 |
| 3 | 2.1 | (c)(1)–(11) 编号与 (d)(e)(f) 款已对照 ILGA 页面核实，去掉「编号待复核」 | ILGA 页面核实 |
| 4 | 2.1 规则 1、3.1 | 「第一页」冲突升级：Safer Homes 摘要须作为租约第一页并由租客逐页签收，与 §35(b) 的「第一页」并存无官方口径。第一页生成器降级为免费草稿预览，不作为正式合规交付物 | IDHR 页面核实；Codex |
| 5 | 3.1 | 检查器由「收费分类器」升级为「整改工作台」；判定改为五态，名称不再单独定罪；输入增加地点、用途、披露状态、申请费例外证据 | Codex |
| 6 | 4 | **技术栈改为 Next.js 静态导出**（`output: 'export'`），补充导出限制与规避方式；规则引擎增加版本、适用条件、例外证据、未覆盖标记与回归测试 | 用户指令；Codex |
| 7 | 4 | 隐私承诺改为「费用清单默认只在浏览器本地处理」，不再宣称「零数据上行」；用户输入只在主动提交反馈时收集 | Codex |
| 8 | 4、6 | 不做 FAQ/HowTo 结构化数据（FAQ 富媒体结果已于 2026-05 全面下线，HowTo 2023 年已下线）；llms.txt 降为低优先级 | 搜索核实；Codex |
| 9 | 5 | **域名改为 feestate.com，品牌改为 FeeState**；删除原候选域名表 | 用户指令 |
| 10 | 6 | 首发页面由 22 页缩减为 8 页；逐项页与地方页移到二期，按 GSC 查询词排期；加 Day 1 需求烟测 | Codex |
| 11 | 8 | $39 个人包暂缓，优先验证 $99 物业版；加压力测试情景与指标拆分；无账号架构对物业版的限制写明 | Codex（部分采纳） |
| 12 | 9 | 两周执行表重排：第一页正式生成器、Stripe、Word 包装移出关键路径；加渠道验证与访谈 | Codex |
| 13 | 11 | 新增四项验收门槛；复制路线收紧为「其他州的房东收费规则」 | Codex |
| 14 | 4.1、4.4、9、10、附录 A | **部署方式确定为 Docker Compose**：本地改代码 → git push → 服务器 git pull（update.sh）→ 容器构建与切换；宿主机 nginx 以 feestate.com 反代；**install.sh 内置证书检查，无证书时安装过程中粘贴 Cloudflare Origin 证书**；硬约束「不影响现有站点」。取代 v3「构建放本地、机器只服务 out/」的写法。新增附录 A 部署开发规格（仅文档，后续由 Claude Code 实现）；Day 1 与风险表同步 | 用户指令 |

v2 已做的修正（保留）：删除「押金与 move-in 费不得并收」（终稿没有）；禁令清单按成文 (c)(1)–(11) 重排；适用范围改为仅 2027-01-01 之后签订的租约；转化率下调。Codex 各条意见的处理见附录 B；部署开发规格见附录 A。

---

## 1. 机会与窗口

### 为什么是这个词
- **法定义务 + 明确截止**：2027-01-01 起签订的住宅租约（6 户及以下且业主自住者除外）必须重做收费结构与租约第一页；未按规定披露的费用租客依法不欠，且租客可起诉并索赔律师费。既有租约不追溯，但续约时重新签订的协议适用。
- **座位空着**（2026-11-15 实查，并经二次搜索复核）：核心意图词 SERP 前两页全是律所博客、协会（Illinois / Chicago REALTORS）、Legal Aid 和规则解读文，**未发现自查/检查器类工具站**。但相邻赛道并非空白：已有免费房东文书生成站、ezel.ai 的分州规则页（已覆盖 §35 申请费并做 50 州对照）、协会为会员更新的 2027 租约表单、律所 $350 的平价合规租约。工具位空着，护城河很浅，靠速度与准确性守。
- **需求规模尚未证实**：没有工具站可能是供给缺口，也可能是搜索量本来就小。Day 1 做半天需求烟测（见第 6 节），上线后用 GSC 数据持续验证。
- **信息差真实存在**：大量已发布解读仍在按被删除的草案条款写（late fee 上限、move-in fee 上限、押金上限），仍有页面按 7 月 1 日生效来写（搜索结果中 TurboTenant 的一篇伊利诺伊文章也是如此）；按成文文本做的工具天然更准。
- **关键词冲突**：另有一部面向一般商家（酒店、票务、餐饮等）的 Junk Fee Ban Act 同样定于 2027 年 1 月生效，「illinois junk fee law 2027」这类头部词会被消费者侧内容占据。主攻词一律带 landlord / rental / lease 限定。

### 时间线
| 时间 | 事件 |
|---|---|
| 2026-06-26 | HB 3564 签署成为 Public Act 104-0479；PA 104-0514 同日生效，改生效日 |
| 2026-11-15（现在） | 距生效约 6.5 周；房东开始集中搜索 |
| 2026-12-01 | **本站全量上线目标日**（抢在搜索高峰前完成收录） |
| 2027-01-01 | 法律生效，适用于此后签订的租约（含续约时新签的协议，既有租约不追溯）；第二波流量高峰 |
| 2027 年全年 | 长尾：续租、新签、被租客挑战后回头查的房东 |

### 天花板（先说清）
单州、单法、事件型需求。定位是**窗口型项目**：吃 2026 年 12 月–2027 年 1 月的高峰 + 全年长尾，并沉淀一套「州房东收费规则引擎」，供其他州的同类法规复用（见第 11 节）。不按长青订阅生意预期它。

---

## 2. 法规规则库（产品的核心数据；上线前由人通读 ILGA 成文 PDF 全文复核）

### 2.1 必须编码的规则（765 ILCS 705/35）
> 条款编号已对照 ILGA 页面核实（(a) 定义、(b) 披露、(c) 禁止收费、(d) 地方规则、(e) 适用、(f) 罚则）。该核对基于页面内容，不等于逐字通读 PDF，Day 1 仍须人工通读全文。规则 JSON 的 `source` 字段与下列编号一一对应。

1. **第一页规则 — (b)**：所有非可选费用（一次性 + 周期性）必须明确出现在租约第一页；未上第一页的费用租客不承担付款义务。
   - 成文 (b) 并未要求披露租金总额。与租金并列只是版式选择，不得写成法定要求。
   - **第一页冲突（未解决）**：IDHR 要求 Safer Homes 权利摘要作为任何书面住宅租约（新签或续约）的第一页，并由每位租客在摘要每一页底部签收，摘要共 4 页；违规房东须赔偿实际损失（不超过 $2,000）或 $100，取其高者。§35(b) 同时要求非可选费用出现在租约第一页。两项要求如何同时满足，我没有找到官方指引。Illinois REALTORS 提出一种合理解释：把 Safer Homes 当附件，以租约正文第一页为「第一页」。这只是解释，不是定论。
   - 产品对策：第一页披露页只做免费草稿预览，明示未解决的冲突，不宣称合规；律师审核排版方案后才考虑作为付费交付物。
2. **广告披露 — (b)(1)(2)**：非可选费用须在房源 listing 中（或随附链接的网页上）清晰显著地披露，披露时点是挂牌时；租约披露或 listing 须写明租金是否包含 utilities。
   - 〔2026-11-16 实施同步〕费用的广告披露在 (b)(1)，utilities 声明在 (b)(2)。(b)(1) 对申请费没有例外：申请费若属非可选费用也要进广告，工具目前只做提醒不做检查。成文没有定义「non-optional」，站内「不能拒付而仍按相同条件租房」是我们的解释，页面上已注明。第一页的成文措辞是 explicitly contained，clear and conspicuous 只用于广告。
3. **申请费上限 — (c)(1)**：申请费（含背景调查）≤ $50。第三方背景调查可超过 $50，须同时满足：
   - (A) 第三方服务的实际成本超过 $50；
   - (B) 房东先行垫付；
   - (C) 房东在 14 天内向申请人开具账单并附服务商收据。
   - 未在 14 天内开具账单和收据，该背景调查费被免除。〔2026-11-16 实施同步〕**首年驱逐禁令不以逾期为条件**：成文写「Under no circumstances」，按时寄出账单，该笔费用同样不得作为租约第一年内的驱逐依据（v3.1 原文把两项后果并列在逾期之下，已更正）。这两条只针对这笔第三方背景调查费，不得扩大解释到所有申请费用。成文没有明写账单金额不得高于第三方实际成本，按收据金额收取只是谨慎做法，页面和引擎已改成这种说法。
4. **申请环节附加费 — (c)(2)**：不得在申请时另收与筛查成本重复或与筛查无关的附加费；成文同时说明不限制房东收取覆盖筛查成本的申请费。
5. **其余禁止收费 — (c)(3)–(11)**（连同 (c)(1)、(c)(2) 共 11 项；每项均为「fee or fine」，罚款形式同样禁止）：
   - (c)(3) 租约修改费 / 续约费
   - (c)(4) 法院作出驱逐裁定前收取的驱逐通知费 / 起诉费（房东仍可追偿法院费用与立案费）
   - (c)(5) 非工作时间维修请求费
   - (c)(6) 联系房东/物业经理的费用（报修、服务请求、租约咨询等与租住直接相关的联系）
   - (c)(7) 维修或必要安全修理的上门路费
   - (c)(8) 维修热线的使用/拨打费
   - (c)(9) 日常常规维修与保养费
   - (c)(10) 租客「in no way contributed」的虫害处理费（〔2026-11-16 实施同步〕成文标准是「完全未促成」，不等于「未造成」）
   - (c)(11) 当面 move-in / move-out 验房（walk-through）费
6. **改名规避 — (e)**：房东不得改名收费以规避本条；法院看费用实际涵盖什么，而不看名称。这条不在 (c) 的 11 项之内。**名称匹配只能触发「追问用途」，不能直接定罪或放行**（见 3.1 的状态体系）。
7. **非禁项，但须披露**：押金、move-in 费、late fee 都不在禁止清单内；成文法没有全州上限，也不禁止押金与 move-in 费并收（该规则只存在于早期草案，终稿已删）。非可选时须按规则 1、2 披露；地方规则（见 2.3）另行适用。
8. **豁免判定 — (e)**（〔2026-11-16 实施同步〕条款位置已核实）：业主自住且 ≤6 个单元（两个条件须同时满足）的物业整体豁免。结论页可提示：即便豁免，租客仍有权询问费用与 utilities 安排并要求书面租约。
9. **适用范围 — (e)**：仅适用于生效日之后签订的住宅租约；既有租约不被追溯，续约时新签的协议适用。边界：成文写「entered into after the effective date」，Legal Aid 与 KSN 写「on or after」——2027-01-01 当天签约按保守口径视为适用，并加提示。
10. **罚则 — (f)**（用于内容页与风险提示，不做计算）：任何主张被违反的人可提起民事诉讼，可获禁令、金钱救济（〔2026-11-16 实施同步〕成文为 monetary relief，不是 damages）、律师费与诉讼费。

### 2.2 「法律没有规定什么」辟谣组（内容页 + 检查器的说明文案）
- 没有全州 late fee 上限；没有 5 天宽限期（早期草案有，最终版删除）。
- 没有 move-in fee 禁令或上限；没有押金上限；也不禁止押金与 move-in 费并收。以上均曾出现在早期草案或参议院修正案里，成文已删。押金规则在芝加哥 RLTO、Cook County RTLO 等地方法规里。
- 申请费上限是 $50，不是早期草案的 $20。
- 这一组是准确性壁垒：市面文章错得最多，工具逐项标注「草案曾提出、成文法已删除」。

### 2.3 二期叠加层（内容先行，规则后补）
〔2026-11-16 实施同步〕**已实现**，数据在 `rules/il/local.json`，由 Codex 对照条例原文核对：
- 芝加哥 RLTO：滞纳金上限 § 5-12-140(h)（月租首 $500 为 $10，超出部分每月 5%，条例无宽限期）；押金无金额上限，存放、利息、退还按 § 5-12-080、§ 5-12-081；条例正文对 move-in 费没有明文规则；业主自住 ≤6 单元由 § 5-12-020(a) 排除，但 § 5-12-130(j)、§ 5-12-160 仍适用。
- Cook County RTLO：滞纳金上限 § 42-804(F)(9)（月租首 $1,000 为 $10，超出部分每月 5%）；押金不超过 1.5 倍月租 § 42-811(A)，超出一个月的部分可分六期；move-in 费须与成本合理相关并提供逐项清单 § 42-803(A)(4)、§ 42-804(F)(12)、§ 42-805(B)(4)。
- 县条例不适用于自有合格条例的市镇（§ 42-801(D)，动态标准）。已知 Chicago、Evanston、Mount Prospect、Oak Park，**名单未穷尽核实**。
- 地方层只会把结果变严，不会放宽，有不变量测试守着。Evanston、Mount Prospect、Oak Park 等市镇的规则未进判定。

以下为 v3.1 原文：
- 芝加哥 RLTO、Cook County RTLO 的押金与费用规则差异页。
- 成文 (d) 款：地方政府可规制费用，但不得低于本条标准——地方叠加层是「更严」而非「替代」。
- 州政府（AG / 立法机关）后续指引、修正案的监控与更新日志页。

### 2.4 准确性流程
- 规则 JSON 每条带法条出处、规则版本与「最后核对日期」，前端在结果页脚注展示。
- 上线前：由人通读 ILGA 成文 PDF 全文并逐条核对规则 JSON，再加一轮模型交叉复核作第二道（模型复核挡不住草案残留，v1 的规则 6 就是一例）；预算允许时请一位伊利诺伊房东租客律师过目规则库、结果页文案，以及第一页冲突的排版方案（费用待询价）。
- 上线后订阅 ILGA 该法条页面的变更信号，修正案一出 48 小时内更新规则并发布更新日志——这本身是第二波 SEO 素材。

---

## 3. 产品功能

### 3.1 MVP（两周内上线）
1. **费用自查与整改工作台 Fee Checker**（核心引流品）
   - **入口先问**：所在地（芝加哥 / Cook County 其他地区 / 伊利诺伊其他地区）；是否豁免（业主自住且 ≤6 户）；租约签订日是否在 2027-01-01 之后。
   - **逐项录入**：费用名称、金额、一次性/周期性、是否可选、**费用用途**（下拉：申请与筛查 / 维修相关 / 续约或修改 / 物业管理 / 设施与便利 / 公用事业 / 其他或不确定）、是否已在租约第一页披露、是否已在房源广告披露。申请费另问：第三方实际成本、是否垫付、是否 14 天内开账单并附收据。只对相关费用追问，不一次性展开全部问题。
   - **粘贴租约费用条款**（纯文本）：在浏览器本地用规则提取候选费用项，用户逐项确认后再判定。这是 stretch 目标，Day 6 若落后就砍，改为手动录入。**首发不做扫描 PDF 或 AI 审核。**
   - **五态判定**（取代绿/红二分）：
     - 🔴 明确禁止：用途已确认，直接落入 (c) 的某一项
     - 🟠 有条件 / 可能超限：例如申请费超过 $50，须验证 (c)(1) 的三项例外条件
     - 🟡 需披露或补充操作：本法未禁止，但须确认已列于租约第一页与房源广告
     - ⚪ 信息不足，无法判定：用途模糊（如 administrative fee）、地方规则未覆盖、关键事实缺失
     - 🟢 当前检查未发现问题：仅限已验证的规则，不代表整份租约合规
   - **名称不定罪**：admin fee、processing fee 等名称只触发追问用途；同名收费因用途不同可能结果完全不同。没匹配到禁止词也不得判为 🟢。
   - **整改报告**：顶部总评（几项必须删、几项须披露、几项需人工确认）；每项含状态、法条依据、建议动作、需人工确认的条件、可复制的披露文案。可打印或存 PDF，也可复制文本。
   - **地点的 MVP 用法**：芝加哥与 Cook County 的地方规则二期才做；MVP 只用地点输入标注「本工具未覆盖地方规则，请另行核对」，并据此把相关项判为 ⚪ 或在 🟢 上加限定语。
   - **隐私**：费用清单与粘贴文本默认只在浏览器本地处理，不上传（措辞见第 4 节）。
2. **Listing 披露检查**
   - 粘贴房源广告文案 → 检查费用披露与 utilities 声明是否出现，缺失项逐条提示。文本检测只能判断「是否出现了相关内容」，结果同样使用五态，不给「合规」结论。
3. **第一页披露草稿预览**（原「第一页费用表生成器」降级）
   - 〔2026-11-16 实施同步〕已改为**正式版生成器**：当事人与房屋信息、费用分组与合计、金额摘要、公用事业声明、可选费用单列、签收栏、页序选择；可打印（自动收成一页）；Word 版在个人包里。页序两种读法都可选并印在页脚，IDHR 答复前任何未决项都会让文档保持 DRAFT 标记。答复后只改 `rules/il/firstPagePolicy.ts`。页面上写明「已向 IDHR 询问」。以下为 v3.1 原文：
   - 免费、仅预览：把已确认的非可选费用逐项列示 + utilities 声明，可打印。页面明示：本草稿未解决 Safer Homes 摘要与 §35(b) 的第一页冲突，使用前须自行确认排页，或咨询伊利诺伊律师。不收费、不出售。
4. **内容页**（首发 8 页，见第 6 节，与工具同期上线）

### 3.2 二期（验证通过后）
〔2026-11-16 实施同步〕本节各项**均已实现**，且没有等「验证通过」：
- 物业版：多物业工作台、跨物业问题汇总、一份费用清单套用到多处、待办追踪、CSV 审查记录、项目文件导出导入。数据只在浏览器本地。
- 地方叠加规则：见 2.3。
- 逐项页 10 个（未等 GSC 信号）；邮件提醒只做了外链入口（环境变量开关），没有自建订阅。
- 第一页披露正式版：见 3.1 第 3 项。
- 另加：个人包（见第 8 节）、可打印清单页、租客页、生效日倒计时。

以下为 v3.1 原文：
- 物业公司批量版（见第 8 节，优先验证）。
- 地方叠加规则：芝加哥 RLTO、Cook County RTLO 进入判定。
- 按 GSC 查询词补的逐项页；修正案/指引邮件提醒（留邮箱即名单资产）。
- 第一页披露页的正式版：律师审核排版方案之后再评估。

### 3.3 明确不做
- 不做整份租约生成（TurboTenant/Avail 等平台的地盘，且责任重）。
- 不提供法律意见、不做律师转介抽成（只放免责声明）。
- 不使用「保证合规 / 法律认证」类措辞；结果页一律写「按成文条款自查的参考结果」。
- 不做账号体系（MVP 阶段）。〔2026-11-16 实施同步〕付费阶段仍然不做账号：付款邮箱是唯一身份，换浏览器或设备时用一次性邮件链接找回（Resend）。
- 首发不做扫描 PDF / AI 审核；不把用户租约文本发到云端模型（与隐私承诺冲突）。

---

## 4. 技术方案

### 4.1 技术栈：Next.js 静态导出
- **形态**：Next.js（App Router）+ TypeScript，`next.config` 设 `output: 'export'`，`next build` 产出 `out/` 纯静态文件。检查器与草稿预览是客户端组件，全部在浏览器内运行，无后端。
- 〔2026-11-16 实施同步〕网站本身仍是静态导出。为支付与验权**新增了一个独立后端** `server/`（Node 26、内置 `node:http` 与 `node:sqlite`、Stripe SDK、Resend REST），与静态站分开构建、分开容器。费用清单、文档、物业数据仍然只在浏览器，从不发往后端。前后端的接口以 `docs/payments-api.md` 为契约，`tests/contract.test.ts` 让前端客户端直接对着后端跑。
- **配置要点**：
  - `trailingSlash: true`：输出 `/il/xxx/index.html`，与「域名/il/」的子目录结构匹配。
  - `images: { unoptimized: true }`：默认的图片优化需要服务器，不设置则构建失败。
  - 所有动态路由（如 `/[state]/...`）必须提供 `generateStaticParams()`，否则构建失败。
- **静态导出不支持的东西，要绕开**：
  - 没有 API 路由、Server Actions、ISR、Middleware，以及依赖请求的 Route Handler。
  - `next.config` 里的 redirects / rewrites / headers 不生效 → 重定向与安全响应头放在 Cloudflare 或 nginx 层配置。
  - 邮件名单与支付无法走自建后端 → 邮件名单用第三方托管表单；付费阶段用 Stripe 托管的 Payment Link 或 Checkout 页。
  - sitemap.xml / robots.txt 构建期生成（`force-static` 的 Route Handler 或构建后脚本，以实际导出验证为准）。
- **目录建议**：`app/[state]/...`（首发只有 `il`）；`rules/il/*.json`；`engine/` 为不依赖 UI 的纯 TypeScript，用 Vitest 做回归测试。内容页用 MDX 或 TS 内容文件，构建期渲染。
- **Day 1 先跑通整条链路**：空站 → 本地 `next build` 通过 → `git push` → 服务器 `install.sh` 首次安装（Docker Compose + 宿主机 nginx 反代 + Cloudflare，规格见附录 A）→ 确认 `/il/` 子目录、trailing slash（`/il` 301 到 `/il/`）、404 页（状态码必须是 404）都正常，再开发功能。

### 4.2 规则引擎：不只是同义词 JSON
- 每条规则含：规则版本、适用条件（地点、签订日、豁免）、判定条件、例外证据字段、未覆盖标记（如 `chicago-rlto`）、解释文案、`source`（条款号）、`lastVerified`、关联测试用例。
- 同义词词表只用来触发「追问用途」，不直接映射为违法；映射关系按律所文章与房东论坛真实用语整理。
- 回归测试：常见收费、边界案例、模糊名称、草案残留案例各自成组。必测用例：
  - 押金 + move-in 费并收 → 不判违规，只提示披露
  - late fee → 不判违规，只提示披露
  - Administrative Fee $150，用途未选 → ⚪，不得判 🟢 或 🔴
  - 申请费 $75，有无例外证据 → 分别判 🟠 / 🟡 / 🔴
  - 豁免物业、既有租约 → 直接给结论页
- 规则示意（字段名为示例）：

```json
{
  "id": "il-705-35-c-1",
  "version": "2026-11-15.1",
  "source": "765 ILCS 705/35(c)(1)",
  "appliesWhen": { "state": "IL", "leaseSignedOnOrAfter": "2027-01-01", "exempt": false },
  "kind": "cap_with_exception",
  "inputs": ["amount", "thirdPartyActualCost", "landlordPaidUpfront", "billedWithin14DaysWithReceipt"],
  "notCovered": ["chicago-rlto", "cook-rtlo"],
  "lastVerified": "2026-11-15",
  "tests": ["app-fee-45", "app-fee-75-no-evidence", "app-fee-75-exception-met", "app-fee-75-billed-late"]
}
```

### 4.3 隐私与数据
- **措辞**：「你的费用清单和粘贴的租约文本默认只在浏览器本地处理，不会上传。」不再使用「零数据上行」「数据不离开浏览器」这类笼统说法。
- 〔2026-11-16 实施同步〕这句措辞不变。新增的数据流已写进隐私页：购买时后端保存付款邮箱、商品、金额、支付状态和 Stripe 流水号；邮箱用于收据、找回链接和查单，不做营销；找回邮件经 Resend 投递；每次打开付费工具会向后端发送一个只标识该笔购买的签名令牌。
- **另行披露**：分析、支付、邮件服务各自收集什么，在隐私页分别写明。
- **分析事件不带输入内容**：只记录「开始检查」「生成报告」这类匿名事件。
- **用户输入只在主动提交时收集**：结果页放「发送匿名反馈」按钮（默认不勾选、不预填），用于渠道验证阶段收集误判与问题。

### 4.4 其他
- **部署（详见附录 A）**：Docker Compose 部署在现有甲骨文美国机上；宿主机 nginx 以 `feestate.com` 反代到 `127.0.0.1:18080` 的静态容器；Cloudflare 在前（Full strict，源站使用 Cloudflare Origin 证书）。发布流：本地改代码 → `git push` → 服务器 `update.sh`（`git pull` → 构建 → 切换 → 冒烟 → 失败自动回滚）。一次性 `install.sh` 内置证书检查，无证书时要求粘贴 Cloudflare 证书。新增服务器成本 $0。
- **不影响现有站点**是硬约束：只新增文件、只 reload 不 restart、不碰既有 nginx 配置与证书、不代装 Docker、不做全局 prune，约束清单见附录 A.2，由 T8 验证。
- **构建位置**：默认在服务器上用多阶段 Dockerfile 构建（构建降优先级 + 内存/磁盘预检；规则回归测试不过则构建失败，线上旧容器不受影响）。机器内存不足时，改为本地构建后 `docker save | ssh … docker load`（备选，见 A.9）。
- **PDF**：浏览器端打印样式，优先于 jsPDF（版式稳定、无依赖）。
- **分析与收录**：上线当天接 Google Search Console + 分析（DataFast 或 Plausible），提交 sitemap。
- **结构化数据**：不做 FAQ / HowTo 标记。FAQ 富媒体结果已于 2026-05-07 全面下线，HowTo 富媒体结果 2023 年已下线；FAQ 内容保留为普通 HTML 即可。llms.txt 降为低优先级，10 分钟事项，不占开发资源。
- **应当投入的**：准确的法条引用、清晰的 HTML 内容、真实测试案例、可被房东协会引用的方法说明，以及明确的作者与审核信息。
- **支付**：〔2026-11-16 实施同步〕已实现。结账页 `/checkout/` 用 Stripe Elements，**显示哪些支付方式完全由 Stripe 决定**（钱包按设备，其余按 Stripe 后台开关），前端不写死任何支付方式；卡号只进 Stripe 的输入框。价格以后端为准。付款后本浏览器立即解锁；换设备在 `/unlock/` 用付款邮箱收一次性链接找回。退款或拒付由 Stripe 回调触发吊销。局限：付费工具的代码仍在浏览器里运行，后端验权管的是按人授权与可吊销，不是代码保护。收款主体见第 8 节。（v3.1 原文：不在首发关键路径上，付费验证通过后再用 Stripe。）

---

## 5. 域名与品牌

- **域名：feestate.com**（2026-11-15 用户最终确定）。**品牌：FeeState**，读作 fee + state，正中「一州一页组」的矩阵结构。
- **结构已定**：一个母品牌域名 + 子目录分州，不用子域名。伊利诺伊站为 `feestate.com/il/`，后续州依次 `/nc/`、`/ca/`……主域做各州索引与品牌主页，全站权重 pooled 在一个域名上。
- 副标按州定制，如伊利诺伊：「Illinois Landlord Fee Checker — HB 3564 (2027)」。
- 注册前在注册商处做最终确认。原方案的 RDAP 候选表查的是 feestat.com 等域名，不适用于 feestate.com，已删除。feestat.com 一字之差、容易拼错，可选防御注册（.com 年费约 $10–12），非必需。
- 子目录结构示例：`feestate.com/il/`（检查器）、`feestate.com/il/application-fee/` 等，与第 6 节的 8 页对应。

---

## 6. SEO 内容矩阵

### Day 1 需求烟测（半天，不设硬门槛）
窗口不可逆、免费 MVP 成本低，所以烟测的作用是决定投入多少，而不是决定做不做：
- Google Trends（美国，伊利诺伊）看 illinois landlord fee、hb 3564 等词的相对热度与相关查询。
- 搜索联想与「People Also Ask」里有没有房东问法的长尾。
- 免费关键词工具看量级；Reddit r/landlord、BiggerPockets 上近期的讨论量。
- 若信号极弱：不做付费开发、压缩内容投入，只留免费工具与 8 页。

### 关键词簇（全部围绕 2027-01-01）
- 法律总览：illinois rental fee law 2027 / hb 3564 landlord（「illinois junk fee ban」这类头部词与一般商家的 Junk Fee Ban Act 重叠，标题与 H1 一律带 landlord / rental / lease 限定）
- 核心规则：illinois application fee cap / lease first page fee disclosure illinois / illinois lease renewal fee banned
- 地方叠加（二期）：chicago rlto vs state fee law / cook county rtlo fees
- 工具词：illinois landlord fee checker / illinois lease compliance checklist 2027

### 首发 8 页
1. 首页 = 检查器（工具即落地页）
2. 法律总览页（HB 3564 解读，含时间线、豁免判定、适用范围）
3. 被禁费用总表页（(c)(1)–(11) 一张可搜索的清单，并列「非禁项但须披露」：move-in fee、押金、late fee）
4. $50 申请费专题页（含 14 天收据例外流程图）
5. 第一页披露要求页 + 披露草稿预览（含 Safer Homes 冲突说明）
6. Listing 披露要求页 + 披露检查工具
7. FAQ / 辟谣页（late fee 上限？没有。move-in fee 被禁或有上限？没有。押金和 move-in 费能并收吗？成文法不禁止，但须披露。申请费上限多少？$50。）
8. 方法说明、核对记录与更新日志（作者与审核信息、来源列表、规则版本）

### 二期页面（按 GSC 查询词排期，不预先铺满）
〔2026-11-16 实施同步〕下列三类页面已全部上线构建（见同步记录 S10），没有按 GSC 查询词筛选。若担心内容单薄，逐项页可按 `content/il/items-data.ts` 逐个下线。以下为 v3.1 原文：
- (c)(3)–(11) 逐项页：由规则 JSON 生成同一模板，成本低，但只做有查询信号的。
- 芝加哥 RLTO 叠加页、Cook County RTLO 叠加页。
- 房东合规清单页（可下载 PDF，留邮箱）。

### 节奏
- Day 7–8：8 页 + 工具上线并提交 GSC。
- 12 月中：按 GSC 查询词补页。
- 生效日（1 月 1 日）当天发「今日生效」更新并刷新全部页面日期标注。

---

## 7. 分发计划（按 4-2-4 纪律，推广占四成）

- **社区**：Reddit r/landlord、r/Illinois、r/chicago、r/realestateinvesting——以「我按成文法逐条做了个免费自查器」的第一人称帖切入，先答疑后放链接；BiggerPockets 论坛（房东聚集地，本项目第一社区渠道）发 Illinois 板块帖。
- **协会与本地**：伊利诺伊州房东/公寓协会（如 Illinois Rental Property Owners Association、Chicagoland Apartment Association）的通讯投稿或资源页申请收录。
- **物业经理渠道**：通过协会、LinkedIn、本地群组联系 10–15 位物业经理或多房源房东，做 15 分钟访谈，验证批量检查的需求（见第 8 节）。
- **Facebook 房东群**：Illinois landlord / Chicago real estate investor 类群组，管理员许可后发工具帖。
- **目录提交**：复用 Pdfsk 的 ANIS 目录打法提交工具目录站（免费路线、标准文案包流程照旧）。
- **媒体**：新法生效是本地新闻题材，向芝加哥本地媒体与租房类记者提供「$50 申请费上限 + 10 项禁止收费一览」信息图换引用；Connectively（原 HARO）监控 landlord law 相关记者提问。
- **时点**：12 月中一波（生效前准备潮）、1 月 1 日生效当天一波（新闻点）、1 月中一波（第一批续约潮）。

---

## 8. 变现设计

### 原则
〔2026-11-16 实施同步〕用户已决定不等验证，直接落地付费产品。下面的「先验证再开发」是 v3.1 原文，实际没有执行；访谈与候补名单仍值得做，但用途变成校准定价与功能，而不是决定是否开发。
先验证需求，再开发付费功能。首发全部免费；付费产品只在有证据之后才开发。

### 分层
- **免费**：费用自查与整改报告（不限项数）、Listing 披露检查、披露文案复制、第一页披露草稿预览、全部内容页。
- **优先验证：物业版 $99 一次性**（二期再考虑订阅）：
  - 多房源批量检查、多物业问题汇总报告、导出标准化审查记录、按物业追踪待处理事项。
  - 理由：单份模板可被免费工具或 LLM 替代，多个物业的统一检查、问题汇总和复核记录更难被一次性问答替代。
  - **无账号架构的限制**：数据只存在用户浏览器本地，支持导出/导入项目文件，跨设备不同步。如果访谈显示物业经理需要云端同步，那是另一个项目，要有后端并重做隐私设计。
- **〔2026-11-16 实施同步〕已实现：个人付费包 $39**（`/il/landlord-pack/`）：第一页披露 Word 版、租约费用附件模板、披露文案模板包、芝加哥与 Cook County 要点卡，全部按用户的费用清单自动填好。v3.1 原文为「暂缓」。

### 付费意向验证（Day 9–14）
- 整改报告页放「物业版候补名单」：留邮箱与管理单元数，不收款。
- 10–15 位物业经理 / 多房源房东访谈。
- **建议阈值（拍脑袋值，可调）**：访谈中至少 3 位明确表示愿意为批量版付费；候补名单 ≥ 30 人，其中管理 ≥ 10 个单元的 ≥ 10 人。达到才开发物业版。

### 收入情景（测算，非预测；假设高峰月 = 2026 年 12 月与 2027 年 1 月；客单价指任意付费产品）
| 情景 | 高峰月访问 | 付费转化 | 客单 | 高峰月收入 | 窗口总收入（约 4 个月含长尾） |
|---|---|---|---|---|---|
| 压力测试 | 1,500 | 0.5% | $39 | ≈ $293 | $500–800 |
| 保守 | 5,000 | 1.5% | $39 | ≈ $2,900 | $5,000–8,000 |
| 基准 | 15,000 | 1.5% | $39 | ≈ $8,800 | $15,000–24,000 |
| 乐观 | 40,000 | 2% | $45（混物业版） | ≈ $36,000 | $50,000+ |

- **压力测试**是新增的最低情景，只用于检验项目在最差流量下是否仍值得做；不是流量预测。免费 MVP 开发复用价值高、运营成本近零，即使在这个情景下也值得做；付费产品的开发投入则必须由验证结果决定。
- **规划口径以「保守」行为准。** 基准/乐观两行的转化率已下调（原 2.5% / 3%），窗口总收入按原方案同口径折算。下调理由是判断而非数据：付费包的替代品很多（Legal Aid 免费指南、协会会员表单、免费文书生成站、直接问 LLM）；新域名 12/1 上线，一个月内达到 15,000 高峰月访问需要收录、外链、社区导流都顺利。
- 窗口可能长于 4 个月：伊利诺伊租赁旺季集中在夏季（推测，未查证），续约/新签长尾可能再起一波。
- 广告只作补充，不作主收入预期。
- 真正的长期回报不在上表：规则引擎 + 房东邮箱名单 + 「州新法工具」品牌位，可复用到第 11 节的后续项目。

### 指标拆分（不要混用）
| 指标 | 含义 |
|---|---|
| GSC 点击 | 仅 Google 自然搜索带来的点击，用来判断 SEO 是否起量 |
| 站点月会话数 | 全部来源（搜索、社区、直接、推荐），用于对照收入情景 |
| 工具完成率 | 开始检查 → 生成整改报告 |
| 候补 / 付费转化 | 候补登记率；付费上线后再记付费转化率 |

### 待决项
1. 收款主体：〔2026-11-16 实施同步〕**已定为 Windx（英国）**，销售条款页 `/terms/` 以此为卖方；公司全称与注册号通过环境变量填写。**退款政策已定：原则上不退**，重复扣款或工具确实无法使用除外。仍未定：是否代收销售税（结账页目前写「不加税」，未接 Stripe Tax）。（v3.1 原文：先用 Windx 英国 Stripe，还是等 NM LLC 的美国 Stripe。）
2. 域名已定为 feestate.com（见第 5 节）。

---

## 9. 两周执行表（目标：2026-12-01 前全量上线）

〔2026-11-16 实施同步〕下表是 v3.1 的原计划。实际情况：Day 2–8 的代码工作与二期代码已在 2026-11-15 至 16 完成；Day 0–1 的 Cloudflare、服务器安装、人工通读法条，以及 Day 9 之后的分发与访谈都还没开始。逐项状态见附录 C。

| 时间 | 事项 |
|---|---|
| Day 1 | 需求烟测（半天）；部署链路跑通（空站 → 按附录 A 完成 `install.sh` 首次安装 + 一次 `update.sh` 发布，验证 `/il/`、trailing slash、404，并通过附录 A.13 的 T1 / T6 / T8）；**人工通读 ILGA 成文 PDF 全文**；整理第一页冲突问题清单；预约或询价律师 |
| Day 2 | 规则 JSON schema + (c)(1)–(11) + (b) 披露规则 + 豁免/适用范围 + 五态判定；建立测试用例集（含边界案例）；同义词词表（只触发追问） |
| Day 3–6 | 免费检查器（入口问题、逐项录入、追问、五态判定）、整改报告（复制文案、打印样式）、Listing 披露检查、第一页披露草稿预览。粘贴文本提取为 stretch，Day 6 落后就砍 |
| Day 7–8 | 工具 + 8 页核心内容 + 方法说明页上线；接 GSC/分析；提交 sitemap；核对隐私文案与实际数据流一致 |
| Day 9–11 | 分发第一波（BiggerPockets、Reddit、FB 群、目录提交）；10–15 位物业经理 / 房东访谈；放候补名单；收集主动提交的反馈 |
| Day 12–14 | 修复误判、优化输入流程；按反馈与候补数据决定是否开发物业版；确认律师审核安排 |
| 12 月中 | 分发第二波 + 按 GSC 查询词补页 |
| 2027-01-01 | 生效日更新：全站日期刷新 + 「今日生效」分发第三波 |

- **Day 0（11 月 15–16 日，提前做）**：Cloudflare 侧手动步骤（附录 A.11）。域名 NS 切换有生效延迟，且 Origin 证书必须在 Day 1 安装时就绪；同时确认附录 A.3 的假设项。
- 若 Day 1 = 11 月 16 日（周一），Day 9–11 恰逢感恩节周（11 月 26 日），社区回复会偏慢，访谈避开 11/26–11/27。
- **移出关键路径**：第一页正式生成器、Stripe 上线、Word 模板包装、收款主体设立、大批量 SEO 页面制作。
- **范围风险**：整改工作台比 v2 的检查器多了追问、报告、文本提取。工期紧时先砍文本提取，再砍打印样式，不砍五态判定与测试。
- 人力假设：单人 + AI 辅助（规则整理、内容初稿、代码），与题库站 MVP 同量级；两项目并行时先保本站（窗口不可逆），题库站可顺延。

---

## 10. 风险与对策

| 风险 | 对策 |
|---|---|
| 〔2026-11-16 实施同步〕付费功能可被绕过（代码在浏览器里） | 后端验权做到按人授权、退款可吊销；彻底防绕过需把 Word 生成等搬到服务器，暂不做，按这个价位接受 |
| 〔2026-11-16 实施同步〕买家结账时邮箱打错，别的设备无法找回 | 结账页提示核对拼写；付款的那个浏览器不受影响；客服按 Stripe 流水人工处理 |
| 〔2026-11-16 实施同步〕找回邮件进垃圾箱或 Resend 域名未验证 | 上线前验证发信域名（SPF、DKIM）；找回页提示检查垃圾箱；真实投递尚未测试 |
| 〔2026-11-16 实施同步〕后端限流把同一 Cloudflare 节点后的买家算成一个人 | 上线时开 `FEESTATE_REAL_IP=1`；安装脚本在配置了 Stripe 或 Resend 而未开启时给出警告 |
| 〔2026-11-16 实施同步〕支付与发信链路从未实测 | 上线前必须用 Stripe 测试密钥与 Resend 走通一遍；见附录 C |
| 〔2026-11-16 实施同步〕新增后端后，SQLite 数据卷丢失即丢失全部购买记录 | 数据卷不随发布、回滚、卸载删除（除非显式 `--purge-data`）；备份命令见 `deploy/README.md`，尚未设定定期备份 |
| 法律准确性出错（YMYL）；草案残留（v1 的规则 6 就是一例） | 规则逐条引成文出处并标注核对日期与版本；人工通读成文全文，有预算请律师过目；全站「一般信息、非法律意见」免责；不使用「保证合规」措辞；辟谣组与草案严格区分 |
| 「第一页」冲突：Safer Homes 摘要（第一页 + 逐页签收）与 §35(b)（费用上第一页）无官方并存口径 | 第一页披露页只做免费草稿预览；明示冲突；律师审核后再考虑正式交付；跟踪 AG / IDHR / 协会指引，口径一出立即更新 |
| 按名称判定导致误判（把 admin fee 直接当违法，或没匹配到就当合规） | 五态判定；名称只触发追问用途；🟢 只代表「当前检查未发现问题」；边界案例与回归测试 |
| 需求规模未证实（没有工具站可能意味着没有搜索量） | Day 1 烟测；上线后以 GSC 数据持续验证；付费开发由验证结果决定；压力测试情景下免费 MVP 仍值得做 |
| 生效前再出修正案/官方指引 | 监控 ILGA 法条页与州 AG 动态；48 小时内更新规则并发更新日志（顺带是流量点） |
| 平台跟进（TurboTenant/Avail 可能更新伊利诺伊模板；WURTHIT 等的动向未能核实） | 差异化守在平台不做的部分：整改清单、续约前审计（既有租约不追溯，但续约新签即适用）、Listing 检查、组合级批量；不与平台拼整份租约模板 |
| 相邻内容站转做工具（maxrentincrease.com 在盯，未能核实） | 靠速度：12 月 1 日前上线；首发 8 页 + 工具，之后按 GSC 数据扩 |
| 替代品多、护城河浅（免费文书生成站、ezel.ai 分州规则页、协会会员表单、律所 $350 合规租约、直接问 LLM） | 速度 + 准确性：辟谣页与方法说明页做成可被引用的权威页；付费不押单点；名单与引擎作为长期资产 |
| 头部词与一般商家 Junk Fee Ban Act 重叠 | 全站关键词带 landlord / rental / lease 限定，不以「illinois junk fee law」等头部词为主攻 |
| 隐私承诺与实际数据流不一致（分析、支付、邮件都会收集数据） | 措辞限定为「费用清单与文本默认本地处理」；分服务披露；分析事件不带输入；输入仅在主动提交反馈时收集；Day 7–8 核对文案与实际数据流 |
| 静态导出没有后端，物业版的跨设备同步与云端追踪做不了 | 物业版先做本地存储 + 项目文件导出/导入；访谈确认需要云端再另立项 |
| 高峰后流量回落 | 按窗口项目预期管理；引擎与名单转入下一州项目，站本身低成本常驻（静态站近零维护） |
| 租客侧流量涌入（非目标人群） | 顺势设租客版结果页（「这笔费用你可能不欠」），吃流量但不承诺维权服务，避免法律风险 |
| 在生产机上构建/部署拖累现有站点（构建吃满内存、Docker 改 iptables、端口冲突） | 附录 A.2：构建降优先级 + 内存/磁盘预检；不代装 Docker；容器只绑 127.0.0.1；容器 mem/cpu 限额；不做全局 prune |
| nginx / 证书配置出错波及其他站点（reload 失败、server_name 冲突、继承全局指令） | 先跑 `nginx -t` 基线再动手；只新增一个 conf；冲突直接退出；失败自动删除自家配置并复测；只 reload 不 restart；T8 前后对比既有站点 |
| Cloudflare Origin 证书私钥泄露或证书过期 | 私钥只存宿主机（0600），不入仓库、不贴聊天、粘贴时不回显；install / update 都检查到期（< 30 天警告）；Origin 证书最长 15 年，仍写入到期提醒 |
| 新版本构建失败或上线后异常导致站点不可用 | 先构建后切换；冒烟失败自动回滚到上一镜像；保留最近 3 个镜像；`update.sh --rollback` / `--ref` |

---

## 11. 成功标准与复制路线

### 启动与验收门槛（免费 MVP 上线前必须满足）
| 验收项 | 通过条件 |
|---|---|
| 法律正确性 | 所有判定能追溯到成文法条款；对未解决的法律问题（如第一页冲突）不作确定结论 |
| 产品可靠性 | 常见收费与边界案例均有回归测试；模糊名称不会被误判为合规 |
| 用户价值 | 用户完成一次检查后，能直接得到可操作的整改清单 |
| 市场验证 | 有真实用户测试、搜索需求证据或明确的潜在付费反馈（前两项上线前满足，后两类证据在 Day 9–14 积累） |

### 90 天验证（只看三项，指标按第 8 节拆分，不要混用）
- **站点月会话数**：高峰月是否达到保守情景（≥5,000）。GSC 点击单独记录，用来判断 SEO 是否起量，不与会话数混用。
- **转化**：工具完成率单独记录；付费产品上线后，付费转化 ≥1.5%。
- **收入**：窗口总收入 ≥$5,000（保守情景下限）视为达标，引擎转入复制阶段；不达标则站点常驻、精力撤出。物业版是否开发，另看第 8 节的付费意向阈值。

### 复制路线（同一台规则引擎换 JSON）
1. **其他州的房东收费规则**：多州在跟进同类立法（逐州核查后排期；ezel.ai 等已做跨州规则页，排期前先查该州现有竞品）。母品牌 feestate.com 以子目录「一州一页组」（/il/、/nc/、/ca/……）承接矩阵打法。
2. **北卡非营利年报自查/提醒**（第十三轮第 2 名）、**加州数据中心用水披露**（第十三轮第 4 名）：合规逻辑、目标客户与品牌含义相差太大，不放在 feestate.com 下，也不简单换 JSON。作为独立项目另立域名，可复用的是代码骨架（规则 schema、判定状态、报告生成），不是品牌与客群。北卡首报 2027-11-15，2027 年中上线即可；加州项目受众太小，只在顺手时做。

---

## 附录 A：部署开发规格（Docker Compose + 宿主机 nginx 反代 + Cloudflare）

> 本附录是**开发规格**，供 Claude Code 后续落地实现。本轮只写文档，**不含任何已交付的脚本或配置文件**；下面的代码块是参考片段，不是成品。各片段的验证状态见 A.15。

### A.1 目标与范围
〔2026-11-16 实施同步〕本附录已全部实现，并在原规格之外增加了：
- **第二个容器 `feestate-api`**（支付与验权后端）：只绑 `127.0.0.1:18081`，与 `web` 同一短 sha 标签、一起发布、一起回滚；宿主机 nginx 在本站 server 块里把 `/api/` 反代过去。
- **数据卷 `feestate-data`**（SQLite）：发布、回滚、卸载都不动它，只有 `uninstall.sh --purge-data` 加单独确认才删除。
- **新增环境变量**：`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`、`NEXT_PUBLIC_API_BASE`、`FEESTATE_API_PORT`、`STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`、`LICENSE_SIGNING_SECRET`、`RESEND_API_KEY`、`MAIL_FROM`、`PUBLIC_SITE_URL`、`FEESTATE_REAL_IP`、`FEESTATE_AOP_CA`。`.env` 含密钥时权限必须是 600，否则安装脚本拒绝继续。
- **原文列为「不在本期」的几项已做成可选**：真实客户端 IP、Authenticated Origin Pulls、CSP（由页面 `<meta>` 生成）、CI 工作流（只跑测试，不自动发布）。
- 实际文件与用法以 `deploy/README.md`、`server/README.md` 为准；本附录的代码片段是当初的参考稿，已与现状有出入。

以下为 v3.1 原文：
- **目标**：`feestate.com` 的静态站以 Docker Compose 部署在现有甲骨文机上，宿主机 nginx 反代，Cloudflare 在前；**不影响该机上已有站点**。
- **发布流**：本地改代码 → `git push` → 服务器 `update.sh`（`git pull` → 构建 → 切换 → 冒烟 → 失败自动回滚）。
- **一次性安装**：`install.sh`（需 root），内置证书检查；服务器上没有证书时，安装过程中要求粘贴 Cloudflare Origin 证书与私钥。
- **验收**：A.13 的 T1–T9 全部通过。
- **不在本期**：Authenticated Origin Pulls / 只放行 Cloudflare IP 段、真实客户端 IP 日志（`real_ip`）、CSP（等分析与支付脚本确定后再定）、GitHub Actions 自动发布、Cloudflare 缓存清除 API（HTML 默认不被 Cloudflare 缓存，`_next/static` 文件名带哈希，无需清除）。

### A.2 「不影响现有站点」硬约束（实现与验收的核心）
1. **只新增，不修改**：只新增一个 nginx 配置文件（Debian 系再加一个软链）、一个证书目录、`/opt/feestate`；不改 `nginx.conf`、不改任何既有站点配置与既有证书。
2. **只 reload，不 restart**：reload 前必须 `nginx -t`；不重启 nginx，不安装、不升级、不重启 Docker。
3. **基线先测**：动手前先 `nginx -t`，基线本身就有错则直接退出（exit 2），不去碰。
4. **不占 80/443**：容器只绑 `127.0.0.1:18080`（不对外暴露，也不被 Docker 的 iptables 规则绕过 ufw 或防火墙）。
5. **不写会波及共享监听口的内容**：不用 `default_server`；不写 http 级指令；不设 `ssl_protocols` / `ssl_ciphers` / `ssl_session_cache`（继承全局）；不开 HTTP/2（旧版 nginx 的 `http2` 参数作用于整个 address:port，会改变其他站点行为；经 Cloudflare 后浏览器侧的 H2/H3 由边缘提供，源站无需 H2）。
6. **冲突不覆盖**：`server_name` 已被其他配置使用、或端口被占用 → exit 4，不覆盖、不抢占。
7. **失败自动回滚**：`nginx -t` 失败 → 删除自家配置并再次 `nginx -t` 确认已恢复原状 → exit 5。
8. **不代装 Docker**：安装 Docker 会改 iptables 链与 FORWARD 策略，可能波及现有站点或其他容器；缺失则 exit 2 并打印指引，由人决定。
9. **不改防火墙、不改 SELinux 布尔值**：需要时只打印命令，由人执行。
10. **不做全局 prune**：只清理自家带 label 的镜像（保留最近 3 个）；不执行 `docker system prune` / `docker builder prune`。
11. **资源有界**：容器 `mem_limit` / `cpus` / `pids_limit`；构建时 `nice` + `ionice` 降优先级、限制 Node 堆内存，并做内存与磁盘预检。
12. **卸载只删自家**：`uninstall.sh` 只移除上述新增物。

### A.3 待确认的假设（默认值；不成立时回到本节改规格）
| 假设项 | 默认处理 | 不成立时 |
|---|---|---|
| 现有站点由**宿主机 nginx** 提供（不是 Docker / Caddy / Apache） | 前置检查按此假设；找不到 nginx → exit 2，不代装 | 反代方案要重写（A.7） |
| 系统布局：Debian/Ubuntu（`sites-available` + `sites-enabled`）或 RHEL/Oracle Linux（`conf.d/`） | 两种都支持，按 `nginx -T` 里的 `include` 行自动识别 | — |
| Docker Engine + compose v2 插件（`docker compose`）已装，daemon 开机自启 | 缺失 → exit 2，不代装 | 人工安装后重跑 |
| 内存是否够在服务器上构建（待确认） | 预检阈值默认 `MemAvailable ≥ 1.5 GB`，磁盘剩余 ≥ 3 GB（经验值，按首次真实构建峰值调整）；不足 → 拒绝构建 | 改走 A.9 备选（本地构建后传镜像） |
| CPU 架构（x86 / ARM） | 基础镜像选多架构版本，不写死架构 | — |
| Git：GitHub 私有仓库 + **只读** deploy key | 见 A.10 | — |
| SELinux（Oracle Linux 默认 enforcing）：nginx 连 `127.0.0.1:18080` 需 `httpd_can_network_connect` | 检测 `getenforce`；布尔值未开 → 打印命令，不自动执行 | 人工开启或改用已标注的端口 |
| 宿主机 nginx 已有 IPv6 监听（`listen [::]:443`） | 有 → 我们也加；无 → 不加 | — |
| `feestate.com` 在 Cloudflare 自成一个 zone | 设置不会波及其他站点 | 若在已有 zone 下，SSL 模式等为 zone 级设置，须重新评估 |
| nginx http 级是否有会被继承的全局指令（`ssl_verify_client`、`add_header`、`limit_req`、`allow/deny` 等） | `install.sh --check` 列出 http 块内全局指令，由人确认 | 必要时在自家 server 块里显式覆盖 |
| 端口 18080 空闲 | 可用 `FEESTATE_PORT` 改 | — |

### A.4 架构与路径
```text
本地改代码 ── git push ──▶ Git 远程（私有仓库）
                              │  服务器 update.sh：git fetch → ff-only → docker compose build/up
                              ▼
Cloudflare（Full strict）──443──▶ 宿主机 nginx（server_name feestate.com，Origin 证书）
                                       │ proxy_pass http://127.0.0.1:18080
                                       ▼
                         容器 feestate-web（nginx-unprivileged，:8080，服务 out/）
```
| 项 | 路径 / 名称 |
|---|---|
| 仓库工作区 | `/opt/feestate`（属主为部署用户，该用户在 `docker` 组） |
| 主机私有配置 | `/opt/feestate/.env`（不入库）、`/opt/feestate/.deploy/`（state、lock、deploy.log） |
| 证书目录 | `/etc/nginx/ssl/feestate.com/{origin.pem, origin.key}`（目录 root:root 0755，私钥 0600，证书 0644） |
| nginx 配置 | Debian 系：`sites-available/feestate.com.conf` + `sites-enabled` 软链；RHEL 系：`conf.d/feestate.com.conf` |
| nginx 日志 | `/var/log/nginx/feestate.{access,error}.log` |
| Compose 项目 / 容器 / 网络 | `feestate` / `feestate-web` / `feestate_default` |
| 镜像 | `feestate-web:<git 短 sha>`；`latest` 始终指向当前运行版本 |

### A.5 仓库文件清单（待实现；本轮不创建）
| 文件 | 用途 | 运行位置 |
|---|---|---|
| `Dockerfile` | 多阶段：Node 构建 → nginx-unprivileged 服务 `out/` | 构建时 |
| `docker-compose.yml` | 服务定义、端口、限额、健康检查、label | 服务器、本地 |
| `.dockerignore` | 排除 `node_modules`、`.next`、`out`、`.git`、`deploy/` 等 | 构建时 |
| `deploy/nginx/container.conf` | 容器内 nginx 配置（缓存头、404、healthz） | 容器内 |
| `deploy/nginx/feestate.conf.template` | 宿主机 nginx 模板（占位符由 install.sh 渲染） | 宿主机 |
| `deploy/install.sh` | 一次性安装：预检 → 证书检查/粘贴 → 渲染配置 → 首次发布 → 验证 | 服务器（root） |
| `deploy/update.sh` | 日常发布与回滚 | 服务器（非 root） |
| `deploy/uninstall.sh` | 只移除自家新增物 | 服务器（root） |
| `deploy/smoke.txt` | 冒烟清单：每行「路径 期望状态码」 | update.sh 读取 |
| `deploy/README.md` | 运维说明：首次安装、日常发布、回滚、证书轮换、排错 | 文档 |
| `.env.example` | `FEESTATE_PORT`、`FEESTATE_DIR`、`FEESTATE_BRANCH`、`FEESTATE_KEEP_IMAGES`、`NEXT_PUBLIC_*` 构建参数 | 模板 |
| `.gitignore`（补充） | `out/`、`.next/`、`node_modules/`、`.env`、`*.pem`、`*.key` | — |

### A.6 容器镜像与 Compose（参考片段）
Dockerfile 要点：
```dockerfile
# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:<与 .nvmrc 一致的 LTS 主版本>-alpine     # 禁止 latest
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:<固定版本>-alpine  # 用 alpine 变体（健康检查依赖 busybox wget）

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_SITE_URL=https://feestate.com
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=1024
RUN npm test && npm run build      # test 脚本须为非 watch（vitest run）；规则回归不过则构建失败

FROM ${NGINX_IMAGE}
LABEL com.feestate.managed="true"
COPY deploy/nginx/container.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/out /usr/share/nginx/html
```
`docker-compose.yml` 要点：
```yaml
name: feestate
services:
  web:
    image: feestate-web:${FEESTATE_TAG:-latest}
    build:
      context: .
      args: { NEXT_PUBLIC_SITE_URL: "https://feestate.com" }
    container_name: feestate-web
    restart: unless-stopped
    ports: ["127.0.0.1:${FEESTATE_PORT:-18080}:8080"]   # 只绑回环
    labels: { com.feestate.managed: "true" }
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 128m
    cpus: 0.5
    pids_limit: 100
    healthcheck:
      test: ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
      interval: 30s
      timeout: 3s
      retries: 3
      start_period: 5s
    logging: { driver: json-file, options: { max-size: "10m", max-file: "3" } }
```
- 不设 `read_only`（nginx 需要可写的临时目录；要加就同时配 tmpfs 并实测）。
- 构建参数里只放**公开**的值（如分析站点 ID）；密钥一律不进镜像。

`deploy/nginx/container.conf` 要点：
```nginx
server {
    listen 8080;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;
    absolute_redirect off;                 # 目录补斜杠时返回相对 Location，不泄露容器端口

    gzip on;
    gzip_min_length 1024;
    gzip_types text/css application/javascript application/json image/svg+xml text/plain application/xml;

    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Cache-Control "no-cache" always;          # HTML 每次带 ETag 重新验证，发布后立即生效

    location /_next/static/ {
        # location 内只要有 add_header，就不再继承上层的 add_header，所以安全头在此重复，且 Cache-Control 只写这一处
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        add_header X-Content-Type-Options "nosniff" always;
    }
    location = /healthz { access_log off; default_type text/plain; return 200 "ok\n"; }

    error_page 404 /404.html;
    location = /404.html { internal; }
}
```
- **不写 `try_files`**：`trailingSlash: true` 下每个页面是 `目录/index.html`，nginx 默认行为就是 `/il` → 301 → `/il/`，缺失路径返回真 404。若写 `try_files $uri $uri/ …`，目录请求会被内部改写，无斜杠与有斜杠都返回 200，造成重复内容。将来若改成 `trailingSlash: false` 才需要 `$uri.html` 回退，届时重新验证。
- `404.html` 与 sitemap 的实际路径以 `out/` 实际产物为准，实现时核对。

### A.7 宿主机 nginx：模板与渲染规则（参考片段）
```nginx
# 由 install.sh 渲染；不要手改，改模板后用 install.sh --refresh-nginx
server {
    listen 80;
    __LISTEN6_80__
    server_name feestate.com www.feestate.com;
    return 301 https://feestate.com$request_uri;
}
server {
    listen 443 ssl;
    __LISTEN6_443__
    server_name www.feestate.com;
    ssl_certificate     __CERT__;
    ssl_certificate_key __KEY__;
    return 301 https://feestate.com$request_uri;
}
server {
    listen 443 ssl;
    __LISTEN6_443__
    server_name feestate.com;
    ssl_certificate     __CERT__;
    ssl_certificate_key __KEY__;
    access_log /var/log/nginx/feestate.access.log;
    error_log  /var/log/nginx/feestate.error.log;
    location / {
        proxy_pass http://127.0.0.1:__PORT__;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }
}
```
渲染与安全规则：
| 占位符 | 渲染规则 |
|---|---|
| `__LISTEN6_80__` / `__LISTEN6_443__` | 现有 nginx 配置里已有 `listen [::]:443` 才渲染为 `listen [::]:80;` / `listen [::]:443 ssl;`，否则渲染为空（宿主机无 IPv6 时写入会导致 nginx 启动失败）；**不加** `ipv6only`、`default_server` |
| `__CERT__` / `__KEY__` | A.4 的证书路径（测试时由 `CERT_DIR` 重定向） |
| `__PORT__` | `FEESTATE_PORT`，默认 18080 |

- 安全头与缓存头**只在容器内**设置，宿主机只做 TLS 终止、重定向与反代，避免两处重复 `add_header`。HSTS 放在 Cloudflare（A.11）。
- www → 根域由这里的 301 完成，不再在 Cloudflare 另配重定向规则（避免两处规则）。
- 写入流程：渲染到临时文件 → 与已安装版本比较（相同则跳过）→ 原子移动到目标 → `nginx -t` → 通过则 reload，失败则按 A.2 第 7 条回滚。
- 冲突检测：用 `nginx -T` 的输出查找其他文件里是否已有 `server_name … feestate.com …`（排除自家文件），有则 exit 4 并报出文件名与行号。

### A.8 install.sh 规格
- **运行方式**：`sudo ./deploy/install.sh`；选项：`--check`（只做只读预检，不改任何东西，部署前必跑一次）、`--refresh-nginx`（模板有改动时重新渲染并 reload）、`--cert-file PATH --key-file PATH`（非交互提供证书）。幂等：重复运行不会破坏已有状态。
- **步骤**：
  1. **预检（只读）**：root、系统与 nginx 布局识别、`nginx -t` 基线、docker 与 compose v2 与 daemon、git、openssl、端口 18080、内存与磁盘、`server_name` 冲突、SELinux 与 http 级全局指令提示。有致命项 → 对应退出码，什么都没改。
  2. **证书检查**（见下表）：通过则沿用；不通过或缺失 → 粘贴流程。
  3. **渲染并安装 nginx 配置**（A.7）：`nginx -t` → reload。
  4. **首次发布**：以部署用户身份调用 update.sh 的同一发布逻辑（避免以 root 运行 git 引发属主问题）。
  5. **端到端验证**：`curl --resolve feestate.com:443:127.0.0.1 -k https://feestate.com/il/` 返回 200；用 `openssl s_client -servername feestate.com` 取到的证书指纹与已安装证书一致。
  6. **与安装前对比既有站点**（A.13 的 T8 同一套检查）；有差异则报警并给出差异。
- **证书检查**（沙箱已用 OpenSSL 3.0.13 验证判定逻辑；目标机 OpenSSL 版本不同时须复测）：

| 检查 | 判定 | 不通过时 |
|---|---|---|
| 可解析 | `openssl x509 -noout` 能读 | 拒绝，重粘 |
| 私钥可解析且未加密 | `openssl pkey` 能读；`ENCRYPTED` 私钥拒绝（nginx 无法无口令加载） | 拒绝，重粘 |
| 证书与私钥匹配 | 两者公钥的 SHA-256 一致（RSA 与 EC 都适用） | 拒绝，提示「不是同一对」 |
| 覆盖根域 | SAN 含 `DNS:feestate.com`；**仅有 `*.feestate.com` 不覆盖根域** | 拒绝 |
| 覆盖 www | SAN 含 `www.feestate.com` 或 `*.feestate.com` | 只警告：www 会在 Cloudflare 报 526，要么补发证书，要么不建 www 记录 |
| 未过期 | `-checkend 0` | 拒绝（已存在的旧证书过期 → 进入粘贴流程换新） |
| 剩余有效期 | `-checkend 2592000`（30 天）失败 | 警告，可继续 |
| 签发方 | issuer 含 Cloudflare | 非 Cloudflare 仅警告（Origin 证书只被 Cloudflare 信任） |

```bash
# 参考命令（沙箱已验证）
openssl x509 -in "$CRT" -noout -subject -issuer -enddate
openssl x509 -in "$CRT" -noout -ext subjectAltName
openssl x509 -in "$CRT" -noout -checkend 0
openssl x509 -in "$CRT" -noout -checkend $((30*86400))
a=$(openssl x509 -in "$CRT" -noout -pubkey | openssl sha256)
b=$(openssl pkey -in "$KEY" -pubout | openssl sha256)
[ "$a" = "$b" ]
```
- **粘贴流程**（证书缺失、已存在但不通过、或用户选择更换时进入）：
  - 提示语先告诉去哪里取：Cloudflare 后台 SSL/TLS → Origin Server → Create Certificate，主机名填 `feestate.com` 与 `*.feestate.com`。
  - **[1/2] 粘贴证书**：逐行读取，识别到 `-----END CERTIFICATE-----` 自动结束（无需 Ctrl-D）；去除 `\r`、前后空行；允许多个证书块，首块视为叶子证书。
  - **[2/2] 粘贴私钥**：读取期间 `stty -echo`（用 `trap` 保证任何退出路径都恢复回显）；识别到 `-----END (RSA |EC )?PRIVATE KEY-----` 自动结束。
  - 先写同目录临时文件（`umask 077`）；**全部检查通过才原子移动**到 `origin.pem` / `origin.key`，私钥 `0600 root:root`；失败不留半截文件。
  - 旧证书若存在，改名为 `*.bak.<时间戳>`，不覆盖删除。
  - 每项最多重试 3 次，仍失败 → exit 3，不留文件。
  - **无 TTY 且缺证书** → exit 3，提示三种办法：预先放好文件、使用 `--cert-file/--key-file`、换到交互终端。
  - 绝不回显或记录私钥；脚本不使用 `set -x`；日志只记证书 SHA-256 指纹与到期日。
- **已有证书**：先检查，通过则展示 subject / issuer / 到期日 / SAN 摘要，交互时询问是否沿用（默认沿用），非交互直接沿用。

### A.9 update.sh、回滚与 uninstall.sh
- **update.sh**（非 root，部署用户需在 `docker` 组；注意 `docker` 组权限约等于 root，仅限部署用户）：
  1. 取锁（`flock .deploy/lock`），防并发。
  2. 工作区必须干净，有本地改动则拒绝（exit 1），除非 `--discard-local`；服务器上不改代码。
  3. `git fetch` → 与目标（默认 `origin/<FEESTATE_BRANCH>`，可用 `--ref <sha|tag>` 指定）比较；已是最新则退出 0；否则 `merge --ff-only`，不产生合并提交。
  4. 预检内存与磁盘；检查证书到期（< 30 天警告）；检查宿主机 nginx 模板是否与已安装版本不一致（不一致只提示需 `sudo install.sh --refresh-nginx`，update.sh 自己不碰 nginx）。
  5. 以 `nice -n 19 ionice -c3` 构建，镜像标签为 `<git 短 sha>`；构建失败 → 旧容器不动，exit 1。
  6. `up -d` 切换容器（切换瞬间有 1–2 秒空窗，经 Cloudflare 的静态站可接受）；等待健康检查，最多 60 秒。
  7. 冒烟：逐行读 `deploy/smoke.txt`（如 `/` 200、`/il/` 200、`/robots.txt` 200、`/__nope__` 404），经 `127.0.0.1:<port>` 请求；任一失败 → **自动回滚**到上一镜像并 exit 1。
  8. 成功后：`latest` 指向新镜像；`.deploy/state` 记录 `current_sha`、`prev_sha`、时间；清理自家旧镜像，保留最近 `FEESTATE_KEEP_IMAGES`（默认 3）个；写 `.deploy/deploy.log`。
  - `--rollback`：回到 `prev_sha` 对应镜像并 `git reset --hard prev_sha`，再跑一遍冒烟。
- **构建内存不足时的备选**（不进首版必做项）：本地构建 → `docker save feestate-web:<sha> | ssh <host> docker load` → 服务器 `update.sh --no-build --ref <sha>`。
- **uninstall.sh**：移除自家 nginx 配置与软链 → `nginx -t` → reload；`docker compose down`；删除自家镜像。默认**保留**证书目录与 `/opt/feestate`，需要时加 `--purge-cert`、`--purge`。

### A.10 Git 工作流
- `main` 即线上。本地发布前自检：`npm test`、`npm run build`，可选 `docker compose up --build` 在本机访问 `127.0.0.1:18080`（本地与服务器共用同一套 compose）。
- 推送后在服务器执行 `/opt/feestate/deploy/update.sh`（或本机 `ssh <host> /opt/feestate/deploy/update.sh`）。
- 服务器上的仓库使用**只读 deploy key**，通过 `~/.ssh/config` 的专用 Host 别名指定密钥并加 `IdentitiesOnly yes`，不影响该机其他 SSH 配置。
- 以 root 跑 git 会遇到「dubious ownership」：install.sh 里所有 git / compose 操作都切到部署用户执行。
- 仓库禁止出现证书、私钥、`.env`：`.gitignore` 兜底，可选加 pre-commit 密钥扫描。

### A.11 Cloudflare 手动清单（按顺序；Day 0 开始）
1. 域名在注册商处把 NS 改为 Cloudflare（新建站点，Free 计划即可）。**NS 生效有延迟，先做**。
2. SSL/TLS → Origin Server → Create Certificate：让 Cloudflare 生成私钥，主机名 `feestate.com`、`*.feestate.com`，有效期按需（最长 15 年）。**私钥只显示一次**，复制后存入密码管理器；不放仓库、不贴聊天、不发邮件。
3. 在服务器运行 `install.sh`，按提示粘贴证书与私钥。
4. DNS：`feestate.com` A 记录指向源站 IPv4（代理开启）；源站有 IPv6 才加 AAAA；`www` CNAME 到 `feestate.com`（代理开启）。不动其他域名的记录。
5. SSL/TLS 加密模式设为 **Full (strict)**——必须在源站证书就位**之后**，否则 526。
6. Edge Certificates：Always Use HTTPS 开；最低 TLS 1.2；Automatic HTTPS Rewrites 开。**HSTS 先不开**，全站验证稳定后再开，从短 max-age 起步，不加 includeSubDomains / preload。
7. Speed / Caching：Rocket Loader 关（会干扰 React 水合）；不做 Cache Everything；Browser Cache TTL 选 Respect Existing Headers。
8. Search Console 用 DNS TXT 验证域名属性（在 Cloudflare DNS 添加 TXT）。
9. 验证：`curl -I https://feestate.com/il/` 返回 200 且带 `cf-ray` 头；证书到期日写进日历提醒（提前 30 天）。

### A.12 退出码与测试钩子
| 退出码 | 含义 |
|---|---|
| 0 | 成功，或已是最新（无需发布） |
| 1 | 一般失败（构建、冒烟、工作区不干净等；发布失败已自动回滚） |
| 2 | 前置条件不满足（缺 docker/nginx/git/openssl、权限不足、nginx 基线配置本身有错、内存或磁盘不足） |
| 3 | 证书问题（缺失且无法交互、校验连续 3 次失败） |
| 4 | 冲突（`server_name` 已被其他配置使用、端口被占用） |
| 5 | nginx 配置测试失败（已移除自家配置并确认恢复） |

测试钩子（使脚本逻辑能在**没有 Docker daemon、没有真实 nginx 目录**的环境里被测试；仅测试用）：
| 环境变量 | 作用 |
|---|---|
| `FEESTATE_TEST_MODE=1` | 跳过 root 检查与 `systemctl`；所有写操作限定在 `NGINX_ROOT` / `CERT_DIR` / 临时目录；启动时打印醒目横幅；生产环境禁止设置 |
| `NGINX_ROOT` | nginx 配置根目录（默认 `/etc/nginx`），测试时指向一份假的配置树 |
| `CERT_DIR` | 证书目录（默认 `/etc/nginx/ssl/feestate.com`） |
| `FEESTATE_PASTE_SRC` | 粘贴内容从该文件读取，不读 TTY（证书与私钥按顺序拼接） |
| `NGINX_BIN` / `DOCKER_BIN` | 指向沙箱里的真实 nginx 或桩程序 |

### A.13 验收测试（T1–T9）
| 编号 | 场景 | 通过条件 |
|---|---|---|
| T1 | 全新安装、无证书、交互粘贴 | 证书校验通过 → 写入配置 → `nginx -t` → reload → 容器 healthy → `/il/` 返回 200；之后做下面的「请求级检查」 |
| T2 | 重复运行 install.sh（证书已有且有效） | 幂等：沿用证书，配置无变化时不 reload，无破坏 |
| T3 | 证书异常：私钥不匹配 / 仅通配符无根域 / 已过期 / 30 天内到期 / 垃圾输入 / CRLF 换行 / 加密私钥 / 无 TTY 且缺证书 | 分别按 A.8 表格拒绝或警告；拒绝时不留文件；无 TTY exit 3 |
| T4 | 冲突：已有配置含 `server_name feestate.com`；端口 18080 被占用 | exit 4；报出冲突位置；不改任何文件 |
| T5 | 模板被故意写坏导致 `nginx -t` 失败 | exit 5；自家配置已移除；再次 `nginx -t` 通过；既有站点不受影响 |
| T6 | 日常发布：有新提交 → 发布；无新提交 → 空操作 | 新提交上线、`state` 更新；无变化退出 0 且不重建 |
| T7 | 构建失败；构建成功但冒烟失败 | 旧容器持续服务；冒烟失败时自动回滚；exit 1 |
| T8 | **其他站点不受影响** | 见下 |
| T9 | 重启与卸载 | 重启 Docker 或整机重启后容器自动恢复、nginx 配置生效；`uninstall.sh` 后既有站点照常，自家新增物已清除 |

- **T8 的做法**：安装前快照 ①`nginx -T`（排除自家文件）的哈希 ②既有站点清单（从 `nginx -T` 解析 `server_name` × 端口），对每项用 `curl --resolve name:443:127.0.0.1 -sk` 取状态码、用 `openssl s_client -servername` 取证书指纹 ③既有配置文件的 mtime ④nginx master 进程 PID（reload 后 master 应不变）。安装后重取，逐项比较，要求**完全一致**。
- **请求级检查**（T1 之后执行）：
  - `/il` → 301 → `/il/`（相对 Location，不含端口）；`/` 与 `/il/` 返回 200。
  - 不存在路径返回 **404 状态码**且内容是 404 页（不是 200 的软 404）。
  - `_next/static/*` 只有**一条** Cache-Control（`public, max-age=31536000, immutable`）；HTML 为 `no-cache`。
  - 文本资源 gzip 生效。
  - `http://feestate.com/x` → 301 → `https://feestate.com/x`；`https://www.feestate.com/x` → 301 → `https://feestate.com/x`。
  - `ss -ltn` 显示 18080 只监听 `127.0.0.1`；从外网直连 `<源站IP>:18080` 不通。
  - 经 Cloudflare 的真实访问带 `cf-ray` 头。

### A.14 给 Claude Code 的实现顺序
1. 容器层：`Dockerfile`、`docker-compose.yml`、`.dockerignore`、`container.conf`，本地 `docker compose up --build` 跑通并完成「请求级检查」中容器层部分。
2. 宿主机模板与渲染函数，用 `NGINX_ROOT` + 沙箱 nginx 做 `nginx -t` 与请求级测试（含重复 `server_name`、IPv6 共存）。
3. 证书检查与粘贴模块，用 `FEESTATE_PASTE_SRC` 覆盖 T3 全部场景。
4. `install.sh`（先做 `--check`，再做完整流程）。
5. `update.sh`（含回滚）、`uninstall.sh`、`smoke.txt`、`README.md`。
6. 用 shellcheck 与单元化测试覆盖退出码；在服务器上先跑 `install.sh --check`，确认假设（A.3）后再正式安装。
7. 服务器上依次跑 T1、T2、T8、T6、T7、T9。

### A.15 验证状态（如实记录）
**已在沙箱验证**（Ubuntu、OpenSSL 3.0.13、nginx 1.24）：
- 证书检查的判定逻辑：SAN 覆盖（通配符不含根域）、证书与私钥公钥摘要比对（RSA 与 EC）、`-checkend` 过期与 30 天提醒、垃圾输入拒绝。
- 宿主机配置（含与一个既有 `default_server` 站点共存）与容器配置的 `nginx -t` 通过。注意：该次验证用的是**精简前的草稿**（当时宿主机模板含安全头、容器配置含 `try_files`），本附录片段是精简后的版本，**未逐字重跑**。

**未验证，实现时必须补测**：
- 所有请求级行为（301 补斜杠、404、Cache-Control 单条、gzip、www→根域、http→https）。
- 通过 `nginx -T` 检测重复 `server_name` 的做法，以及与既有 `listen [::]:443 … ipv6only=on` 的共存。
- `docker compose config`、镜像构建与运行、健康检查、资源限额（沙箱有 docker CLI 但无 daemon）。
- 真实甲骨文机：操作系统与 nginx 布局、内存、SELinux、既有 nginx 全局指令、Docker 是否已装。
- Next.js 实际 `out/` 产物结构（`404.html` 位置、`sitemap.xml` 路径、目录是否均为 `*/index.html`）。
- Cloudflare 侧的实际操作流程与界面文案（可能随改版变化）。

---

## 附录 B：Codex 评审意见处理表

| Codex 意见 | 处理 | 理由 |
|---|---|---|
| 两个「待核」条款可清零 | 采纳 | 已对照 ILGA 页面核实；另发现「与租金总额一并披露」成文并无此要求，已删除 |
| 第一页生成器不作首发正式交付，先做草稿预览，等律师审核 | 采纳 | IDHR 页面确认 Safer Homes 摘要须为租约第一页并逐页签收，冲突真实存在 |
| 不再用简单的「绿色＝合规」，改用状态体系 | 采纳 | 名称不能定罪；五态（含「信息不足」「当前检查未发现问题」）已写入 3.1 |
| 增加地点、用途、披露状态、申请费例外条件等输入 | 采纳 | 地点在 MVP 只用于标注地方规则未覆盖，地方规则二期才做 |
| 由收费分类器升级为整改工作台；支持粘贴文本，不做扫描 PDF | 采纳 | 文本提取是 stretch 目标，工期紧时先砍，避免挤占核心判定逻辑 |
| 付费点重排：优先验证 $99 物业版，暂缓 $39 模板包 | 部分采纳 | 个人包暂缓、物业版先验证；补充无账号架构对「追踪待处理事项」的限制 |
| 正式开发前做搜索需求验证 | 部分采纳 | 窗口不可逆且免费 MVP 成本低，只做 Day 1 半天烟测并用它决定投入量，不设硬门槛 |
| 首发页面从 22 页缩到 6–8 页 | 采纳 | 8 页；逐项页由规则 JSON 生成，二期按 GSC 查询词排期 |
| FAQ/HowTo 结构化数据不值得做 | 采纳，且更彻底 | Codex 称 FAQ 富媒体仅限政府与健康站；搜索显示 FAQ 富媒体已于 2026-05-07 对所有站点下线 |
| llms.txt 不是优先级 | 采纳 | 我没找到 Google 官方表述，但无论如何它不影响首发决策 |
| 增加压力测试情景 | 采纳 | 1,500 访问 × 0.5% × $39 ≈ $293，已写入第 8 节 |
| GSC 点击与月访问、工具完成率与付费转化分开追踪 | 采纳 | v2 的 90 天标准把两者混用，已拆分 |
| 规则引擎增加版本、适用条件、例外证据、未覆盖标记与回归测试 | 采纳 | 写入 4.2 |
| 隐私承诺要准确 | 采纳 | 改为「默认本地处理」，另行披露第三方服务 |
| Day 9–11 记录用户输入与问题（需用户同意） | 采纳并收紧 | 与本地处理承诺相容的做法是主动提交的匿名反馈，默认不收集输入内容 |
| 复制路线收紧到其他州的房东收费规则 | 采纳 | 北卡与加州项目改为独立项目，只复用代码骨架 |
| 执行表重排；第一页正式生成器、Stripe、Word 包装移出关键路径 | 采纳 | 保留 Day 1 的静态导出链路验证与律师询价 |
| 增加四项验收门槛 | 采纳 | 写入第 11 节 |
| 评分（8/10、7/10、5/10、9/10） | 不采纳 | Codex 自己说明是主观判断，对方案本身没有可执行内容 |
| 整体范围 | 保留意见 | Codex 的建议整体扩大了 MVP 范围（追问、报告、文本提取），已用 stretch 目标与砍线顺序控制工期 |

---

## 附录 C：实施状态与未验证项（2026-11-17）

### 已完成（代码）
| 模块 | 内容 | 自动化测试 |
|---|---|---|
| 规则引擎与数据 | 州法规则、地方层、适用性、五态判定、文本提取、Listing 检查 | 含在前端 147 项内 |
| 文档 | 第一页披露、费用附件、文案包、地方要点卡；屏幕、打印、Word 三种输出 | 含在前端 147 项内 |
| 物业版 | 多物业、适用性、汇总、CSV、项目文件；**上线时隐藏**（S15） | 含在前端 147 项内 |
| 页面 | 检查器、首发内容页、二期内容页、产品页、结账、找回、条款、隐私 | 构建通过，浏览器实测 |
| 支付与验权后端 | 下单、Stripe 回调、邮箱找回、令牌签发与刷新、吊销、在售开关 | 后端 40 项；前后端契约 8 项（含在前端 147 项内） |
| 部署 | 双容器 Compose、nginx 模板、install / update / uninstall、CI | 桩测试 133 项 |

### 上线与审核（用户告知，2026-11-17；本仓库没有记录具体测试项）
- 已建 git 仓库并推送；域名、Cloudflare、服务器安装完成，网站已部署。
- Stripe 与 Resend 已配置，线上支付与找回邮件已走通。
- 对照已颁布文本的人工通读、律师审核已完成；律师非伊利诺伊执照（S16）。
- Search Console 与分析已接入。
- 2026-11-19、11-20 的改动（S19–S21，含后端存储迁移）：用户告知 2026-11-20 已上线，并在浏览器与线上结账（报价比对、付款前保存订单、快捷支付）测过，没有问题（本仓库没有测试记录）。

### 仍待确认或未做
- **销售税：暂不代收**（用户决定，2026-11-17）。理由：外国卖家在美国须有 nexus 才有代收义务，现阶段销量远未到各州经济 nexus 门槛。结账页与条款维持「不在结账时加税」。将来要接时按 `docs/stripe-tax-plan-2026-11-17.md` 实施（$39 含税价、PaymentIntent 简化集成、需先定登记辖区与税码）。
  - **要盯的数（2026-11-19 更正）**：原先写的「$100k 或 200 笔」已过时。IDOR 公告 FY 2026-12：自 2026-01-01 起，伊利诺伊对远程零售商取消 200 笔交易门槛，公告所述只剩前 12 个月对伊利诺伊买家 $100k gross receipts 一项（公告针对有形动产）。本站数字产品是否应税、要不要登记，公告本身判断不了，需税务顾问确认。后台的 150/200 笔提醒已删除，付款订单数只作运营数字；按销售额判断时要用伊利诺伊买家的销售额，不是全站总额。来源：https://tax.illinois.gov/research/publications/bulletins/fy-2026-12.html
- 伊利诺伊执照律师审核：2026-11-19 已就审阅包第 1–9 题书面答复并据此修改（S21）；全站的伊州律师审核仍未做。结账同意与隐私页维持现状：另一位顾问已确认没有问题（用户告知 2026-11-21），不改。网站不写这位律师的姓名（具名署名需另付费）。下一轮问题清单 Q10–Q30（2026-11-21）：https://claude.ai/artifact/5CSMRx74Yju5FnB3Q8R2Ne 。
- IDHR 追问（邮件误引 750/27，应为 752/20）；向总检察长办公室询问 §35(b)「第一页」。
- ~~Cook County 编入法典后的现行条款编号~~：2026-11-19 已核对并改用法典编号 §§ 42-101–42-116（颁布时为 42-801–42-816）；火灾退押金为 § 42-106(f)(4)。Municode 现行补编（Supplement 63）正文从本机和 Codex 都打不开（403），以签署本和法典副本为据，见 S20。
- CI：2026-11-20 查明自首次提交起每次都失败，原因是 `deploy/tests/run.sh` 一行先用 BSD 的 `stat -f`，在 Linux 上输出错乱（已修，7d6bdf1，部署测试在 CI 通过）。随后首次跑到的 ShellCheck 报 14 处（SC2034 共用常量被判未用、SC1087 正则里的 `$port[`），已由 Codex 修改，同时 `bash -n` 改为逐个文件、actions 升到 checkout／setup-node v7（node24）；推送后才能确认 ShellCheck 通过。
- 法条变更监控（`server/src/monitor.js`，后台 `/admin/#monitor`）：2026-11-20 起 Cook 不再盯县政府那份 2021 替代草案 PDF，改为县 RTLO 指南页（`cook-rtlo-guidance`）加县委员会 Legistar 公开 API 的条例与修正案查询（`cook-legistar-rtlo`，新增 `json` 类型）；本机用监控 UA 实测两源可取、两轮无误报。Chicago 原来源（American Legal 章目录）和 chicago.gov 对监控 UA 都返回 403，改为市书记官 eLMS 公开 API 中正文匹配「5-12」的立法记录（`chicago-elms-5-12`，只比对编号、标题、状态和日期等 7 个字段），本机实测可取、两轮无误报。条文本身两地都没有可自动抓取的来源。连续失败现在发邮件：第 3 次一封，之后每 7 次再提醒（需设 `MONITOR_ALERT_EMAIL`）。ILGA 三个来源本机连不上，生产服务器上能否取到未确认；部署后看后台或失败提醒邮件。
- 立法记录里查到的（Codex 2026-11-20 读通过文本核对）：芝加哥 SO2025-0019933 于 2026-04-15 通过、05-20 生效，改写 § 5-12-130(j) 并新增 (j)(4)（通知不足时，须等租客可继续居住的期间届满才可起诉驱逐；租客可据此抗辩），款号 (j) 和 § 5-12-020(a) 的交叉引用都没变，本站现有文字仍准确，滞纳金、押金、救济条文未改。未通过、不是现行法、要盯的：芝加哥 SO2026-0026554（委员会 9-16 建议通过替代案，市议会 9-23 延期；拟设一个月租金的押金上限、列举可收费用、把 (j) 移到 (a)(10)、设出租登记）；芝加哥 O2025-0018782（在委员会；拟设 1.5 个月押金上限、滞纳金分界由 $500 提到 $1,000、搬入费明细）；Cook 24-5318（搁置在委员会；拟改 § 42-104(f)(12) 等）。任何一件通过，`rules/il/local.json` 的芝加哥或 Cook 规则都要改。`content/il/changelog.ts` 2026-11-20.1 条目原先笼统写「排除住所仍适用 § 5-12-130(j) 和 § 5-12-160」，2026-11-20 已改为按 § 5-12-020(a)、(b) 和 Cook § 42-102(b)、(c) 分别写（只改更新日志措辞，规则与检查结果文字未变）。
- Word 文档的纸面打印效果按模拟量得，未实测打印。
- 需求烟测、分发、物业经理访谈。
- Codex 审查（2026-11-16）中未做的建议：可打印清单页的定位（用户决定暂不动）。其余已在 2026-11-17 做完：费用卡片可折叠、个人包完整样例、报告后的付费入口与未开售时的下一步、结账页卖方与客服、手机费用卡片与文档表格、生效后不过时的措辞与「租客提出异议」入口（FAQ 新条目，**未经律师审阅**）。（2026-11-17 已做：申请费页与方法页标题、十个逐项页充实内容（未合并，内容由 Codex 起草，`content/il/items-detail.ts`，**未经律师审阅**）、品牌首页直达按钮与页眉改名、报告只打印报告、被禁费用表可打印单页、Article 与 BreadcrumbList 结构化数据；无费用房东的第一页确认、条款写明买断含后续更新、隐私页第三方表单措辞与找回页说明。）

### 还没做（代码）
- 购买确认邮件（目前只有 Stripe 收据）。后台管理界面已有（`/admin/`）。
- 付费功能的服务器端生成（代码保护）。
- Evanston、Mount Prospect、Oak Park 等市镇规则。法条变更监控已有，缺口见上一节。
- Listing 检查只配对名称与金额，不核对收费频率。
- 其他州：引擎里有几处写死了伊利诺伊的规则 id，加第二个州前要先抽出来。

---

*方案完。开工指令下达后，第一步执行第 9 节 Day 1，并把本站加入组合路线图的在建序列（窗口优先于题库站第 1 站的顺延安排需用户确认）。*
