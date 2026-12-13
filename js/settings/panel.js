// The settings panel: link and key, Test and Save. Results appear inside the panel.
// Browser code. The connection test is passed in by the caller.
import { readStored, writeStored } from './storage.js';
import { validateCredentials } from './credentials.js';

const BAD_URL = 'The link must look like https://script.google.com/macros/s/.../exec (the account part, such as /u/2/, is fine).';
const SHORT_KEY = 'The key must be 16 characters or more.';

// Turns a sheet-api connection outcome into the words shown to the person.
function describe(r) {
  if (r.reason === 'forbidden') return 'Key is wrong.';
  if (r.reason === 'network') return 'No reply from the link (' + r.detail + '). Check it ends in /exec and is the deployed web app.';
  if (r.reason === 'not-api') return 'The link answered, but not with the API (HTTP ' + r.status + '): ' + r.detail;
  if (r.reason === 'server') return 'Server said: ' + r.detail;
  return 'Server said: unknown';
}

// testConnection({ url, key }) resolves to a sheet-api outcome: { ok: true } or { ok: false, reason, ... }.
export function createSettingsPanel(el, { testConnection }) {
  const urlEl = document.getElementById('setupUrl');
  const keyEl = document.getElementById('setupKey');
  const showKey = document.getElementById('showKey');
  const msg = document.getElementById('panelMsg');
  const saveBtn = document.getElementById('saveBtn');

  function status(text, kind) {
    msg.textContent = text;
    msg.style.display = 'block';
    msg.style.background = kind === 'ok' ? '#1e4620' : (kind === 'busy' ? '#333' : '#5c1d1d');
  }

  function open() {
    const s = readStored();
    urlEl.value = s.url;
    keyEl.value = s.key;
    msg.style.display = 'none';
    el.style.display = 'block';
  }

  function close() { el.style.display = 'none'; }

  // Validates the inputs and tests the connection. Returns the cleaned { url, key } when it works, else null.
  async function runTest() {
    const v = validateCredentials(urlEl.value, keyEl.value);
    if (!v.ok) {
      status(v.reason === 'bad-url' ? BAD_URL : SHORT_KEY, 'bad');
      return null;
    }
    urlEl.value = v.url;   // show the cleaned link
    status('Testing connection...', 'busy');
    const r = await testConnection({ url: v.url, key: v.key });
    status(r.ok ? 'Connected.' : describe(r), r.ok ? 'ok' : 'bad');
    return r.ok ? v : null;
  }

  // Saving tests first, and stores the values only when the test passes.
  async function save() {
    saveBtn.disabled = true;
    const v = await runTest();
    saveBtn.disabled = false;
    if (!v) return;
    writeStored(v.url, v.key);
    status('Connected. Saved on this phone. Closing...', 'ok');
    setTimeout(close, 1200);
  }

  showKey.addEventListener('change', () => { keyEl.type = showKey.checked ? 'text' : 'password'; });
  document.getElementById('closeBtn').addEventListener('click', close);
  document.getElementById('testBtn').addEventListener('click', () => { runTest(); });
  saveBtn.addEventListener('click', save);

  return { open, close };
}
