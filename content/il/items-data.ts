// Per-item data for the prohibited fee pages. No JSX here: client components import it too.

export interface ItemInfo {
  ruleId: string;
  slug: string;
  /** Plain name used in titles: "lease renewal fees" */
  name: string;
  examples: string;
  /** What the statute itself keeps outside the item. Only statute-backed points. */
  preserved: string[];
  /** Page title and H1, worded to the statute's own limits (checked against §35(c), 2026-11-16). */
  title: string;
  h1: string;
  /** First "what to do" line where the item is conditional; the generic line otherwise. */
  action?: string;
  /** Summary for search results, keeping the item's own limit. */
  metaDescription: string;
  /** Slugs of related prohibited-fee pages. */
  related: string[];
}

export const IL_ITEMS: ItemInfo[] = [
  {
    ruleId: 'il-705-35-c-2',
    title: "Illinois Rental Application Add-On Fees: Screening Cost Rule",
    h1: "Application add-on fees: prohibited when they duplicate screening or include unrelated costs",
    action: "Take add-on charges that duplicate the screening cost or include unrelated costs out of lease agreements entered into after January 1, 2027, and out of your listings. An application fee that covers screening stays, within the $50 cap.",
    slug: 'application-add-on-fee',
    metaDescription: 'Illinois §35(c)(2) bars add-on fees that duplicate screening costs or include unrelated costs, for leases entered into after January 1, 2027.',
    related: ['move-in-move-out-inspection-fee'],
    name: 'add-on fees at application',
    examples: 'application processing fee, application admin fee charged on top of the screening fee',
    preserved: ['An application fee that covers the cost of screening is expressly preserved, subject to the $50 cap in (c)(1).'],
  },
  {
    ruleId: 'il-705-35-c-3',
    title: "Illinois Lease Renewal and Modification Fees: 2027 Rule",
    h1: "Lease renewal and modification fees: prohibited",
    slug: 'lease-renewal-fee',
    metaDescription: 'Illinois §35(c)(3) bars a fee or fine for renewing or modifying a lease, for residential leases entered into after January 1, 2027.',
    related: ['eviction-notice-fee', 'landlord-contact-fee'],
    name: 'lease renewal and modification fees',
    examples: 'lease renewal fee, re-signing fee, lease amendment fee, lease change fee',
    preserved: [],
  },
  {
    ruleId: 'il-705-35-c-4',
    title: "Illinois Rental Eviction Notice and Filing Fees: Court-Order Limit",
    h1: "Eviction notice and filing charges before a court order: limits and the court-cost exception",
    action: "Do not charge for an eviction notice or filing before a court grants an eviction order, in lease agreements entered into after January 1, 2027. The section does not limit recovering court costs and filing fees.",
    slug: 'eviction-notice-fee',
    metaDescription: 'Illinois §35(c)(4) bars eviction notice or filing fees before a court grants an eviction order. Court costs and filing fees can still be recovered.',
    related: ['lease-renewal-fee'],
    name: 'eviction notice and filing fees',
    examples: 'five-day notice fee, notice service fee, eviction filing fee billed before a court order',
    preserved: ['The landlord’s ability to recover court costs and filing fees is expressly preserved.', 'The item applies before a court grants an eviction order.'],
  },
  {
    ruleId: 'il-705-35-c-5',
    title: "Illinois Rental After-Hours Maintenance Request Fees",
    h1: "After-hours maintenance request fees: prohibited",
    slug: 'after-hours-maintenance-fee',
    metaDescription: 'Illinois §35(c)(5) bars a fee or fine for maintenance requests made outside business hours, for leases entered into after January 1, 2027.',
    related: ['maintenance-trip-fee', 'maintenance-hotline-fee'],
    name: 'after-hours maintenance fees',
    examples: 'after-hours maintenance fee, emergency call-out fee for a maintenance request',
    preserved: [],
  },
  {
    ruleId: 'il-705-35-c-6',
    title: "Illinois Rental Fees for Tenancy-Related Landlord Contact",
    h1: "Fees for tenancy-related landlord contact: prohibited",
    slug: 'landlord-contact-fee',
    metaDescription: 'Illinois §35(c)(6) bars fees for contacting the landlord or manager about tenancy matters, for leases entered into after January 1, 2027.',
    related: ['maintenance-hotline-fee', 'after-hours-maintenance-fee'],
    name: 'fees for contacting the landlord',
    examples: 'fee to submit a maintenance request, fee for calling the office, lease question fee',
    preserved: [],
  },
  {
    ruleId: 'il-705-35-c-7',
    title: "Illinois Rental Travel Fees for Needed Maintenance or Safety Repairs",
    h1: "Travel fees for needed maintenance or safety repairs: prohibited",
    slug: 'maintenance-trip-fee',
    metaDescription: 'Illinois §35(c)(7) bars travel or trip fees for maintenance or necessary safety repairs, for leases entered into after January 1, 2027.',
    related: ['after-hours-maintenance-fee', 'routine-maintenance-fee'],
    name: 'maintenance travel fees',
    examples: 'trip charge, travel fee, dispatch fee for maintenance or a safety repair',
    preserved: [],
  },
  {
    ruleId: 'il-705-35-c-8',
    title: "Illinois Rental Maintenance Hotline Fees for Tenancy Matters",
    h1: "Maintenance hotline fees for tenancy-related matters: prohibited",
    slug: 'maintenance-hotline-fee',
    metaDescription: 'Illinois §35(c)(8) bars fees for a maintenance hotline or tenancy-related calls to it, for leases entered into after January 1, 2027.',
    related: ['landlord-contact-fee', 'after-hours-maintenance-fee'],
    name: 'maintenance hotline fees',
    examples: 'maintenance hotline fee, per-call hotline charge',
    preserved: [],
  },
  {
    ruleId: 'il-705-35-c-9',
    title: "Illinois Rental Routine Maintenance and Upkeep Fees: Prohibited",
    h1: "Routine maintenance and upkeep fees: prohibited",
    slug: 'routine-maintenance-fee',
    metaDescription: 'Illinois §35(c)(9) bars a fee or fine for routine, ordinary maintenance and upkeep, for leases entered into after January 1, 2027.',
    related: ['maintenance-trip-fee', 'pest-control-fee'],
    name: 'routine maintenance fees',
    examples: 'monthly maintenance fee, upkeep fee, filter change fee, general repairs fee',
    preserved: [],
  },
  {
    ruleId: 'il-705-35-c-10',
    title: "Illinois Rental Pest Abatement Fees: When Prohibited",
    h1: "Pest abatement fees: prohibited if the tenant in no way contributed",
    action: "Do not charge for pest abatement or removal where the tenant in no way contributed to the infestation, in lease agreements entered into after January 1, 2027. The section does not say what may be charged when the tenant did contribute.",
    slug: 'pest-control-fee',
    metaDescription: 'Illinois §35(c)(10) bars pest abatement fees when the tenant in no way contributed to the infestation, for leases entered into after January 1, 2027.',
    related: ['routine-maintenance-fee'],
    name: 'pest control fees',
    examples: 'pest control fee, extermination fee where the tenant in no way contributed to the infestation',
    preserved: ['The item applies where the tenant in no way contributed to the infestation.'],
  },
  {
    ruleId: 'il-705-35-c-11',
    title: "Illinois Rental In-Person Move-In/Move-Out Walk-Through Fees",
    h1: "In-person move-in or move-out walk-through fees: prohibited",
    slug: 'move-in-move-out-inspection-fee',
    metaDescription: 'Illinois §35(c)(11) bars a fee or fine for an in-person move-in or move-out walk-through, for leases entered into after January 1, 2027.',
    related: ['routine-maintenance-fee', 'application-add-on-fee'],
    name: 'move-in and move-out walk-through fees',
    examples: 'move-in inspection fee, move-out walk-through fee',
    preserved: [],
  },
];

export const IL_APPLICATION_EXAMPLES = 'application fee, screening fee, background check fee, credit check fee';

export function ilItemByRule(ruleId: string): ItemInfo | undefined {
  return IL_ITEMS.find((i) => i.ruleId === ruleId);
}
