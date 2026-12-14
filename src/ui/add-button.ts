// The one Add button. Four things can show on it, in this order of priority:
//   1. the expiry chooser is open ("Choose a date above"),
//   2. a request is in progress or just finished (flash: pending, ok, fail),
//   3. the target barcode (setTarget).
// A flash stays on the button even when the barcode leaves the view.

export interface ButtonView { enabled: boolean; text: string }
export type FlashKind = 'pending' | 'ok' | 'fail';

export class AddButton {
  private base: ButtonView = { enabled: false, text: 'Add' };
  private waiting: string | null = null;   // text while the chooser is open
  private flashState: { kind: FlashKind; text: string; id: number } | null = null;
  private seq = 0;

  constructor(private readonly el: HTMLButtonElement, onPress: () => void) {
    el.addEventListener('click', () => onPress());
  }

  setTarget(view: ButtonView): void {
    this.base = view;
    this.render();
  }

  // Text to show while the chooser is open, or null to clear it.
  setWaiting(text: string | null): void {
    this.waiting = text;
    this.render();
  }

  // ms = 0 keeps the flash until the next one.
  flash(kind: FlashKind, text: string, ms: number): void {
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
    el.classList.remove('pending', 'ok', 'fail');
    if (this.waiting !== null) { el.disabled = true; el.textContent = this.waiting; return; }
    if (this.flashState) {
      el.classList.add(this.flashState.kind);
      el.textContent = this.flashState.text;
      el.disabled = false;   // a tap always starts a new add, so the next item can be taken while one saves
      return;
    }
    el.disabled = !this.base.enabled;
    el.textContent = this.base.text;
  }
}
