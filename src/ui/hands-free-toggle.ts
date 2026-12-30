// The hands-free switch in the top bar. It shows the state the add flow reports and asks the flow to change it.
import type { AddCommands, AddEvent, AddEvents } from '../shared/add-contract.js';

export class HandsFreeToggle {
  constructor(private readonly el: HTMLButtonElement, private readonly flow: AddCommands & AddEvents) {
    el.addEventListener('click', () => this.flow.setHandsFree(!this.on));
    flow.subscribe(e => this.onEvent(e));
  }

  private on = false;

  private onEvent(e: AddEvent): void {
    if (e.type !== 'hands-free') return;
    this.on = e.on;
    this.el.textContent = e.on ? 'Hands-free: on' : 'Hands-free: off';
    this.el.classList.toggle('on', e.on);
  }
}
