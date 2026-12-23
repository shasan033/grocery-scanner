// The line under the camera view. It shows what the add flow says about the barcode in view, or a scanner status.
import type { AddEvent, AddEvents } from '../shared/add-contract.js';

export class Hint {
  constructor(private readonly el: HTMLElement, flow: AddEvents) {
    flow.subscribe(e => this.onEvent(e));
  }

  set(text: string): void {
    this.el.textContent = text;
  }

  private onEvent(e: AddEvent): void {
    if (e.type === 'target') this.set(e.view.hint);
  }
}
