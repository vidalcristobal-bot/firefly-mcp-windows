import { Http } from './http.js';
import type { Family } from './catalog.js';
export declare class AdobeAuth {
    private readonly http;
    private readonly env;
    private cached;
    constructor(http: Http, env?: NodeJS.ProcessEnv);
    headers(family: Family): Promise<Record<string, string>>;
    sanitize(value: unknown): unknown;
}
