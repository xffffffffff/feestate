// Verified HTML article URLs, including the publishers' final permalinks.
export const competitorSources = [
  { id: 'illinois-legal-aid', label: 'Illinois Legal Aid Online: rental junk fee ban', url: 'https://www.illinoislegalaid.org/legal-information/rental-junk-fee-ban' },
  { id: 'gould-ratner', label: 'Gould & Ratner: Illinois rental fee changes in 2027', url: 'https://www.gouldratner.com/insight/illinois-rental-fee-changes-in-2027-what-landlords-and-property-managers-need-to-know/' },
  { id: 'clark-hill', label: 'Clark Hill: Illinois landlord fee transparency rules', url: 'https://www.clarkhill.com/news-events/news/illinois-landlord-fee-transparency-rules-take-effect-in-2027/' },
  { id: 'ksn-law', label: 'Kovitz Shifrin Nesbit: new rental fee transparency law', url: 'https://www.ksnlaw.com/blog/illinois-landlords-new-rental-fee-transparency-law-takes-effect-january-1-2027/' },
  { id: 'illinois-realtors', label: 'Illinois REALTORS: junk fees bill shifts to disclosure', url: 'https://www.illinoisrealtors.org/blog/realtor-advocacy-shifts-focus-of-junk-fees-bill-from-caps-and-bans-to-disclosure/' },
  { id: 'cronista', label: "El Cronista (English): Illinois renters' new protections", url: 'https://www.cronista.com/en/today/illinois-renters-will-get-new-protections-against-hidden-fees-in-2027-what-landlords-must-disclose/' },
].map(source => ({ ...source, added: false }));
