// Public entry point of settings. Owns the saved link and key on this phone.
import { readStored, writeStored } from './storage.js';

export { validateCredentials } from './credentials.js';
export { createSettingsPanel } from './panel.js';

// The saved { url, key }, or null when either is missing.
export function getCredentials() {
  const s = readStored();
  return s.url && s.key ? { url: s.url, key: s.key } : null;
}

// Stores values that were already validated.
export function saveCredentials(url, key) {
  writeStored(url, key);
  return { ok: true };
}
