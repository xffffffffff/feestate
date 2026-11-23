# FeeState 外链目标站：寻找与筛选规则（给 Muse）

版本 1 · 2026-11-20

你的任务：为 https://feestate.com 找可以提交外链的站，逐个按本规则筛选、打分、分级，输出一张候选表。只有分级为 **A** 的站可以自动提交，其余只记录，等人工处理。

原则：宁少勿滥。这是新域名、法律类（YMYL）站，十个相关的好链接胜过一千个垃圾链接；垃圾链接会拖累整站。

---

## 1. 我们是什么（判断相关性用）

- 站点：FeeState，https://feestate.com
- 内容：伊利诺伊州新法（HB 3564，765 ILCS 705/35，适用于 2027-01-01 生效后签订的住宅租约）的房东收费自查工具和指南。免费工具，另有付费 Word 模板包。
- 受众：美国伊利诺伊州房东、物业经理；次要受众是租客。
- 运营方：WINDX LTD（英国公司）。没有美国地址和电话。
- 不是：AI 工具、律师事务所、法律咨询服务、租房平台。

## 2. 去哪找

按下面五类来源找。每类给了搜索词，可以自行扩展同义词，但扩展后的结果同样要过第 3、4 节。

### 2.1 有房地产 / 物业 / 法律分类的工具目录、创业目录

```
"property management software" directory ("submit" OR "add your" OR "list your")
"landlord software" OR "landlord tools" directory submit
proptech directory "submit" startup
"real estate" tools directory "submit your tool"
"legal tech" directory "submit"
"tools for landlords" list
"best free landlord tools"
"submit your startup" free directory
```

只收在 Real Estate、Property Management、Landlord、Legal、Small Business 分类下能上架的。

### 2.2 房东主题的资源页（伊利诺伊优先，全美其次）

```
Illinois landlord "resources" OR "helpful links" OR "useful links"
inurl:resources landlord Illinois
Chicago "property management" "resources for landlords"
Illinois "rental property owners" association resources
"landlord resources" "Illinois"
"resources for landlords" Chicago OR Illinois
```

### 2.3 正在写这部新法、但还没链到任何自查工具的文章

```
"HB 3564" Illinois landlord
"765 ILCS 705/35"
"Public Act 104-0479" OR "Public Act 104-0514"
Illinois landlord "junk fees" 2027
Illinois "application fee" "$50" landlord 2027
Illinois "prohibited fees" lease 2027
```

只要近 6 个月发布或更新的页面。

### 2.4 同类站的外链来源（有 Ahrefs / Semrush / Moz 等外链数据时才做）

查同类页面的引用域名，例如讲伊利诺伊房东法的文章（Avail、TurboTenant、Nolo、iPropertyManagement 这类站的 Illinois landlord-tenant 页面），从中挑出目录和资源页，再按第 3、4 节筛。

### 2.5 社区与记者需求（只列出，不发帖、不回复）

- Reddit r/Landlord、r/Illinois、r/chicago、r/realestateinvesting，BiggerPockets 的 Illinois 板块：近 30 天里问到 HB 3564 或伊利诺伊房东收费的帖子。
- Connectively、Qwoted、Featured 上与 landlord law、rental fees、Illinois housing 有关的记者提问。

这一类一律分 **B**，在 `action` 写「人工回答」。

---

## 3. 硬性排除（命中任一条就丢弃，记下命中的编号）

| 编号 | 规则 |
|---|---|
| X1 | 上架要付钱（含「付费加速审核」才能上架），而且链接没有标 `sponsored` 或 `nofollow`。凡是要付费的，都不自动提交。 |
| X2 | 要求回链：必须在我们站上放对方的链接或徽章才给上架。 |
| X3 | 链接农场：提交即上线、没有审核；或者自称「提交到几百个目录」的打包服务；或者一个页面上有 100 条以上互不相关的出站链接。 |
| X4 | 站上出现赌博、成人、加密货币推广、药品、CBD、贷款、代写、仿品等内容，或者「write for us」页面接这类稿。 |
| X5 | Google 没收录：`site:域名` 没有结果，或者同类上架页一条都搜不到。 |
| X6 | 站已经不活跃：12 个月以上没有更新，或者证书报错、大量页面 404。 |
| X7 | 非英语站，或者只服务美国以外市场的本地目录。 |
| X8 | 需要美国实体地址或电话的本地商家目录（例如 Yelp、Google Business Profile、BBB、各地商会、黄页）。我们没有美国地址，不许编造。 |
| X9 | 只能靠论坛帖、博客评论、留言板、Wiki、个人资料页、社交书签、Web 2.0 自建博客、问答站自问自答来留链接。 |
| X10 | 主题和第 1 节完全无关，例如纯 AI 工具目录、游戏、时尚、旅游。FeeState 不是 AI 工具，不许把它放进 AI 分类。 |
| X11 | 过期域名改建：Wayback Machine 显示站点主题近两年突然换过。 |
| X12 | 要求我们自称「合规认证」、提供评分或评价，或者上架时要选 Compliance certified 一类标签。 |
| X13 | 该域名已经在候选表里，或者搜 `"feestate" site:域名` 能搜到已有记录。每个域名只处理一次。 |
| X14 | 政府站（.gov）、法院站。 |

---

## 4. 打分（通过第 3 节后再打，满分 100）

| 项目 | 分值 | 怎么给分 |
|---|---|---|
| 主题相关 | 30 | 专讲伊利诺伊房东或租赁：30；全美房东、物业管理、房地产投资：25；Proptech 或 Legal tech：20；有房地产或法律分类的综合创业、SaaS 目录：10 |
| 收录与流量 | 20 | 有外链数据工具时：月自然流量 ≥ 5,000：20；1,000–5,000：12；低于 1,000：5。没有工具时：`site:` 结果 ≥ 1,000：12；100–999：8；低于 100：3 |
| 人工审核 | 15 | 写明人工审核，或能看到上架条目各有独立描述、并非照抄：15；看不出来：5 |
| 上架页质量 | 15 | 每个条目有独立页面，描述成段、不是一行字，广告不过量：15；只是列表里的一行：7；条目页设为 noindex：0 |
| 活跃度 | 10 | 近 3 个月有新条目或新文章：10；3–12 个月：5 |
| 链接属性 | 10 | dofollow：10；nofollow 或 ugc：6（同样有价值，不排除）；只提名字、不给链接：3 |

---

## 5. 分级与动作

| 分级 | 条件 | 动作 |
|---|---|---|
| **A** | ≥ 60 分，并且同时满足：免费；通过网页表单提交；不要求回链；不需要给人发邮件；没有验证码或手机验证 | 可以自动提交 |
| **B** | 40–59 分；或者 ≥ 60 分但不满足 A 的任一附加条件（要发邮件联系站长、要付费、有验证码、要建个人身份账号）；以及第 2.2、2.3、2.5 节来的所有线索 | 只记录，`action` 写清人工下一步要做什么 |
| **C** | 低于 40 分 | 丢弃，记下分数 |

另外两条：法律援助机构、律师协会、大学和租客权益组织的资源页，不管多少分都分 B。遇到验证码就停下，转 B，不要尝试绕过。

---

## 6. 节奏与去重

- 自动提交每天不超过 5 个，第一个月合计不超过 30 个。
- 每个域名只提交一次。被拒就标「被拒」，不重复提交。
- 提交后第 14 天和第 45 天各回查一次：上架没有、链接属性、上架页有没有被 Google 收录、对方写的描述有没有错（例如写成「11 项被禁费用」或「保证合规」）。描述有错就标出来，交人工请对方改。

---

## 7. 提交时用的链接和分类

**链接到哪一页：**

| 目标站类型 | 链接 |
|---|---|
| 工具目录、创业目录 | https://feestate.com/ |
| 讲伊利诺伊新法的资源页或文章 | https://feestate.com/il/hb-3564/ |
| 讲收费、费用清单的 | https://feestate.com/il/banned-fees/ |
| 讲申请费的 | https://feestate.com/il/application-fee/ |
| 芝加哥 / Cook County | https://feestate.com/il/chicago-rlto/ 或 https://feestate.com/il/cook-county-rtlo/ |
| 面向租客的资源页 | https://feestate.com/il/tenants/ |

不许链到 `/unlock/`、`/checkout/`、`/admin/`、`/il/portfolio/`。

**锚文字：** 至少八成用品牌名「FeeState」或网址。其余可用描述性短语，如 `Illinois rental fee checker`。不要反复用同一个关键词做锚文字。

**分类：** 选 Real Estate、Property Management 或 Legal，不许选 AI。价格栏选 Freemium，或写 `Free; optional paid document pack`。不要写具体价格，价格会变。

**简介：只用下面两句，不要自己改写：**

- 短（≤ 160 字符）：`Screen your rental fees under 765 ILCS 705/35 for covered Illinois leases entered into after January 1, 2027. Free; your fee list stays in your browser.`
- 长：`FeeState is a free fee checker and guide for Illinois landlords. It covers HB 3564 (765 ILCS 705/35), which applies to covered residential leases entered into after January 1, 2027: fee disclosure, ten prohibited fees, and the $50 application fee cap and its exception. Your fee list stays in your browser. General information, not legal advice.`

**禁用词：** guarantee、compliant、compliance certified、legally certified、attorney-approved、lawyer-reviewed、legal advice（「not legal advice」除外）、AI-powered。不许说「11 项被禁费用」，是 1 项申请费上限加 10 项被禁费用。不许写滞纳金上限、宽限期、押金上限，这部法都没有规定。不许编造创始人姓名、用户数、评分、评价。表单要填公司地址时写英国地址，不许冒充美国公司。

**邮箱：** 用 `<专用提交邮箱，由运营填写>`，不要用其他邮箱。

---

## 8. 输出格式（CSV，一个站一行）

```
domain,url,source(2.1-2.5),tier(A/B/C),score,score_breakdown,excluded_by(X编号),link_rel,cost,submit_method,our_target_url,action,status,submitted_at,checked_at_14d,checked_at_45d,listing_url,notes
```

- `score_breakdown` 写六项各得几分，例如 `30/12/15/7/10/6`。
- `excluded_by` 被排除时填编号，否则留空。
- `action`：A 写「已自动提交」；B 写人工下一步，例如「给站长发邮件推荐 /il/hb-3564/」「人工回答该帖」。
- `status`：候选 / 已提交 / 已上架 / 被拒 / 失效。
- 被排除和分 C 的站也要留在表里，以免下次重复处理。
