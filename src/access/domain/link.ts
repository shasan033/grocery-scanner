// Accepts the link as Google shows it, with or without /u/N/ or /a/<domain>/ account segments.
// Returns the clean form https://script.google.com/macros/s/<id>/exec, or null if it does not match. Pure.
export function normalizeLink(raw: string | null | undefined): string | null {
  let u = (raw || '').trim().replace(/\/+$/, '');
  u = u.replace(/^https:\/\/script\.google\.com\/(?:u\/\d+\/|a\/[^\/]+\/)?/, 'https://script.google.com/');
  u = u.replace(/^https:\/\/script\.google\.com\/macros\/(?:u\/\d+\/|a\/[^\/]+\/)?/, 'https://script.google.com/macros/');
  return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u) ? u : null;
}
