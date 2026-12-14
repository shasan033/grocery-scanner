// A short message over the camera view.
export class Toast {
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly el: HTMLElement) {}

  show(text: string, ms = 2500): void {
    this.el.textContent = text;
    this.el.style.display = 'block';
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.el.style.display = 'none'; }, ms);
  }
}
