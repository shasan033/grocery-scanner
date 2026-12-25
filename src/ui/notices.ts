// Short messages over the camera view that the add flow asks for. Showing the message and opening the settings are the page's job, so both are passed in as plain functions.
import type { AddEvent, AddEvents } from '../shared/add-contract.js';

export class Notices {
  constructor(
    private readonly show: (text: string, ms: number) => void,
    flow: AddEvents,
    private readonly openSettings: () => void
  ) {
    flow.subscribe(e => this.onEvent(e));
  }

  private onEvent(e: AddEvent): void {
    if (e.type !== 'needs-settings') return;
    this.openSettings();
    this.show('Set the link and key first.', e.at === 'start' ? 4000 : 3000);
  }
}
