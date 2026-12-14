import { plusDate } from '../../shared/dates.js';

interface Base { label: string; cls: string }
export type ChipOption =
  | (Base & { kind: 'value'; value: string })   // a date, or '' for no date
  | (Base & { kind: 'pick' })                  // opens the native date picker
  | (Base & { kind: 'cancel' });

// The chooser's chips, in order. Pure: `now` is passed in so tests can fix the date.
export function chipOptions(codeExpiry: string, now: Date = new Date()): ChipOption[] {
  const opts: ChipOption[] = [];
  if (codeExpiry) opts.push({ kind: 'value', label: 'From code: ' + codeExpiry, cls: 'code', value: codeExpiry });
  const offsets: [string, number, number, number][] = [
    ['+3 days', 0, 0, 3], ['+1 week', 0, 0, 7], ['+2 weeks', 0, 0, 14], ['+1 month', 1, 0, 0],
    ['+3 months', 3, 0, 0], ['+6 months', 6, 0, 0], ['+1 year', 0, 1, 0]
  ];
  for (const [label, m, y, d] of offsets) {
    opts.push({ kind: 'value', label: label, cls: '', value: plusDate(m, y, d, now) });
  }
  opts.push({ kind: 'value', label: 'No date', cls: '', value: '' });
  opts.push({ kind: 'pick', label: 'Pick date', cls: '' });
  opts.push({ kind: 'cancel', label: 'Cancel', cls: 'cancel' });
  return opts;
}
