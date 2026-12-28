import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  RequestError,
  RequestThrottler,
} from '../../../src/shared/request_throttler.js';
import {toApiPage} from '../../../src/shared/site/api_client.js';

const FAST = {minInterval: 0, jitter: 0, baseBackoff: 1};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {'content-type': 'application/json'},
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('requests', () => {
  it('retry when rate limited', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json({}, 429))
      .mockResolvedValueOnce(json({ok: true}));
    vi.stubGlobal('fetch', fetcher);

    const result = await new RequestThrottler(FAST).fetchJson('/api');

    expect(result).toEqual({ok: true});
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('do not retry a missing page', async () => {
    const fetcher = vi.fn().mockResolvedValue(json({}, 404));
    vi.stubGlobal('fetch', fetcher);

    await expect(
      new RequestThrottler(FAST).fetchJson('/api'),
    ).rejects.toBeInstanceOf(RequestError);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('give a search without matches an empty list', () => {
    expect(toApiPage({total: 0}).data).toEqual([]);
    expect(() => toApiPage('<html>')).toThrow();
  });
});
