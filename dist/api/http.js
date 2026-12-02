import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { isAllowedApiUrl } from '../api-network-guard.js';
export const STORAGE_HOSTS = ['amazonaws.com', 'windows.net', 'dropboxusercontent.com', 'frame.io', 'cloudfront.net', 'drive.google.com', 'adobe.io', 'adobe.com', 'adobecdn.com', 'adobestatic.com', 'storage.googleapis.com'];
export function allowedStorageUrl(raw) {
    try {
        const u = new URL(raw);
        return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.hash && !isIP(u.hostname) && STORAGE_HOSTS.some(h => u.hostname === h || u.hostname.endsWith('.' + h));
    }
    catch {
        return false;
    }
}
export function isSignedPut(raw) {
    if (!allowedStorageUrl(raw))
        return false;
    const u = new URL(raw);
    return (u.hostname.endsWith('.amazonaws.com') && u.searchParams.has('X-Amz-Signature') && u.searchParams.has('X-Amz-Credential')) ||
        (u.hostname === 'storage.googleapis.com' && u.searchParams.has('X-Goog-Signature') && u.searchParams.has('X-Goog-Credential')) ||
        (u.hostname.endsWith('.blob.core.windows.net') && u.searchParams.has('sig') && /[wc]/.test(u.searchParams.get('sp') ?? ''));
}
export async function publicDns(host) {
    const answers = await lookup(host, { all: true });
    if (!answers.length)
        throw Error('DNS_BLOCKED');
    for (const { address } of answers) {
        const ip = address.toLowerCase();
        if (isIP(ip) === 4) {
            const a = ip.split('.').map(Number);
            if (a[0] === 0 || a[0] === 10 || a[0] === 127 || a[0] >= 224 || (a[0] === 169 && a[1] === 254) || (a[0] === 172 && a[1] >= 16 && a[1] <= 31) || (a[0] === 192 && a[1] === 168) || (a[0] === 100 && a[1] >= 64 && a[1] <= 127))
                throw Error('PRIVATE_ADDRESS_BLOCKED');
        }
        else if (ip === '::' || ip === '::1' || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb') || ip.includes('ffff:'))
            throw Error('PRIVATE_ADDRESS_BLOCKED');
    }
}
export async function boundedResponse(response, maxBytes) {
    const declared = Number(response.headers.get('content-length') ?? '0');
    if (declared > maxBytes) {
        await response.body?.cancel();
        throw Error('RESPONSE_TOO_LARGE');
    }
    const reader = response.body?.getReader();
    const parts = [];
    let length = 0;
    if (reader)
        try {
            while (true) {
                const p = await reader.read();
                if (p.done)
                    break;
                length += p.value.length;
                if (length > maxBytes)
                    throw Error('RESPONSE_TOO_LARGE');
                parts.push(p.value);
            }
        }
        catch (error) {
            await reader.cancel().catch(() => { });
            throw error;
        }
    return Buffer.concat(parts);
}
export class Http {
    fetcher;
    resolve;
    constructor(fetcher = fetch, resolve = publicDns) {
        this.fetcher = fetcher;
        this.resolve = resolve;
    }
    async request(url, init, kind, maxBytes = 1048576, timeout = 60000) {
        const u = new URL(url);
        if (kind === 'api') {
            if (!(isAllowedApiUrl(url) || u.origin === 'https://audio-video-api.adobe.io') || u.username || u.password || u.port || u.hash)
                throw Error('API_DESTINATION_BLOCKED');
        }
        else {
            if (!allowedStorageUrl(url))
                throw Error('STORAGE_DESTINATION_BLOCKED');
            await this.resolve(u.hostname);
        }
        const response = await this.fetcher(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(timeout) });
        return { status: response.status, bytes: await boundedResponse(response, maxBytes), headers: response.headers };
    }
}
