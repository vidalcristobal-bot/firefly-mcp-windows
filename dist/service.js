import { imageInput, videoInput, jobInput } from './schemas.js';
import { connectUpstream } from './upstream.js';
import { isAllowedApiUrl } from './api-network-guard.js';
import { z } from 'zod';
const publicCodes = new Set(['MODE_DISABLED', 'GENERATION_DISABLED', 'GENERATION_LIMIT', 'BUSY', 'RATE_LIMITED', 'DUPLICATE_REQUEST_ID',
    'API_CREDENTIALS_MISSING', 'UPSTREAM_NOT_PREPARED_OR_INTEGRITY_FAILED', 'MODE_IN_USE_OR_STALE_LOCK',
    'UPSTREAM_CONNECTION_FAILED', 'UNKNOWN_JOB', 'POLL_NOT_AVAILABLE', 'INVALID_UPSTREAM_RESPONSE', 'RESPONSE_TOO_LARGE', 'UNCERTAIN_PREVIOUS_GENERATION']);
export function safeError(error) {
    if (error instanceof z.ZodError)
        return 'INVALID_ARGUMENTS';
    return error instanceof Error && publicCodes.has(error.message) ? error.message : 'OPERATION_FAILED';
}
export function artifactUrl(raw) {
    if (typeof raw !== 'string' || raw.length > 4096)
        return undefined;
    try {
        const url = new URL(raw);
        if (url.protocol !== 'https:' || url.username || url.password || url.port)
            return undefined;
        const domains = ['adobe.io', 'adobe.com', 'amazonaws.com', 'windows.net', 'adobestatic.com', 'adobecdn.com'];
        if (!domains.some(domain => url.hostname === domain || url.hostname.endsWith(`.${domain}`)))
            return undefined;
        if ([...url.searchParams.keys()].some(k => /^(access_token|client_secret|authorization)$/i.test(k)))
            return undefined;
        return raw;
    }
    catch {
        return undefined;
    }
}
function object(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
export function summary(result) {
    if (Buffer.byteLength(JSON.stringify(result)) > 131072)
        throw new Error('RESPONSE_TOO_LARGE');
    const raw = object(result);
    if (raw.isError === true || !Array.isArray(raw.content))
        throw new Error('INVALID_UPSTREAM_RESPONSE');
    const block = raw.content.find((item) => object(item).type === 'text');
    const text = object(block).text;
    if (typeof text !== 'string')
        throw new Error('INVALID_UPSTREAM_RESPONSE');
    try {
        return object(JSON.parse(text));
    }
    catch {
        throw new Error('INVALID_UPSTREAM_RESPONSE');
    }
}
function outputUrls(data) {
    const response = object(data.response);
    const result = object(response.result);
    const list = data.artifactUrls ?? data.outputs ?? response.outputs ?? result.outputs;
    if (!Array.isArray(list))
        return [];
    return list.slice(0, 8).flatMap(item => {
        const value = typeof item === 'string' ? item : object(item).url ?? object(object(item).image).url ?? object(object(item).video).url;
        const url = artifactUrl(value);
        return url ? [url] : [];
    });
}
function publicJob(job) {
    const { statusUrl: _hidden, ...publicData } = job;
    return publicData;
}
export class FireflyService {
    config;
    factory;
    clients = new Map();
    assistedPlans = new Map();
    jobs = new Map();
    busy = false;
    generationCount = 0;
    uncertain = false;
    webActions = 0;
    lastOperation = 0;
    constructor(config, factory = connectUpstream) {
        this.config = config;
        this.factory = factory;
    }
    status() {
        return {
            api: { enabled: this.config.apiEnabled, connected: this.clients.has('api') },
            web: { enabled: this.config.webEnabled, connected: this.clients.has('web') },
            web_actions_this_session: this.webActions, max_web_actions: this.config.maxWebActions, allow_generation: this.config.allowGeneration, uncertain_generation_requires_manual_review: this.uncertain,
            queue: { active: this.busy ? 1 : 0, waiting: 0, policy: 'reject_when_busy' },
            generation_requests_this_session: this.generationCount, max_generation_requests_this_session: this.config.maxGenerations,
            recent_jobs: [...this.jobs.values()].slice(-10).map(publicJob),
            warning: 'Límites y deduplicación por proceso. UNKNOWN puede haber consumido créditos. No reintentar automáticamente.'
        };
    }
    capabilities() {
        return {
            api: { upstream: 'Focus-GTS/firefly-services-mcp', commit: 'b2ea3c87b603affced851a7b771bba6814dc3b18',
                supported: ['text_to_image', 'text_to_video', 'poll_own_api_job'], enabled: this.config.apiEnabled,
                auth: 'OAuth Server-to-Server Adobe enterprise; credenciales propias por variables de entorno' },
            web: { upstream: 'peroxide-dev/adobe-firefly-mcp (fork reducido y endurecido)', commit: '2942e6b306fef2a7a5c91a6b20c74ac4cec56b94',
                supported: ['manual_login', 'text_to_image', 'text_to_video'], enabled: this.config.webEnabled,
                auth: 'Login Adobe manual en perfil privado; MFA/CAPTCHA a cargo del usuario; sin copiar sesión personal' },
            unsupported: ['audio', 'music', 'speech', 'upscale', 'photoshop', 'lightroom', 'image_upload', 'reference_images', 'fill', 'expand', 'automatic_download', 'all_firefly_services'],
            verification: 'Pruebas locales con mocks. Sin prueba contra cuenta Adobe ni Windows real.',
            guardrails: ['disabled_by_default', 'explicit_generation_confirmation', 'strict_schemas', 'single_operation', 'no_automatic_retry',
                'bounded_stdio', 'bounded_api_fetch', 'fixed_upstream_process', 'no_arbitrary_command', 'no_cookie_export']
        };
    }
    enabled(mode) {
        if (!(mode === 'api' ? this.config.apiEnabled : this.config.webEnabled))
            throw new Error('MODE_DISABLED');
    }
    async client(mode) {
        this.enabled(mode);
        let client = this.clients.get(mode);
        if (!client) {
            client = await this.factory(mode);
            this.clients.set(mode, client);
        }
        return client;
    }
    async operation(fn) {
        if (this.busy)
            throw new Error('BUSY');
        if (Date.now() - this.lastOperation < this.config.minIntervalMs)
            throw new Error('RATE_LIMITED');
        this.busy = true;
        try {
            return await fn();
        }
        finally {
            this.busy = false;
            this.lastOperation = Date.now();
        }
    }
    async openLogin(input) {
        z.object({ confirm_open_browser: z.literal(true) }).strict().parse(input);
        this.enabled('web');
        return this.operation(async () => {
            const client = await this.client('web');
            try {
                const data = summary(await client.call('firefly_open_login', {}, Math.min(45000, this.config.timeoutMs)));
                if (data.status !== 'opened')
                    throw new Error('UPSTREAM_CONNECTION_FAILED');
                return { status: 'MANUAL_LOGIN_REQUIRED', message: 'Complete el acceso Adobe en la ventana privada. Esta acción no genera contenido.' };
            }
            catch {
                await this.disconnect('web');
                throw new Error('UPSTREAM_CONNECTION_FAILED');
            }
        });
    }
    async generate(kind, input) {
        const args = kind === 'image' ? imageInput.parse(input) : videoInput.parse(input);
        this.enabled(args.mode);
        if (!this.config.allowGeneration)
            throw new Error('GENERATION_DISABLED');
        if (this.uncertain)
            throw new Error('UNCERTAIN_PREVIOUS_GENERATION');
        if (this.jobs.has(args.request_id))
            throw new Error('DUPLICATE_REQUEST_ID');
        if (this.generationCount >= this.config.maxGenerations)
            throw new Error('GENERATION_LIMIT');
        return this.operation(async () => {
            const client = await this.client(args.mode);
            // Record before dispatch, including indeterminate failures. Never auto-repeat this id.
            const job = { request_id: args.request_id, mode: args.mode, kind, state: 'SUBMITTING', created_at: new Date().toISOString() };
            this.jobs.set(job.request_id, job);
            this.generationCount += 1;
            const tool = kind === 'video' ? 'firefly_generate_video' : args.mode === 'api' ? 'firefly_generate_image' : 'firefly_generate';
            const upstreamArgs = { prompt: args.prompt };
            if (args.mode === 'api') {
                upstreamArgs.size = args.size;
                if (kind === 'image') {
                    upstreamArgs.num_variations = 'count' in args ? args.count : 1;
                    upstreamArgs.return_inline_image = false;
                }
            }
            else if (kind === 'image')
                upstreamArgs.count = 'count' in args ? args.count : 1;
            try {
                const data = summary(await client.call(tool, upstreamArgs, this.config.timeoutMs));
                job.outputs = outputUrls(data);
                if (args.mode === 'web') {
                    job.state = ['NOT_SUBMITTED', 'UNKNOWN', 'COMPLETED'].includes(String(data.status)) ? String(data.status) : 'UNKNOWN';
                    if (job.state === 'COMPLETED' && job.outputs.length === 0)
                        job.state = 'UNKNOWN';
                }
                else if (kind === 'video' && typeof data.jobId === 'string' && data.jobId.length <= 128 &&
                    typeof data.statusUrl === 'string' && isAllowedApiUrl(data.statusUrl) && new URL(data.statusUrl).hostname === 'firefly-api.adobe.io') {
                    job.provider_job_id = data.jobId;
                    job.statusUrl = data.statusUrl;
                    job.state = 'SUBMITTED';
                }
                else
                    job.state = data.ok === true && job.outputs.length > 0 ? 'COMPLETED' : 'UNKNOWN';
            }
            catch {
                job.state = 'UNKNOWN';
                await this.disconnect(args.mode);
            }
            if (job.state === 'UNKNOWN')
                this.uncertain = true;
            return publicJob(job);
        });
    }
    async jobStatus(input) {
        const { request_id } = jobInput.parse(input);
        const job = this.jobs.get(request_id);
        if (!job)
            throw new Error('UNKNOWN_JOB');
        if (!job.statusUrl || job.state === 'COMPLETED' || job.state === 'FAILED')
            return publicJob(job);
        this.enabled('api');
        return this.operation(async () => {
            const client = await this.client('api');
            try {
                const data = summary(await client.call('firefly_get_job_status', { status_url: job.statusUrl, return_inline_image: false }, Math.min(this.config.timeoutMs, 45000)));
                if (data.succeeded === true)
                    job.state = 'COMPLETED';
                else if (data.done === true && data.ok === false)
                    job.state = 'FAILED';
                job.outputs = outputUrls(data);
                return publicJob(job);
            }
            catch {
                await this.disconnect('api');
                return { ...publicJob(job), poll_error: 'POLL_FAILED_NO_AUTOMATIC_RETRY' };
            }
        });
    }
    async assisted(name, args) {
        this.enabled('web');
        if (this.busy)
            throw new Error('BUSY');
        const effect = name === 'firefly_web_execute' ? this.assistedPlans.get(String(args.plan_id)) : undefined;
        if (name === 'firefly_web_execute') {
            if (!effect)
                throw new Error('UNKNOWN_PLAN');
            if (this.uncertain)
                throw new Error('UNCERTAIN_PREVIOUS_GENERATION');
            if (effect.generation && (!this.config.allowGeneration || args.confirm_generation !== true))
                throw new Error('GENERATION_DISABLED');
            if (this.webActions >= this.config.maxWebActions)
                throw new Error('WEB_ACTION_LIMIT');
            if (effect.transfer && args.confirm_transfer !== true)
                throw new Error('CONFIRM_TRANSFER_REQUIRED');
        }
        this.busy = true;
        try {
            const client = await this.client('web');
            if (name === 'firefly_web_execute')
                this.webActions++;
            if (name === 'firefly_web_execute')
                this.assistedPlans.delete(String(args.plan_id));
            const data = summary(await client.call(name, args, this.config.timeoutMs));
            if (name === 'firefly_web_prepare' && typeof data.plan_id === 'string' && data.effect && typeof data.effect === 'object') {
                if (this.assistedPlans.size >= 100)
                    throw new Error('PLAN_LIMIT');
                this.assistedPlans.set(data.plan_id, data.effect);
            }
            if (data.state === 'UNKNOWN')
                this.uncertain = true;
            return data;
        }
        catch (error) {
            if (name === 'firefly_web_execute') {
                this.uncertain = true;
                await this.disconnect('web');
                return { state: 'UNKNOWN', retry_automatically: false };
            }
            throw error;
        }
        finally {
            this.busy = false;
        }
    }
    async disconnect(mode) {
        const client = this.clients.get(mode);
        this.clients.delete(mode);
        await client?.close().catch(() => { });
    }
    async close() { await Promise.all([...this.clients.keys()].map(mode => this.disconnect(mode))); }
}
