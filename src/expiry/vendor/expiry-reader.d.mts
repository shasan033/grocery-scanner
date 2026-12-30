// Types for expiry-reader.mjs, the reader package (expiry-reader-v1). The module is used as delivered.
export interface ReaderImage { data: Uint8ClampedArray; width: number; height: number }
export interface ReadResult {
  // yyyy-mm-dd, yyyy-mm (no day printed), mm-dd (no year printed), or null.
  date: string | null;
  reason: string;
  lines: { text: string; sure: number; box: unknown }[];
  ms: unknown;
}
export interface ExpiryReaderModule {
  read(image: ReaderImage, options?: { today?: Date }): Promise<ReadResult>;
  close(): Promise<void>;
}
export function createExpiryReader(options: {
  ort: unknown;
  base?: string;
  load?: (name: string) => Promise<Uint8Array>;
  providers?: string[];
  threads?: number;
}): Promise<ExpiryReaderModule>;
