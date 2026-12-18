import { afterEach, describe, expect, it, vi } from 'vitest';
import { TeachableApiError, TeachableClient } from '../src';
import type { LectureDetailResponse } from '../src';
import { courseList, userList } from './fixtures';
import { lastUrl, mockFetch } from './helpers';

const BASE = 'https://developers.teachable.com/v1';

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('TeachableClient', () => {
    it('throws when no API key is given', () => {
        expect(() => new TeachableClient('')).toThrow('Teachable API Key is required');
    });

    it('exposes every v1 resource', () => {
        const { v1 } = new TeachableClient('key');
        expect(v1.users).toBeDefined();
        expect(v1.courses).toBeDefined();
        expect(v1.transactions).toBeDefined();
        expect(v1.webhooks).toBeDefined();
        expect(v1.pricingPlans).toBeDefined();
    });
});

describe('validated requests', () => {
    it('sends the API key and Accept header to the v1 base URL', async () => {
        const fetchMock = mockFetch(userList);
        await new TeachableClient('secret-key').v1.users.getById(101).catch(() => {});

        const [url, init] = fetchMock.mock.lastCall as unknown as [string, RequestInit];
        expect(url).toBe(`${BASE}/users/101`);
        expect(init.headers).toEqual({ apiKey: 'secret-key', Accept: 'application/json' });
    });

    it('returns the parsed response', async () => {
        mockFetch(userList);
        const result = await new TeachableClient('key').v1.users.getList();
        expect(result).toEqual(userList);
    });

    it('keeps unknown course fields, because CourseSchema is loose', async () => {
        mockFetch(courseList);
        const result = await new TeachableClient('key').v1.courses.getList();
        expect(result.courses[0]).toHaveProperty('extra_field', 'kept');
    });

    it('drops unknown fields on strict-shaped schemas', async () => {
        mockFetch({ ...userList, surprise: true });
        const result = await new TeachableClient('key').v1.users.getList();
        expect(result).not.toHaveProperty('surprise');
    });

    it('throws with the status and body when the API returns an error', async () => {
        mockFetch('{"error":"Not found"}', 404);
        await expect(new TeachableClient('key').v1.users.getById(1))
            .rejects.toThrow('Teachable V1 Error: 404 {"error":"Not found"}');
    });

    it('throws a TeachableApiError with the status, headers, body and rate limit', async () => {
        mockFetch('{"error":"Too many requests"}', 429, {
            'RateLimit-Limit': '360',
            'RateLimit-Remaining': '0',
            'RateLimit-Reset': '42',
        });

        const error = await new TeachableClient('secret-key').v1.users.getList().catch((e) => e);

        expect(error).toBeInstanceOf(TeachableApiError);
        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe('TeachableApiError');
        expect(error.status).toBe(429);
        expect(error.message).toBe('Teachable V1 Error: 429 {"error":"Too many requests"}');
        expect(error.body).toEqual({ error: 'Too many requests' });
        expect(error.headers.get('ratelimit-reset')).toBe('42');
        expect(error.rateLimit).toEqual({ limit: 360, remaining: 0, reset: 42 });
    });

    it('leaves rate-limit values undefined when the headers are missing or not numbers', async () => {
        mockFetch('not json', 404, { 'RateLimit-Reset': 'soon' });
        const error = await new TeachableClient('key').v1.users.getById(1).catch((e) => e);

        expect(error.body).toBe('not json');
        expect(error.rateLimit).toEqual({ limit: undefined, remaining: undefined, reset: undefined });
    });

    it('never puts the API key on the error', async () => {
        mockFetch('nope', 401);
        const error = await new TeachableClient('secret-key').v1.users.getById(1).catch((e) => e);
        const everything = JSON.stringify({ ...error, message: error.message, headers: [...error.headers] });
        expect(everything).not.toContain('secret-key');
    });

    it('still throws a plain Error, not a TeachableApiError, for a schema mismatch', async () => {
        mockFetch({ users: [{ id: 'not-a-number' }] });
        const error = await new TeachableClient('key').v1.users.getList().catch((e) => e);
        expect(error).not.toBeInstanceOf(TeachableApiError);
    });

    it('lists each field that fails the schema, by path', async () => {
        mockFetch({ users: [{ id: 'not-a-number', email: 'ada@example.com' }] });

        const error = await new TeachableClient('key').v1.users.getList().then(
            () => { throw new Error('expected getList to reject'); },
            (e: Error) => e,
        );

        expect(error).toBeInstanceOf(Error);
        expect(error.message).toMatch(/^Teachable API response did not match expected schema\.\n/);
        expect(error.message).toContain('  - users.0.id: ');
    });
});

describe('getRaw', () => {
    it('returns the response without validating it', async () => {
        const body = { anything: ['goes'] };
        const fetchMock = mockFetch(body);
        vi.spyOn(console, 'log').mockImplementation(() => {});

        const result = await new TeachableClient('key').v1.getRaw('/enrollments');

        expect(result).toEqual(body);
        expect(lastUrl(fetchMock)).toBe(`${BASE}/enrollments`);
    });

    it('logs nothing when debug is off', async () => {
        mockFetch({});
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        await new TeachableClient('key').v1.getRaw('/users');
        expect(log).not.toHaveBeenCalled();
    });

    it('logs the request and response when debug is on', async () => {
        mockFetch({ ok: 1 });
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        await new TeachableClient('key', true).v1.getRaw('/users');
        expect(log).toHaveBeenCalledWith(`[Teachable Debug] 📡 GET ${BASE}/users`);
        expect(log).toHaveBeenCalledTimes(2);
    });

    it('logs when asked for one call, even with debug off', async () => {
        mockFetch({});
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        await new TeachableClient('key').v1.getRaw('/users', true);
        expect(log).toHaveBeenCalledTimes(2);
    });

    it('throws with the status and body on an error response', async () => {
        mockFetch('boom', 500);
        await expect(new TeachableClient('key').v1.getRaw('/users'))
            .rejects.toThrow('Raw Fetch Error: 500 boom');
    });

    it('throws a TeachableApiError from getRaw too', async () => {
        mockFetch('boom', 503, { 'RateLimit-Reset': '5' });
        const error = await new TeachableClient('key').v1.getRaw('/users').catch((e) => e);
        expect(error).toBeInstanceOf(TeachableApiError);
        expect(error.status).toBe(503);
        expect(error.rateLimit.reset).toBe(5);
    });

    it('does not log the error body when debug is off', async () => {
        mockFetch('private detail', 500);
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        await new TeachableClient('key').v1.getRaw('/users').catch(() => {});
        expect(error).not.toHaveBeenCalled();
    });
});

describe('debug mode on validated requests', () => {
    it('logs nothing when debug is off', async () => {
        mockFetch(userList);
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        await new TeachableClient('key').v1.users.getList();
        expect(log).not.toHaveBeenCalled();
    });

    it('logs the request and response when debug is on', async () => {
        mockFetch(userList);
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        await new TeachableClient('key', true).v1.users.getList();
        expect(log).toHaveBeenCalledWith(`[Teachable Debug] 📡 GET ${BASE}/users?page=1&per=20`);
        expect(log).toHaveBeenCalledTimes(2);
    });

    it('logs the error body when debug is on', async () => {
        mockFetch('nope', 404);
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        await new TeachableClient('key', true).v1.users.getById(1).catch(() => {});
        expect(error).toHaveBeenCalledWith('[Teachable Debug] ❌ Error 404:', 'nope');
    });
});

describe('path IDs', () => {
    it('encodes an ID so it stays a single path segment', async () => {
        const fetchMock = mockFetch({});
        const id = '1/../../webhooks' as unknown as number;
        await new TeachableClient('key').v1.courses.getById(id).catch(() => {});
        expect(lastUrl(fetchMock)).toBe(`${BASE}/courses/1%2F..%2F..%2Fwebhooks`);
    });

    it.each(['', '.', '..'])('rejects the dot or empty segment %j without sending a request', async (id) => {
        const fetchMock = mockFetch({});
        await expect(new TeachableClient('key').v1.users.getById(id as unknown as number))
            .rejects.toThrow('Invalid Teachable ID');
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe('exported types', () => {
    it('exports LectureDetailResponse', () => {
        // Compile-time check: this fails `npm run typecheck` if the type is not exported.
        const sample: Pick<LectureDetailResponse, 'lecture'> | undefined = undefined;
        expect(sample).toBeUndefined();
    });
});
