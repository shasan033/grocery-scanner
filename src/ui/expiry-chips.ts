import { chipOptions } from './expiry-options.js';
import type { AddCommands, AddEvent, AddEvents } from '../shared/add-contract.js';

// The date chooser: one row of large chips above the Add button. It subscribes to the add flow and sends the chosen date back.
export class ExpiryChips {
  constructor(private readonly el: HTMLElement, private readonly flow: AddCommands & AddEvents) {
    flow.subscribe(e => this.onEvent(e));
  }

  private onEvent(e: AddEvent): void {
    switch (e.type) {
      case 'chooser-opened': this.open('Best before? ' + e.name.slice(0, 30), e.codeExpiry); return;
      case 'chooser-closed': this.close(); return;
      default: return;   // the other events are for other pieces
    }
  }

  private open(title: string, codeExpiry: string): void {
    const el = this.el;
    el.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'title';
    head.textContent = title;
    el.appendChild(head);

    for (const o of chipOptions(codeExpiry)) {
      if (o.kind === 'cancel') {
        el.appendChild(this.chip(o.label, o.cls, () => this.flow.cancel()));
      } else if (o.kind === 'pick') {
        const input = document.createElement('input');
        input.type = 'date';
        input.id = 'pickDate';
        input.className = 'hidden';
        input.addEventListener('change', () => { if (input.value) this.flow.chooseDate(input.value); });
        el.appendChild(this.chip(o.label, o.cls, () => {
          input.classList.remove('hidden');
          if (input.showPicker) input.showPicker(); else input.focus();
        }));
        el.appendChild(input);
      } else {
        const value = o.value;
        el.appendChild(this.chip(o.label, o.cls, () => this.flow.chooseDate(value)));
      }
    }
    el.classList.remove('hidden');
  }

  private close(): void {
    this.el.classList.add('hidden');
  }

  private chip(text: string, cls: string, fn: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = text;
    if (cls) b.className = cls;
    b.addEventListener('click', fn);
    return b;
  }
}
