// The line under the camera view. It shows what the add flow says about the barcode in view, or a scanner status.
import type { AddEvent, AddEvents, TargetView } from '../shared/add-contract.js';

export class Hint {
  constructor(private readonly el: HTMLElement, flow: AddEvents) {
    flow.subscribe(e => this.onEvent(e));
  }

  set(text: string): void {
    this.el.textContent = text;
  }

  private onEvent(e: AddEvent): void {
    if (e.type === 'target') this.set(hintText(e.view));
  }
}

function hintText(view: TargetView): string {
  if (view.kind === 'none') return 'Point the camera at a barcode.';
  if (view.kind === 'loading') return view.code;
  if (view.kind === 'missing') return view.code + ' is not in the database.';
  return view.brand ? view.brand + ' · ' + view.code : view.code;
}
