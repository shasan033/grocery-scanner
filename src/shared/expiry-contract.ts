// The contract for reading a printed expiry date from camera frames.
// Types only. The add flow depends on this; the reader that fills it is chosen where the page is assembled (main.ts),
// so the method behind it can change without touching the add flow.

// One picture from the camera, as RGBA pixels, top row first.
export interface Frame {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

// The date the reader found in one frame, as yyyy-mm-dd, or null when the frame shows no readable date.
export interface DateReading {
  date: string;
}

export interface ExpiryReader {
  read(frame: Frame): Promise<DateReading | null>;
}
