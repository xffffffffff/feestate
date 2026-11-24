# GEO / SEO 单页分析：/il/pest-control-fee/（2026-11-24）

按 GEO 技能的单页分析（`/geo page`）做：可被 AI 引用程度、内容与 E-E-A-T、结构化数据、技术与站内链接、搜索意图与排名。分数是按 geo-citability 的评分表人工打的（技能自带的打分脚本缺 Python 依赖，没装）。

## 一句话结论

排名低主要不是页面写得差，而是**用词和意图对不上**：页面标题和 H1 用的是法条的 “pest **abatement**”，搜索者说的是 “pest **control** / extermination / who pays”；而带来展示的那个词 “pest control charges” 本身是查**灭虫价格**的（结果全是英国各市议会价目表和美国灭虫费用指南），这个词不值得追。该追的是 “can a landlord charge a tenant for pest control in Illinois” 这一类问句，Google 现在给它排的是 Illinois Legal Aid、法条原文和几个租客权益站。再加上站内只有 4 个页面链到这里、网站上线才一周，排名自然靠后。

## 数据

| 来源 | 数字 |
|---|---|
| Search Console（后台 Google searches 标签，截至 2026-11-20） | “pest control charges” → 本页，10 次展示、0 点击、平均排名 29.5 |
| 线上页面 | 标题 *Illinois Rental Pest Abatement Fees: When Prohibited*；H1 *Pest abatement fees: prohibited if the tenant in no way contributed*；正文约 880 词；`index, follow`；canonical 正确 |
| 结构化数据 | Article、FAQPage（2 问）、BreadcrumbList、Legislation、Organization；配图是全站通用的 OG 图 |
| 站内入链 | 4 个页面：banned-fees、routine-maintenance-fee、amenity-fee、methodology（锚文本 “Pest control fees” ×3、“Pest abatement where the tenant in no way contributed” ×1）。FAQ、芝加哥页、租客页、HB 3564 页都没有链过来 |

## 搜索意图

- **“pest control charges”**：结果几乎全是英国市议会的灭虫收费表和 Angi、Housecall Pro 这类灭虫价格文章。搜索者要的是“灭虫多少钱”，不是伊州房东法。排名 29.5 是正常的，不必为它改页面。
- **“can a landlord charge tenant for pest control Illinois”**：结果是 Illinois Legal Aid 的 *Dealing with pests in rental housing*（已经提到 2027 年起的新规）、765 ILCS 705/35 原文、tenant-rights.com 的两篇（*Who Pays for Pest Control in Illinois Rentals* 等）、Northwestern 校外住房、Enjuris、Elevate（芝加哥租客）、BiggerPockets 论坛。这些页面用的词是 pest control、exterminator、bed bugs、who pays、lease、security deposit。
- **“HB 3564 pest control fee”**：部分二手总结把这一条说成“只需披露”（Illinois REALTORS 的文章强调法案从禁止转向披露），和 §35(c)(10) 把它列在禁止清单里不一致。这是本页能做出差异、也最容易被 AI 引用的一点。

## 评分（人工，按 geo-citability 评分表）

| 项目 | 分 | 权重 | 说明 |
|---|---|---|---|
| 答案块质量 | 75 | 30% | 开头一段和两条 FAQ 都是先给结论、带条款和适用范围；但页面最上面没有一句话回答“房东能不能收灭虫费” |
| 段落自足 | 75 | 25% | FAQ 每条 40–80 词、各自写明条款和适用范围；列表项多数能单独引用 |
| 结构可读性 | 65 | 20% | H2 都是模板式名称（“What the statute says”“Names this charge goes by”），只有 2 个问句标题，没有表格 |
| 数据密度 | 50 | 15% | 法律页没有统计数字，日期和条款号是仅有的“数字”。不建议为凑分编数字 |
| 独特性 | 60 | 10% | 条文逐句解读、律师意见后的 “Our reading”、芝加哥 § 7-28-830 都是竞品没有的；但没有讲到搜索者关心的场景（每月灭虫费、押金扣款、谁造成的怎么举证） |
| **合计** | **68** | | |

E-E-A-T：页面顶部有 “Reviewed in part by an Illinois-licensed attorney”，有法条链接、有更新日期，基础是好的。缺的是“经验”信号：没有具体场景（例：多户楼里一户有蟑螂，全楼喷药费用怎么分）。

## 建议（按优先级）

### P1 用词对上搜索（改动小、见效最快）

1. **标题、H1、描述换成搜索者的说法，同时保留法条用语。**
   - 标题（57 字符，按规则不加后缀）：*Can Illinois Landlords Charge for Pest Control? 2027 Rule*
   - H1：*Pest control fees: prohibited when the tenant in no way contributed*
   - 描述（约 150 字符）：*Illinois §35(c)(10) bars pest control or extermination fees when the tenant in no way contributed, for leases entered into after January 1, 2027.*
   - 正文第一段补一句桥接：法条叫 “pest abatement or removal”，房东和租客常说 pest control、extermination、bed bug treatment fee。
2. **页面最上面加一个 40–60 词的直接回答**（AI 摘要最爱截取这种段落），内容就是现有规则和 FAQ 的重组，不新增结论。
3. **问句式小标题**：把 “What the statute says” 之类换成 “Can an Illinois landlord charge for pest control?”“What if the tenant caused the infestation?”。注意：10 个单项收费页共用一个模板，改标题会同时影响 10 页；建议做成每页可覆盖的问句标题。

### P2 补搜索者真正问的问题（需要法律核对）

4. 新增 FAQ（每条 40–80 词，照现有格式；写之前按规矩先核对，下面标了哪些需要问律师）：
   - *Is this a ban or a disclosure rule?* —— §35(c)(10) 在禁止清单里；(b) 的披露是对允许收取的非可选费用。规则数据已支持，可直接写。
   - *Who pays for bed bug treatment in Chicago?* —— 规则数据里已有 § 7-28-830（房东须提供专业灭臭虫）。可写，但只写到条文说的程度。
   - *Can a landlord charge a monthly pest control fee to every tenant?* —— **规则数据没有答案**：例行预防性喷药按月收费，归 (c)(10)、(c)(9) 还是都不归，要问伊州律师，不能自己下结论。
   - *Can pest control be deducted from the security deposit?* —— 涉及 Security Deposit Return Act 和芝加哥、Cook 的押金条款，**要先核对**。

### P3 站内链接

5. FAQ 页加一条灭虫费问答并链过来；芝加哥页在 § 7-28-830 相关处链过来；租客页、HB 3564 页的十项禁止收费列表逐项链到单项页。
6. 10 个单项收费页按设计不出现在总览页和页脚。可以在 /il/ 总览页加一个 “The ten prohibited fees” 小节逐项列出，10 页都受益。

### P4 配图（同时满足新页面配图规则的做法）

7. 加一张判断图：*Did the tenant in no way contribute? → prohibited；contributed → §35(c)(10) does not decide the amount；not yet known → hold the charge*。数据取自 `rules/il/purposes.json` 里虫害的三个选项，不新增结论。图也能给 Article 结构化数据一个页面专属的图片。

### P5 时间与站外

8. 网站上线才一周（2026-11-17），新域名在通用词上排 20–30 名很常见。改完后更新 `updated`，IndexNow 会通知 Bing；Google 一般要几周才会重新评估。
9. 站外：本页的差异点（“这是禁止，不是披露”“芝加哥臭虫”）适合给伊州房东协会、租客组织或 Reddit 上相关讨论做引用来源，但只在内容确实回答了对方问题时才去提。

## 怎么衡量

后台 Page ideas →「Google searches」标签。改版 2–4 周后看：

- 出现 “landlord / tenant / who pays / Illinois” 这类词带到本页（现在只有 “pest control charges”）；
- 这些词的排名进前 20 后，判定会从 “Check the page answers it” 变成 “Strengthen the page” 或 “Rewrite title and description”，再按判定继续改。

## 来源

- Google 搜索 “pest control charges”：Trafford、Solihull、Southampton 等英国市议会收费页；Angi *How much does pest control service cost*；Housecall Pro *Pest control prices*
- Google 搜索 “can a landlord charge tenant for pest control Illinois”：Illinois Legal Aid Online *Dealing with pests in rental housing*；765 ILCS 705/35（ILGA）；tenant-rights.com *Who Pays for Pest Control in Illinois Rentals*；Northwestern *Common lease terms*；Elevate *Keeping a Pest-Free Home: Chicago Tenant’s Rights and Responsibilities*
- Google 搜索 “Illinois HB 3564 pest control fee landlord 2027”：ILGA HB3564 状态页与已颁布文本；Illinois REALTORS *REALTOR® Advocacy Shifts Focus of ‘Junk Fees’ Bill From Caps and Bans to Disclosure*；Gould & Ratner *Illinois Rental Fee Changes in 2027*
