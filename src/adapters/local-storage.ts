import type { CredentialStore, StoredValues } from '../access/index.js';

// The only place that reads or writes the saved link and key. Same keys as before, so saved phones keep working.
const URL_KEY = 'apiBase';
const KEY_KEY = 'apiKey';

export class LocalStorageStore implements CredentialStore {
  read(): StoredValues {
    return { url: localStorage.getItem(URL_KEY) || '', key: localStorage.getItem(KEY_KEY) || '' };
  }

  write(url: string, key: string): void {
    localStorage.setItem(URL_KEY, url);
    localStorage.setItem(KEY_KEY, key);
  }
}
