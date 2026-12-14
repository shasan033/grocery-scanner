export interface Credentials { url: string; key: string }
export interface StoredValues { url: string; key: string }

// The saved values on this phone. The real one is LocalStorageStore; tests pass a memory store.
export interface CredentialStore {
  read(): StoredValues;
  write(url: string, key: string): void;
}

export type Validation =
  | { ok: true; url: string; key: string }
  | { ok: false; reason: 'bad-url' | 'short-key' };

// Outcome of a connection test, as the settings panel needs it. sheet-api's result is assignable to this.
export type TestResult =
  | { ok: true }
  | { ok: false; reason: 'no-credentials' }
  | { ok: false; reason: 'network'; detail: string }
  | { ok: false; reason: 'forbidden' }
  | { ok: false; reason: 'not-api'; status: number; detail: string }
  | { ok: false; reason: 'server'; detail: string };
