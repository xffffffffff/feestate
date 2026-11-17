# 法条核对记录 2026-11-16（Codex，AI 辅助）

由 Codex 对照 ILGA 与地方条例原文完成，只读。网站据此改动见 `content/il/changelog.ts` 的 2026-11-16.1 与 2026-11-16.2。这不等于人工通读或律师审核。

## 一、Summary of Rights for Safer Homes 与 765 ILCS 752

按 ILGA 现行条文和 IDHR 官网核对，**765 ILCS 750 与 765 ILCS 752 是两部不同的法**。本次只读检查了源码；没有修改文件或启动服务。

1. **正式简称。**  
   **原文：**765 ILCS 750/1 写的是：“This Act may be cited as the Safe Homes Act.” [ILGA：750/1](https://ilga.gov/Documents/legislation/ilcs/documents/076507500K1.htm)  
   **我的理解：**750 的正式简称是 **Safe Homes Act**，不是 *Safer Homes Act*。另一部 765 ILCS 752 的正式简称才是 **Summary of Rights for Safer Homes Act**。[ILGA：752/1](https://my.ilga.gov/ftp/ILCS/Ch%200765/Act%200752/076507520K1.html)

2. **750/27 的内容及容易混淆的要求。**  
   **原文要点：**750/27 标题为 *Nondisclosure, confidentiality, and privilege*。(a) 禁止房东向潜在房东披露租客或其家庭成员行使本法权利的事实及为行使权利提供的信息；(b) 本法下的民事诉讼或法律要求披露时例外；(c) 符合条文所述身份的受害者、父母或法定监护人，可以书面同意披露，从而放弃 (a) 的禁止；(d) 按第 15 或 20 条提交证据，不会因此放弃受害者与第三方之间可能存在的保密或特权。该条来源注明 **P.A. 95-999，2008 年 10 月 6 日生效**。[ILGA：750/27](https://my.ilga.gov/ftp/ILCS/Ch%200765/Act%200750/076507500K27.html)  
   **我的理解：**750/27(c) 讲的是*书面同意披露*，没有要求房东把摘要放在租约首页，也没有逐页签名或缩写姓名首字母的规定。

   **原文：**首页附摘要、包括新租及续租、取得**每名租客在摘要每页底部的签名**，写在 **752/20**；条文用词是 *signature*，未写以 initials 代替。752/25 规定逐页签名可作为履行义务的证据；房东不能提供该证据，会产生可反驳的未履行披露义务推定。[ILGA：752/20](https://www.ilga.gov/documents/legislation/ilcs/documents/076507520K20.htm)、[ILGA：752/25](https://www.ilga.gov/documents/legislation/ilcs/documents/076507520K25.htm)

   **原文：**违反 750/27 的披露责任在 **750/29**：实际损失最高 **$2,000**；胜诉租客*可*获合理律师费和诉讼费用，条文没有 $100。[ILGA：750/29](https://ilga.gov/documents/legislation/ilcs/documents/076507500K29.htm) 未履行摘要法的责任在 **752/30**，金额原句为：“the greater of: (i) the tenant's actual damages, if any, not to exceed $2,000 or (ii) $100.” 胜诉租客还应获诉讼费用及合理律师费，无须先向 IDHR 寻求救济。该法来源为 **P.A. 103-1031**，**2026 年 1 月 1 日生效**。[ILGA：752/30](https://ilga.gov/documents/legislation/ilcs/documents/076507520K30.htm)、[ILGA：752/99](https://www.ilga.gov/Legislation/ILCS/Articles?ActID=4533&ChapterID=62&Print=True)  
   **我的理解：**两个 $2,000 对应不同的违法行为；只有 752/30 另列 $100。

3. **IDHR 文件。**  
   **原文：**PDF 首页标题是 **“SUMMARY OF RIGHTS FOR SAFER HOMES”**，页脚标为 *Page 1 of 4*，末页标为 *Page 4 of 4*。[IDHR 官方 PDF](https://dhr.illinois.gov/content/dam/soi/en/web/dhr/publications/documents/sfa/Summary%20of%20Rights%20for%20Safer%20Homes%20-%20Safe%20Homes%20Act%20Lease%20Document%20-%2012-2025-R3.pdf)  
   **我的理解：**文件正式标题是 **Summary of Rights for Safer Homes**，共 **4 页**；IDHR 的网页标题 **Summary of Rights for Safer Homes Act** 指法律和资料页面。[IDHR 资料页](https://dhr.illinois.gov/compliance/real-estate-and-housing/summary-of-rights-for-safer-homes-act.html)

4. **豁免和适用范围。**  
   **原文：**“业主自住、房屋不超过 6 户”的例外写在 **765 ILCS 705/35(e)**。[ILGA：705/35](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) 750/27 没有这项例外；750 另在 **750/35** 排除条文所述公共住房，但保留租客型 Housing Choice Voucher 项目。[ILGA：750/27](https://my.ilga.gov/ftp/ILCS/Ch%200765/Act%200750/076507500K27.html)、[ILGA：750/35](https://ilga.gov/documents/legislation/ilcs/documents/076507500K35.htm) 752 将租客定义为书面租约上的承租人，752/20 针对新签和续签的书面住宅租约；所核对的 752 条文没有 6 户业主自住例外。[ILGA：752/10](https://ilga.gov/documents/legislation/ilcs/documents/076507520K10.htm)、[ILGA：752/20](https://www.ilga.gov/documents/legislation/ilcs/documents/076507520K20.htm)  
   **我的理解：**不能把 705/35(e) 的例外直接套到 750/27 或 752/20。

5. **源码中的 “Safer Homes Act”。**  
   **源码原文：**在指定的 `content/`、`engine/`、`rules/`、`components/` 范围内，最后一次只读搜索找到以下 **12 处**；`components/` 无匹配：

   | 文件:行号 | 建议用词 |
   |---|---|
   | [rules/il/meta.json:61](/Users/x/Documents/网站/feestate/rules/il/meta.json:61) | `Summary of Rights for Safer Homes` |
   | [engine/documents.ts:67](/Users/x/Documents/网站/feestate/engine/documents.ts:67)、[70](/Users/x/Documents/网站/feestate/engine/documents.ts:70)、[168](/Users/x/Documents/网站/feestate/engine/documents.ts:168) | `Summary of Rights for Safer Homes` |
   | [content/il/pages-phase2.tsx:267](/Users/x/Documents/网站/feestate/content/il/pages-phase2.tsx:267)、[456](/Users/x/Documents/网站/feestate/content/il/pages-phase2.tsx:456) | `Summary of Rights for Safer Homes` |
   | [content/il/pages-ref.tsx:150](/Users/x/Documents/网站/feestate/content/il/pages-ref.tsx:150)、[341](/Users/x/Documents/网站/feestate/content/il/pages-ref.tsx:341)、[354](/Users/x/Documents/网站/feestate/content/il/pages-ref.tsx:354) | `Summary of Rights for Safer Homes` |
   | [content/il/pages-disclosure.tsx:14](/Users/x/Documents/网站/feestate/content/il/pages-disclosure.tsx:14)、[53](/Users/x/Documents/网站/feestate/content/il/pages-disclosure.tsx:53) | `Summary of Rights for Safer Homes` |
   | [engine/evaluate.ts:351](/Users/x/Documents/网站/feestate/engine/evaluate.ts:351) | `Summary of Rights for Safer Homes` |

   **我的理解：**这些匹配处都在指 IDHR 的**摘要文件**，因此应把 “Safer Homes Act summary” 改为文件标题 **“Summary of Rights for Safer Homes”**；若句子明确要称呼规定附摘要义务的**法律**，则应写全称 **“Summary of Rights for Safer Homes Act (765 ILCS 752)”**。不宜仅改成 **“Safe Homes Act”**，因为那会指向另一部法律 765 ILCS 750。[IDHR 官方 PDF](https://dhr.illinois.gov/content/dam/soi/en/web/dhr/publications/documents/sfa/Summary%20of%20Rights%20for%20Safer%20Homes%20-%20Safe%20Homes%20Act%20Lease%20Document%20-%2012-2025-R3.pdf)、[ILGA：752/1](https://my.ilga.gov/ftp/ILCS/Ch%200765/Act%200752/076507520K1.html)

## 二、§35(b)(c)(e) 措辞与地方条款

以下核对以 **2026 年 11 月 16 日** 可读到的已颁布文本为准。§35 的生效日是 **2027 年 1 月 1 日**；日期来自 [P.A. 104-0514](https://www.ilga.gov/Legislation/PublicActs/View/104-0514) 对 [P.A. 104-0479](https://ilga.gov/Documents/Legislation/PublicActs/104/PDF/104-0479.pdf) 的修改。下文的“本条未规定”只指 **765 ILCS 705/35**，不代表其他法律允许该收费。本次仅核对，未修改项目文件。

## 1. 适用范围

**原文**

- [§35(e)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)：“**entered into after the effective date**”；豁免对象是“**dwelling units in owner-occupied premises containing 6 units or fewer**”。
- [Chicago RLTO §5-12-020(a)](https://codelibrary.amlegal.com/codes/chicago/latest/chicago_il/0-0-0-2639071)：“Dwelling units in owner-occupied premises containing six units or fewer”；但 §5-12-130(j) 和 §5-12-160 仍适用。
- Cook County 官网刊载的 [RTLO §42-802(A)(6)–(7)、(B)–(C) 原条例文本](https://www.cookcountyil.gov/sites/g/files/ywwepo161/files/documents/2026-06/Cook%20County%20RTLO%20Code%20Section%2020-3562_20260611.pdf)排除“**six (6) units or less and which are owner-occupied**”的建筑，也对满足四项条件的单户住宅或单个公寓单元设有排除；被排除的住宅仍有告知申请人的要求，部分排除类别仍受禁止锁门条款约束。县条例另排除拥有合格租赁条例的市镇；芝加哥有自己的 RLTO。[§42-801(D)、§42-802](https://www.cookcountyil.gov/sites/g/files/ywwepo161/files/documents/2026-06/Cook%20County%20RTLO%20Code%20Section%2020-3562_20260611.pdf)

**结论／我的理解**

- 两个条件必须同时满足：**业主自住**，且该 *premises* **不超过六个 units**。§35 没有定义这里的 *unit*，也没有写明跨建筑、附属单元等具体计数办法。把它写成“六个出租单元”会擅自排除业主自住的单元。
- §35 **没有单独写 renewal**。关键是续租时是否在生效日**之后订立新的 lease agreement**；仅凭租期延续或“续约”标签，不能断言必然适用。“signed”也比法条的“entered into”窄。
- “§35 does not apply …”可用于事实已确认的豁免物业；“Applies at renewal … on or after January 1”则把续约和 1 月 1 日边界说得过满。州法豁免也不能自动判定地方条例全部失效；芝加哥和县条例各有自己的排除及残留适用条款。[州法 §35(e)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)、[芝加哥 §5-12-020](https://codelibrary.amlegal.com/codes/chicago/latest/chicago_il/0-0-0-2639071)、[县 RTLO §42-802](https://www.cookcountyil.gov/sites/g/files/ywwepo161/files/documents/2026-06/Cook%20County%20RTLO%20Code%20Section%2020-3562_20260611.pdf)

**建议英文**

```text
Section 35 does not apply to lease agreements for dwelling units in owner-occupied premises containing six or fewer units.

A new lease agreement entered into after January 1, 2027, including one entered into at renewal, is covered unless the §35(e) exemption applies. Section 35 does not separately address automatic continuation of an existing lease.

A §35 exemption does not determine whether local rental rules apply; Chicago and Cook County have separate exclusions, and some provisions reach otherwise excluded units.
```

## 2. 申请费

**原文**

[§35(c)(1)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)规定申请费（含背景调查）超过 **$50** 受限；第三方背景调查的例外列为 **(A)、(B) “and” (C)**：实际第三方服务成本超过 $50、房东先付款、房东在服务后 **14 天内**连同服务商收据向申请人开账单。逾期未提交账单和收据，该第三方背景调查费被免除；该费用在租约第一年内不得作为驱逐依据。[已颁布 P.A. 104-0479](https://ilga.gov/Documents/Legislation/PublicActs/104/PDF/104-0479.pdf)载有相同条文。

**结论／我的理解**

- 是**三项同时满足**，不是择一。条文没有明写“账单金额不得超过收据金额”，也没有为符合例外的账单另列一个数字上限；不能因此推导出任意金额都合法。收据与实际成本仍是明文条件。[§35(c)(1)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)
- [documents.ts 第 311 行](/Users/x/Documents/网站/feestate/engine/documents.ts:311)现句准确复述了条件的轮廓，却在**没有输入事实的情况下**断言收费合规、房东已垫付且已按时附收据。它还未显示实际收费额，应按事实生成。

**建议英文**

```text
The rental application fee, including background checks, was $X.
```

```text
The $X charge was for a third-party background check. Its actual cost exceeded $50, the landlord paid it upfront, and the applicant was billed within 14 days of the service with the provider's receipts.
```

```text
[State the rental application fee charged. If it exceeded $50, state whether it was for a third-party background check and how each condition in §35(c)(1)(A)–(C) was met.]
```

## 3. 逐项禁止

**原文**

[§35(c)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)的引导句禁止要求租客支付所列项目；[P.A. 104-0479 原文](https://ilga.gov/Documents/Legislation/PublicActs/104/PDF/104-0479.pdf)列出 (c)(1)–(11)。下表的引号是各项**短原文**；“判断”说明禁令覆盖的范围，不把“有条件”理解为收费一律获准。

| 项 | 原文短句 | 判断／我的理解 |
|---|---|---|
| (2) | “ancillary to the application fee” | **有条件**：限申请时、意在重复筛查成本或包含无关成本的附加费；覆盖筛查成本的申请费获明确保留。[§35(c)(2)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) |
| (3) | “modification or renewal” | 对修改或续订租约收的费／罚款，**该项无额外例外**。[§35(c)(3)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) |
| (4) | “prior to the court granting an eviction order” | **有时间范围和保留条款**：禁令针对法院作出驱逐令前的通知或起诉收费；条文明示不限制追偿 *court costs and filing fees*，**没有写必须“由法院判给”**。[§35(c)(4)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) |
| (5) | “after-hours requests” | 禁的是**下班后提出维修请求**的收费，不宜泛称一切下班后维修费用。[§35(c)(5)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) |
| (6) | “directly related to the tenancy” | 禁对联系业主或经理、讨论租赁相关事项收费；“联系房东”本身过宽。[§35(c)(6)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) |
| (7) | “needed maintenance work or safety repairs” | 禁为完成**必要**维修或安全修理所需的出行收费。[§35(c)(7)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) |
| (8) | “maintenance hotline service” | 禁热线服务费，及就条文列出的租赁相关事项致电热线的费用。[§35(c)(8)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) |
| (9) | “routine maintenance and upkeep” | 对日常维护保养收费，**该项无额外例外**；不能据此称所有修理费用均被禁。[§35(c)(9)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) |
| (10) | “tenant has in no way contributed” | **有条件**：租客对虫害“完全没有促成”时，除虫／清除费用被禁；条文没有规定租客有贡献时的收费标准。[§35(c)(10)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) |
| (11) | “in-person walk through” | 限入住或搬出时的**现场走查**收费。[§35(c)(11)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm) |

**结论／我的理解**

[逐项模板](/Users/x/Documents/网站/feestate/content/il/pages-phase2.tsx:25)对 (3)、(9) 的名称基本能表达法条范围；(2)、(4)、(10) 尤其不能用现有名称加绝对的 “prohibited”。(5)–(8)、(11) 也应把法条限定的行为写进标题。下列 title 均不超过 70 字符。

**建议英文**

```text
(c)(2)  title: Illinois Rental Application Add-On Fees: Screening Cost Rule
        H1: Application add-on fees: prohibited when they duplicate screening or include unrelated costs

(c)(4)  title: Illinois Rental Eviction Notice and Filing Fees: Court-Order Limit
        H1: Eviction notice and filing charges before a court order: limits and the court-cost exception

(c)(5)  title: Illinois Rental After-Hours Maintenance Request Fees
        H1: After-hours maintenance request fees: prohibited

(c)(6)  title: Illinois Rental Fees for Tenancy-Related Landlord Contact
        H1: Fees for tenancy-related landlord contact: prohibited

(c)(7)  title: Illinois Rental Travel Fees for Needed Maintenance or Safety Repairs
        H1: Travel fees for needed maintenance or safety repairs: prohibited

(c)(8)  title: Illinois Rental Maintenance Hotline Fees for Tenancy Matters
        H1: Maintenance hotline fees for tenancy-related matters: prohibited

(c)(10) title: Illinois Rental Pest Abatement Fees: When Prohibited
        H1: Pest abatement fees: prohibited if the tenant in no way contributed

(c)(11) title: Illinois Rental In-Person Move-In/Move-Out Walk-Through Fees
        H1: In-person move-in or move-out walk-through fees: prohibited
```

[被禁费用总表 description](/Users/x/Documents/网站/feestate/content/il/pages-law.tsx:188)可替换为（**160 字符**）：

```text
Illinois §35(c) caps application fees at $50, subject to a third-party background-check exception, and prohibits ten specified fees or fines for covered leases.
```

## 4. §35 本身未规定的事项

**原文**

[§35(b)、(c)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)规定非可选费用的披露、申请费上限和列举的收费限制；全文**没有**滞纳金上限、宽限期、move-in fee 禁令或上限、押金上限、押金与 move-in fee 不得并收的句子。地方层面，[Chicago §5-12-140(h)](https://codelibrary.amlegal.com/codes/chicago/latest/chicago_il/0-0-0-2639257)有滞纳金公式；Cook County 官网刊载的 [RTLO §42-804(F)(9)](https://www.cookcountyil.gov/sites/g/files/ywwepo161/files/documents/2026-06/Cook%20County%20RTLO%20Code%20Section%2020-3562_20260611.pdf)也有限额。

**结论／我的理解**

上述五个否定结论只能说“**§35 本条未规定**”。[FAQ description](/Users/x/Documents/网站/feestate/content/il/pages-ref.tsx:186)的 “no late fee cap” 容易被读成全州所有法律都没有上限；“deposit and move-in fee together allowed”又把“本条没有禁止”说成了积极授权。FAQ 正文相关回答应保持同样限定。[§35 全文](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)

**建议英文**

```text
Illinois §35 sets no late fee cap or grace period, move-in fee ban or cap, deposit cap, or ban on combining both fees. Chicago/Cook County cap late fees.
```

## 5. 广告披露

**原文**

[§35(b)(1)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)要求非可选费用在刊登时于住宅 listing **或 accompanying weblink** 中“**clear and conspicuous**”披露。[§35(b)(2)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)写的是“**In a lease agreement disclosure or unit listing**”，披露租金是否包含 utilities。

**结论／我的理解**

- (b)(1) **没有申请费例外**；是否属于 *non-optional* 要按具体事实判断。用户拟稿遗漏了**附随链接页面**这一法定选项；“with its amount”是合理的披露做法，但 (b)(1) **没有逐字写出金额要求**，不宜当成原句。[§35(b)(1)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)
- (b)(2) 的文字确为 **lease agreement disclosure 或 unit listing** 二选一；它要求说明 utilities 是否包含在租金里。[§35(b)(2)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)

**建议英文**

```text
Application fee: not checked. Section 35(b)(1) has no application-fee exception. If the fee is non-optional, disclose it clearly and conspicuously in the listing or an accompanying weblink when the unit is listed.
```

## 6. 日期边界与地方覆盖

**原文**

[§35(e)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)使用“**entered into after the effective date**”；[P.A. 104-0514](https://www.ilga.gov/Legislation/PublicActs/View/104-0514)将生效日改为 **January 1, 2027**。地方条文分别见 [Chicago RLTO ch. 5-12](https://codelibrary.amlegal.com/codes/chicago/latest/chicago_il/0-0-0-2639041)和 [Cook County RTLO 原条例](https://www.cookcountyil.gov/sites/g/files/ywwepo161/files/documents/2026-06/Cook%20County%20RTLO%20Code%20Section%2020-3562_20260611.pdf)。

**结论／我的理解**

- 全站陈述**法条适用范围**时应统一为 **“lease agreements entered into after the January 1, 2027 effective date”**；不能把 “on or after”归给法条。[applicability.ts 第 16 行](/Users/x/Documents/网站/feestate/engine/applicability.ts:16)将 **1 月 1 日当天**归入覆盖范围，是产品的审慎筛查规则，应明确标为产品判断，不能称当天适用已有法条明文支持。[§35(e)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)
- 我读过 [local.json](/Users/x/Documents/网站/feestate/rules/il/local.json:1)：站点确实检查芝加哥滞纳金，并列示押金存放与返还；也检查 Cook County 滞纳金、押金上限，列示 move-in fee 步骤。“Local ordinances are not covered”不准确。但覆盖仍是**选定条款**，且地方排除须分别判断。[Chicago §5-12-020、080、140](https://codelibrary.amlegal.com/codes/chicago/latest/chicago_il/0-0-0-2639041)、[Cook County RTLO](https://www.cookcountyil.gov/sites/g/files/ywwepo161/files/documents/2026-06/Cook%20County%20RTLO%20Code%20Section%2020-3562_20260611.pdf)

**建议英文**

日期边界说明：

```text
For screening, this tool flags agreements entered into on January 1, 2027 as potentially covered; §35(e) says “after the effective date” and does not expressly include that day.
```

[SiteChrome.tsx 页脚](/Users/x/Documents/网站/feestate/components/SiteChrome.tsx:60)：

```text
General information, not legal advice. This site checks Illinois §35 and selected Chicago RLTO and Cook County RTLO rules on late fees, deposits, and move-in fees. Other applicable requirements are not assessed.
```

[每页底部](/Users/x/Documents/网站/feestate/app/[state]/[slug]/page.tsx:63)：

```text
This page summarizes Illinois §35 and, where stated, selected Chicago RLTO or Cook County RTLO provisions. It does not assess every applicable law or replace advice about your lease.
```

## 发现的其他错误

1. **Cook County 引用编号需全站核对。** [local.json 第 48–82 行](/Users/x/Documents/网站/feestate/rules/il/local.json:48)和页面使用原条例的 **§42-801–816**。一份载有县法典编者注的[法典下载件](https://vipapartmenthomes.com/media/filer_public/616/2021/07/02/rtlo_-_code_of_ordinances__downloaded_5_25_2021___1_.pdf)写明这些条款编纂时改编为 **§42-101–116**，对应如 §42-802→§42-102、§42-804→§42-104、§42-811→§42-111。县官网仍提供使用旧号的[原条例 PDF](https://www.cookcountyil.gov/sites/g/files/ywwepo161/files/documents/2026-06/Cook%20County%20RTLO%20Code%20Section%2020-3562_20260611.pdf)。本次无法直接打开县法典 Municode 当前具体条目，因此**当前编纂版本的编号未完成直接核验**；至少应标明“原条例编号”，并在更新引用前核对当前法典。
2. [pages-law.tsx 第 37 行](/Users/x/Documents/网站/feestate/content/il/pages-law.tsx:37)、[pages-phase2.tsx 第 213 行](/Users/x/Documents/网站/feestate/content/il/pages-phase2.tsx:213)称“十一种费用被禁止”；[banned-fees 页第 190、195 行](/Users/x/Documents/网站/feestate/content/il/pages-law.tsx:190)也称“十一项禁止”。[§35(c)(1)–(11)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)实际是**一项申请费上限及例外、十项费用／罚款限制**。
3. [pages-phase2.tsx 第 63 行](/Users/x/Documents/网站/feestate/content/il/pages-phase2.tsx:63)对所有逐项页统一要求把该收费从租约和广告中移除；这会误导 (c)(2)、(4)、(10) 等仅在指定条件下被禁的项目，也忽略 (c)(4) 对追偿 court costs、filing fees 的保留。[§35(c)(2)、(4)、(10)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)
4. [rules.json 第 456 行](/Users/x/Documents/网站/feestate/rules/il/rules.json:456)称押金、move-in fee、滞纳金“不在十一项 prohibited items 中”；[§35(c)(1)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)是上限，宜改为“不在 (c)(2)–(11) 列举的禁止费用中”。同句“the enacted text sets no statewide cap on them”也应限定为“**this section** sets no cap”。
5. [local.json 第 29 行](/Users/x/Documents/网站/feestate/rules/il/local.json:29)只写芝加哥押金搬出后 **45 天**返还；[§5-12-080(d)](https://codelibrary.amlegal.com/codes/chicago/latest/chicago_il/0-0-0-2639124)还规定在依 **§5-12-110(g)** 终止后 **7 天**返还的情形。当前摘要遗漏这一分支。
6. [documents.ts 第 393 行](/Users/x/Documents/网站/feestate/engine/documents.ts:393)及 [pages-ref.tsx 第 99 行](/Users/x/Documents/网站/feestate/content/il/pages-ref.tsx:99)把“续约时新签、**on or after** 生效日适用”写成确定结论；[§35(e)](https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm)只说 **entered into after**，没有续约专条。应按第 1、6 节的限定改写。