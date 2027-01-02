import { beforeEach, describe, expect, it, vi } from 'vitest';

const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  createLogger: vi.fn(() => log),
}));

vi.mock('../auth', () => ({
  hasAuthSession: vi.fn(),
}));

vi.mock('@/config/env', () => ({
  getApiBaseUrl: vi.fn(() => 'https://api.example.com'),
}));

import '@/lib/install-url-state-codec';
import { stringifyAppSearch } from '@/lib/router-search-codec';
import { hasAuthSession } from '../auth';
import { API_FETCH_REFERRER_POLICY } from './fetch-options';
import { createShortLink, resolveShortLinkCode } from './shortLinks';

describe('short links api', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('uses origin referrer policy when creating short links', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: vi.fn().mockResolvedValue({ ok: true, data: { code: 'abc123' } }),
    } satisfies Partial<Response>);

    const result = await createShortLink('https://transparenta.eu/charts/demo');

    expect(result).toBe('abc123');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.com/api/v1/short-links',
      expect.objectContaining({
        method: 'POST',
        referrerPolicy: API_FETCH_REFERRER_POLICY,
      })
    );
  });

  it('uses origin referrer policy when resolving short link codes', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: vi.fn().mockResolvedValue({ ok: true, data: { url: 'https://transparenta.eu/charts/demo' } }),
    } satisfies Partial<Response>);

    const result = await resolveShortLinkCode('abc123');

    expect(result).toBe('https://transparenta.eu/charts/demo');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.com/api/v1/short-links/abc123',
      expect.objectContaining({
        method: 'GET',
        referrerPolicy: API_FETCH_REFERRER_POLICY,
      })
    );
  });

  it('logs and throws neither the code nor the shared URL, on any path (LOG-001)', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const json = (body: unknown, status: number, statusText: string) => new Response(JSON.stringify(body), { status, statusText });

    fetchMock.mockResolvedValueOnce(json({ ok: false, error: 'Secret123', message: "Short link with code 'Secret123' not found" }, 404, 'Secret123'));
    await expect(resolveShortLinkCode('Secret123')).rejects.toThrow(/^Resolve short link failed: 404$/u);

    fetchMock.mockResolvedValueOnce(json({ ok: false, error: 'insert of https://transparenta.eu/alerts/new?preset=private failed' }, 500, 'Internal Server Error'));
    await expect(createShortLink('https://transparenta.eu/alerts/new?preset=private')).rejects.toThrow(/^Create short link failed: 500$/u);

    fetchMock.mockResolvedValueOnce(new Response('<html>Secret123</html>', { status: 502, statusText: 'Bad Gateway' }));
    await expect(resolveShortLinkCode('Secret123')).rejects.toThrow(/^Resolve short link failed: 502$/u);

    // A 2xx body that says it failed, and an unreadable one.
    fetchMock.mockResolvedValueOnce(json({ ok: false, error: 'Secret123' }, 200, 'OK'));
    await expect(resolveShortLinkCode('Secret123')).rejects.toThrow(/^Resolve short link failed: 200$/u);
    fetchMock.mockResolvedValueOnce(new Response('Secret123 not json', { status: 200 }));
    await expect(resolveShortLinkCode('Secret123')).rejects.toThrow(/^Resolve short link failed$/u);

    // A 2xx answer without a code or URL.
    fetchMock.mockResolvedValueOnce(json({ ok: true, data: {} }, 200, 'OK'));
    await expect(createShortLink('https://transparenta.eu/alerts/new?preset=private')).rejects.toThrow(/^Create short link failed: 200$/u);
    fetchMock.mockResolvedValueOnce(json({ ok: true, data: { url: '' } }, 200, 'OK'));
    await expect(resolveShortLinkCode('Secret123')).rejects.toThrow(/^Resolve short link failed: 200$/u);

    // What fetch itself throws.
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch https://api.example/api/v1/short-links/Secret123'));
    await expect(resolveShortLinkCode('Secret123')).rejects.toThrow(/^Resolve short link failed$/u);
    fetchMock.mockRejectedValueOnce(new TypeError('body https://transparenta.eu/alerts/new?preset=private'));
    await expect(createShortLink('https://transparenta.eu/alerts/new?preset=private')).rejects.toThrow(/^Create short link failed$/u);

    vi.mocked(hasAuthSession).mockResolvedValueOnce(false);
    await expect(createShortLink('https://transparenta.eu/alerts/new?preset=private')).rejects.toThrow(/^Create short link failed: not authenticated$/u);

    const logged = JSON.stringify([...log.info.mock.calls, ...log.error.mock.calls.map(([message, extra]) => [message, String((extra as { error?: unknown })?.error)])]);
    expect(log.error).toHaveBeenCalledTimes(10);
    expect(logged).not.toContain('Secret123');
    expect(logged).not.toContain('preset=private');
  });

  describe('an address with a personal code', () => {
    // Passes the checks and is no one's: born 1 January 2099.
    const CODE = ['599010', '1401234'].join('');
    const ESCAPED = `\\u0035${CODE.slice(1)}`;
    const chart = (title: string) => `https://transparenta.eu/charts/demo${stringifyAppSearch({ chart: { id: 'demo', title, series: [] } })}`;

    beforeEach(() => {
      vi.mocked(hasAuthSession).mockResolvedValue(true);
      fetchMock.mockImplementation(async () => new Response(JSON.stringify({ ok: true, data: { code: 'abc123' } })));
    });

    it.each([
      ['in the path', `https://transparenta.eu/companies/${CODE}`],
      ['in a search value', `https://transparenta.eu/companies?q=${CODE}`],
      ['in a search value written as JSON', `https://transparenta.eu/charts/demo?filter=${encodeURIComponent(JSON.stringify({ cuis: [CODE] }))}`],
      ['in a value encoded twice', `https://transparenta.eu/alerts/new?preset=${encodeURIComponent(encodeURIComponent(`{"title":"${ESCAPED}"}`))}`],
      ['with encoded digits', `https://transparenta.eu/companies?q=${[...CODE].map((digit) => `%3${digit}`).join('')}`],
      ['with escaped digits in a JSON value', `https://transparenta.eu/charts/demo?filter=${encodeURIComponent(`{"title":"${ESCAPED}"}`)}`],
      ['after a character that is not shown', `https://transparenta.eu/charts/demo?filter=${encodeURIComponent(JSON.stringify({ title: `\0${CODE}` }))}`],
      ['as the name of a value', `https://transparenta.eu/charts/demo?filter=${encodeURIComponent(`{"${ESCAPED}":1}`)}`],
      ['after the #', `https://transparenta.eu/companies#${CODE}`],
      ['in a chart', chart(`Venituri ${CODE}`)],
    ])('gets no short link: %s', async (_where, address) => {
      await expect(createShortLink(address)).rejects.toThrow(/^Create short link failed$/u);
      expect(fetchMock).not.toHaveBeenCalled();
      const logged = [...log.debug.mock.calls, ...log.info.mock.calls, ...log.warn.mock.calls, ...log.error.mock.calls].flat().map((entry) => JSON.stringify(entry, (_key, value: unknown) => (value instanceof Error ? `${value.message} ${value.stack}` : value)));
      expect(log.error).toHaveBeenCalledTimes(1);
      expect(logged.join()).not.toContain(CODE);
      expect(logged.join()).not.toContain(address);
    });

    it.each([
      ['damaged', chart('Venituri').replace(/z=(.{8})./u, 'z=$1')],
      ['given twice', `${chart('Venituri')}&z=x`],
      ['beside the same value written in full', `${chart('Venituri')}&chart=${encodeURIComponent('{"id":"demo"}')}`],
    ])('gets none either where a compressed value is not read: %s', async (_how, address) => {
      expect(address).not.toBe(chart('Venituri'));
      await expect(createShortLink(address)).rejects.toThrow(/^Create short link failed$/u);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      ['a chart', chart('Venituri 2025')],
      ['a number of 13 digits that is no personal code', 'https://transparenta.eu/companies?q=' + ['123456', '7890123'].join('')],
      ['a chart with such a number', chart(`Cod ${['123456', '7890123'].join('')}`)],
      ['a page with filters', `https://transparenta.eu/charts/demo?filter=${encodeURIComponent('{"cuis":["4305857","4270740"]}')}`],
    ])('leaves every other address its short link: %s', async (_what, address) => {
      await expect(createShortLink(address)).resolves.toBe('abc123');
      expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ url: address });
    });
  });
});
