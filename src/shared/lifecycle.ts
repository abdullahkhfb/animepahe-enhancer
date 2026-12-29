/**
 * @fileoverview Tracks what a feature sets up, so turning it off or changing
 * its settings undoes everything without reloading the page. After `dispose`,
 * new registrations are ignored, so late `await`s can't leave anything behind.
 */

export class Lifecycle {
  private readonly cleanups: Array<() => void> = [];
  private isDisposed = false;

  get disposed(): boolean {
    return this.isDisposed;
  }

  /** Runs `cleanup` on dispose, or at once if already disposed. */
  onDispose(cleanup: () => void): void {
    if (this.isDisposed) cleanup();
    else this.cleanups.push(cleanup);
  }

  listen(
    target: EventTarget,
    type: string,
    handler: (event: Event) => void,
    capture = false,
  ): void {
    if (this.isDisposed) return;
    target.addEventListener(type, handler, capture);
    this.onDispose(() => target.removeEventListener(type, handler, capture));
  }

  observe(
    target: Node,
    options: MutationObserverInit,
    callback: MutationCallback,
  ): void {
    if (this.isDisposed) return;
    const observer = new MutationObserver(callback);
    observer.observe(target, options);
    this.onDispose(() => observer.disconnect());
  }

  timeout(callback: () => void, ms: number): void {
    if (this.isDisposed) return;
    const id = setTimeout(callback, ms);
    this.onDispose(() => clearTimeout(id));
  }

  interval(callback: () => void, ms: number): void {
    if (this.isDisposed) return;
    const id = setInterval(callback, ms);
    this.onDispose(() => clearInterval(id));
  }

  dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    for (const cleanup of this.cleanups.splice(0).reverse()) {
      try {
        cleanup();
      } catch (error) {
        console.error('[animepahe-enhancer] Cleanup failed:', error);
      }
    }
  }
}
