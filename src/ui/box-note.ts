// Labels the barcode box in the camera view with what the current hands-free item still needs.
// The label goes to the scanner through a function passed in, so this piece never touches the camera.
import type { AddEvent, AddEvents, CurrentView } from '../shared/add-contract.js';

export interface BoxLabel { code: string; text: string }

export class BoxNote {
  constructor(flow: AddEvents, private readonly show: (label: BoxLabel | null) => void) {
    flow.subscribe(e => this.onEvent(e));
  }

  private onEvent(e: AddEvent): void {
    if (e.type !== 'current') return;
    this.show(e.view ? { code: e.view.code, text: labelText(e.view) } : null);
  }
}

function labelText(v: CurrentView): string {
  return v.needsDate ? 'need date' : 'ready';
}
