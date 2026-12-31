import {
  api,
  ApiError,
  BlockedUrlError,
  ApiNotConfiguredError,
  isApiConfigured,
  publicJson,
  publicText,
  remote,
} from './api';

// No API URL, as in an EAS Update bundle (#18).
jest.mock('./env', () => ({ env: { apiUrl: undefined } }));

describe('api without an API URL', () => {
  it('reports that remote calls are unavailable', () => {
    expect(isApiConfigured()).toBe(false);
  });

  it('rejects with ApiNotConfiguredError instead of fetching', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch');

    await expect(api('/api/health')).rejects.toBeInstanceOf(ApiNotConfiguredError);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe('publicJson', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns the parsed body', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, text: async () => '{"a":1}' } as Response);
    await expect(publicJson('https://example.test/x')).resolves.toEqual({ a: 1 });
  });

  it('refuses a body over the size limit when the server does not say its size', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify('x'.repeat(600 * 1024)),
    } as Response);
    await expect(publicJson('https://kurs.resenje.org/api/v1/rates/today')).rejects.toMatchObject({
      status: 0,
      message: expect.stringContaining('too much'),
    });
  });

  it('is an ApiError, without the answer in it, when the answer is not JSON', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, text: async () => '<html>private</html>' } as Response);
    await expect(publicJson('https://example.test/x?k=1')).rejects.toMatchObject({
      name: 'ApiError',
      message: 'GET https://example.test/x did not answer with JSON',
    });
  });

  it('rejects with ApiError on a bad status', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 503 } as Response);
    await expect(publicJson('https://example.test/x')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('publicText', () => {
  afterEach(() => jest.restoreAllMocks());

  it('asks for JSON and returns the body as text', async () => {
    const spy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, text: async () => '<html></html>' } as Response);
    await expect(publicText('https://example.test/x')).resolves.toBe('<html></html>');
    expect(spy).toHaveBeenCalledWith(
      'https://example.test/x',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    );
  });

  it('rejects with ApiError on a bad status', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 404 } as Response);
    await expect(publicText('https://example.test/x')).rejects.toMatchObject({ status: 404 });
  });
});

describe('public fetch safety', () => {
  afterEach(() => jest.restoreAllMocks());
  const headers = (length?: number) =>
    ({
      get: (name: string) => (name === 'content-length' && length ? String(length) : null),
    }) as Headers;

  it('upgrades http to https and refuses other schemes', async () => {
    const spy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, text: async () => 'ok' } as Response);
    await publicText('http://suf.purs.gov.rs/v/?vl=X');
    expect(spy).toHaveBeenCalledWith('https://suf.purs.gov.rs/v/?vl=X', expect.anything());
    await expect(publicText('file:///etc/passwd')).rejects.toBeInstanceOf(BlockedUrlError);
    await expect(publicText('not a url')).rejects.toBeInstanceOf(BlockedUrlError);
  });

  it('refuses a redirect to another host', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      url: 'https://evil.test/x',
      text: async () => 'ok',
    } as Response);
    await expect(publicText('https://suf.purs.gov.rs/v/?vl=X')).rejects.toMatchObject({
      status: 0,
    });
  });

  it('refuses an answer over the size limit, by header or by body', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      headers: headers(600 * 1024),
      json: async () => ({}),
    } as Response);
    await expect(publicJson('https://kurs.resenje.org/api/v1/rates/today')).rejects.toBeInstanceOf(
      ApiError,
    );
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      text: async () => 'x'.repeat(2 * 1024 * 1024 + 1),
    } as Response);
    await expect(publicText('https://suf.purs.gov.rs/v/?vl=X')).rejects.toBeInstanceOf(ApiError);
  });

  it('keeps the query string out of error messages', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 500 } as Response);
    await expect(publicText('https://suf.purs.gov.rs/v/?vl=SECRET')).rejects.toThrow(
      'GET https://suf.purs.gov.rs/v/ failed',
    );
  });
});

describe('public fetch, an unreadable answer address', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is an ApiError with status 0, not a raw TypeError', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, url: 'not a url', json: async () => ({}) } as Response);
    await expect(publicJson('https://example.test/x')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
    });
  });
});

describe('remote', () => {
  const answer = (part: { status?: number; url?: string; body?: string } = {}) =>
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      status: part.status ?? 200,
      url: part.url ?? 'https://api.example.com/x',
      text: async () => part.body ?? 'ok',
    } as Response);

  afterEach(() => jest.restoreAllMocks());

  it('sends forms, keeps cookies out, and leaves the status to the caller', async () => {
    const fetchSpy = answer({ status: 401 });
    expect(
      await remote('https://api.example.com/x?q=1', { method: 'POST', body: { a: 'b c', d: '&' } }),
    ).toEqual({ status: 401, text: 'ok' });
    const [, init] = fetchSpy.mock.lastCall ?? [];
    expect(init).toMatchObject({
      method: 'POST',
      body: 'a=b%20c&d=%26',
      credentials: 'omit',
      redirect: 'error',
    });
  });

  it('never follows a credential to another host or to http', async () => {
    answer({ url: 'https://evil.example/x' });
    await expect(remote('https://api.example.com/x?key=1')).rejects.toThrow(
      'GET https://api.example.com/x was redirected away',
    );
    await expect(remote('http://api.example.com')).rejects.toBeInstanceOf(BlockedUrlError);
  });

  it('ends with the caller’s signal, and in time also when there is one', async () => {
    const caller = new AbortController();
    const fetchSpy = answer({});
    await remote('https://api.example.com/x', { signal: caller.signal, timeoutMs: 20 });
    const given = fetchSpy.mock.lastCall?.[1]?.signal;
    expect(given?.aborted).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(given?.aborted).toBe(true);

    await remote('https://api.example.com/x', { signal: caller.signal });
    caller.abort();
    expect(fetchSpy.mock.lastCall?.[1]?.signal?.aborted).toBe(true);
  });

  it('refuses an answer that is too large', async () => {
    answer({ body: 'x'.repeat(20) });
    await expect(remote('https://api.example.com/x', { maxBytes: 10 })).rejects.toThrow('too much');
  });
});
