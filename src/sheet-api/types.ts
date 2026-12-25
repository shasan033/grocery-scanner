export interface Credentials { url: string; key: string }

// Anything that can say which link and key to use. ConnectionSettings satisfies it.
export interface CredentialSource { get(): Credentials | null }

export interface Nutrition {
  kcal: number | null; fat: number | null; satFat: number | null; carbs: number | null;
  sugars: number | null; fiber: number | null; protein: number | null; salt: number | null;
}

// One item as the Apps Script API accepts it.
export interface ItemPayload {
  name: string;
  brand: string;
  barcode: string;
  quantity: number;
  unit: string;
  expiry: string;
  location: string;
  nutrition: Nutrition;
  notes: string;
}

export type TransportReply =
  | { kind: 'reply'; status: number; text: string }
  | { kind: 'failed'; detail: string };

// One POST. The real one is FetchTransport; tests pass a fake.
export interface Transport { post(url: string, body: string): Promise<TransportReply> }

export type TestResult =
  | { ok: true; ids: boolean }
  | { ok: false; reason: 'no-credentials' }
  | { ok: false; reason: 'network'; detail: string }
  | { ok: false; reason: 'forbidden' }
  | { ok: false; reason: 'not-api'; status: number; detail: string }
  | { ok: false; reason: 'server'; detail: string };

// 'unconfirmed': every try with the same id ended without a reply, so the item may or may not be in the sheet.
export type AddResult =
  | { ok: true }
  | { ok: false; reason: 'no-credentials' }
  | { ok: false; reason: 'network'; detail: string }
  | { ok: false; reason: 'unconfirmed' }
  | { ok: false; reason: 'forbidden' }
  | { ok: false; reason: 'rejected'; detail: string };
