import type { CSSProperties } from 'react';
import { money } from '@/engine/format';
import { depositInstallments, depositLimit } from '@/engine/localLimits';
import { buildGlossary } from '@/content/il/glossary';
import { ilRuleset } from '@/rules/il';
import { EXAMPLE_RENT, cookDepositMonths, feePageExcerpt, lateCap, lateCurves, moveInLocal, pestBranches, type FeePageFocus } from '@/content/il/fee-figures';
import { DocBlocks } from './DocBlocks';
import { LoopFigure } from './LoopFigure';

// Figures on the fee guides (content/il/pages-fees.tsx). Drawings in HTML, CSS and SVG, no
// screenshots: the fee page excerpts come from the real document model, the numbers from the rules.
// Each renders a whole <figure>: the drawing sits in a data-nontext wrapper, which lib/plainText.ts
// leaves out of llms-full.txt (made-up fees are not page content); the caption stays in.
// Citations inside drawings are plain text: a drawing is one image to assistive technology, so
// nothing in it may take focus. Styles: globals.css, "Fee guide figures".

function Figure({ caption, wide, drawing }: { caption: string; wide?: boolean; drawing: React.ReactNode }) {
  return (
    <figure className={`fig${wide ? ' fig-wide' : ''}`}>
      <div data-nontext="">{drawing}</div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

// ---------- the fee page, built up section by section, with one section pointed out ----------

export function FeePageDemo({ focus, tag, label, caption }: { focus: FeePageFocus; tag: string; label: string; caption: string }) {
  const { segments, focus: f } = feePageExcerpt(focus);
  return (
    <Figure
      caption={caption}
      drawing={
        <LoopFigure label={label}>
          <div className="paper doc has-mark fig-doc" data-mark="EXAMPLE">
            {segments.map((s, i) => (
              <div key={i} className={`fig-seg${i === f ? ' fig-focus' : ''}`} style={{ '--i': i } as CSSProperties}>
                {i === f ? <span className="fig-tag">{tag}</span> : null}
                <DocBlocks blocks={s} />
              </div>
            ))}
          </div>
        </LoopFigure>
      }
    />
  );
}

// ---------- one administrative fee, split by what it pays for ----------

const ADMIN_SPLIT: { what: string; status: 'prohibited' | 'disclose' | 'unknown'; badge: string; note: string }[] = [
  { what: 'Routine upkeep of the unit', status: 'prohibited', badge: 'Prohibited', note: '§35(c)(9)' },
  { what: 'Answering tenant calls about lease questions', status: 'prohibited', badge: 'Prohibited', note: '§35(c)(6)' },
  { what: 'Package room service', status: 'disclose', badge: 'Disclose', note: 'Not prohibited by name; disclose it, §35(b)' },
  { what: 'General office overhead', status: 'unknown', badge: 'Unclear', note: 'FeeState holds it until it can be separated' },
];

export function AdminSplitDemo() {
  return (
    <Figure
      caption="Fictional example. One $40 monthly “administrative fee”, checked by what each part pays for. Section 35 does not say how to split a mixed charge; checking it part by part, and holding a part that cannot be separated, is FeeState’s approach."
      drawing={
        <LoopFigure label="Fictional example. A $40 monthly administrative fee splits into four parts: routine upkeep of the unit, prohibited under §35(c)(9); answering tenant calls about lease questions, prohibited under §35(c)(6); package room service, not prohibited by name and to be disclosed under §35(b); general office overhead, unclear, held until it can be separated.">
          <div className="split">
            <div className="split-fee">
              <span className="split-name">Administrative fee</span>
              <span className="split-amount">$40 per month</span>
            </div>
            <p className="split-q">What does it pay for?</p>
            <ul className="split-parts">
              {ADMIN_SPLIT.map((p, i) => (
                <li key={p.what} style={{ '--i': i } as CSSProperties}>
                  <span className="split-what">{p.what}</span>
                  <span className="split-result">
                    <span className={`badge ${p.status}`}>{p.badge}</span>
                    <span className="split-note">{p.note}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </LoopFigure>
      }
    />
  );
}

// ---------- local late fee limits by rent ----------

const W = 560;
const H = 300;
const PLOT = { left: 64, right: 488, top: 28, bottom: 236 };
const RENT = { min: 500, max: 3000 };
const FEE_MAX = 150;
const x = (rent: number) => PLOT.left + ((rent - RENT.min) / (RENT.max - RENT.min)) * (PLOT.right - PLOT.left);
const y = (fee: number) => PLOT.bottom - (fee / FEE_MAX) * (PLOT.bottom - PLOT.top);

export function LateFeeChart() {
  const curves = lateCurves();
  const at = 1500;
  const label = `Line chart. Highest late fee per month by monthly rent, from $${RENT.min} to $${RENT.max.toLocaleString('en-US')}. ${curves
    .map((c) => `${c.label}: ${money(c.base)} for the first ${money(c.threshold)} of rent plus ${c.rate * 100}% of the rest (${c.source}); ${money(lateCap(c, at))} at ${money(at)} rent, ${money(lateCap(c, RENT.max))} at ${money(RENT.max)}`)
    .join('. ')}. Section 35 itself sets no cap.`;
  return (
    <Figure
      caption={`Highest late fee per month under the Chicago and suburban Cook County formulas, for rents from ${money(RENT.min)} to ${money(RENT.max)}; the dots mark ${money(at)} rent. Section 35 sets no state cap: these limits are local, and the table below gives the exact figures.`}
      drawing={
        <svg className="fig-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
          {[0, 50, 100, 150].map((v) => (
            <g key={v}>
              <line className="grid" x1={PLOT.left} x2={PLOT.right} y1={y(v)} y2={y(v)} />
              <text className="tick" x={PLOT.left - 10} y={y(v) + 5} textAnchor="end">
                {money(v)}
              </text>
            </g>
          ))}
          {[500, 1000, 1500, 2000, 2500, 3000].map((r) => (
            <text key={r} className="tick" x={x(r)} y={PLOT.bottom + 24} textAnchor="middle">
              {money(r)}
            </text>
          ))}
          <text className="axis" x={(PLOT.left + PLOT.right) / 2} y={H - 8} textAnchor="middle">
            Monthly rent
          </text>
          {/* Starts below the legend, which sits top left. */}
          <line className="marker" x1={x(at)} x2={x(at)} y1={PLOT.top + 56} y2={PLOT.bottom} />
          {curves.map((c, i) => {
            const pts = [RENT.min, Math.max(RENT.min, c.threshold), RENT.max].map((r) => `${x(r)},${y(lateCap(c, r))}`).join(' ');
            const end = lateCap(c, RENT.max);
            const above = i === 0;
            return (
              <g key={c.location} className={`curve curve-${c.location}`}>
                <polyline points={pts} />
                <circle cx={x(at)} cy={y(lateCap(c, at))} r={5} />
                {/* The higher curve's value goes above left of its dot (the line rises to the right), the lower one's below right. */}
                <text className="dot-label" x={x(at) + (above ? -10 : 10)} y={y(lateCap(c, at)) + (above ? -10 : 22)} textAnchor={above ? 'end' : 'start'}>
                  {money(lateCap(c, at))}
                </text>
                <text className="end-label" x={PLOT.right + 8} y={y(end) + 5}>
                  {money(end)}
                </text>
                <line className="key" x1={PLOT.left + 14} x2={PLOT.left + 40} y1={PLOT.top + 8 + i * 26} y2={PLOT.top + 8 + i * 26} />
                <text className="key-label" x={PLOT.left + 48} y={PLOT.top + 13 + i * 26}>
                  {c.label}
                </text>
              </g>
            );
          })}
        </svg>
      }
    />
  );
}

// ---------- deposit limits side by side, at the example rent ----------

export function DepositLimits() {
  const rent = EXAMPLE_RENT;
  const months = cookDepositMonths();
  const scale = rent * 2;
  const rows: { who: string; cite: string; amount: number | null; text: string }[] = [
    { who: 'Section 35, statewide', cite: '765 ILCS 705/35', amount: null, text: 'No cap' },
    { who: 'Chicago', cite: 'RLTO § 5-12-080', amount: null, text: 'No cap; rules on holding, interest and return' },
    { who: 'Suburban Cook County', cite: 'RTLO § 42-111(a)', amount: rent * months, text: `Up to ${money(rent * months)} (${months} × rent)` },
    { who: 'Mobile home park', cite: '765 ILCS 745/12(b)', amount: rent, text: `Up to ${money(rent)} (one month’s rent)` },
  ];
  return (
    <Figure
      caption={`Fictional example at ${money(rent)} monthly rent. Each ordinance and act has its own coverage and exclusions; the Chicago and Cook County pages say who is covered.`}
      drawing={
        <div
          className="limits"
          role="img"
          aria-label={`Security deposit limits at ${money(rent)} monthly rent: ${rows.map((r) => `${r.who} (${r.cite}): ${r.text}`).join('; ')}.`}
        >
          {rows.map((r) => (
            <div key={r.who} className="limits-row" aria-hidden="true">
              <div className="limits-who">
                <strong>{r.who}</strong>
                <span>{r.cite}</span>
              </div>
              <div className="limits-track">
                <span
                  className={`limits-bar${r.amount === null ? ' open' : ''}`}
                  style={{ width: r.amount === null ? '100%' : `${Math.round((r.amount / scale) * 100)}%` }}
                />
                <span className="limits-text">{r.text}</span>
              </div>
            </div>
          ))}
        </div>
      }
    />
  );
}

// ---------- suburban Cook County: the deposit cap and the installments above one month ----------

/** A made-up rent that splits evenly, for the Cook County deposit figure. */
export const COOK_PLAN_RENT = 1200;

export function CookDepositPlan({ installments }: { installments: number }) {
  const rent = COOK_PLAN_RENT;
  const months = cookDepositMonths();
  const cap = depositLimit({ months }, rent);
  const split = depositInstallments(cap, rent, installments)!;
  const label = `Fictional example at ${money(rent)} monthly rent. The deposit cap in suburban Cook County is ${months} times the rent, ${money(cap)} (§ 42-111(a)). Of that, up to one month’s rent, ${money(rent)}, is paid as usual; the ${money(split.above)} above one month’s rent may be paid, at the tenant’s choice, in up to ${installments} equal installments of ${money(split.each)} within six months after the lease takes effect (§ 42-111(b)).`;
  return (
    <Figure
      caption={`Fictional example at ${money(rent)} monthly rent, with the deposits at the cap. The tenant may also pay the part above one month’s rent with the rest of the deposit, or in fewer installments.`}
      drawing={
        <div className="plan" role="img" aria-label={label}>
          <div className="plan-bar" aria-hidden="true">
            <div className="plan-month" style={{ flexGrow: rent }}>
              <strong>{money(rent)}</strong>
              <span>Up to one month’s rent</span>
            </div>
            <div className="plan-above" style={{ flexGrow: split.above }}>
              <div className="plan-parts">
                {Array.from({ length: installments }, (_, i) => (
                  <span key={i} className="plan-part">
                    {i + 1}
                  </span>
                ))}
              </div>
              <span className="plan-above-text">
                <strong>{money(split.above)}</strong> above it: {installments} × {money(split.each)}
              </span>
            </div>
          </div>
          <div className="plan-scale" aria-hidden="true">
            <span>$0</span>
            <span>
              Cap: {money(cap)} ({months} × rent) · {'§\u00a042-111(a)'}
            </span>
          </div>
          <p className="plan-note" aria-hidden="true">
            Installments: at the tenant’s choice, paid in full within six months after the lease takes effect · {'§\u00a042-111(b)'}
          </p>
        </div>
      }
    />
  );
}

// ---------- the fee name glossary: one name, two kinds of charge, the answer decides ----------

/** The example name, and the two answers the figure follows (purposes.json option ids). */
const NAME_EXAMPLE = { name: 'Move-in inspection fee', answers: [['maintenance', 'walkthrough'], ['deposit_movein_late', 'move_in']] as const };

export function NameDecision() {
  const { sections } = buildGlossary();
  const rows = NAME_EXAMPLE.answers.map(([purpose, option]) => {
    const s = sections.find((x) => x.purpose === purpose)!;
    const optionLabel = ilRuleset.purposes.find((p) => p.id === purpose)!.options.find((o) => o.id === option)!.label;
    const a = s.answers.find((x) => x.label === optionLabel)!;
    return { kind: s.label, answer: a.label, result: a.result, status: a.status, source: a.source };
  });
  const label = `How FeeState’s checker handles the name “${NAME_EXAMPLE.name}”. The name matches two kinds of charge: ${rows
    .map((r) => r.kind)
    .join(', and ')}. What the fee pays for decides: ${rows
    .map((r) => `if it pays for “${r.answer}”, the checker says: ${r.result}${r.source ? ` (${r.source})` : ''}`)
    .join('; ')}. The name alone gives no result.`;
  return (
    <Figure
      caption={`How the fee checker handles the name “${NAME_EXAMPLE.name}”: the name only suggests which kinds of charge to ask about, and the answer to what the fee pays for decides. An illustration, not a result for any lease.`}
      drawing={
        <LoopFigure label={label}>
          <div className="split">
            <div className="split-fee">
              <span className="split-name">{NAME_EXAMPLE.name}</span>
              <span className="split-amount">The name alone: no result</span>
            </div>
            <p className="split-q">What does it pay for?</p>
            <ul className="split-parts">
              {rows.map((r, i) => (
                <li key={r.answer} style={{ '--i': i } as CSSProperties}>
                  <span className="split-what">
                    {r.answer}
                    <span className="split-kind">{r.kind}</span>
                  </span>
                  <span className="split-result">
                    {r.status ? <span className={`badge ${r.status}`}>{r.status === 'disclose' ? 'Disclose' : r.result}</span> : null}
                    <span className="split-note">{r.status === 'disclose' ? r.result : (r.source ?? '')}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </LoopFigure>
      }
    />
  );
}

// ---------- amenity fees: two questions ----------

export function AmenityDecision() {
  return (
    <Figure
      caption="Two questions decide what §35 asks of an amenity fee. For a fee that pays only partly for a prohibited item, FeeState treats that part as prohibited."
      drawing={
        <div
          className="flow"
          role="img"
          aria-label="Decision chart. Question 1: does the fee pay for an item on the prohibited list, such as routine upkeep of the unit? If yes, it is prohibited under any name, §35(c) and (e). If no, question 2: can the tenant decline it and still rent the unit on the same terms? If no, it is non-optional: state it on the first page of the lease and in the listing or a page it links to, §35(b). If yes, it is optional: FeeState lists the optional fees the tenant chose separately, with their prices."
        >
          <div className="flow-step" aria-hidden="true">
            <p className="flow-q">
              <span className="flow-n">1</span>Does it pay for an item on the prohibited list, such as routine upkeep of the unit?
            </p>
            <div className="flow-outs">
              <div className="flow-out flow-out-red">
                <span className="flow-ans">Yes</span>
                <strong>Prohibited, under any name</strong>
                <span className="flow-cite">§35(c), (e)</span>
              </div>
            </div>
          </div>
          <div className="flow-down" aria-hidden="true">
            <span>No</span>
          </div>
          <div className="flow-step" aria-hidden="true">
            <p className="flow-q">
              <span className="flow-n">2</span>Can the tenant decline it and still rent the unit on the same terms?
            </p>
            <div className="flow-outs two">
              <div className="flow-out flow-out-brand">
                <span className="flow-ans">No</span>
                <strong>Non-optional</strong>
                <span>First page of the lease, and the listing or a page it links to.</span>
                <span className="flow-cite">§35(b), (b)(1)</span>
              </div>
              <div className="flow-out flow-out-gray">
                <span className="flow-ans">Yes</span>
                <strong>Optional</strong>
                <span>FeeState lists the ones the tenant chose separately, with their prices.</span>
              </div>
            </div>
          </div>
        </div>
      }
    />
  );
}

// ---------- renters insurance: who bills the tenant, then whether it can be declined ----------

// Section 35 does not mention insurance and the checker has no insurance category (purposes.json),
// so the second step restates the general fee rules and marks what is FeeState's recommendation.
// No "FeeState lists it": the generator holds a charge the checker cannot classify.
export function InsuranceDecision() {
  return (
    <Figure
      caption="Two questions decide which part of §35 bears on an insurance charge. Section 35 does not mention insurance; the recommendations are FeeState’s. For a charge that pays partly for an item on the prohibited list, FeeState treats that part as prohibited."
      drawing={
        <div
          className="flow"
          role="img"
          aria-label="Decision chart. Question 1: who bills the tenant for the coverage? If an insurance company, for a policy in the tenant’s name: Section 35 does not mention it. It does not say whether a lease may require a policy, or whether the premium is a fee, and FeeState does not check it. If the landlord, question 2: can the tenant decline the charge and still rent the unit on the same terms? If no, it is a non-optional fee: state it on the first page of the lease and in the listing or a page it links to, §35(b) and (b)(1). If only by showing a policy of their own: Section 35 does not settle whether that is non-optional; FeeState recommends the same, on the first page with how to avoid it, and in the listing. If yes: optional; FeeState recommends listing it separately, with its price, if the tenant takes it."
        >
          <div className="flow-step" aria-hidden="true">
            <p className="flow-q">
              <span className="flow-n">1</span>Who bills the tenant for the coverage?
            </p>
            <div className="flow-outs">
              <div className="flow-out flow-out-gray">
                <span className="flow-ans">An insurance company</span>
                <strong>Not mentioned in §35</strong>
                <span>
                  A policy in the tenant’s name. Section 35 does not say whether a lease may require one, or whether the premium is a fee.
                  FeeState does not check it.
                </span>
              </div>
            </div>
          </div>
          <div className="flow-down" aria-hidden="true">
            <span>The landlord</span>
          </div>
          <div className="flow-step" aria-hidden="true">
            <p className="flow-q">
              <span className="flow-n">2</span>Can the tenant decline the charge and still rent the unit on the same terms?
            </p>
            <div className="flow-outs three">
              <div className="flow-out flow-out-brand">
                <span className="flow-ans">No</span>
                <strong>Non-optional fee</strong>
                <span>First page of the lease, and the listing or a page it links to.</span>
                <span className="flow-cite">§35(b), (b)(1)</span>
              </div>
              <div className="flow-out flow-out-amber">
                <span className="flow-ans">Only by showing their own policy</span>
                <strong>Not settled by §35</strong>
                <span>FeeState recommends the same: first page, with how to avoid it, and the listing.</span>
              </div>
              <div className="flow-out flow-out-gray">
                <span className="flow-ans">Yes</span>
                <strong>Optional</strong>
                <span>FeeState recommends listing it separately, with its price, if the tenant takes it.</span>
              </div>
            </div>
          </div>
        </div>
      }
    />
  );
}

// ---------- pest control fees: what is known about the tenant's part ----------

// The heads are FeeState's wording; the details come from the rules data. What FeeState recommends
// (keep evidence, check the amount, hold the charge) is marked as FeeState's.
const PEST_OUT: Record<'prohibited' | 'disclosure' | 'unknown', { cls: string; head: string; recommends: boolean }> = {
  prohibited: { cls: 'flow-out-red', head: 'Prohibited', recommends: false },
  disclosure: { cls: 'flow-out-amber', head: 'Not decided by §35(c)(10)', recommends: true },
  unknown: { cls: 'flow-out-gray', head: 'FeeState recommends holding the charge', recommends: false },
};
const pestDetail = (kind: 'prohibited' | 'disclosure' | 'unknown', detail: string) =>
  PEST_OUT[kind].recommends ? `FeeState recommends: ${detail.charAt(0).toLowerCase()}${detail.slice(1)}` : detail;

export function PestDecision() {
  const branches = pestBranches();
  return (
    <Figure
      caption="How FeeState checks a pest treatment charge under §35(c)(10) for a covered lease, by what is known about the tenant’s part in the infestation. In Chicago, the landlord must also provide professional pest control for bed bugs (Chicago Municipal Code § 7-28-830)."
      drawing={
        <div
          className="flow"
          role="img"
          aria-label={`Decision chart for a pest control charge. Did the tenant contribute to the infestation? ${branches
            .map((b) => `If ${b.label}: ${PEST_OUT[b.kind].head}. ${pestDetail(b.kind, b.detail)}`)
            .join(' ')}`}
        >
          <div className="flow-step" aria-hidden="true">
            <p className="flow-q">
              <span className="flow-n">?</span>Did the tenant contribute to the infestation?
            </p>
            <div className="flow-outs three">
              {branches.map((b) => (
                <div key={b.id} className={`flow-out ${PEST_OUT[b.kind].cls}`}>
                  <span className="flow-ans">{b.label.charAt(0).toUpperCase() + b.label.slice(1)}</span>
                  <strong>{PEST_OUT[b.kind].head}</strong>
                  <span className={b.kind === 'prohibited' ? 'flow-cite' : undefined}>{pestDetail(b.kind, b.detail)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      }
    />
  );
}

// ---------- HB 3564 for landlords: the steps in order (content/il/pages-steps.tsx) ----------

const STEPS: { title: string; detail: string; cite: string; tool: string }[] = [
  {
    title: 'Which leases are covered',
    detail: 'Entered into after January 1, 2027; owner-occupied premises with six or fewer units are exempt.',
    cite: '§35(e); P.A. 104-0479 §99, as amended by P.A. 104-0514',
    tool: 'FAQ',
  },
  {
    title: 'Every fee: what it pays for',
    detail: 'The $50 application fee cap and its third-party background check exception; the ten prohibited fees, by what each fee covers.',
    cite: '§35(c), (e)',
    tool: 'Fee checker',
  },
  { title: 'The lease’s first page', detail: 'Every non-optional fee stated there.', cite: '§35(b)', tool: 'First-page generator' },
  {
    title: 'Listings',
    detail: 'Non-optional fees in the listing or a linked page when posted; whether rent includes utilities, in the lease disclosure or the listing.',
    cite: '§35(b)(1), (b)(2)',
    tool: 'Listing check',
  },
  {
    title: 'Local rules',
    detail: 'Check the local fee rules for the property, which may be stricter (Chicago, suburban Cook County).',
    cite: '§35(d)',
    tool: 'Fee checker, by location',
  },
  {
    title: 'Renewals and records',
    detail: 'Check coverage again for a new agreement at renewal; renewal and modification fees are prohibited. FeeState recommends keeping the listing, lease and receipts.',
    cite: '§35(e), (c)(3)',
    tool: 'Fee checker',
  },
];

export function ComplianceSteps() {
  return (
    <Figure
      caption="The work in the order it comes up, with the free FeeState tool for each step. Section 35 applies to Illinois residential leases entered into after January 1, 2027; units in owner-occupied premises with six or fewer units are exempt."
      drawing={
        <LoopFigure
          label={`Six steps for an Illinois landlord under HB 3564: ${STEPS.map((s, i) => `${i + 1}. ${s.title}: ${s.detail} (${s.cite}; ${s.tool})`).join(' ')}`}
        >
          <ol className="steps-flow">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="steps-n">{i + 1}</span>
                <strong>{s.title}</strong>
                <span className="steps-detail">{s.detail}</span>
                <span className="steps-foot">
                  <span className="steps-tool">{s.tool}</span>
                  <span className="steps-cite">{s.cite}</span>
                </span>
              </li>
            ))}
          </ol>
        </LoopFigure>
      }
    />
  );
}

// ---------- move-in fees: the state rule and what each local layer adds (rules/il/local.json) ----------

export function MoveInRules() {
  const local = moveInLocal();
  const cards = [
    {
      head: 'Statewide',
      sub: '765 ILCS 705/35',
      lines: [
        'Not on the prohibited list, and no cap.',
        'May be charged together with a security deposit.',
        'A non-optional one goes on the first page of the lease and in the listing.',
      ],
    },
    { head: 'Suburban Cook County', sub: local.cook.source, lines: local.cook.items },
    { head: 'Chicago', sub: 'Chicago Municipal Code ch. 5-12', lines: [local.chicago] },
  ];
  return (
    <Figure
      wide
      caption="What the state fee section and the two local ordinances FeeState checks say about a move-in fee, as the fee checker applies them. Each ordinance has its own coverage and exclusions; other municipalities may have their own rules, which FeeState does not check."
      drawing={
        <LoopFigure label={`Move-in fee rules. ${cards.map((c) => `${c.head} (${c.sub}): ${c.lines.join(' ')}`).join(' ')}`}>
          <ol className="layers layers-apart">
            {cards.map((c) => (
              <li key={c.head}>
                <strong>{c.head}</strong>
                <span className="layers-sub">{c.sub}</span>
                <ul className="layers-lines">
                  {c.lines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </LoopFigure>
      }
    />
  );
}

// ---------- local pages: the state rule and the local limit, stacked (Chicago, Cook County) ----------

export function LocalLayers({ location }: { location: 'chicago' | 'cook' }) {
  const curve = lateCurves().find((c) => c.location === location)!;
  const rent = 1500;
  const fee = 75;
  const cap = lateCap(curve, rent);
  const over = Math.round((fee - cap) * 100) / 100;
  const place = location === 'chicago' ? 'Chicago' : 'suburban Cook County';
  const ordinance = location === 'chicago' ? 'Chicago RLTO' : 'Cook County RTLO';
  const cards = [
    {
      head: 'State law',
      sub: '765 ILCS 705/35',
      text: 'No late fee cap. A late fee the lease imposes still has to be on the first page of the lease and in the listing.',
    },
    {
      head: ordinance,
      sub: curve.source,
      text: `At ${money(rent)} rent: at most ${money(cap)} a month, for all late charges on the same month’s rent together.`,
    },
    {
      head: 'A $75 late fee',
      sub: 'Fictional example',
      text: over > 0 ? `${money(over)} over the ${place} limit.` : `Within the ${place} limit.`,
    },
  ];
  return (
    <Figure
      caption={`Fictional example at ${money(rent)} monthly rent and a ${money(fee)} late fee. The local limit adds to the state law: a property the ordinance covers has to meet both. The fee checker applies the limit when you choose ${place}; if you are not sure the ordinance covers the unit, it is checked as if it does.`}
      drawing={
        <LoopFigure label={`Fictional example. ${cards.map((c) => `${c.head} (${c.sub}): ${c.text}`).join(' ')}`}>
          <ol className="layers">
            {cards.map((c, i) => (
              <li key={c.head} className={i === cards.length - 1 ? 'layers-result' : undefined}>
                <strong>{c.head}</strong>
                <span className="layers-sub">{c.sub}</span>
                <span>{c.text}</span>
              </li>
            ))}
          </ol>
        </LoopFigure>
      }
    />
  );
}
