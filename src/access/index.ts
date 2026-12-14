// Public entry point of the access context: the saved link and key, and checking them.
export { ConnectionSettings } from './application/connection-settings.js';
export type { CredentialStore, StoredValues } from './application/ports.js';
export { normalizeLink } from './domain/link.js';
export { validateCredentials, MIN_KEY_LENGTH } from './domain/credentials.js';
export type { Credentials, Validation } from './domain/credentials.js';
