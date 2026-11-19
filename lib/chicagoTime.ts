// Illinois wall-clock time <-> UTC instants, and dollar strings <-> cents, for the admin console's
// price and promotion form. Plain functions so they can be tested without the UI.

const TZ = 'America/Chicago';

/** Minutes east of UTC for the Chicago wall clock at that instant (−360 in winter, −300 in summer). */
function chicagoOffsetMinutes(utcMs: number): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(utcMs))
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year!, +parts.month! - 1, +parts.day!, +parts.hour!, +parts.minute!);
  return Math.round((asUtc - utcMs) / 60000);
}

/** "2027-01-01" + "00:00" in Chicago → ISO UTC, or null when not a valid date and time. */
export function chicagoToIso(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!d || !t) return null;
  const wall = Date.UTC(+d[1]!, +d[2]! - 1, +d[3]!, +t[1]!, +t[2]!);
  if (Number.isNaN(wall) || +t[1]! > 23 || +t[2]! > 59) return null;
  // Two passes settle the offset across a daylight-saving change.
  let utc = wall - chicagoOffsetMinutes(wall) * 60000;
  utc = wall - chicagoOffsetMinutes(utc) * 60000;
  return new Date(utc).toISOString();
}

/** ISO UTC → ["2027-01-01", "00:00"] on the Chicago wall clock. */
export function isoToChicago(iso: string | null): [string, string] {
  if (!iso) return ['', ''];
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return [`${p.year}-${p.month}-${p.day}`, `${p.hour}:${p.minute}`];
}

export const dollars = (cents: number) => (cents / 100).toFixed(2);
/** "19.9" → 1990; null when not a valid amount. */
export function toCents(v: string): number | null {
  const m = /^\s*\$?\s*(\d+)(?:\.(\d{1,2}))?\s*$/.exec(v);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}


/** The calendar day in Chicago at that instant, "2027-01-01". */
export function chicagoDay(utcMs: number): string {
  return isoToChicago(new Date(utcMs).toISOString())[0];
}

/** Milliseconds from that instant to the next midnight on the Chicago wall clock. */
export function msToNextChicagoMidnight(utcMs: number): number {
  const [y, m, d] = chicagoDay(utcMs).split('-').map(Number);
  const next = new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10);
  return Date.parse(chicagoToIso(next, '00:00')!) - utcMs;
}
