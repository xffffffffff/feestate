# Stripe Tax 含税价方案（Codex 调研，2026-11-17，只读）

店主要求：$39 为含税价，买家实付始终 $39。以下为 Codex 查阅 Stripe 官方文档并对照本仓库代码给出的方案；现状部分已由 Claude 对照代码核实，Stripe API 细节未在沙盒验证。尚未实施。

## 1. 只在后台开启 Stripe Tax，会发生什么？

**不会让现有订单自动计税。**代码中的 `POST /api/checkout/intent` 只以服务器商品价创建 3900 美分的 PaymentIntent，没有买家地址、Tax Calculation，也没有把计算结果关联到 PaymentIntent；订单表同样没有税额字段。[后端实现](</Users/x/Documents/网站/feestate/server/src/app.js:166>)、[订单表](</Users/x/Documents/网站/feestate/server/src/storage.js:13>)。Stripe 对自建 PaymentIntent 的要求是先计算税，再通过 `hooks.inputs.tax.calculation` 关联结果；**仅把计算 ID 放进 metadata 也不生效**。因此，按现有代码不能指望 Stripe 自动在收据列税或将这笔销售记入 Stripe Tax 报表。[Stripe PaymentIntent 简化集成](https://docs.stripe.com/tax/payment-intent/simplified)。

## 2. $39 含税价的接法

**采用 Stripe 当前推荐给多数 PaymentIntent 场景的简化集成**，保留现有自建页面和 Payment Element。[Stripe 简化集成](https://docs.stripe.com/tax/payment-intent/simplified)。

1. 先在 Stripe Tax 中配置卖方信息、**已生效的税务登记**，并确定 `pack` 的产品 tax code。[Stripe PaymentIntent 指南](https://docs.stripe.com/tax/payment-intent)、[产品税码](https://docs.stripe.com/tax/tax-codes)。
2. 付款前取得买家的**计税地址**。网页中的数字工具可收集账单地址；Stripe 示例使用 billing 模式的 Address Element，读取 `getValue()` 后传给服务器。美国至少需要邮编，完整地址更准确；加拿大需要邮编或省份，印度需要邮编或邦，其他国家至少需要国家代码。[Stripe 地址要求](https://docs.stripe.com/tax/payment-intent)。在目前“先创建 Intent、后确认”的代码里，不能把付款确认后才取得的 Payment Element 账单信息当作首次计税输入；应单独收集并在创建 Intent 前传入。[Stripe Address Element](https://docs.stripe.com/elements/address-element)、[当前前端流程](</Users/x/Documents/网站/feestate/components/Checkout.tsx:147>)。
3. 服务器调用 `stripe.tax.calculations.create`：`currency: 'usd'`，单条商品 `line_items: [{amount: 3900, reference: 'pack', tax_behavior: 'inclusive', tax_code: 已确认的税码}]`，并传 `customer_details.address`、`address_source: 'billing'`。含税模式下，`amount_total` 保持 3900；`tax_amount_inclusive` 是从 $39 中拆出的税。[Stripe 含税示例](https://docs.stripe.com/tax/standalone-tax-api)、[计算结果字段](https://docs.stripe.com/tax/payment-intent)。
4. 核验计算成功且 `amount_total === 3900`，保存计算 ID、含税税额和明细，再以 `amount: calculation.amount_total` 创建 PaymentIntent，设置 `hooks.inputs.tax.calculation: calculation.id`。地址或商品变化时重新计算并在确认付款前更新关联；Stripe **不会**替你重算或修改 PaymentIntent 金额。一个计算结果也不能供多笔成功付款共用。[Stripe 简化集成](https://docs.stripe.com/tax/payment-intent/simplified)。
5. 沿用现有 `stripe.confirmPayment`、`/api/checkout/complete` 和成功 webhook 签发权限。正确关联后，Stripe 在付款成功时自动建立 Tax Transaction、纳入税务报告，并在 **PaymentIntent 收据显示总税额**；API 或后台发起的退款会自动形成按金额分摊的税务冲回。**不要再对同一笔销售调用** `tax.transactions.create_from_calculation`，也不要对普通退款重复调用 `create_reversal`。[Stripe 简化集成及报告说明](https://docs.stripe.com/tax/payment-intent/simplified)。`create_from_calculation` 属于需要自行记录交易和退款的**手动集成**，适合确有逐商品冲回控制需求时另选。[Stripe 手动集成](https://docs.stripe.com/tax/payment-intent/custom)。

**Express Checkout：**当前代码只从 `confirm` 事件取钱包邮箱，而且设置 `emailRequired: true` 会使 `billingAddressRequired` 默认为 `false`。[当前前端](</Users/x/Documents/网站/feestate/components/Checkout.tsx:109>)、[Stripe Express Checkout 地址选项](https://docs.stripe.com/elements/express-checkout-element/accept-a-payment)。可让两个付款入口共用付款前填写的 Address Element；若改取 Apple Pay／Google Pay 钱包账单地址，应显式要求账单地址，在 Express Checkout 的 `confirm` 事件读取 `billingDetails.address`，完成服务器计算与 Intent 创建后再确认付款。Stripe 说明钱包账单信息在该事件提供，且钱包信息优先于传入的账单信息。[Stripe Express Checkout 确认流程](https://docs.stripe.com/elements/express-checkout-element/accept-a-payment)。地址缺字段时须要求补全，不能假定钱包一定给出足够信息。[Stripe 地址要求](https://docs.stripe.com/tax/payment-intent)。

**税码候选，需税务顾问确认最终分类：**买家购买的是网页工具使用权，下载的是生成的 Word 文件，而非工具软件本身。Stripe 列有 `txcd_10103000`（SaaS，个人用途）、`txcd_10103001`（SaaS，企业用途）；若产品实质更接近一般网络数字服务，可比较 `txcd_10000000`。`txcd_10202000/10202003` 要求买家**下载软件**；`txcd_10503000`针对下载的独立文档，只有销售标的实质是文档时才适合比较。个人／企业用途在美国可能影响分类，不能仅凭“房东”二字确定。[Stripe 官方税码表](https://docs.stripe.com/tax/tax-codes)。

**订单与收据：**订单保存 `gross_amount=3900`、`tax_amount_inclusive=calculation.tax_amount_inclusive`、`net_amount=3900-tax_amount_inclusive`，以及计算 ID、税码、地址来源和所需税额分项；这些应使用 Stripe 返回的整数分值，不用前端估算税率。页面可显示“商品（含税）$39.00／其中包含税 $X.XX／应付 $39.00”；零税时显示“适用税额 $0.00”，避免声称“免税”。Stripe 收据会显示总税额；若需展示净额及各辖区拆分，使用计算结果的 `tax_breakdown` 制作自有订单明细。[Stripe 计算结果与收据说明](https://docs.stripe.com/tax/payment-intent)、[Stripe 简化集成](https://docs.stripe.com/tax/payment-intent/simplified)。

**拒付争议是例外。**Stripe 明确表示简化集成**不会自动为 dispute 创建税务冲回**。应在争议结果及实际款项处理明确后，查询 `tax.associations.find({payment_intent})` 找到原 Tax Transaction，再按需要调用 `tax.transactions.createReversal`（全额 `mode: 'full'`；部分金额按 API 规则），记录唯一 reference 和冲回 ID，避免重复。何时应因争议调整税务申报，**需税务顾问确认**。[Stripe 争议限制与查询](https://docs.stripe.com/tax/payment-intent/simplified)、[冲回 API](https://docs.stripe.com/api/tax/transactions/create_reversal)。

## 3. 按现有代码的改动清单

- [server/src/app.js](</Users/x/Documents/网站/feestate/server/src/app.js:166>) → `/api/checkout/intent` 接收并校验 `billingAddress`，服务器按商品价调用 Tax Calculation，核验 3900 总额后关联 PaymentIntent；响应增加 `taxAmountInclusive`、`netAmount`、可展示的 `taxBreakdown`。`/api/checkout/complete` 与成功 webhook 保持现有金额、归属和成功状态校验，并核对保存的计算 ID；退款事件记录对应退款／税务冲回状态，争议事件增设后续核对与人工处理路径。关联、自动退款及争议限制见[Stripe 简化集成](https://docs.stripe.com/tax/payment-intent/simplified)。
- [server/src/storage.js](</Users/x/Documents/网站/feestate/server/src/storage.js:13>) → 给现有数据库设计迁移，订单增加 `tax_calculation_id`、`tax_amount_inclusive`、`net_amount`、`tax_code`、计税地址字段或受控快照、税务交易核对状态；退款／争议冲回另存唯一事件和 Tax Transaction ID。税额与交易编号来自[计算结果](https://docs.stripe.com/api/tax/calculations/create)及[Tax Association](https://docs.stripe.com/api/tax/associations/find)。
- [server/test/api.test.js](</Users/x/Documents/网站/feestate/server/test/api.test.js:1>) → 覆盖不同地址下总额仍为 3900、零税与正税、无效／缺失地址、计算失败、重复成功 webhook、退款及争议的去重与核对；沙盒可验证集成，但 Stripe 提醒沙盒税务结果不保证是最新税率。[Stripe 测试说明](https://docs.stripe.com/tax/payment-intent)。
- [docs/payments-api.md](</Users/x/Documents/网站/feestate/docs/payments-api.md:54>) → 将 Intent 请求补为 `product`、`email`、`billingAddress`；明确服务器金额和税码来源、上述响应金额字段、地址及计算失败错误码、3900 不变量、确认与 webhook 的税务记录职责，以及退款／争议规则。[Stripe 简化集成](https://docs.stripe.com/tax/payment-intent/simplified)。
- [lib/payments.ts](</Users/x/Documents/网站/feestate/lib/payments.ts:58>)、[components/Checkout.tsx](</Users/x/Documents/网站/feestate/components/Checkout.tsx:91>) → 更新请求／响应类型；付款前收集完整账单地址并传服务器，Express 钱包入口同样保证地址可用；在 “Due today” 上方加一行服务器返回的税额（2026-11-19 起不计税时结账页不显示 Tax 一行），始终显示 $39.00 应付，并阻止尚未完成计税的付款。[Stripe Address Element](https://docs.stripe.com/elements/address-element)、[Stripe Express Checkout](https://docs.stripe.com/elements/express-checkout-element/accept-a-payment)。
- [app/terms/page.tsx](</Users/x/Documents/网站/feestate/app/terms/page.tsx:52>) → 将原句改为：**“The price shown at checkout is the total amount we charge in USD. Any applicable tax is included in that price and shown at checkout; no tax is added on top.”** 这描述的是 `inclusive` 收费方式。[Stripe 含税说明](https://docs.stripe.com/tax/standalone-tax-api)。

## 4. 风险与前提

Stripe Tax 只在**已配置有效税务登记**的辖区计税；买家所在地没有有效登记时，计算可返回 **0 税额**。0 也可能由产品免税、不征税或其他原因产生，不能单凭 0 判断卖方在伊利诺伊州或其他地区没有登记义务。英国公司具体应在哪些美国州、英国或其他国家登记，以及产品如何分类，**需税务顾问确认**。[Stripe 登记说明](https://docs.stripe.com/tax/payment-intent)、[零税原因](https://docs.stripe.com/tax/zero-tax)。

含税价格固定意味着正税地区的净销售额是 **3900 美分减去计算出的税额**；零税时才是 3900 美分（均未考虑 Stripe 手续费）。这是 Stripe 对 inclusive 价格的计算方式。[Stripe 含税示例](https://docs.stripe.com/tax/standalone-tax-api)、[零税时的含税价格](https://docs.stripe.com/tax/zero-tax)。

地址不足或无效时，Stripe 可能返回 `customer_tax_location_invalid`，文档要求提示买家修正地址；IP 地址只适合预估，不建议用于最终计税。[Stripe PaymentIntent 地址错误说明](https://docs.stripe.com/tax/payment-intent)、[IP 地址限制](https://docs.stripe.com/tax/standalone-tax-api)。**工程建议（由上述要求推得）：**地址缺失或计算 API 失败时暂停创建／确认付款，允许重试；不能把“没有算出税”当成 Stripe 已返回的“税额为 0”。若选择按 0 继续，可能收款却缺少可靠的计税结果和相应报表记录，须作为单独的业务及税务决定。[Stripe 简化集成所需步骤](https://docs.stripe.com/tax/payment-intent/simplified)。

## 5. 更简单的替代方案

Stripe 托管 Checkout Session 可用 `automatic_tax.enabled=true`，由 Checkout 收集所需地址并计算税；给商品 Price 设 **inclusive** 税务行为即可维持含税定价。它减少本页地址、计算及钱包流程的自行维护，但需要改为 Checkout Session、调整成功回跳和 webhook／订单映射，并放弃现有结账页的部分布局控制。当前自建流程已有明确的 PaymentIntent 简化接法，没有仅为接税而推翻页面的必要。[Stripe Checkout Tax](https://docs.stripe.com/tax/checkout/page)、[Stripe 产品价格税务行为](https://docs.stripe.com/tax/products-prices-tax-codes-tax-behavior)、[Stripe PaymentIntent 简化集成](https://docs.stripe.com/tax/payment-intent/simplified)。

### 建议实施顺序

1. 请税务顾问确认登记辖区和 `pack` 税码。
2. 在 Stripe Tax 核对卖方设置与有效登记。
3. 定义并迁移订单税务字段、更新接口契约。
4. 接入付款前地址收集与服务器含税计算。
5. 将计算 ID 关联 PaymentIntent，并展示返回的税额。
6. 补齐退款核对、争议处理和去重测试。
7. 在 Stripe 沙盒核对付款、收据、Tax Transaction 与退款冲回。
8. 同步上线结账文案和条款。

本次仅阅读代码与 Stripe 官方文档；未修改文件、启动服务或运行测试。