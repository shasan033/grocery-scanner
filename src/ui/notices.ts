// Short messages over the camera view that the add flow asks for. Opening the settings is the page's job, so it is passed in.
import type { AddEvent, AddEvents } from '../shared/add-contract.js';
import type { Toast } from './toast.js';

export class Notices {
  constructor(private readonly toast: Toast, flow: AddEvents, private readonly openSettings: () => void) {
    flow.subscribe(e => this.onEvent(e));
  }

  private onEvent(e: AddEvent): void {
    if (e.type !== 'needs-settings') return;
    this.openSettings();
    this.toast.show('Set the link and key first.', e.at === 'start' ? 4000 : 3000);
  }
}
