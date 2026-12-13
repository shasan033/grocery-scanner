import { chipOptions } from './expiry-options.js';

// The date chooser: one row of large chips above the Add button.
// onChoose(yyyy-mm-dd or '') when a date is picked, onCancel() when Cancel is tapped.
export function createExpiryChips(el, { onChoose, onCancel }) {

  function chipButton(text, cls, fn) {
    const b = document.createElement('button');
    b.textContent = text;
    if (cls) b.className = cls;
    b.addEventListener('click', fn);
    return b;
  }

  return {
    open({ title, codeExpiry }) {
      el.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'title';
      head.textContent = title;
      el.appendChild(head);

      chipOptions(codeExpiry).forEach(o => {
        if (o.cancel) {
          el.appendChild(chipButton(o.label, o.cls, () => onCancel()));
          return;
        }
        if (o.pick) {
          const input = document.createElement('input');
          input.type = 'date';
          input.id = 'pickDate';
          input.className = 'hidden';
          input.addEventListener('change', () => { if (input.value) onChoose(input.value); });
          el.appendChild(chipButton(o.label, o.cls, () => {
            input.classList.remove('hidden');
            if (input.showPicker) input.showPicker(); else input.focus();
          }));
          el.appendChild(input);
          return;
        }
        el.appendChild(chipButton(o.label, o.cls, () => onChoose(o.value)));
      });

      el.classList.remove('hidden');
    },
    close() { el.classList.add('hidden'); }
  };
}
