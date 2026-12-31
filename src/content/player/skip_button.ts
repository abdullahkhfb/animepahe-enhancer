/**
 * @fileoverview The "Skip Intro" button over the video. It moves into the
 * fullscreen element so it stays visible there.
 */

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const VISIBLE_CLASS = 'is-visible';

export class SkipButton {
  private readonly button = document.createElement('button');
  private readonly label = document.createElement('span');
  private hideTimer?: ReturnType<typeof setTimeout>;

  constructor(onClick: () => void, extraClass = '') {
    const icon = document.createElementNS(SVG_NAMESPACE, 'svg');
    const path = document.createElementNS(SVG_NAMESPACE, 'path');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('class', 'ape-skip-icon');
    icon.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', 'M5 5l10 7-10 7zM18 5h2v14h-2z');
    path.setAttribute('fill', 'currentColor');
    icon.append(path);

    this.button.type = 'button';
    this.button.className = `ape-skip-button ${extraClass}`.trim();
    this.button.append(icon, this.label);
    this.button.addEventListener('click', onClick);
    document.body.append(this.button);
    document.addEventListener('fullscreenchange', () => {
      (document.fullscreenElement ?? document.body).append(this.button);
    });
  }

  get isVisible(): boolean {
    return this.button.classList.contains(VISIBLE_CLASS);
  }

  /** Shows the button, hiding it again after `autoHideMs` if that isn't 0. */
  show(label: string, autoHideMs: number): void {
    this.label.textContent = label;
    this.button.classList.add(VISIBLE_CLASS);
    clearTimeout(this.hideTimer);
    if (autoHideMs > 0) {
      this.hideTimer = setTimeout(() => this.hide(), autoHideMs);
    }
  }

  hide(): void {
    clearTimeout(this.hideTimer);
    this.button.classList.remove(VISIBLE_CLASS);
  }
}
