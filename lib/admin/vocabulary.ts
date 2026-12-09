// The words the admin console's "Page ideas" report sorts searches and competitor headings by
// (@site-kit/admin, VocabularyDefinition). Plain data, no legal conclusions: a term says what a
// query is about, never what the law says about it. The report and the site inventory
// (./inventory.ts) use the same lists, so a query and a page are matched the same way.
//
// Not a 'use client' module: the console (app/admin/AdminClient.tsx), the inventory and
// /admin/vocabulary.json (for the hub) all read it. Regular expressions run on lower-case text with
// punctuation turned into spaces ("§35" → "35"), on the words and on their singular forms.

import { createVocabulary, usStates, type Place, type Term, type VocabularyDefinition } from '@site-kit/admin/engine';

/** Fee names landlords and tenants search for. The first matching term wins, so specific ones come first. */
export const FEE_TERMS: Term[] = [
  { id: 'application-add-on-fee', label: 'application add-on fee', re: /\b(application|applicant) (admin|administration|processing|add on|addon)\b|\b(admin|processing) fee (at|on|with) application\b/ },
  { id: 'application-fee', label: 'application fee', re: /\b(application|applicant|screening|background check|credit check|credit report|tenant check)\b/ },
  { id: 'lease-renewal-fee', label: 'lease renewal fee', re: /\b(renew|renewal|renewing|re ?sign|re ?signing|lease (change|amendment|modification)|amendment fee)\b/ },
  { id: 'eviction-notice-fee', label: 'eviction notice fee', re: /\b(eviction|evict|5 day notice|five day notice|notice fee|filing fee)\b/ },
  { id: 'after-hours-maintenance-fee', label: 'after-hours maintenance fee', re: /\b(after hour|after hours|emergency (maintenance|repair|call))\b/ },
  { id: 'maintenance-trip-fee', label: 'maintenance trip fee', re: /\b(trip|travel|call ?out|dispatch|service call) (fee|charge)\b/ },
  { id: 'maintenance-hotline-fee', label: 'maintenance hotline fee', re: /\bhotline\b/ },
  { id: 'landlord-contact-fee', label: 'landlord contact fee', re: /\b(contact|contacting|communication|phone call|inquiry) (fee|charge)\b/ },
  { id: 'pest-control-fee', label: 'pest control fee', re: /\b(pest|exterminat\w*|bed ?bug|roach\w*|rodent|mice|fumigat\w*)\b/ },
  { id: 'move-in-move-out-inspection-fee', label: 'move-in or move-out inspection fee', seed: 'move out inspection fee', re: /\b(walk ?through|move (in|out) inspection|inspection fee|check ?out inspection)\b/ },
  { id: 'routine-maintenance-fee', label: 'routine maintenance fee', re: /\b(maintenance|repair|upkeep|work order|filter|landscap\w*|snow|lawn)\b/ },
  { id: 'pet-fee', label: 'pet fee', re: /\b(pet|pets|dog|cat|animal)\b/ },
  { id: 'parking-fee', label: 'parking fee', re: /\b(parking|garage|car space)\b/ },
  { id: 'trash-fee', label: 'trash fee', re: /\b(trash|garbage|waste|valet trash|recycling)\b/ },
  { id: 'utility-fee', label: 'utility fee', re: /\b(utility|utilities|rubs|water|sewer|gas|electric|electricity|heat|submeter\w*)\b/ },
  { id: 'internet-fee', label: 'internet or technology package fee', seed: 'apartment internet fee', re: /\b(internet|wifi|wi fi|cable|technology package|tech package|smart home)\b/ },
  { id: 'package-fee', label: 'package locker fee', re: /\bpackage (locker|room|fee|service|delivery)\b/ },
  { id: 'storage-fee', label: 'storage fee', re: /\bstorage\b/ },
  { id: 'amenity-fee', label: 'amenity fee', re: /\b(amenity|amenities|gym|fitness|pool|clubhouse)\b/ },
  { id: 'key-fee', label: 'key or lockout fee', seed: 'lockout fee', re: /\b(key|keys|lockout|lock out|fob|lock change|rekey\w*)\b/ },
  { id: 'late-fee', label: 'late fee', re: /\b(late (fee|charge|rent|payment)|grace period)\b/ },
  { id: 'nsf-fee', label: 'returned payment fee', re: /\b(nsf|returned (check|payment)|bounced check|insufficient funds)\b/ },
  { id: 'move-in-fee', label: 'move-in fee', re: /\bmove ?in (fee|charge|cost)\b/ },
  { id: 'holding-fee', label: 'holding fee', re: /\b(holding (fee|deposit)|reservation fee|hold fee)\b/ },
  { id: 'security-deposit', label: 'security deposit', re: /\b(security deposit|deposit)\b/ },
  { id: 'cleaning-fee', label: 'cleaning fee', re: /\bclean(ing)?\b/ },
  { id: 'early-termination-fee', label: 'early termination fee', re: /\b(early termination|break(ing)? (a |the |my )?lease|lease break|lease termination)\b/ },
  { id: 'sublet-fee', label: 'sublet or lease assignment fee', seed: 'sublet fee', re: /\b(sublet|sublease|subletting|lease assignment|assignment fee)\b/ },
  { id: 'payment-processing-fee', label: 'payment processing fee', re: /\b(online payment|portal|credit card|convenience|payment processing) (fee|charge)\b/ },
  { id: 'admin-fee', label: 'administrative fee', re: /\b(admin|administrative|administration|processing|paperwork|service) (fee|fees|charge)\b/ },
  { id: 'renters-insurance', label: 'renters insurance requirement', re: /\brenters? insurance\b/ },
];

/** Topics that are not a single fee. */
export const TOPIC_TERMS: Term[] = [
  { id: 'first-page', label: 'first page of the lease', re: /\b(first page|page one|page 1|fee schedule|schedule of fees|lease disclosure)\b/ },
  { id: 'listing', label: 'rental listings', re: /\b(listing|listings|advertis\w*|zillow|apartments com|craigslist)\b/ },
  { id: 'exemption', label: 'who the law covers', re: /\b(exempt\w*|owner occupied|six units|6 units|two flat|2 flat|three flat|small landlord)\b/ },
  { id: 'effective-date', label: 'effective date', re: /\b(effective date|take effect|takes effect|when does|january 1 2027|jan 1 2027|july 1 2026)\b/ },
  { id: 'penalty', label: 'tenant remedies', re: /\b(penalt\w*|sue|lawsuit|damages|remed\w*|enforce\w*|violation|complain\w*|attorney general)\b/ },
  { id: 'checklist', label: 'checklist', re: /\b(checklist|check list)\b/ },
  // After the checklist: "compliance checklist" stays with the checklist page (2026-11-24).
  { id: 'compliance', label: 'what landlords need to do', re: /\b(compliance|comply|complying)\b/ },
  { id: 'lease-template', label: 'lease templates', re: /\b(lease template|lease form|template|sample lease|addendum)\b/ },
  // Added 2026-12-04 with the fee name glossary. Before law-overview: "list of rental fees" is about names.
  { id: 'glossary', label: 'rental fee names', re: /\b(glossary|(types?|kinds?|list) of (rental |apartment |landlord |tenant )?fees?|fee names?|names? (of|for) (rental |apartment )?fees?)\b/ },
  { id: 'law-overview', label: 'the 2027 rental fee law', re: /\b(hb ?3564|705 35|junk fee|fee transparency|rental fee law|public act 104 0479|landlord fee law)\b/ },
];

export const AUDIENCE_TERMS: Term[] = [
  { id: 'tenants', label: 'tenants', re: /\b(tenant|tenants|renter|renters)\b/ },
  { id: 'property-managers', label: 'property managers', re: /\b(property manag\w*|management compan\w*|leasing agent|realtor\w*|broker)\b/ },
];

const COOK_COUNTY_PAGE = '/il/cook-county-rtlo/';

/** Illinois places. Chicago and Cook County have pages; the rest would need legal research first. */
export const PLACES: Place[] = [
  { id: 'chicago', label: 'Chicago', re: /\bchicago\b/, page: '/il/chicago-rlto/' },
  { id: 'cook-county', label: 'Cook County', re: /\bcook county\b|\brtlo\b/, page: COOK_COUNTY_PAGE },
  ...(
    [
      ['evanston', 'Evanston', true],
      ['oak-park', 'Oak Park', true],
      ['skokie', 'Skokie', true],
      ['cicero', 'Cicero', true],
      ['berwyn', 'Berwyn', true],
      ['oak-lawn', 'Oak Lawn', true],
      ['schaumburg', 'Schaumburg', true],
      ['mount-prospect', 'Mount Prospect', true],
      ['arlington-heights', 'Arlington Heights', true],
      ['palatine', 'Palatine', true],
      ['des-plaines', 'Des Plaines', true],
      ['wilmette', 'Wilmette', true],
      ['naperville', 'Naperville', false],
      ['aurora', 'Aurora', false],
      ['joliet', 'Joliet', false],
      ['elgin', 'Elgin', false],
      ['waukegan', 'Waukegan', false],
      ['rockford', 'Rockford', false],
      ['peoria', 'Peoria', false],
      ['springfield', 'Springfield', false],
      ['champaign', 'Champaign', false],
      ['urbana', 'Urbana', false],
      ['bloomington', 'Bloomington', false],
      ['normal', 'Normal', false],
      ['decatur', 'Decatur', false],
      ['carbondale', 'Carbondale', false],
      ['dekalb', 'DeKalb', false],
      ['highland-park', 'Highland Park', false],
    ] as const
  ).map(([id, label, inCook]) => ({
    id,
    label,
    // "normal" is also an ordinary word: only count it next to "il" or "illinois".
    re: id === 'normal' ? /\bnormal (il|illinois)\b/ : new RegExp(`\\b${label.toLowerCase().replace(/ /g, ' ?')}\\b`),
    // In Cook County: the county page is related even without a page of its own.
    ...(inCook ? { parentPage: COOK_COUNTY_PAGE } : {}),
  })),
];

export const definition: VocabularyDefinition = {
  subject: 'rental fees',
  region: { label: 'Illinois', re: /\b(illinois|il)\b/ },
  items: FEE_TERMS,
  topics: TOPIC_TERMS,
  audiences: AUDIENCE_TERMS,
  places: PLACES,
  // Other US states (and federal rules): demand for later states, not pages for this one.
  otherScopes: [
    ...usStates(['Illinois']),
    { id: 'nyc', label: 'New York', re: /\bnyc\b/ },
    { id: 'federal', label: 'Federal (FTC)', re: /\b(ftc|federal trade commission|federal junk fee)\b/ },
  ],
  /** A query has to mention one of these to be about rental fees at all. */
  domain:
    /\b(landlord|landlords|tenant|tenants|renter|renters|rent|rental|rentals|lease|leases|leasing|apartment|apartments|fee|fees|charge|charges|deposit|eviction|hb ?3564|705 35|junk fee|rlto|rtlo)\b/,
  brand: /\bfee ?state\b/,
  // Left out when comparing two questions, on top of the kit's own stop words.
  stopWords: 'illinois il landlord landlords tenant tenants rental rent lease 2026 2027 law'.split(' '),
  keywordCore: [
    'illinois landlord fees',
    'illinois rental fee law',
    'hb 3564 illinois',
    'hb 3564 compliance',
    'illinois junk fee landlord',
    'illinois rental application fee',
    'illinois lease first page fees',
    'chicago landlord fees',
    'cook county landlord fees',
  ],
  keywordPrefix: 'illinois ',
  // Working titles: neutral, never a conclusion ("allowed", "banned"). Only fixed text around the
  // label, so /admin/vocabulary.json carries them to the hub unchanged.
  titles: {
    item: (_label, many) => `Illinois ${many}: what the 2027 rental fee law says`,
    topic: (label) => `Illinois rental fee law: ${label}`,
    audience: (label) => `The Illinois 2027 rental fee law for ${label}`,
    place: (label) => `${label} landlord rules alongside the Illinois rental fee law`,
  },
  itemsNeedContext: true,
  secondaryAudiences: ['tenants'],
  flagText: {
    'name-only': 'A fee’s name does not decide the result. The page has to explain the outcome by what the fee pays for, taken from the rules data.',
    'needs-research': 'Not researched yet. Check the local ordinance against its source before writing anything.',
    'secondary-audience': 'Tenant searches. The site is written for landlords; consider the tenants page first.',
    'out-of-scope': 'Not about Illinois. Useful when choosing the next state.',
  },
};

export const vocabulary = createVocabulary(definition);
