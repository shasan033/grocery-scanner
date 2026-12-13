// Request and reply handling for the Apps Script API. Pure.
export const API_VERSION = 1;

// The body of one request. With no item it is a connection check and writes nothing.
export function buildBody(key, item) {
  return JSON.stringify({ v: API_VERSION, key: key, item: item });   // undefined item is left out
}

// Reads a reply as an object, or returns null when it is not JSON.
export function parseReply(text) {
  try {
    const data = JSON.parse(text);
    return data && typeof data === 'object' ? data : null;
  } catch (e) {
    return null;
  }
}
