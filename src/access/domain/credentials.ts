import { normalizeLink } from './link.js';

export interface Credentials { url: string; key: string }

export const MIN_KEY_LENGTH = 16;

export type Validation =
  | { ok: true; url: string; key: string }
  | { ok: false; reason: 'bad-url' | 'short-key' };

// Checks the link and key typed in the panel. Pure.
export function validateCredentials(rawUrl: string, rawKey: string): Validation {
  const url = normalizeLink(rawUrl);
  if (!url) return { ok: false, reason: 'bad-url' };
  const key = String(rawKey || '').trim();
  if (key.length < MIN_KEY_LENGTH) return { ok: false, reason: 'short-key' };
  return { ok: true, url: url, key: key };
}
