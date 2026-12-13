import { plusDate } from '../lib/dates.js';

// The chooser's chips, in order. Pure: `now` is passed in so tests can fix the date.
// Each option has a label, a css class and one of: value (a date, or '' for no date), pick, or cancel.
export function chipOptions(codeExpiry, now = new Date()) {
  const opts = [];
  if (codeExpiry) opts.push({ label: 'From code: ' + codeExpiry, cls: 'code', value: codeExpiry });
  const offsets = [
    ['+3 days', 0, 0, 3], ['+1 week', 0, 0, 7], ['+2 weeks', 0, 0, 14], ['+1 month', 1, 0, 0],
    ['+3 months', 3, 0, 0], ['+6 months', 6, 0, 0], ['+1 year', 0, 1, 0]
  ];
  offsets.forEach(([label, m, y, d]) => opts.push({ label: label, cls: '', value: plusDate(m, y, d, now) }));
  opts.push({ label: 'No date', cls: '', value: '' });
  opts.push({ label: 'Pick date', cls: '', pick: true });
  opts.push({ label: 'Cancel', cls: 'cancel', cancel: true });
  return opts;
}
