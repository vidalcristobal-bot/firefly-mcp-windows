export type Fetcher = typeof fetch;
export declare const STORAGE_HOSTS: string[];
export declare function allowedStorageUrl(raw: string): boolean;
export declare function isSignedPut(raw: string): boolean;
export declare function publicDns(host: string): Promise<void>;
export declare function boundedResponse(response: Response, maxBytes: number): Promise<Uint8Array>;
export declare class Http {
    private readonly fetcher;
    private readonly resolve;
    constructor(fetcher?: Fetcher, resolve?: (host: string) => Promise<void>);
    request(url: string, init: RequestInit, kind: 'api' | 'storage', maxBytes?: number, timeout?: number): Promise<{
        status: number;
        bytes: Uint8Array;
        headers: Headers;
    }>;
}
