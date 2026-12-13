// The only place that reads or writes the saved link and key. Same keys as before, so saved phones keep working.
const URL_KEY = 'apiBase';
const KEY_KEY = 'apiKey';

export function readStored() {
  return { url: localStorage.getItem(URL_KEY) || '', key: localStorage.getItem(KEY_KEY) || '' };
}

export function writeStored(url, key) {
  localStorage.setItem(URL_KEY, url);
  localStorage.setItem(KEY_KEY, key);
}
