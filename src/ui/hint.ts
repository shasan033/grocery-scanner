// The line under the camera view. It shows what the add flow says about the barcode in view, or a scanner status.
import type { AddEvent, AddEvents, CurrentView, TargetView } from '../shared/add-contract.js';

// The current hands-free item, when there is one, is shown in place of the barcode and the scanner status.
export class Hint {
  private status = 'Starting camera...';
  private target: string | null = null;
  private current: string | null = null;

  constructor(private readonly el: HTMLElement, flow: AddEvents) {
    flow.subscribe(e => this.onEvent(e));
  }

  set(text: string): void {
    this.status = text;
    this.render();
  }

  private onEvent(e: AddEvent): void {
    if (e.type === 'target') { this.target = hintText(e.view); this.render(); }
    if (e.type === 'current') { this.current = e.view ? currentText(e.view) : null; this.render(); }
  }

  private render(): void {
    this.el.textContent = this.current ?? this.target ?? this.status;
  }
}

function currentText(v: CurrentView): string {
  return v.needsDate
    ? v.name + ': need the date. Aim at it, or hold Add.'
    : v.name + ': ready. Move to the next item to add it.';
}

function hintText(view: TargetView): string {
  if (view.kind === 'none') return 'Point the camera at a barcode.';
  if (view.kind === 'loading') return view.code;
  if (view.kind === 'missing') return view.code + ' is not in the database.';
  return view.brand ? view.brand + ' · ' + view.code : view.code;
}
