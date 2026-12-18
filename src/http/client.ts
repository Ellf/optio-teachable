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
     * (a redirect counts as not OK), or `<errorLabel>: <status> response is not valid JSON`.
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
     * (a redirect counts as not OK), or `Raw Fetch Error: <status> response is not valid JSON`.
     */
    async getRaw(endpoint: string, logOutput = false): Promise<any> {
        return this.send(endpoint, this.options.debug || logOutput, 'Raw Fetch Error');
    }

    private async send(endpoint: string, log: boolean, errorLabel: string): Promise<any> {
        const url = `${this.options.baseUrl}${endpoint}`;

        if (log) {
            console.log(`[Teachable Debug] 📡 GET ${url}`);
        }

        // Never follow a redirect: fetch would re-send the apiKey header to
        // wherever it points. A 3xx comes back as a TeachableApiError instead.
        const response = await fetch(url, {
            headers: {
                'apiKey': this.options.apiKey,
                'Accept': 'application/json',
            },
            redirect: 'manual',
        });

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
}
