/**
 * @fileoverview Spaces out requests to the site and backs off when it, or
 * Cloudflare in front of it, pushes back.
 */

/** A failed request. */
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** True if waiting and trying again may work. */
    readonly rateLimited = false,
    readonly retryAfterMs = 0,
  ) {
    super(message);
  }
}

/** Limits for a `RequestThrottler`. */
export interface ThrottlerOptions {
  minInterval: number;
  jitter: number;
  maxConcurrent: number;
  maxRetries: number;
  baseBackoff: number;
}

/** How one request is made. */
export interface RequestOptions {
  /** Jumps the queue. */
  priority?: boolean;
  maxRetries?: number;
  /** Sends no headers that would stop the browser cache from answering. */
  plain?: boolean;
}

interface Task {
  run: () => Promise<void>;
}

const DEFAULT_OPTIONS: ThrottlerOptions = {
  minInterval: 120,
  jitter: 50,
  maxConcurrent: 6,
  maxRetries: 4,
  baseBackoff: 3000,
};

const CHALLENGE_BODY =
  /cloudflare|checking your browser|just a moment|cf-browser-verification|error\s+1015/i;

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
}

function parseRetryAfter(header: string | null): number {
  if (!header) return 0;
  const seconds = Number(header);
  const ms = seconds > 0 ? seconds * 1000 : Date.parse(header) - Date.now();
  return Math.max(0, ms || 0);
}

/** Makes one request and returns the successful response. */
async function request(
  url: string,
  accept: string,
  plain: boolean,
): Promise<Response> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: plain
      ? {Accept: accept}
      : {
          Accept: accept,
          'X-Requested-With': 'XMLHttpRequest',
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
  });
  const {status} = response;
  if (status === 429 || status === 503 || status === 403) {
    // A 503 that isn't Cloudflare's is an ordinary server error.
    if (status === 503) {
      const body = await response.text().catch(() => '');
      if (!CHALLENGE_BODY.test(body)) {
        throw new RequestError('HTTP 503', status);
      }
    }
    const wait = parseRetryAfter(response.headers.get('retry-after'));
    throw new RequestError(`HTTP ${status}`, status, true, wait);
  }
  if (!response.ok) throw new RequestError(`HTTP ${status}`, status);
  return response;
}

/** Queues requests so the site isn't flooded. */
export class RequestThrottler {
  private options: ThrottlerOptions;
  private readonly queue: Task[] = [];
  private active = 0;
  private lastLaunch = 0;
  private backoffUntil = 0;
  private draining = false;

  constructor(options: Partial<ThrottlerOptions> = {}) {
    this.options = {...DEFAULT_OPTIONS, ...options};
  }

  updateOptions(options: Partial<ThrottlerOptions>): void {
    this.options = {...this.options, ...options};
  }

  /** Requests JSON. */
  fetchJson(url: string, options: RequestOptions = {}): Promise<unknown> {
    return this.enqueue(async () => {
      const response = await request(url, 'application/json', !!options.plain);
      const type = response.headers.get('content-type') ?? '';
      if (type.includes('json')) return response.json() as Promise<unknown>;
      // Cloudflare can answer 200 with its own page.
      const blocked = CHALLENGE_BODY.test(await response.text());
      throw new RequestError(
        `Expected JSON but got ${type}`,
        response.status,
        blocked,
      );
    }, options);
  }

  /** Requests a page's HTML. */
  fetchText(url: string, options: RequestOptions = {}): Promise<string> {
    return this.enqueue(async () => {
      const accept = 'text/html,*/*;q=0.9';
      return (await request(url, accept, !!options.plain)).text();
    }, options);
  }

  private enqueue<T>(
    attempt: () => Promise<T>,
    options: RequestOptions,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      let retries = 0;
      const task: Task = {
        run: async () => {
          try {
            resolve(await attempt());
          } catch (error) {
            const limit = options.maxRetries ?? this.options.maxRetries;
            if (
              error instanceof RequestError &&
              error.rateLimited &&
              retries < limit
            ) {
              const backoff = this.options.baseBackoff * 2 ** retries++;
              const delay = Math.max(
                error.retryAfterMs,
                backoff * (1 + Math.random() * 0.5),
              );
              this.backoffUntil = Date.now() + delay;
              this.queue.push(task);
            } else {
              reject(error);
            }
          }
        },
      };
      if (options.priority) this.queue.unshift(task);
      else this.queue.push(task);
      void this.drain();
    });
  }

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    while (this.queue.length > 0 || this.active > 0) {
      const {minInterval, jitter, maxConcurrent} = this.options;
      const backoff = this.backoffUntil - Date.now();
      if (backoff > 0) {
        await sleep(backoff);
      } else if (this.queue.length > 0 && this.active < maxConcurrent) {
        const gap = minInterval + Math.floor((Math.random() * 2 - 1) * jitter);
        const since = Date.now() - this.lastLaunch;
        if (since < gap) {
          await sleep(gap - since);
          continue;
        }
        const task = this.queue.shift()!;
        this.active++;
        this.lastLaunch = Date.now();
        void task.run().finally(() => this.active--);
      } else {
        await sleep(20);
      }
    }
    this.draining = false;
  }
}

/** The queue every feature shares. */
export const requestThrottler = new RequestThrottler();
