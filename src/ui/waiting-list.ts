// The items waiting for a date, as buttons above the chips. Tapping one opens the date choice for it.
// It subscribes to the add flow and sends the choice back to it.
import type { AddCommands, AddEvent, AddEvents, WaitingView } from '../shared/add-contract.js';

export class WaitingList {
  constructor(private readonly el: HTMLElement, private readonly flow: AddCommands & AddEvents) {
    flow.subscribe(e => this.onEvent(e));
  }

  private onEvent(e: AddEvent): void {
    if (e.type === 'waiting') this.render(e.items);
  }

  private render(items: WaitingView[]): void {
    const el = this.el;
    el.innerHTML = '';
    el.classList.toggle('hidden', items.length === 0);
    for (const item of items) {
      const b = document.createElement('button');
      b.textContent = 'Needs date: ' + item.name.slice(0, 24);
      b.addEventListener('click', () => this.flow.chooseWaiting(item.code));
      el.appendChild(b);
    }
  }
}
