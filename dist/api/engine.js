import { createHash, randomUUID } from 'node:crypto';
import { buildTarget } from './catalog.js';
import { AdobeAuth } from './auth.js';
import { Http, allowedStorageUrl, isSignedPut } from './http.js';
export class ApiEngine {
    catalog;
    assets;
    config;
    http;
    env;
    plans = new Map();
    artifacts = new Map();
    busy = false;
    generations = 0;
    calls = 0;
    last = 0;
    uncertain = false;
    auth;
    constructor(catalog, assets, config, http = new Http(), env = process.env) {
        this.catalog = catalog;
        this.assets = assets;
        this.config = config;
        this.http = http;
        this.env = env;
        this.auth = new AdobeAuth(http, env);
    }
    status() { return { enabled: this.config.enabled, families: this.config.families, connected: false, request_model: 'one bounded HTTP request per confirmed plan; OAuth may precede it', busy: this.busy, generations: this.generations, max_generations: this.config.maxGenerations, requests: this.calls, unknown_requires_manual_review: this.uncertain, plans: this.plans.size }; }
    remember(data) {
        if (this.plans.size >= 100)
            throw Error('PLAN_LIMIT');
        const plan = { ...data, id: randomUUID(), created: Date.now(), state: 'PREPARED', hash: createHash('sha256').update(JSON.stringify(data)).digest('hex') };
        this.plans.set(plan.id, plan);
        return plan;
    }
    scanUrls(value, key = '', depth = 0) {
        let count = 0;
        if (depth > 30)
            throw Error('INPUT_TOO_DEEP');
        if (typeof value === 'string' && /^(url|uri|href)$/i.test(key)) {
            if (!allowedStorageUrl(value))
                throw Error('INPUT_URL_BLOCKED');
            count++;
        }
        if (Array.isArray(value))
            for (const item of value)
                count += this.scanUrls(item, key, depth + 1);
        else if (value && typeof value === 'object')
            for (const [k, v] of Object.entries(value))
                count += this.scanUrls(v, k, depth + 1);
        return count;
    }
    prepare(operationId, raw) {
        const { operation, input } = this.catalog.validate(operationId, raw);
        buildTarget(operation, input);
        const references = this.scanUrls(input.body);
        const assets = [];
        if (input.content_type === 'multipart/form-data') {
            const files = input.body?.files;
            if (!Array.isArray(files) || files.length < 1 || files.length > 8)
                throw Error('MULTIPART_FILES_REQUIRED');
            let totalBytes = 0;
            for (const id of files) {
                if (typeof id !== 'string')
                    throw Error('INVALID_ASSET');
                const asset = this.assets.get(id);
                if (!asset.mime.startsWith('image/') || asset.size > 15000000)
                    throw Error('IMAGE_UPLOAD_LIMIT');
                totalBytes += asset.size;
                if (totalBytes > this.assets.maxBytes)
                    throw Error('MULTIPART_TOTAL_SIZE_LIMIT');
                assets.push(id);
            }
        }
        else if (input.content_type && !input.content_type.includes('json')) {
            if (typeof input.body !== 'string')
                throw Error('BINARY_REQUIRES_ASSET_ID');
            const asset = this.assets.get(input.body);
            if (asset.mime !== input.content_type || asset.size > 15000000)
                throw Error('IMAGE_UPLOAD_LIMIT');
            assets.push(asset.id);
        }
        const plan = this.remember({ type: 'operation', effect: operation.effect, family: operation.family, operationId, input, requiresTransfer: assets.length > 0 || references > 0 });
        return { plan_id: plan.id, request_hash: plan.hash, operation_id: operationId, effect: plan.effect, requires_transfer: plan.requiresTransfer, assets: assets.map(id => this.assets.get(id)), expires_in_seconds: 300, request_preview: this.auth.sanitize(input), network_used: false };
    }
    prepareSignedUpload(assetId, url) { if (!isSignedPut(url))
        throw Error('SIGNED_PUT_REQUIRED'); const asset = this.assets.get(assetId); const p = this.remember({ type: 'signed_upload', effect: 'upload', assetId, url }); return { plan_id: p.id, request_hash: p.hash, effect: 'upload', asset, destination_origin: new URL(url).origin, network_used: false, expires_in_seconds: 300 }; }
    prepareDownload(artifactId, filename) { const url = this.artifacts.get(artifactId); if (!url)
        throw Error('UNKNOWN_ARTIFACT'); if (!/^[A-Za-z0-9_-]{1,80}\.(png|jpg|jpeg|webp|mp4|mov|webm|mp3|wav|m4a|srt|vtt|json)$/i.test(filename))
        throw Error('INVALID_DOWNLOAD_NAME'); const p = this.remember({ type: 'download', effect: 'read', artifactId, filename, url }); return { plan_id: p.id, effect: 'download', filename, destination_origin: new URL(url).origin, network_used: false }; }
    collectArtifacts(value, key = '', depth = 0) {
        if (depth > 20 || this.artifacts.size >= 100)
            return [];
        const found = [];
        if (typeof value === 'string' && /^(url|href)$/i.test(key) && allowedStorageUrl(value) && !/\/(status|cancel)\//.test(new URL(value).pathname)) {
            const id = randomUUID();
            this.artifacts.set(id, value);
            found.push({ artifact_id: id, url: value });
        }
        else if (Array.isArray(value))
            for (const item of value.slice(0, 100))
                found.push(...this.collectArtifacts(item, key, depth + 1));
        else if (value && typeof value === 'object')
            for (const [k, v] of Object.entries(value).slice(0, 100))
                found.push(...this.collectArtifacts(v, k, depth + 1));
        return found;
    }
    async execute(planId, confirm) {
        const p = this.plans.get(planId);
        if (!p)
            throw Error('UNKNOWN_PLAN');
        if (p.state !== 'PREPARED')
            throw Error('PLAN_ALREADY_USED');
        if (Date.now() - p.created > 300000)
            throw Error('PLAN_EXPIRED');
        if (!this.config.enabled || (p.family && !this.config.families[p.family]))
            throw Error('API_FAMILY_DISABLED');
        if (!confirm.confirm_execution)
            throw Error('CONFIRM_EXECUTION_REQUIRED');
        const transfer = p.requiresTransfer || p.effect === 'upload' || p.type === 'download' || p.input?.content_type === 'multipart/form-data';
        if (transfer && !confirm.confirm_transfer)
            throw Error('CONFIRM_TRANSFER_REQUIRED');
        if (p.effect === 'generate' && (!this.config.allowGeneration || !confirm.confirm_generation))
            throw Error('CONFIRM_GENERATION_REQUIRED');
        if (p.effect === 'cancel' && !confirm.confirm_cancel)
            throw Error('CONFIRM_CANCEL_REQUIRED');
        if (this.uncertain && p.effect !== 'read')
            throw Error('UNKNOWN_REQUIRES_MANUAL_REVIEW');
        if (p.effect === 'generate' && this.generations >= this.config.maxGenerations)
            throw Error('GENERATION_LIMIT');
        if (this.calls >= 100)
            throw Error('REQUEST_LIMIT');
        if (this.busy)
            throw Error('BUSY');
        if (Date.now() - this.last < this.config.minIntervalMs)
            throw Error('RATE_LIMITED');
        this.busy = true;
        let sent = false;
        try {
            let url = p.url, request, kind, limit = 1048576;
            if (p.type === 'signed_upload') {
                const asset = this.assets.get(p.assetId);
                request = { method: 'PUT', headers: { 'Content-Type': asset.mime, ...(new URL(url).hostname.endsWith('.blob.core.windows.net') ? { 'x-ms-blob-type': 'BlockBlob' } : {}) }, body: new Uint8Array(await this.assets.bytes(asset.id)) };
                kind = 'storage';
            }
            else if (p.type === 'download') {
                request = { method: 'GET' };
                kind = 'storage';
                limit = this.assets.maxBytes;
            }
            else {
                const op = this.catalog.get(p.operationId);
                const input = p.input;
                const target = buildTarget(op, input);
                url = target.url;
                kind = 'api';
                const headers = { ...target.headers, ...await this.auth.headers(op.family) };
                if (op.path === '/v3/custom-models' && this.env.FIREFLY_USER_TOKEN)
                    headers['x-user-token'] = `Bearer ${this.env.FIREFLY_USER_TOKEN.replace(/^Bearer\s+/i, '')}`;
                let body;
                if (input.content_type === 'multipart/form-data') {
                    const data = input.body;
                    const form = new FormData();
                    form.append('request', new Blob([JSON.stringify(data.request)], { type: 'application/json' }));
                    for (const id of data.files) {
                        const a = this.assets.get(id);
                        form.append('files', new Blob([new Uint8Array(await this.assets.bytes(id))], { type: a.mime }), a.relative_path.split(/[\\/]/).at(-1));
                    }
                    body = form;
                }
                else if (input.content_type?.includes('json')) {
                    headers['Content-Type'] = input.content_type;
                    body = JSON.stringify(input.body);
                }
                else if (input.content_type) {
                    headers['Content-Type'] = input.content_type;
                    body = new Uint8Array(await this.assets.bytes(input.body));
                }
                request = { method: op.method, headers, body };
            }
            // No automatic retry. The plan is consumed immediately before transmission.
            p.state = 'SENDING';
            this.calls++;
            if (p.effect === 'generate')
                this.generations++;
            sent = true;
            const response = await this.http.request(url, request, kind, limit, this.config.timeoutMs);
            if (response.status < 200 || response.status >= 300) {
                p.state = response.status >= 500 && p.effect !== 'read' ? 'UNKNOWN' : 'REJECTED';
                if (p.state === 'UNKNOWN')
                    this.uncertain = true;
                return { plan_id: p.id, state: p.state, http_status: response.status, retry_automatically: false };
            }
            if (p.type === 'download') {
                const relative = await this.assets.saveDownload(p.filename, response.bytes);
                p.state = 'SAVED';
                return { plan_id: p.id, state: p.state, relative_path: relative, bytes: response.bytes.length };
            }
            if (p.type === 'signed_upload') {
                p.state = 'UPLOADED';
                return { plan_id: p.id, state: p.state, bytes: this.assets.get(p.assetId).size, message: 'Use a separately authorized GET URL in the Adobe request; a signed PUT URL may not grant reads.' };
            }
            let data = {};
            if (response.bytes.length) {
                try {
                    data = JSON.parse(Buffer.from(response.bytes).toString('utf8'));
                }
                catch {
                    throw Error('INVALID_PROVIDER_RESPONSE');
                }
            }
            const safe = this.auth.sanitize(data);
            const json = safe;
            p.state = json?.jobId || json?.links?.result?.href || response.status === 202 ? 'SUBMITTED' : 'RESPONSE_RECEIVED';
            return { plan_id: p.id, state: p.state, http_status: response.status, operation_id: p.operationId, response: safe, artifacts: this.collectArtifacts(safe), retry_automatically: false };
        }
        catch (error) {
            if (sent) {
                p.state = p.effect === 'read' ? 'FAILED' : 'UNKNOWN';
                if (p.state === 'UNKNOWN')
                    this.uncertain = true;
                return { plan_id: p.id, state: p.state, error: 'REQUEST_FAILED_OR_RESPONSE_UNCERTAIN', retry_automatically: false };
            }
            throw error;
        }
        finally {
            this.busy = false;
            this.last = Date.now();
        }
    }
}
