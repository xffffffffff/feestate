import { describe, expect, it } from 'vitest';
import {
  applyFeeTemplate,
  addendumIssues,
  buildAddendum,
  checkListing,
  scopeSentence,
  buildFirstPage,
  buildWordingPack,
  docToText,
  emptyFee,
  emptyFirstPageOptions,
  emptyIntake,
  emptyParty,
  emptyProperty,
  evaluateFees,
  exportProject,
  firstPageIssues,
  groupFees,
  parseProject,
  portfolioCsv,
  summarizePortfolio,
  updatePropertyFee,
  updatePropertyIntake,
  type FeeInput,
  type PropertyRecord,
  type UtilitiesInfo,
} from '@/engine';
import { buildDocxBlob } from '@/lib/docx';
import { ilRuleset as rs } from '@/rules/il';
import { getFirstPagePolicy } from '@/rules';
import { buildLocalCard } from '@/engine';
import { writeFileSync } from 'node:fs';

const fees: FeeInput[] = [
  { ...emptyFee('renew'), name: 'Lease renewal fee', amount: 100, frequency: 'one_time', purpose: 'renewal', subPurpose: 'renewal' },
  { ...emptyFee('movein'), name: 'Move-in fee', amount: 400, frequency: 'one_time', purpose: 'deposit_movein_late', subPurpose: 'move_in', optional: false, onFirstPage: true, inListing: true },
  { ...emptyFee('pet'), name: 'Pet fee', amount: 35, frequency: 'monthly', purpose: 'amenities', optional: false },
  { ...emptyFee('trash'), name: 'Trash valet', amount: 25, frequency: 'monthly', purpose: 'amenities', optional: false },
  { ...emptyFee('park'), name: 'Garage parking', amount: 150, frequency: 'monthly', purpose: 'amenities', optional: true },
  { ...emptyFee('app'), name: 'Application fee', amount: 45, frequency: 'one_time', purpose: 'application', subPurpose: 'app_fee', reportPolicy: 'exempt' },
  { ...emptyFee('admin'), name: 'Administrative fee', amount: 150, frequency: 'one_time' },
];
const results = evaluateFees(fees, { location: 'other_il' }, rs);
const groups = groupFees(fees, results);
const utilities: UtilitiesInfo = { mode: 'some', included: 'water, trash', tenantPays: 'electric, gas' };
const party = { ...emptyParty(), landlord: 'Oak Park Rentals LLC', tenants: 'Jordan Smith', address: '123 Main St, Oak Park, IL', unit: '2B', monthlyRent: 1850 };

describe('groupFees', () => {
  it('sorts fees into the groups the documents need', () => {
    expect(groups.prohibited.map((f) => f.id)).toEqual(['renew']);
    expect(groups.optional.map((f) => f.id)).toEqual(['park']);
    expect(groups.application.map((f) => f.id)).toEqual(['app']);
    expect(groups.nonOptional.map((f) => f.id)).toEqual(['movein', 'pet', 'trash']);
    // Not classified by the check: held back from every document, listed on screen instead.
    expect(groups.held.map((h) => h.fee.id)).toEqual(['admin']);
  });
});

describe('first-page disclosure', () => {
  const options = { ...emptyFirstPageOptions(), pageOrder: 'summary_first' as const, includeOptional: true };
  const doc = buildFirstPage({ party, groups, utilities, options, rs });
  const text = docToText(doc);

  it('keeps the DRAFT mark when copied as text', () => {
    const draft = buildFirstPage({ party, groups, utilities, options: { ...options, pageOrder: 'undecided' }, rs });
    expect(draft.watermark).toBe('DRAFT');
    expect(docToText(draft).startsWith('[DRAFT]')).toBe(true);
  });

  it('never discloses a prohibited fee; the application fee only as paid before signing (attorney, 2026-11-21)', () => {
    expect(text).not.toContain('Lease renewal fee');
    expect(text).not.toContain('Application fee |');
    expect(text).toContain('Application fee previously paid: $45. Balance due: $0.');
    expect(text).not.toContain('Application fee | $45');
  });
  it('lists non-optional fees with amounts, and totals only for a settled list', () => {
    expect(text).toContain('Move-in fee | $400 | one-time');
    expect(text).toContain('Pet fee | $35 | per month');
    // The administrative fee is still held back, so a total would not be the total.
    expect(text).not.toContain('Total recurring');
    expect(text).not.toContain('Administrative fee');
    const cleanFees = fees.filter((f) => f.id !== 'admin');
    const g = groupFees(cleanFees, evaluateFees(cleanFees, { location: 'other_il' }, rs));
    expect(docToText(buildFirstPage({ party, groups: g, utilities, options, rs }))).toContain('Total recurring non-optional fees per month: $60');
  });
  it('keeps optional fees in a separate, labelled section', () => {
    const optionalAt = text.indexOf('Optional fees — not required to rent the unit');
    expect(optionalAt).toBeGreaterThan(text.indexOf('Utilities'));
    expect(text.indexOf('Garage parking')).toBeGreaterThan(optionalAt);
  });
  it('states utilities, and says nothing on the page about its placement', () => {
    expect(text).toContain('Rent includes: water, trash. Tenant pays: electric, gas.');
    expect(text).not.toContain('Placement:');
  });
  it('stays a DRAFT while a fee is unclassified, and says why', () => {
    expect(doc.watermark).toBe('DRAFT');
    const issues = firstPageIssues({ groups, utilities, options });
    expect(issues.join(' ')).toContain('Administrative fee');
  });
  it('drops the DRAFT mark only when nothing is open', () => {
    const cleanFees = fees.filter((f) => f.id !== 'admin');
    const g = groupFees(cleanFees, evaluateFees(cleanFees, { location: 'other_il' }, rs));
    expect(buildFirstPage({ party, groups: g, utilities, options, rs }).watermark).toBeNull();
    expect(buildFirstPage({ party, groups: g, utilities, options: emptyFirstPageOptions(), rs }).watermark).toBe('DRAFT');
    expect(buildFirstPage({ party, groups: g, utilities: { mode: null, included: '', tenantPays: '' }, options, rs }).watermark).toBe('DRAFT');
  });
  it('in Illinois the fee page always follows the Safer Homes summary (IDHR, 2026-11-16), and never calls itself page 1 (attorney, 2026-11-19)', () => {
    const policy = getFirstPagePolicy('il');
    expect(policy.options.map((o) => o.id)).toEqual(['summary_first']);
    const doc = buildFirstPage({ party, groups, utilities, options: { ...options, pageOrder: 'summary_first' }, rs, deliveryNote: policy.deliveryNote });
    expect(docToText(doc)).not.toMatch(/page 1/i);
    expect(doc.deliveryNote).toContain('immediately after it');
    expect(doc.deliveryNote).toContain('usually comes fifth');
  });
  it('in Illinois the first page is never marked DRAFT, even with open items', () => {
    const policy = getFirstPagePolicy('il');
    expect(policy.markDraft).toBe(false);
    // `groups` still has an unclassified fee, and the page order is not chosen
    const opts = { ...options, pageOrder: 'undecided' as const };
    expect(firstPageIssues({ groups, utilities, options: opts }).length).toBeGreaterThan(0);
    const doc = buildFirstPage({ party, groups, utilities, options: opts, rs, markDraft: policy.markDraft });
    expect(doc.watermark).toBeNull();
    expect(docToText(doc)).not.toContain('DRAFT');
  });
  it('stays a DRAFT when a fee is over a local limit', () => {
    const late = [{ ...emptyFee('late'), name: 'Late fee', amount: 75, frequency: 'per_occurrence' as const, purpose: 'deposit_movein_late', subPurpose: 'late', optional: false, onFirstPage: true, inListing: true }];
    const g = groupFees(late, evaluateFees(late, { location: 'chicago', monthlyRent: 1500 }, rs));
    expect(g.held.map((h) => h.fee.id)).toEqual(['late']);
    expect(firstPageIssues({ groups: g, utilities, options }).join(' ')).toMatch(/Late fee: Above the .* late fee limit/);
    const page = buildFirstPage({ party, groups: g, utilities, options, rs });
    expect(page.watermark).toBe('DRAFT');
    expect(docToText(page)).not.toContain('$75');
  });

  it('says "no non-optional fees" only when the landlord confirmed it', () => {
    const none = groupFees([], []);
    const opts = { ...options, pageOrder: 'summary_first' as const };
    expect(firstPageIssues({ groups: none, utilities, options: opts }).join(' ')).toContain('No non-optional fees are listed');
    expect(docToText(buildFirstPage({ party, groups: none, utilities, options: opts, rs }))).toContain('[List every non-optional fee here');
    const confirmed = { ...opts, noNonOptionalFees: true };
    expect(firstPageIssues({ groups: none, utilities, options: confirmed })).toEqual([]);
    expect(docToText(buildFirstPage({ party, groups: none, utilities, options: confirmed, rs }))).toContain('There are no non-optional fees under this lease.');
    // a confirmation left over from earlier does nothing once the list has fees
    expect(docToText(buildFirstPage({ party, groups, utilities, options: { ...confirmed }, rs }))).not.toContain('There are no non-optional fees');
  });

  it('never claims compliance', () => {
    expect(text).not.toMatch(/\b(compliant|complies|guarantee|certified)\b/i);
  });
});

describe('addendum section 5 is stated from the fee list, never assumed', () => {
  const s5 = (list: FeeInput[]) => {
    const g = groupFees(list, evaluateFees(list, { location: 'other_il' }, rs));
    const doc = docToText(buildAddendum({ party, groups: g, utilities, rs }));
    return { line: doc.split('5. APPLICATION AND SCREENING').pop() ?? doc, issues: addendumIssues({ groups: g, utilities, rs }) };
  };
  const app = { ...emptyFee('a'), name: 'Application fee', frequency: 'one_time' as const, purpose: 'application', subPurpose: 'app_fee', reportPolicy: 'exempt' as const };

  it('states the amount when it is within the cap', () => {
    const r = s5([{ ...app, amount: 45 }]);
    expect(docToText(buildAddendum({ party, groups, utilities, rs }))).toContain('including background checks, was $45');
    expect(r.issues.join(' ')).not.toContain('Section 5');
  });
  it('leaves a placeholder and an open item when over the cap without the exception', () => {
    const r = s5([{ ...app, amount: 80 }]);
    expect(docToText(buildAddendum({ party, groups: groupFees([{ ...app, amount: 80 }], evaluateFees([{ ...app, amount: 80 }], { location: 'other_il' }, rs)), utilities, rs }))).toContain('[State the rental application fee charged');
    expect(r.issues.join(' ')).toContain('Section 5');
  });
  it('leaves a placeholder when there is no application fee in the list', () => {
    expect(s5([]).issues.join(' ')).toContain('no application fee in your fee list');
  });
});

// Illinois attorney's written answers, 2026-11-21 (Q16–Q18, Q21, Q26).
describe('documents follow the answers of 2026-11-21', () => {
  const opts = { ...emptyFirstPageOptions(), pageOrder: 'summary_first' as const };
  const list: FeeInput[] = [
    { ...emptyFee('mi'), name: 'Move-in fee', amount: 400, frequency: 'one_time', purpose: 'deposit_movein_late', subPurpose: 'move_in', optional: false, onFirstPage: true, inListing: true },
    { ...emptyFee('fob'), name: 'Key fob', amount: 50, frequency: 'one_time', purpose: 'amenities', optional: false, onFirstPage: true, inListing: true },
    { ...emptyFee('pet'), name: 'Pet fee', amount: 35, frequency: 'monthly', purpose: 'amenities', optional: false, onFirstPage: true, inListing: true },
    { ...emptyFee('late'), name: 'Late fee', amount: 50, frequency: 'per_occurrence', trigger: 'rent still unpaid after the 5th', purpose: 'deposit_movein_late', subPurpose: 'late', optional: false, onFirstPage: true, inListing: true },
    { ...emptyFee('dep'), name: 'Security deposit', amount: 1850, frequency: 'one_time', purpose: 'deposit_movein_late', subPurpose: 'deposit', optional: false, onFirstPage: true, inListing: true },
    { ...emptyFee('dmg'), name: 'Damage repair', amount: null, frequency: 'per_occurrence', purpose: 'maintenance', subPurpose: 'tenant_damage' },
  ];
  const g = groupFees(list, evaluateFees(list, { location: 'other_il' }, rs));
  const page = docToText(buildFirstPage({ party, groups: g, utilities, options: opts, rs }));

  it('shows a refundable deposit on its own line, outside every fee total', () => {
    expect(g.deposits.map((f) => f.id)).toEqual(['dep']);
    expect(g.nonOptional.map((f) => f.id)).not.toContain('dep');
    expect(page).toContain('Security deposit | $1,850 | Refundable, less deductions the lease and applicable law allow');
    expect(page).toContain('One-time fees, total: $450');
    expect(page).toContain('Total one-time non-optional fees: $450');
    expect(page).toContain('Refundable security deposit: $1,850');
  });
  it('lists a fee charged only when something happens with its trigger, outside the totals', () => {
    expect(page).toContain('Fee | Amount | When it applies');
    expect(page).toContain('Late fee | $50 | rent still unpaid after the 5th');
    expect(page).toContain('Not included in any total above.');
  });
  it('a fee charged each time it applies, without its trigger, is held back', () => {
    const noTrigger = [{ ...list[3]!, trigger: '' }];
    const h = groupFees(noTrigger, evaluateFees(noTrigger, { location: 'other_il' }, rs));
    expect(h.nonOptional).toHaveLength(0);
    expect(h.held[0]?.reason).toContain('when this fee applies');
  });
  it('keeps repair of tenant-caused damage out of every fee list, with a note to put it in the lease', () => {
    expect(g.leaseTerms.map((f) => f.id)).toEqual(['dmg']);
    expect(page).not.toContain('Damage repair');
    expect(docToText(buildAddendum({ party, groups: g, utilities, rs }))).not.toContain('Damage repair |');
    expect(firstPageIssues({ groups: g, utilities, options: opts }).join(' ')).toContain("Describe the tenant's liability for damage in the lease");
  });
  it('lists optional fees on the first page by default', () => {
    expect(emptyFirstPageOptions().includeOptional).toBe(true);
  });
  it('the renewal notice does not repeat one-time charges or the deposit', () => {
    const text = docToText(buildWordingPack({ groups: g, utilities, rs }));
    const renewal = text.split('7. Renewal notice').pop() ?? '';
    expect(renewal).toContain('Pet fee $35 (per month)');
    expect(renewal).toContain('Late fee $50 (each time it applies (rent still unpaid after the 5th))');
    expect(renewal).not.toContain('Move-in fee');
    expect(renewal).not.toContain('Key fob');
    expect(renewal).not.toContain('$1,850');
    expect(renewal).toContain('lawful basis of its own');
  });
  it('the background-check notice says section 30 can still bar a fee of $50 or less', () => {
    expect(docToText(buildWordingPack({ groups: g, utilities, rs }))).toContain('765 ILCS 705/30 can still bar it');
  });
  it('the addendum shows the deposit apart from the fees', () => {
    const text = docToText(buildAddendum({ party, groups: g, utilities, rs }));
    expect(text).toContain('Refundable security deposit: Security deposit $1,850. It is shown on its own line and is not included in any fee total.');
    expect(text).not.toContain('Security deposit | $1,850');
  });
});

describe('listing check and application fees', () => {
  it('lists a non-optional application fee as not checked', () => {
    const list: FeeInput[] = [{ ...emptyFee('a'), name: 'Application fee', amount: 45, frequency: 'one_time', purpose: 'application', subPurpose: 'app_fee' }];
    const item = checkListing('Utilities included.', list, evaluateFees(list, { location: 'other_il' }, rs), rs).items.find((i) => i.id === 'application');
    expect(item?.status).toBe('unknown');
    expect(item?.detail).toContain('no application-fee exception');
  });
});

describe('pack documents', () => {
  it('addendum lists every prohibited category from the ruleset and no prohibited fee', () => {
    const text = docToText(buildAddendum({ party, groups, utilities, rs }));
    for (const r of rs.rules.filter((x) => x.kind === 'prohibited')) expect(text).toContain(r.title);
    expect(text).not.toContain('Lease renewal fee: $100');
    expect(text).toContain('Garage parking | $150 | per month');
    // The signed copy keeps to the parties' terms; the guidance goes before download (attorney, 2026-11-21).
    expect(text).not.toContain('not legal advice');
    expect(text).not.toContain('starting point');
    expect(text).toContain('FeeState fee addendum template · rules version');
    const doc = buildAddendum({ party, groups, utilities, rs });
    expect(doc.deliveryNote).toContain('not legal advice');
    expect(doc.deliveryNote).toContain('Illinois attorney');
    expect(text).toContain('It was paid before this lease was signed and is not charged again under it.');
  });
  it('wording pack fills in the fee list and the 14-day notice', () => {
    const text = docToText(buildWordingPack({ groups, utilities, rs }));
    expect(text).toContain('Move-in fee $400 (one-time)');
    expect(text).toContain('within 14 days');
    expect(text).not.toContain('Lease renewal fee $100');
  });
  it('wording pack works with an empty fee list', () => {
    const empty = groupFees([], []);
    const text = docToText(buildWordingPack({ groups: empty, utilities: { mode: null, included: '', tenantPays: '' }, rs }));
    expect(text).toContain('[fee name] $[amount]');
  });
});

describe('portfolio', () => {
  let n = 0;
  const newId = () => `id${(n += 1)}`;
  const a: PropertyRecord = { ...emptyProperty('a', '2026-11-15T00:00:00Z'), name: 'Maple Court', intake: { ...emptyIntake(), location: 'other_il' }, fees, todos: { renew: 'done' } };
  const b: PropertyRecord = { ...emptyProperty('b', '2026-11-15T00:00:00Z'), name: 'Elm Flats', intake: { ...emptyIntake(), location: 'chicago' }, fees: [{ ...fees[0]!, id: 'renew2' }] };
  const c: PropertyRecord = { ...emptyProperty('c', '2026-11-15T00:00:00Z'), name: '=Evil, "quoted"' };

  it('summarises counts, open items and repeated issues', () => {
    const s = summarizePortfolio([a, b, c], rs);
    expect(s.totalFees).toBe(8);
    expect(s.counts.prohibited).toBe(2);
    const renewal = s.issues[0]!;
    expect(renewal.name).toBe('Lease renewal fee');
    expect(renewal.properties).toEqual(['Maple Court', 'Elm Flats']);
    expect(renewal.open).toBe(1); // one of the two is marked done
    expect(s.done).toBe(1);
  });

  it('applies one fee list to other properties with fresh ids', () => {
    const out = applyFeeTemplate([a, b, c], 'a', ['c'], newId, '2026-11-16T00:00:00Z');
    expect(out[2]!.fees.map((f) => f.name)).toEqual(fees.map((f) => f.name));
    expect(out[2]!.fees.some((f) => fees.some((x) => x.id === f.id))).toBe(false);
    expect(out[1]).toBe(b); // untouched
  });

  it('does not copy one property’s paperwork answers to another', () => {
    const src: PropertyRecord = {
      ...a,
      fees: [{ ...emptyFee('f'), name: 'Pet fee', amount: 35, purpose: 'amenities', optional: false, onFirstPage: true, inListing: true, thirdPartyActualCost: 60, landlordPaidUpfront: true, billedWithin14DaysWithReceipt: true, confirmedNotWhatNameSuggests: true }],
    };
    const copied = applyFeeTemplate([src, c], 'a', ['c'], newId, '2026-11-16T00:00:00Z')[1]!.fees[0]!;
    expect(copied).toMatchObject({ name: 'Pet fee', amount: 35, purpose: 'amenities', optional: false, confirmedNotWhatNameSuggests: true });
    expect(copied).toMatchObject({ onFirstPage: null, inListing: null, thirdPartyActualCost: null, landlordPaidUpfront: null, billedWithin14DaysWithReceipt: null });
  });

  it('keeps properties §35 does not reach out of the counts, but says why', () => {
    const exempt: PropertyRecord = { ...b, id: 'x', name: 'Owner duplex', intake: { ...b.intake, ownerOccupied: true, sixOrFewerUnits: true } };
    const before: PropertyRecord = { ...b, id: 'y', name: 'Old lease', intake: { ...b.intake, leaseTiming: 'before' } };
    const s = summarizePortfolio([a, exempt, before], rs);
    expect(s.outOfScope).toBe(2);
    expect(s.properties.find((p) => p.id === 'x')!.applicability.outcome).toBe('exempt');
    expect(s.properties.find((p) => p.id === 'x')!.open).toBe(0);
    expect(s.issues.flatMap((g) => g.properties)).not.toContain('Owner duplex');
    expect(s.issues.flatMap((g) => g.properties)).not.toContain('Old lease');
    const csv = portfolioCsv([exempt], rs, '2026-11-16');
    expect(csv.split('\r\n')[0]).toContain('§35 applies');
    expect(csv).toContain('Does not apply');
  });

  it('reopens a to-do when the fee or the property answers change', () => {
    const edited = updatePropertyFee(a, 'renew', { amount: 150 }, '2026-11-16T00:00:00Z');
    expect(edited.todos['renew']).toBeUndefined();
    expect(summarizePortfolio([edited], rs).done).toBe(0);
    const moved = updatePropertyIntake(a, { location: 'chicago' }, '2026-11-16T00:00:00Z');
    expect(moved.todos).toEqual({});
    expect(moved.intake.location).toBe('chicago');
  });

  it('exports a CSV that spreadsheet apps cannot execute', () => {
    const evil: PropertyRecord = { ...c, fees: [{ ...emptyFee('x'), name: '=HYPERLINK("http://x")', amount: 5 }] };
    const csv = portfolioCsv([a, evil], rs, '2026-11-15');
    expect(csv.split('\r\n')[0]).toContain('Property,Address');
    expect(csv).toContain(`"'=Evil, ""quoted"""`);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(csv).toContain('765 ILCS 705/35(c)(3)');
  });

  it('round-trips a project file and rejects foreign or malformed ones', () => {
    const file = JSON.stringify(exportProject([a, b], rs, '2026-11-15T00:00:00Z'));
    const back = parseProject(file, 'il', newId);
    expect(back.ok).toBe(true);
    if (back.ok) {
      expect(back.properties).toHaveLength(2);
      expect(back.properties[0]!.todos).toEqual({ renew: 'done' });
      expect(summarizePortfolio(back.properties, rs).counts).toEqual(summarizePortfolio([a, b], rs).counts);
    }
    expect(parseProject('not json', 'il', newId).ok).toBe(false);
    expect(parseProject('{"format":"other"}', 'il', newId).ok).toBe(false);
    expect(parseProject(file, 'nc', newId).ok).toBe(false);
  });

  it('rebuilds imported data from known shapes only', () => {
    const hostile = JSON.stringify({
      format: 'feestate-portfolio', version: 1, state: 'il',
      properties: [{ id: 5, name: { evil: true }, fees: [{ name: 'x'.repeat(5000), amount: -3, frequency: 'weekly', optional: 'yes', __proto__: { polluted: 1 } }], todos: { ghost: 'done' }, extra: 'dropped' }],
    });
    const back = parseProject(hostile, 'il', newId);
    expect(back.ok).toBe(true);
    if (back.ok) {
      const p = back.properties[0]!;
      expect(p.name).toBe('');
      expect(p.fees[0]!.name.length).toBe(200);
      expect(p.fees[0]!.amount).toBeNull();
      expect(p.fees[0]!.frequency).toBeNull();
      expect(p.fees[0]!.optional).toBeNull();
      expect(p.todos).toEqual({});
      expect((p as unknown as Record<string, unknown>).extra).toBeUndefined();
    }
  });
});

describe('Word export', () => {
  it('produces a real .docx for every pack document', async () => {
    const options = { ...emptyFirstPageOptions(), pageOrder: 'summary_first' as const, includeOptional: true };
    const docs = [
      buildFirstPage({ party, groups, utilities, options, rs }),
      buildAddendum({ party, groups, utilities, rs }),
      buildWordingPack({ groups, utilities, rs }),
      buildLocalCard({ rs, location: 'chicago', monthlyRent: 1500 })!,
      buildLocalCard({ rs, location: 'cook', monthlyRent: 1500 })!,
    ];
    for (const doc of docs) {
      const blob = await buildDocxBlob(doc);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      expect(bytes.length, doc.id).toBeGreaterThan(3000);
      expect(String.fromCharCode(bytes[0]!, bytes[1]!), doc.id).toBe('PK'); // a zip container
      if (process.env.DOCX_OUT) writeFileSync(`${process.env.DOCX_OUT}/${doc.filename}.docx`, bytes);
    }
  });

  it('local cards quote the ordinance sections and the worked limit', () => {
    const chi = docToText(buildLocalCard({ rs, location: 'chicago', monthlyRent: 1500 })!);
    expect(chi).toContain('§ 5-12-140(h)');
    expect(chi).toContain('At $1,500 rent: $60 per month.');
    const cook = docToText(buildLocalCard({ rs, location: 'cook', monthlyRent: 1000 })!);
    expect(cook).toContain('§ 42-111');
    expect(cook).toContain('At $1,000 rent: $1,500.');
  });
});

// The cases from the 2026-11-19 review: a document must never state what the check has not settled.
describe('documents follow the check (review 2026-11-19)', () => {
  const opts = { ...emptyFirstPageOptions(), pageOrder: 'summary_first' as const, includeOptional: true };
  const allDocs = (list: FeeInput[], ctx: { location: 'chicago' | 'cook' | 'other_il'; monthlyRent?: number | null }) => {
    const g = groupFees(list, evaluateFees(list, ctx, rs));
    return {
      g,
      text: [
        docToText(buildFirstPage({ party, groups: g, utilities, options: opts, rs })),
        docToText(buildAddendum({ party, groups: g, utilities, rs })),
        docToText(buildWordingPack({ groups: g, utilities, rs })),
      ].join('\n'),
    };
  };

  it('an unclassified $75 lockout fee is in no document', () => {
    const { g, text } = allDocs([{ ...emptyFee('lock'), name: 'Lockout fee', amount: 75 }], { location: 'other_il' });
    expect(text).not.toContain('$75');
    expect(text).not.toContain('Lockout');
    expect(firstPageIssues({ groups: g, utilities, options: opts }).join(' ')).toContain('Lockout fee');
  });

  it('a Chicago late fee over the limit ($100 at $1,200 rent) is in no document', () => {
    const late = { ...emptyFee('late'), name: 'Late fee', amount: 100, frequency: 'monthly' as const, purpose: 'deposit_movein_late', subPurpose: 'late', optional: false, onFirstPage: true, inListing: true };
    const { g, text } = allDocs([late], { location: 'chicago', monthlyRent: 1200 });
    expect(g.held).toHaveLength(1);
    expect(text).not.toContain('$100');
  });

  it('a fee with no frequency is not filed as one-time', () => {
    const { g, text } = allDocs([{ ...emptyFee('k'), name: 'Key fee', amount: 40, purpose: 'amenities', optional: false, onFirstPage: true, inListing: true }], { location: 'other_il' });
    expect(g.nonOptional).toHaveLength(0);
    expect(text).not.toContain('One-time non-optional fees');
    expect(text).not.toContain('$40');
  });

  it('a fee with "optional" unanswered is held, not listed as non-optional', () => {
    const { g } = allDocs([{ ...emptyFee('p'), name: 'Pet fee', amount: 35, frequency: 'monthly', purpose: 'amenities', onFirstPage: true, inListing: true }], { location: 'other_il' });
    expect(g.nonOptional).toHaveLength(0);
    expect(g.held[0]?.reason).toContain('optional');
  });

  it('two $40 application charges: section 5 is left open, not stated', () => {
    const apps = ['a', 'b'].map((id) => ({ ...emptyFee(id), name: `Charge ${id}`, amount: 40, frequency: 'one_time' as const, purpose: 'application', subPurpose: 'app_fee', reportPolicy: 'exempt' as const }));
    const { g, text } = allDocs(apps, { location: 'other_il' });
    expect(g.applicationFacts).toEqual({ kind: 'open', why: 'unresolved' });
    expect(text).not.toContain('was $80');
    expect(text).toContain('[State the rental application fee charged');
  });

  it('$80 charged for a $65 check: the addendum does not claim the exception', () => {
    const app = { ...emptyFee('app'), name: 'Application fee', amount: 80, frequency: 'one_time' as const, purpose: 'application', subPurpose: 'app_fee', thirdPartyActualCost: 65, landlordPaidUpfront: true, billedWithin14DaysWithReceipt: true, reportPolicy: 'exempt' as const };
    const { g, text } = allDocs([app], { location: 'other_il' });
    expect(text).not.toContain('charge was for a third-party background check');
    expect(addendumIssues({ groups: g, utilities, rs }).join(' ')).toContain('Section 5');
  });

  it('the exception is stated only when the check reports it met and the bill matches the receipt', () => {
    const app = { ...emptyFee('app'), name: 'Application fee', amount: 65, frequency: 'one_time' as const, purpose: 'application', subPurpose: 'app_fee', thirdPartyActualCost: 65, landlordPaidUpfront: true, billedWithin14DaysWithReceipt: true, reportPolicy: 'exempt' as const };
    const { g, text } = allDocs([app], { location: 'other_il' });
    expect(g.applicationFacts).toEqual({ kind: 'exception', total: 65 });
    expect(text).toContain('The $65 charge was for a third-party background check');
  });

  it('a $30 application charge with "not sure" is not written as charged', () => {
    const { text } = allDocs([{ ...emptyFee('u'), name: 'Screening', amount: 30, frequency: 'one_time', purpose: 'application', subPurpose: 'app_unsure' }], { location: 'other_il' });
    expect(text).not.toContain('was $30');
  });

  it('a prohibited application add-on is in no document', () => {
    const { g, text } = allDocs([{ ...emptyFee('x'), name: 'Processing add-on', amount: 25, frequency: 'one_time', purpose: 'application', subPurpose: 'app_addon' }], { location: 'other_il' });
    expect(g.applicationFacts).toEqual({ kind: 'open', why: 'prohibited' });
    expect(text).not.toContain('$25');
  });

  it('the addendum says "no non-optional fees" only when the landlord confirmed it', () => {
    const none = groupFees([], []);
    expect(docToText(buildAddendum({ party, groups: none, utilities, rs }))).toContain('[List every non-optional fee here');
    expect(docToText(buildAddendum({ party, groups: none, utilities, rs, noNonOptionalFees: true }))).toContain('There are no non-optional fees under this lease.');
    // A confirmation does not cover fees still held back.
    const held = groupFees([{ ...emptyFee('h'), name: 'Mystery fee', amount: 10 }], evaluateFees([{ ...emptyFee('h'), name: 'Mystery fee', amount: 10 }], { location: 'other_il' }, rs));
    expect(docToText(buildAddendum({ party, groups: held, utilities, rs, noNonOptionalFees: true }))).not.toContain('There are no non-optional fees');
  });

  it('a list with only an application fee still shows open items', () => {
    const only = [{ ...emptyFee('app'), name: 'Application fee', amount: 45, frequency: 'one_time' as const, purpose: 'application', subPurpose: 'app_fee', reportPolicy: 'exempt' as const }];
    const g = groupFees(only, evaluateFees(only, { location: 'other_il' }, rs));
    expect(addendumIssues({ groups: g, utilities, rs }).join(' ')).toContain('Section 1 lists no non-optional fees');
  });

  // Illinois attorney, 2026-11-19: a neutral title, and no coverage or exemption statement on what the
  // tenant receives; that status stays in what the landlord reads.
  it('tenant documents carry a neutral title and no statement on whether the section applies', () => {
    const page = docToText(buildFirstPage({ party, groups, utilities, options: opts, rs }));
    expect(page).toContain('SCHEDULE OF NON-OPTIONAL RENTAL FEES');
    for (const words of ['Required on the first page', 'Prepared voluntarily', 'exempt', 'page 1', 'has not been confirmed']) {
      expect(page, words).not.toContain(words);
    }
    const addendum = docToText(buildAddendum({ party, groups, utilities, rs }));
    for (const words of ['Prepared voluntarily', 'exempt', 'has not been confirmed']) expect(addendum, words).not.toContain(words);
    // The wording pack is the landlord's own: it still says when coverage is not settled.
    expect(docToText(buildWordingPack({ groups, utilities, rs, scope: 'unsure' }))).toContain('has not been confirmed');
    expect(scopeSentence('exempt', rs, '')).toContain('Prepared voluntarily');
  });

  it('tells the landlord what happens to a fee left off the page', () => {
    const lock = [{ ...emptyFee('lock'), name: 'Lockout fee', amount: 75 }];
    const g = groupFees(lock, evaluateFees(lock, { location: 'other_il' }, rs));
    expect(firstPageIssues({ groups: g, utilities, options: opts }).join(' ')).toContain('a tenant is not liable for a non-optional fee left off the first page');
  });

  it('carries the delivery note with the first page, never on it, and never a DRAFT mark in Illinois', () => {
    const policy = getFirstPagePolicy('il');
    const doc = buildFirstPage({ party, groups, utilities, options: opts, rs, markDraft: policy.markDraft, deliveryNote: policy.deliveryNote });
    expect(doc.deliveryNote).toContain('No published decision or official interpretation yet confirms');
    expect(docToText(doc)).not.toContain(policy.deliveryNote);
    expect(doc.watermark).toBeNull();
  });

  it('never lets a prohibited fee into any document', () => {
    const list = [
      { ...emptyFee('r'), name: 'Lease renewal fee', amount: 100, frequency: 'one_time' as const, purpose: 'renewal', subPurpose: 'renewal' },
      { ...emptyFee('w'), name: 'Walk-through fee', amount: 60, frequency: 'one_time' as const, purpose: 'maintenance', subPurpose: 'walkthrough' },
    ];
    const { text } = allDocs(list, { location: 'other_il' });
    expect(text).not.toContain('$100');
    expect(text).not.toContain('$60');
  });
});

// Illinois attorney's advice, 2026-11-19, with the statute text checked on 2026-11-20.
describe('local remedies and the page-order note', () => {
  it('local cards explain remedies apart from the limits', () => {
    const chicago = docToText(buildLocalCard({ rs, location: 'chicago', monthlyRent: 1000 })!);
    expect(chicago).toContain('If a lease term breaks the ordinance');
    expect(chicago).toContain("two months' rent if the landlord attempts to enforce it");
    expect(chicago).toContain('§ 5-12-180');
    const cook = docToText(buildLocalCard({ rs, location: 'cook', monthlyRent: 1000 })!);
    expect(cook).toContain('whichever is greater (§ 42-104(g))');
    expect(cook).toContain('does not itself award attorney');
  });
  it('the delivery note says to keep the signed summary pages, and why', () => {
    expect(getFirstPagePolicy('il').deliveryNote).toContain('765 ILCS 752/25');
  });
});
