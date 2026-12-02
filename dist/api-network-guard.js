// Loaded via Node --import BEFORE the audited API upstream. No network on import.
export const ALLOWED_API_HOSTS = new Set(['ims-na1.adobelogin.com', 'firefly-api.adobe.io']);
export function isAllowedApiUrl(raw) {
    try {
        const url = new URL(raw);
        return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
            !url.hash && ALLOWED_API_HOSTS.has(url.hostname);
    }
    catch {
        return false;
    }
}
export function guardedFetch(baseFetch, maxBytes = 1048576, timeoutMs = 30000) {
    return async (input, init) => {
        const raw = input instanceof Request ? input.url : String(input);
        if (!isAllowedApiUrl(raw))
            throw new Error('API_DESTINATION_BLOCKED');
        const inherited = init?.signal ?? (input instanceof Request ? input.signal : undefined);
        const signal = AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(inherited ? [inherited] : [])]);
        const response = await baseFetch(input, { ...init, redirect: 'error', signal });
        const reader = response.body?.getReader();
        const chunks = [];
        let bytes = 0;
        try {
            if (reader)
                while (true) {
                    const part = await reader.read();
                    if (part.done)
                        break;
                    bytes += part.value.byteLength;
                    if (bytes > maxBytes)
                        throw new Error('API_RESPONSE_TOO_LARGE');
                    chunks.push(part.value);
                }
        }
        catch {
            await reader?.cancel().catch(() => { });
            throw new Error('API_RESPONSE_ABORTED_OR_TOO_LARGE');
        }
        const body = Buffer.concat(chunks);
        const headers = new Headers(response.headers);
        headers.delete('content-encoding');
        headers.delete('content-length');
        return new Response([204, 205, 304].includes(response.status) ? null : body, {
            status: response.status, statusText: response.statusText, headers
        });
    };
}
if (process.env.FIREFLY_APPLY_NETWORK_GUARD === 'true')
    globalThis.fetch = guardedFetch(globalThis.fetch);
