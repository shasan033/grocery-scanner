// Messages between the page and the reader worker. Types only, shared by both sides.

export interface ReadRequest {
  type: 'read';
  id: number;
  width: number;
  height: number;
  // The RGBA pixels. Sent by transfer, so the page does not keep a copy.
  buffer: ArrayBuffer;
  // The scan date in milliseconds. The date rules use it to settle unclear dates.
  today: number;
}

export type ReadReply =
  | { type: 'result'; id: number; date: string | null; reason: string }
  | { type: 'error'; id: number; message: string };
