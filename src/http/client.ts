import type { core } from 'zod';
import { TeachableApiError } from './errors';

/**
 * @module HttpClient
 * @description The authenticated GET layer shared by every versioned client.
 * @internal
 */

/**
 * Settings for {@link HttpClient}. `baseUrl` and `errorLabel` are fixed by the
 * versioned client that creates it, never by a caller, so the API key can only
 * reach the base URL that client chose. `apiKey` and `debug` come from the
 * caller through {@link TeachableClient}.
 * @internal
 */
export interface HttpClientOptions {
    /** The API's base URL, e.g. `https://developers.teachable.com/v1`. */
    baseUrl: string;
    /** The Teachable API key, sent only in the `apiKey` header. */
    apiKey: string;
    /** If `true`, logs every request and response to the console. */
    debug: boolean;
    /** Starts the message of a failed validated request, e.g. `Teachable V1 Error`. */
    errorLabel: string;
}

/** The most redirects followed before giving up. */
const MAX_REDIRECTS = 5;

/** The statuses that are redirects. Any other 3xx is returned as an error. */
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * Sends authenticated GET requests to one Teachable API version. It only
 * ever sends GET: the client is read-only by design.
 * @internal
 */
export class HttpClient {
    constructor(private readonly options: HttpClientOptions) {}

    /**
     * Sends a GET request, checks the status, logs it in debug mode, and
     * parses the JSON body against `schema`.
     *
     * @param endpoint - The path after the base URL, e.g. `/users?page=1`.
     * @param schema - A Zod schema the response must match.
     * @throws {TeachableApiError} `<errorLabel>: <status> <body>` if the status is not OK
     * or a redirect outside the base URL, or `<errorLabel>: <status> response is not valid JSON`.
     * @throws {Error} A list of the failing fields if the body does not match `schema`.
     */
    async getJson<T>(endpoint: string, schema: any): Promise<T> {
        const rawData = await this.send(endpoint, this.options.debug, this.options.errorLabel);
        const result = schema.safeParse(rawData);

        if (!result.success) {
            throw new Error('Teachable API response did not match expected schema.\n' +
                result.error.issues.map((i: core.$ZodIssue) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')
            );
        }

        return result.data;
    }

    /**
     * Sends a GET request and returns the JSON body without validation.
     *
     * @param endpoint - The path after the base URL.
     * @param logOutput - If `true`, logs this request even when debug mode is off.
     * @throws {TeachableApiError} `Raw Fetch Error: <status> <body>` if the status is not OK
     * or a redirect outside the base URL, or `Raw Fetch Error: <status> response is not valid JSON`.
     */
    async getRaw(endpoint: string, logOutput = false): Promise<any> {
        return this.send(endpoint, this.options.debug || logOutput, 'Raw Fetch Error');
    }

    private async send(endpoint: string, log: boolean, errorLabel: string): Promise<any> {
        const url = `${this.options.baseUrl}${endpoint}`;

        if (log) {
            console.log(`[Teachable Debug] 📡 GET ${url}`);
        }

        const response = await this.fetchWithSafeRedirects(url, log, errorLabel);

        if (!response.ok) {
            const errorText = await response.text();
            if (log) {
                console.error(`[Teachable Debug] ❌ Error ${response.status}:`, errorText);
            }
            throw new TeachableApiError(
                `${errorLabel}: ${response.status} ${errorText}`,
                response.status,
                response.headers,
                errorText,
            );
        }

        const bodyText = await response.text();
        let data: any;
        try {
            data = JSON.parse(bodyText);
        } catch {
            if (log) {
                console.error(`[Teachable Debug] ❌ Response ${response.status} is not JSON:`, bodyText);
            }
            throw new TeachableApiError(
                `${errorLabel}: ${response.status} response is not valid JSON`,
                response.status,
                response.headers,
                bodyText,
            );
        }

        if (log) {
            console.log(`[Teachable Debug] ✅ Response:`, JSON.stringify(data, null, 2));
        }

        return data;
    }

    /**
     * Sends the GET without letting fetch follow redirects, because fetch
     * would re-send the `apiKey` header to wherever a redirect points. A
     * redirect that stays under the base URL (same origin, path inside its
     * path, no credentials in the URL) is followed, up to
     * {@link MAX_REDIRECTS} hops. Any other redirect throws.
     *
     * Browsers and other spec-strict runtimes hide redirects from code
     * (`opaqueredirect`), so there every redirect throws, with status `0`.
     */
    private async fetchWithSafeRedirects(url: string, log: boolean, errorLabel: string): Promise<Response> {
        const base = new URL(this.options.baseUrl);
        const basePath = base.pathname.replace(/\/+$/, '');
        let current = url;

        for (let hop = 0; ; hop++) {
            const response = await fetch(current, {
                headers: {
                    'apiKey': this.options.apiKey,
                    'Accept': 'application/json',
                },
                redirect: 'manual',
            });

            // Spec-strict runtimes (browsers) hide the redirect entirely.
            if (response.type === 'opaqueredirect') {
                throw this.refuse(`${errorLabel}: redirect refused`, response, log);
            }

            const location = response.headers.get('location');
            if (!REDIRECT_STATUSES.has(response.status) || location === null) {
                return response;
            }

            let next: URL | undefined;
            try {
                next = new URL(location, current);
            } catch {
                next = undefined;
            }
            await response.body?.cancel();

            const insideBase = next !== undefined
                && next.origin === base.origin
                && next.username === '' && next.password === ''
                && (next.pathname === basePath || next.pathname.startsWith(`${basePath}/`));
            if (!next || !insideBase) {
                const where = next ? `${next.origin}${next.pathname}` : 'an invalid location';
                throw this.refuse(`${errorLabel}: ${response.status} redirect to ${where} refused`, response, log);
            }
            if (hop >= MAX_REDIRECTS) {
                throw this.refuse(`${errorLabel}: ${response.status} too many redirects`, response, log);
            }

            if (log) {
                console.log(`[Teachable Debug] ↪ ${response.status} redirect to ${next.pathname}`);
            }
            current = next.href;
        }
    }

    private refuse(message: string, response: Response, log: boolean): TeachableApiError {
        if (log) {
            console.error(`[Teachable Debug] ❌ ${message}`);
        }
        return new TeachableApiError(message, response.status, response.headers, '');
    }
}
