import { normalizeLink } from './url.js';

export const MIN_KEY_LENGTH = 16;

// Checks the link and key typed in the panel. Pure.
// Returns { ok: true, url, key } with the cleaned values, or { ok: false, reason: 'bad-url' | 'short-key' }.
export function validateCredentials(rawUrl, rawKey) {
  const url = normalizeLink(rawUrl);
  if (!url) return { ok: false, reason: 'bad-url' };
  const key = String(rawKey || '').trim();
  if (key.length < MIN_KEY_LENGTH) return { ok: false, reason: 'short-key' };
  return { ok: true, url: url, key: key };
}
