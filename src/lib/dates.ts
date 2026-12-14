// Date helpers shared by the scanner and the expiry chooser. Pure: no browser APIs.

// yyyy-mm-dd in local time.
export function fmtDate(d: Date): string {
  const pad = (n: number): string => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

// The given date plus whole years, months and days, as yyyy-mm-dd.
// Month overflow rolls forward (31 January plus one month is 3 March in a non-leap year).
export function plusDate(months: number, years: number, days: number, now: Date = new Date()): string {
  const d = new Date(now.getTime());
  d.setFullYear(d.getFullYear() + years);
  d.setMonth(d.getMonth() + months);
  d.setDate(d.getDate() + days);
  return fmtDate(d);
}
