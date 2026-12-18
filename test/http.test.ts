import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { HttpClient } from '../src/http/client';
import { TeachableApiError } from '../src/http/errors';
import { seg } from '../src/http/path';
import { mockFetch } from './helpers';

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const options = {
    baseUrl: 'https://example.test/v9',
    apiKey: 'secret-key',
    debug: false,
    errorLabel: 'Teachable V9 Error',
};

describe('HttpClient', () => {
    it('sends a GET with the key header to its own base URL', async () => {
        const fetchMock = mockFetch({ ok: true });
        await new HttpClient(options).getJson('/things', z.object({ ok: z.boolean() }));

        const [url, init] = fetchMock.mock.lastCall as unknown as [string, RequestInit];
        expect(url).toBe('https://example.test/v9/things');
        expect(init.method).toBeUndefined();
        expect(init.headers).toEqual({ apiKey: 'secret-key', Accept: 'application/json' });
    });

    it('starts a validated error with the label it was given', async () => {
        mockFetch('nope', 403);
        await expect(new HttpClient(options).getJson('/x', z.any()))
            .rejects.toThrow('Teachable V9 Error: 403 nope');
    });

    it('keeps the raw error label whatever the version', async () => {
        mockFetch('nope', 403);
        await expect(new HttpClient(options).getRaw('/x'))
            .rejects.toThrow('Raw Fetch Error: 403 nope');
    });

    it('logs nothing when debug is off, and never logs the key', async () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        mockFetch({ a: 1 });
        await new HttpClient(options).getRaw('/x');
        expect(log).not.toHaveBeenCalled();

        await new HttpClient(options).getRaw('/x', true);
        expect(log).toHaveBeenCalled();
        expect(JSON.stringify(log.mock.calls)).not.toContain('secret-key');
    });
});

describe('HttpClient redirects', () => {
    it('asks fetch not to follow redirects', async () => {
        const fetchMock = mockFetch({});
        await new HttpClient(options).getRaw('/x');
        const [, init] = fetchMock.mock.lastCall as unknown as [string, RequestInit];
        expect(init.redirect).toBe('manual');
    });

    it('refuses a redirect to another host without fetching it', async () => {
        const fetchMock = mockFetch('', 302, { Location: 'https://elsewhere.test/steal' });
        const error = await new HttpClient(options).getJson('/x', z.any()).catch((e: TeachableApiError) => e) as TeachableApiError;

        expect(error).toBeInstanceOf(TeachableApiError);
        expect(error.status).toBe(302);
        expect(error.message).toBe('Teachable V9 Error: 302 redirect to https://elsewhere.test/steal refused');
        expect(error.headers.get('location')).toBe('https://elsewhere.test/steal');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('refuses a redirect from https down to http on the same host', async () => {
        mockFetch('', 301, { Location: 'http://example.test/v9/x' });
        await expect(new HttpClient(options).getRaw('/x'))
            .rejects.toThrow('Raw Fetch Error: 301 redirect to http://example.test/v9/x refused');
    });

    it('refuses a same-origin redirect outside the base path', async () => {
        const fetchMock = mockFetch('', 302, { Location: '/v99/admin' });
        await expect(new HttpClient(options).getRaw('/x'))
            .rejects.toThrow('Raw Fetch Error: 302 redirect to https://example.test/v99/admin refused');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('refuses a redirect with credentials in the URL', async () => {
        mockFetch('', 302, { Location: 'https://u:p@example.test/v9/x' });
        await expect(new HttpClient(options).getRaw('/x'))
            .rejects.toThrow('redirect to https://example.test/v9/x refused');
    });

    it('does not follow a 3xx that is not a redirect', async () => {
        const fetchMock = mockFetch('', 300, { Location: '/v9/x' });
        const error = await new HttpClient(options).getRaw('/x').catch((e: TeachableApiError) => e) as TeachableApiError;
        expect(error.status).toBe(300);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('follows a redirect on the same https origin, still sending the key', async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(new Response(null, { status: 301, headers: { Location: '/v9/things/' } }))
            .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        const result = await new HttpClient(options).getJson('/things', z.object({ ok: z.boolean() }));

        expect(result).toEqual({ ok: true });
        const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
        expect(url).toBe('https://example.test/v9/things/');
        expect(init.headers).toEqual({ apiKey: 'secret-key', Accept: 'application/json' });
        expect(init.redirect).toBe('manual');
    });

    it('gives up after too many same-origin redirects', async () => {
        const fetchMock = vi.fn(async () =>
            new Response(null, { status: 302, headers: { Location: '/v9/loop' } }));
        vi.stubGlobal('fetch', fetchMock);

        await expect(new HttpClient(options).getRaw('/loop'))
            .rejects.toThrow('Raw Fetch Error: 302 too many redirects');
        expect(fetchMock).toHaveBeenCalledTimes(6);
    });

    it('refuses an opaque redirect from a spec-strict runtime', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({
            type: 'opaqueredirect', status: 0, ok: false, headers: new Headers(), body: null,
        })));
        await expect(new HttpClient(options).getRaw('/x'))
            .rejects.toThrow('Raw Fetch Error: redirect refused');
    });
});

describe('HttpClient non-JSON bodies', () => {
    it('throws a TeachableApiError when an OK body is not JSON', async () => {
        mockFetch('<html>Down for maintenance</html>', 200, { 'Content-Type': 'text/html' });
        const error = await new HttpClient(options).getJson('/x', z.any()).catch((e: TeachableApiError) => e) as TeachableApiError;

        expect(error).toBeInstanceOf(TeachableApiError);
        expect(error.status).toBe(200);
        expect(error.message).toBe('Teachable V9 Error: 200 response is not valid JSON');
        expect(error.body).toBe('<html>Down for maintenance</html>');
    });

    it('uses the raw label from getRaw', async () => {
        mockFetch('', 200);
        await expect(new HttpClient(options).getRaw('/x'))
            .rejects.toThrow('Raw Fetch Error: 200 response is not valid JSON');
    });

    it('does not log the body when debug is off', async () => {
        mockFetch('private detail', 200);
        const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
        await new HttpClient(options).getRaw('/x').catch(() => {});
        expect(logError).not.toHaveBeenCalled();
    });
});

describe('seg', () => {
    it('encodes a path segment and refuses dot segments', () => {
        expect(seg('1/../webhooks')).toBe('1%2F..%2Fwebhooks');
        expect(() => seg('..')).toThrow('Invalid Teachable ID');
    });
});
