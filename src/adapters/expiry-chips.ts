import { chipOptions } from '../inventory/index.js';

export interface ExpiryChipsHandlers {
  onChoose(expiry: string): void;   // yyyy-mm-dd, or '' for no date
  onCancel(): void;
}

// The date chooser: one row of large chips above the Add button.
export class ExpiryChips {
  constructor(private readonly el: HTMLElement, private readonly handlers: ExpiryChipsHandlers) {}

  open(title: string, codeExpiry: string): void {
    const el = this.el;
    el.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'title';
    head.textContent = title;
    el.appendChild(head);

    for (const o of chipOptions(codeExpiry)) {
      if (o.kind === 'cancel') {
        el.appendChild(this.chip(o.label, o.cls, () => this.handlers.onCancel()));
      } else if (o.kind === 'pick') {
        const input = document.createElement('input');
        input.type = 'date';
        input.id = 'pickDate';
        input.className = 'hidden';
        input.addEventListener('change', () => { if (input.value) this.handlers.onChoose(input.value); });
        el.appendChild(this.chip(o.label, o.cls, () => {
          input.classList.remove('hidden');
          if (input.showPicker) input.showPicker(); else input.focus();
        }));
        el.appendChild(input);
      } else {
        const value = o.value;
        el.appendChild(this.chip(o.label, o.cls, () => this.handlers.onChoose(value)));
      }
    }
    el.classList.remove('hidden');
  }

  close(): void {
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
