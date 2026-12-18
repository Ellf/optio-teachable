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

    it('turns a redirect into a TeachableApiError and never fetches the new location', async () => {
        const fetchMock = mockFetch('', 302, { Location: 'https://elsewhere.test/steal' });
        const error = await new HttpClient(options).getJson('/x', z.any()).catch((e: TeachableApiError) => e) as TeachableApiError;

        expect(error).toBeInstanceOf(TeachableApiError);
        expect(error.status).toBe(302);
        expect(error.headers.get('location')).toBe('https://elsewhere.test/steal');
        expect(fetchMock).toHaveBeenCalledTimes(1);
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
