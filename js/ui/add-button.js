// The one Add button. Four things can show on it, in this order of priority:
//   1. the expiry chooser is open ("Choose a date above"),
//   2. a request is in progress or just finished (flash: pending, ok, fail),
//   3. the target barcode (set with setTarget).
// A flash stays on the button even when the barcode leaves the view.

export function createAddButton(el, { onPress }) {
  let base = { enabled: false, text: 'Add' };
  let waiting = null;   // text while the chooser is open
  let flash = null;     // { kind, text, id }
  let seq = 0;

  el.addEventListener('click', () => onPress());

  function render() {
    el.classList.remove('pending', 'ok', 'fail');
    if (waiting !== null) { el.disabled = true; el.textContent = waiting; return; }
    if (flash) {
      el.classList.add(flash.kind);
      el.textContent = flash.text;
      el.disabled = false;   // a tap always starts a new add, so the next item can be taken while one saves
      return;
    }
    el.disabled = !base.enabled;
    el.textContent = base.text;
  }

  return {
    // view: { enabled, text }
    setTarget(view) { base = view; render(); },
    // text to show while the chooser is open, or null to clear it
    setWaiting(text) { waiting = text; render(); },
    // kind: 'pending' | 'ok' | 'fail'. ms = 0 keeps it until the next flash.
    flash(kind, text, ms) {
      const id = ++seq;
      flash = { kind: kind, text: text, id: id };
      render();
      if (ms) {
        setTimeout(() => {
          if (flash && flash.id === id) { flash = null; render(); }
        }, ms);
      }
    }
  };
}
