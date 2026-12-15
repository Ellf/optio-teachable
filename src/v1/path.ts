/**
 * Encodes a value for use as a single URL path segment.
 *
 * IDs are typed as numbers, but plain-JavaScript callers can pass anything.
 * Encoding stops a value such as `'1/../../webhooks'` from changing which
 * endpoint the API key is sent to.
 *
 * @throws {Error} If the value is empty, `.` or `..`, which URL parsing would
 * treat as a dot segment even when percent-encoded.
 * @internal
 */
export function seg(value: number | string): string {
    const text = String(value);
    if (text === '' || text === '.' || text === '..') {
        throw new Error(`Invalid Teachable ID: ${JSON.stringify(text)}`);
    }
    return encodeURIComponent(text);
}
