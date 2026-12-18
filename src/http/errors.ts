/**
 * @module Errors
 * @description The error thrown when the Teachable API answers with a non-OK status,
 * a redirect outside the API's base URL, or a body that is not JSON.
 */

/**
 * Teachable's rate-limit headers, read from an error response.
 * Each value is `undefined` when the header is missing or not a number.
 */
export interface TeachableRateLimit {
    /** `RateLimit-Limit`: requests allowed in the current window. */
    limit?: number;
    /** `RateLimit-Remaining`: requests left in the current window. */
    remaining?: number;
    /**
     * `RateLimit-Reset`: seconds until the window resets (a wait time, not a
     * timestamp). Teachable asks you to wait this long before retrying.
     * @see https://docs.teachable.com/docs/rate-limits
     */
    reset?: number;
}

/**
 * Thrown when the Teachable API returns a non-OK status, redirects outside the
 * API's base URL (the client only follows redirects that stay under it, so the
 * API key never leaves it), or sends an OK status whose body is not JSON. In a
 * browser every redirect is refused, with `status` 0, because browsers hide
 * where a redirect points. It keeps the status,
 * the response headers and the body, so you can tell a 404 from a 429 without
 * reading the message, and see how long Teachable wants you to wait.
 *
 * The SDK never retries for you. A queue worker might fail fast and requeue;
 * a batch script might sleep for `rateLimit.reset` seconds and carry on.
 *
 * `message` keeps its old format (`Teachable V1 Error: 404 <body>`, or
 * `Raw Fetch Error: ...` from `getRaw`), so code that matches on it still works.
 *
 * @example
 * try {
 *     await client.v1.users.getList();
 * } catch (error) {
 *     if (error instanceof TeachableApiError && error.status === 429) {
 *         const waitSeconds = error.rateLimit.reset ?? 60;
 *         // requeue, or wait and retry
 *     }
 *     throw error;
 * }
 */
export class TeachableApiError extends Error {
    /** The HTTP status code, e.g. `404` or `429`. */
    readonly status: number;

    /** The response headers. */
    readonly headers: Headers;

    /** The response body, parsed as JSON when it is JSON, otherwise the raw text. */
    readonly body: unknown;

    /** The rate-limit headers, as numbers. */
    readonly rateLimit: TeachableRateLimit;

    /**
     * @param message - The full error message.
     * @param status - The HTTP status code.
     * @param headers - The response headers.
     * @param bodyText - The response body as text.
     */
    constructor(message: string, status: number, headers: Headers, bodyText: string) {
        super(message);
        this.name = 'TeachableApiError';
        this.status = status;
        this.headers = headers;
        this.body = parseBody(bodyText);
        this.rateLimit = {
            limit: numberHeader(headers, 'RateLimit-Limit'),
            remaining: numberHeader(headers, 'RateLimit-Remaining'),
            reset: numberHeader(headers, 'RateLimit-Reset'),
        };
    }
}

function parseBody(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

function numberHeader(headers: Headers, name: string): number | undefined {
    const value = headers.get(name);
    if (value === null || value.trim() === '') return undefined;
    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
}
