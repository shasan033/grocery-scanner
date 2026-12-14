import type { Credentials } from '../domain/credentials.js';
import type { CredentialStore, StoredValues } from './ports.js';

// Owns the saved link and key on this phone.
export class ConnectionSettings {
  constructor(private readonly store: CredentialStore) {}

  // The saved values as they are, possibly empty. For prefilling the panel.
  read(): StoredValues {
    return this.store.read();
  }

  // The saved values, or null when either is missing.
  get(): Credentials | null {
    const s = this.store.read();
    return s.url && s.key ? { url: s.url, key: s.key } : null;
  }

  save(url: string, key: string): void {
    this.store.write(url, key);
  }
}
