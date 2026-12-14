import { fmtDate } from '../../shared/dates.js';

export interface CodeReading {
  gtin: string;    // the EAN/UPC to look up
  expiry: string;  // yyyy-mm-dd, or '' when the code has no expiry
}

// Reads a scanned value. A GS1 DataMatrix gives the GTIN (AI 01) and, when present, the expiry (AI 17, YYMMDD).
export function parseCode(raw: string | null | undefined): CodeReading {
  const v = String(raw || '').replace(/^\]d2|^\]C1/, '');
  const m = v.match(/^01(\d{14})(?:\x1D?17(\d{6}))?/);   // GS1: AI 01 (GTIN), optional AI 17 (expiry)
  const digits = m ? m[1]! : v.replace(/\D/g, '');
  const gtin = digits.length === 14 && digits.charAt(0) === '0' ? digits.slice(1) : digits;   // EAN-13 inside GTIN-14
  let expiry = '';
  if (m && m[2]) {
    const yy = Number(m[2].slice(0, 2)), mm = Number(m[2].slice(2, 4)), dd = Number(m[2].slice(4, 6));
    if (mm >= 1 && mm <= 12) {
      const year = 2000 + yy;
      const day = dd === 0 ? new Date(year, mm, 0).getDate() : dd;   // DD 00 means the last day of the month
      expiry = fmtDate(new Date(year, mm - 1, day));
    }
  }
  return { gtin: gtin, expiry: expiry };
}
