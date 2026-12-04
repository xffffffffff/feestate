// Word lists the page-ideas report uses to sort search queries and competitor headings.
// Plain data, no legal conclusions: a term says what a query is about, never what the law says
// about it. The engine (./ideas.ts) and the site inventory (./inventory.ts) use the same lists,
// so a query and a page are matched the same way.

export interface Term {
  id: string;
  /** Singular, lower case, used in working titles: "pet fee". */
  label: string;
  re: RegExp;
  /** Matching category in rules/il/synonyms.json, when there is one. */
  synonym?: string;
  /** Phrase for Bing keyword research when the label does not read as a search. */
  seed?: string;
}

/** Fee names landlords and tenants search for. The first matching term wins, so specific ones come first. */
export const FEE_TERMS: Term[] = [
  { id: 'application-add-on-fee', label: 'application add-on fee', re: /\b(application|applicant) (admin|administration|processing|add on|addon)\b|\b(admin|processing) fee (at|on|with) application\b/, synonym: 'application' },
  { id: 'application-fee', label: 'application fee', re: /\b(application|applicant|screening|background check|credit check|credit report|tenant check)\b/, synonym: 'application' },
  { id: 'lease-renewal-fee', label: 'lease renewal fee', re: /\b(renew|renewal|renewing|re ?sign|re ?signing|lease (change|amendment|modification)|amendment fee)\b/, synonym: 'renewal' },
  { id: 'eviction-notice-fee', label: 'eviction notice fee', re: /\b(eviction|evict|5 day notice|five day notice|notice fee|filing fee)\b/, synonym: 'eviction' },
  { id: 'after-hours-maintenance-fee', label: 'after-hours maintenance fee', re: /\b(after hour|after hours|emergency (maintenance|repair|call))\b/, synonym: 'maintenance' },
  { id: 'maintenance-trip-fee', label: 'maintenance trip fee', re: /\b(trip|travel|call ?out|dispatch|service call) (fee|charge)\b/, synonym: 'maintenance' },
  { id: 'maintenance-hotline-fee', label: 'maintenance hotline fee', re: /\bhotline\b/, synonym: 'maintenance' },
  { id: 'landlord-contact-fee', label: 'landlord contact fee', re: /\b(contact|contacting|communication|phone call|inquiry) (fee|charge)\b/, synonym: 'contact' },
  { id: 'pest-control-fee', label: 'pest control fee', re: /\b(pest|exterminat\w*|bed ?bug|roach\w*|rodent|mice|fumigat\w*)\b/, synonym: 'pest' },
  { id: 'move-in-move-out-inspection-fee', label: 'move-in or move-out inspection fee', seed: 'move out inspection fee', re: /\b(walk ?through|move (in|out) inspection|inspection fee|check ?out inspection)\b/, synonym: 'walkthrough' },
  { id: 'routine-maintenance-fee', label: 'routine maintenance fee', re: /\b(maintenance|repair|upkeep|work order|filter|landscap\w*|snow|lawn)\b/, synonym: 'maintenance' },
  { id: 'pet-fee', label: 'pet fee', re: /\b(pet|pets|dog|cat|animal)\b/, synonym: 'amenities' },
  { id: 'parking-fee', label: 'parking fee', re: /\b(parking|garage|car space)\b/, synonym: 'amenities' },
  { id: 'trash-fee', label: 'trash fee', re: /\b(trash|garbage|waste|valet trash|recycling)\b/, synonym: 'utilities' },
  { id: 'utility-fee', label: 'utility fee', re: /\b(utility|utilities|rubs|water|sewer|gas|electric|electricity|heat|submeter\w*)\b/, synonym: 'utilities' },
  { id: 'internet-fee', label: 'internet or technology package fee', seed: 'apartment internet fee', re: /\b(internet|wifi|wi fi|cable|technology package|tech package|smart home)\b/, synonym: 'amenities' },
  { id: 'package-fee', label: 'package locker fee', re: /\bpackage (locker|room|fee|service|delivery)\b/, synonym: 'amenities' },
  { id: 'storage-fee', label: 'storage fee', re: /\bstorage\b/, synonym: 'amenities' },
  { id: 'amenity-fee', label: 'amenity fee', re: /\b(amenity|amenities|gym|fitness|pool|clubhouse)\b/, synonym: 'amenities' },
  { id: 'key-fee', label: 'key or lockout fee', seed: 'lockout fee', re: /\b(key|keys|lockout|lock out|fob|lock change|rekey\w*)\b/ },
  { id: 'late-fee', label: 'late fee', re: /\b(late (fee|charge|rent|payment)|grace period)\b/, synonym: 'deposit_movein_late' },
  { id: 'nsf-fee', label: 'returned payment fee', re: /\b(nsf|returned (check|payment)|bounced check|insufficient funds)\b/, synonym: 'deposit_movein_late' },
  { id: 'move-in-fee', label: 'move-in fee', re: /\bmove ?in (fee|charge|cost)\b/, synonym: 'deposit_movein_late' },
  { id: 'holding-fee', label: 'holding fee', re: /\b(holding (fee|deposit)|reservation fee|hold fee)\b/, synonym: 'deposit_movein_late' },
  { id: 'security-deposit', label: 'security deposit', re: /\b(security deposit|deposit)\b/, synonym: 'deposit_movein_late' },
  { id: 'cleaning-fee', label: 'cleaning fee', re: /\bclean(ing)?\b/ },
  { id: 'early-termination-fee', label: 'early termination fee', re: /\b(early termination|break(ing)? (a |the |my )?lease|lease break|lease termination)\b/ },
  { id: 'sublet-fee', label: 'sublet or lease assignment fee', seed: 'sublet fee', re: /\b(sublet|sublease|subletting|lease assignment|assignment fee)\b/ },
  { id: 'payment-processing-fee', label: 'payment processing fee', re: /\b(online payment|portal|credit card|convenience|payment processing) (fee|charge)\b/, synonym: 'admin' },
  { id: 'admin-fee', label: 'administrative fee', re: /\b(admin|administrative|administration|processing|paperwork|service) (fee|fees|charge)\b/, synonym: 'admin' },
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

export interface Place {
  id: string;
  label: string;
  re: RegExp;
  /** Path of the site's page for this place, when there is one. */
  page?: string;
  /** In Cook County: the county page is related even without a page of its own. */
  cook?: boolean;
}

/** Illinois places. Chicago and Cook County have pages; the rest would need legal research first. */
export const PLACES: Place[] = [
  { id: 'chicago', label: 'Chicago', re: /\bchicago\b/, page: '/il/chicago-rlto/' },
  { id: 'cook-county', label: 'Cook County', re: /\bcook county\b|\brtlo\b/, page: '/il/cook-county-rtlo/' },
  ...[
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
  ].map(([id, label, cook]) => ({
    id: id as string,
    label: label as string,
    // "normal" is also an ordinary word: only count it next to "il" or "illinois".
    re: id === 'normal' ? /\bnormal (il|illinois)\b/ : new RegExp(`\\b${(label as string).toLowerCase().replace(/ /g, ' ?')}\\b`),
    cook: cook as boolean,
  })),
];

/** Other US states (and federal rules): demand for later states, not pages for this one. */
export const OTHER_SCOPES: { id: string; label: string; re: RegExp }[] = [
  ...[
    'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia',
    'Hawaii', 'Idaho', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts',
    'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey',
    'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania',
    'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'West Virginia',
    'Virginia', 'Washington', 'Wisconsin', 'Wyoming',
  ].map((name) => ({
    id: name.toLowerCase().replace(/ /g, '-'),
    label: name,
    // "virginia" must not match "west virginia"; "washington" must not match "washington dc".
    re:
      name === 'Virginia'
        ? /(?<!west )\bvirginia\b/
        : name === 'Washington'
          ? /\bwashington\b(?! dc| d c)/
          : new RegExp(`\\b${name.toLowerCase()}\\b`),
  })),
  { id: 'nyc', label: 'New York', re: /\bnyc\b/ },
  { id: 'federal', label: 'Federal (FTC)', re: /\b(ftc|federal trade commission|federal junk fee)\b/ },
];

/** A query has to mention one of these to be about rental fees at all. */
export const DOMAIN_RE =
  /\b(landlord|landlords|tenant|tenants|renter|renters|rent|rental|rentals|lease|leases|leasing|apartment|apartments|fee|fees|charge|charges|deposit|eviction|hb ?3564|705 35|junk fee|rlto|rtlo)\b/;

export const BRAND_RE = /\bfee ?state\b/;

const QUESTION_RE = /^(can|is|are|do|does|did|how|what|when|who|which|should|must|will|why|where|may)\b/;

/** Lower case, punctuation to spaces, "§35" → "35", collapsed whitespace. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/§/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Light singular form for matching only: "fees" → "fee", "utilities" → "utility". */
export function stem(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(ss|us|is)$/.test(word)) return word;
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

const STOP = new Set(
  'a an the and or of to for in on at by with is are do does can my i you your it its be this that what how when who which should must will why where may if any about from as into under than illinois il landlord landlords tenant tenants rental rent lease 2026 2027 law new'.split(' '),
);

/** Content words for comparing two questions. */
export function tokens(text: string): string[] {
  return normalize(text)
    .split(' ')
    .filter((w) => w && !STOP.has(w))
    .map(stem);
}

export function similarity(a: string, b: string): number {
  const x = new Set(tokens(a));
  const y = new Set(tokens(b));
  if (x.size === 0 || y.size === 0) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both += 1;
  return both / (x.size + y.size - both);
}

export interface Classified {
  normalized: string;
  fee?: Term;
  topic?: Term;
  audience?: Term;
  place?: Place;
  other?: { id: string; label: string };
  question: boolean;
  relevant: boolean;
  brand: boolean;
}

const first = <T extends { re: RegExp }>(list: T[], text: string) => list.find((t) => t.re.test(text));

export function classify(text: string): Classified {
  const normalized = normalize(text);
  // Match on the singular too, so "pet fees" and "pet fee" agree.
  const both = `${normalized} ${normalized.split(' ').map(stem).join(' ')}`;
  return {
    normalized,
    fee: first(FEE_TERMS, both),
    topic: first(TOPIC_TERMS, both),
    audience: first(AUDIENCE_TERMS, both),
    place: first(PLACES, normalized),
    other: first(OTHER_SCOPES, normalized),
    question: QUESTION_RE.test(normalized) || text.trim().endsWith('?'),
    relevant: DOMAIN_RE.test(both),
    brand: BRAND_RE.test(normalized),
  };
}

/** Seed terms for Bing keyword research: core phrases plus one per fee name (≤ 50, contract limit). */
export function keywordSeeds(): string[] {
  const core = [
    'illinois landlord fees',
    'illinois rental fee law',
    'hb 3564 illinois',
    'hb 3564 compliance',
    'illinois junk fee landlord',
    'illinois rental application fee',
    'illinois lease first page fees',
    'chicago landlord fees',
    'cook county landlord fees',
  ];
  const fees = FEE_TERMS.map((t) => `illinois ${t.seed ?? t.label}`);
  return [...new Set([...core, ...fees])].slice(0, 50);
}

export interface Mentions {
  fees: string[];
  topics: string[];
  audiences: string[];
  places: string[];
}

/** Every term a text mentions (for page text, where one page can touch many fees). */
export function mentions(text: string): Mentions {
  const normalized = normalize(text);
  const both = `${normalized} ${normalized.split(' ').map(stem).join(' ')}`;
  const all = <T extends { id: string; re: RegExp }>(list: T[], t: string) => list.filter((x) => x.re.test(t)).map((x) => x.id);
  return {
    fees: all(FEE_TERMS, both),
    topics: all(TOPIC_TERMS, both),
    audiences: all(AUDIENCE_TERMS, both),
    places: all(PLACES, normalized),
  };
}
