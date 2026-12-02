/**
 * Tracks everything a feature sets up (listeners, observers, timers, cleanup
 * callbacks) so it can all be undone in one call.
 *
 * This is what lets the popup switch a feature on or off, or change one of its
 * settings, without the page being reloaded: the feature is disposed and then
 * started again with the new settings.
 *
 * Once disposed, a Lifecycle ignores new registrations, so an `await` that
 * finishes after `dispose()` can never leave a listener or observer behind.
 */
export class Lifecycle {
  constructor() {
    this._cleanups = [];
    this._timeouts = new Set();
    this._intervals = new Set();
    this.disposed = false;
  }

  /** Runs `fn` on dispose (immediately when already disposed). */
  onDispose(fn) {
    if (this.disposed) {
      try {
        fn();
      } catch {
        /* ignore */
      }
      return fn;
    }
    this._cleanups.push(fn);
    return fn;
  }

  listen(target, type, handler, options) {
    if (this.disposed || !target) return;
    target.addEventListener(type, handler, options);
    this._cleanups.push(() => target.removeEventListener(type, handler, options));
  }

  /** A MutationObserver that is disconnected on dispose. */
  observe(target, options, callback) {
    const observer = new MutationObserver(callback);
    if (this.disposed || !target) return observer;
    observer.observe(target, options);
    this._cleanups.push(() => observer.disconnect());
    return observer;
  }

  timeout(fn, ms) {
    if (this.disposed) return 0;
    const id = setTimeout(() => {
      this._timeouts.delete(id);
      fn();
    }, ms);
    this._timeouts.add(id);
    return id;
  }

  clearTimeout(id) {
    clearTimeout(id);
    this._timeouts.delete(id);
  }

  interval(fn, ms) {
    if (this.disposed) return 0;
    const id = setInterval(fn, ms);
    this._intervals.add(id);
    return id;
  }

  clearInterval(id) {
    clearInterval(id);
    this._intervals.delete(id);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const id of this._timeouts) clearTimeout(id);
    for (const id of this._intervals) clearInterval(id);
    this._timeouts.clear();
    this._intervals.clear();
    const cleanups = this._cleanups.splice(0).reverse();
    for (const fn of cleanups) {
      try {
        fn();
      } catch (err) {
        console.error("[animepahe-enhancer] cleanup failed:", err);
      }
    }
  }
}
