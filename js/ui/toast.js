// A short message over the camera view.
export function createToast(el) {
  let timer = null;
  return {
    show(text, ms) {
      el.textContent = text;
      el.style.display = 'block';
      clearTimeout(timer);
      timer = setTimeout(() => { el.style.display = 'none'; }, ms || 2500);
    }
  };
}
