// Public entry point of settings. Owns the saved link and key on this phone.
import type { Credentials, CredentialStore } from './types.js';

export type { Credentials, CredentialStore, StoredValues, TestResult, Validation } from './types.js';
export { validateCredentials } from './credentials.js';
export { LocalStorageStore } from './storage.js';
export { SettingsPanel } from './panel.js';

export class ConnectionSettings {
  constructor(private readonly store: CredentialStore) {}

  // The saved values, or null when either is missing.
  get(): Credentials | null {
    const s = this.store.read();
    return s.url && s.key ? { url: s.url, key: s.key } : null;
  }
}
