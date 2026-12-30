// The one Add button. It subscribes to the add flow and draws its own state; it sends presses and releases back to the flow.
// Holding it reads the printed date; letting go saves the item (or opens the date choice when no date was read).
// Five things can show on it, in this order of priority:
//   1. the expiry chooser is open ("Choose a date above"),
//   2. a date is being read while Add is held ("Aim at the date", then the date read),
//   3. a request is in progress or just finished (flash: pending, ok, fail),
//   4. the target barcode.
// A flash stays on the button even when the barcode leaves the view.
import type { AddCommands, AddEvent, AddEvents, SaveFailure, TargetView } from '../shared/add-contract.js';

export type FlashKind = 'pending' | 'ok' | 'fail';

export class AddButton {
  private base = { enabled: false, text: 'Add' };
  private waiting: string | null = null;   // text while the chooser is open
  private scanning: { date: string | null } | null = null;
  private flashState: { kind: FlashKind; text: string; id: number } | null = null;
  private seq = 0;

  constructor(private readonly el: HTMLButtonElement, private readonly flow: AddCommands & AddEvents) {
    el.addEventListener('pointerdown', e => { e.preventDefault(); flow.pressAdd(); });
    el.addEventListener('pointerup', () => { void flow.releaseAdd(); });
    el.addEventListener('pointercancel', () => flow.abandonAdd());
    // Keyboard: Enter or Space holds, releasing the key lets go.
    el.addEventListener('keydown', e => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) flow.pressAdd(); });
    el.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') void flow.releaseAdd(); });
    flow.subscribe(e => this.onEvent(e));
  }

  private onEvent(e: AddEvent): void {
    switch (e.type) {
      case 'target': this.base = targetButton(e.view); this.render(); return;
      case 'scan-started': this.scanning = { date: null }; this.render(); return;
      case 'scan-read': if (this.scanning) this.scanning.date = e.date; this.render(); return;
      case 'scan-ended': this.scanning = null; this.render(); return;
      case 'chooser-opened': this.waiting = 'Choose a date above'; this.render(); return;
      case 'chooser-closed': this.waiting = null; this.render(); return;
      case 'refused': this.flash('fail', 'Already added: ' + e.name.slice(0, 26), 2000); return;
      case 'saving': this.flash('pending', 'Adding... ' + e.name.slice(0, 26), 0); return;
      case 'saved': this.flash('ok', '✓ ' + e.name.slice(0, 26), 1000); return;
      case 'save-failed': this.flash('fail', '✕ ' + failureText(e.failure), 4000); return;
      case 'needs-settings': return;   // the notice shows it; the button needs no change
      case 'current': case 'waiting': case 'hands-free': return;   // hands-free: the hint and the waiting list show these
      default: return e satisfies never;
    }
  }

  // ms = 0 keeps the flash until the next one.
  private flash(kind: FlashKind, text: string, ms: number): void {
    const id = ++this.seq;
    this.flashState = { kind: kind, text: text, id: id };
    this.render();
    if (ms) {
      setTimeout(() => {
        if (this.flashState && this.flashState.id === id) { this.flashState = null; this.render(); }
      }, ms);
    }
  }

  private render(): void {
    const el = this.el;
    el.classList.remove('pending', 'ok', 'fail', 'scanning');
    if (this.waiting !== null) { el.disabled = true; el.textContent = this.waiting; return; }
    if (this.scanning) {
      el.classList.add('scanning');
      el.textContent = this.scanning.date ? 'Date ' + this.scanning.date + ': let go to add' : 'Aim at the date...';
      el.disabled = false;   // the press must stay live until it is released
      return;
    }
    if (this.flashState) {
      el.classList.add(this.flashState.kind);
      el.textContent = this.flashState.text;
      el.disabled = false;   // a press always starts a new add, so the next item can be taken while one saves
      return;
    }
    el.disabled = !this.base.enabled;
    el.textContent = this.base.text;
  }
}

// The button's words and enabled state for the barcode in view.
function targetButton(view: TargetView): { enabled: boolean; text: string } {
  if (view.kind === 'found') return { enabled: true, text: 'Add: ' + view.name.slice(0, 28) };
  if (view.kind === 'missing') return { enabled: false, text: 'Not in database' };
  if (view.kind === 'loading') return { enabled: false, text: 'Looking up...' };
  return { enabled: false, text: 'Add' };
}

// What a failed save says to the person.
function failureText(f: SaveFailure): string {
  if (f.reason === 'forbidden') return 'Key is wrong';
  if (f.reason === 'network') return 'No connection';
  if (f.reason === 'no-credentials') return 'Set the link and key first';
  if (f.reason === 'unconfirmed') return 'Not sure it saved. Check the sheet.';
  return f.detail || 'Not added';
}
