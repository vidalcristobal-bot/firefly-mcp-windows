export declare const ALLOWED_API_HOSTS: Set<string>;
export declare function isAllowedApiUrl(raw: string): boolean;
export declare function guardedFetch(baseFetch: typeof fetch, maxBytes?: number, timeoutMs?: number): typeof fetch;
