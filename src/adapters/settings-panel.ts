// The settings panel: link and key, Test and Save. Results appear inside the panel.
import { validateCredentials } from '../access/index.js';
import type { Credentials, StoredValues } from '../access/index.js';
import type { ConnectionResult } from '../inventory/index.js';
import { byId } from './dom.js';

const BAD_URL = 'The link must look like https://script.google.com/macros/s/.../exec (the account part, such as /u/2/, is fine).';
const SHORT_KEY = 'The key must be 16 characters or more.';

export interface SettingsPanelDeps {
  settings: { read(): StoredValues; save(url: string, key: string): void };
  testConnection: (c: Credentials) => Promise<ConnectionResult>;
}

type FailedTest = Exclude<ConnectionResult, { ok: true }>;

// Turns a failed connection test into the words shown to the person.
function describe(r: FailedTest): string {
  switch (r.reason) {
    case 'forbidden': return 'Key is wrong.';
    case 'network': return 'No reply from the link (' + r.detail + '). Check it ends in /exec and is the deployed web app.';
    case 'not-api': return 'The link answered, but not with the API (HTTP ' + r.status + '): ' + r.detail;
    case 'server': return 'Server said: ' + r.detail;
    default: return 'Server said: unknown';
  }
}

export class SettingsPanel {
  private readonly urlEl = byId<HTMLInputElement>('setupUrl');
  private readonly keyEl = byId<HTMLInputElement>('setupKey');
  private readonly msg = byId('panelMsg');
  private readonly saveBtn = byId<HTMLButtonElement>('saveBtn');

  constructor(private readonly el: HTMLElement, private readonly deps: SettingsPanelDeps) {
    byId<HTMLInputElement>('showKey').addEventListener('change', () => {
      this.keyEl.type = byId<HTMLInputElement>('showKey').checked ? 'text' : 'password';
    });
    byId('closeBtn').addEventListener('click', () => this.close());
    byId('testBtn').addEventListener('click', () => { void this.runTest(); });
    this.saveBtn.addEventListener('click', () => { void this.save(); });
  }

  open(): void {
    const s = this.deps.settings.read();
    this.urlEl.value = s.url;
    this.keyEl.value = s.key;
    this.msg.style.display = 'none';
    this.el.style.display = 'block';
  }

  close(): void {
    this.el.style.display = 'none';
  }

  private status(text: string, kind: 'ok' | 'bad' | 'busy'): void {
    this.msg.textContent = text;
    this.msg.style.display = 'block';
    this.msg.style.background = kind === 'ok' ? '#1e4620' : (kind === 'busy' ? '#333' : '#5c1d1d');
  }

  // Validates the inputs and tests the connection. Returns the cleaned values when it works, else null.
  private async runTest(): Promise<{ url: string; key: string } | null> {
    const v = validateCredentials(this.urlEl.value, this.keyEl.value);
    if (!v.ok) {
      this.status(v.reason === 'bad-url' ? BAD_URL : SHORT_KEY, 'bad');
      return null;
    }
    this.urlEl.value = v.url;   // show the cleaned link
    this.status('Testing connection...', 'busy');
    const r = await this.deps.testConnection({ url: v.url, key: v.key });
    if (r.ok) {
      this.status('Connected.', 'ok');
      return { url: v.url, key: v.key };
    }
    this.status(describe(r), 'bad');
    return null;
  }

  // Saving tests first, and stores the values only when the test passes.
  private async save(): Promise<void> {
    this.saveBtn.disabled = true;
    const v = await this.runTest();
    this.saveBtn.disabled = false;
    if (!v) return;
    this.deps.settings.save(v.url, v.key);
    this.status('Connected. Saved on this phone. Closing...', 'ok');
    setTimeout(() => this.close(), 1200);
  }
}
