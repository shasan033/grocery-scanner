// What the barcode reader reports for one code in a frame. Pure.
export interface Box { x: number; y: number; width: number; height: number }
export interface Detection { rawValue: string; boundingBox: Box }
