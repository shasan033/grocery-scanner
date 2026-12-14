export interface StoredValues { url: string; key: string }

// The saved values on this phone. The real one is LocalStorageStore; tests pass a memory store.
export interface CredentialStore {
  read(): StoredValues;
  write(url: string, key: string): void;
}
