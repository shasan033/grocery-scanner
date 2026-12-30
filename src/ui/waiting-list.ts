// The items waiting for a date, as buttons above the chips. Tapping one opens the date choice for it.
// It subscribes to the add flow and sends the choice back to it.
import type { AddCommands, AddEvent, AddEvents, CurrentView, WaitingView } from '../shared/add-contract.js';

export class WaitingList {
  constructor(private readonly el: HTMLElement, private readonly flow: AddCommands & AddEvents) {
    flow.subscribe(e => this.onEvent(e));
  }

  private waiting: WaitingView[] = [];
  private current: CurrentView | null = null;

  private onEvent(e: AddEvent): void {
    if (e.type === 'waiting') { this.waiting = e.items; this.render(); }
    if (e.type === 'current') { this.current = e.view; this.render(); }
  }

  private render(): void {
    const el = this.el;
    el.innerHTML = '';
    const items = this.waiting;
    // The item on the camera while its date is missing can be dropped, so it is not added.
    const current = this.current && this.current.needsDate ? this.current : null;
    el.classList.toggle('hidden', items.length === 0 && current === null);
    if (current) {
      const b = document.createElement('button');
      b.textContent = 'Cancel: ' + current.name.slice(0, 24);
      b.addEventListener('click', () => this.flow.cancel());
      el.appendChild(b);
    }
    for (const item of items) {
      const b = document.createElement('button');
      b.textContent = 'Needs date: ' + item.name.slice(0, 24);
      b.addEventListener('click', () => this.flow.chooseWaiting(item.code));
      el.appendChild(b);
    }
  }
}
