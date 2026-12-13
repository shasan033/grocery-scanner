// One POST to the Apps Script API. Sent as text/plain so the browser needs no preflight.
// Returns { ok: true, status, text } or { ok: false, detail } when there was no reply.
export async function post(url, body) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain' },
      body: body
    });
    return { ok: true, status: res.status, text: await res.text() };
  } catch (e) {
    return { ok: false, detail: e.message };
  }
}
