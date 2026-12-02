import type { Config, Mode } from './config.js';
import { type UpstreamFactory } from './upstream.js';
export type Job = {
    request_id: string;
    mode: Mode;
    kind: 'image' | 'video';
    state: string;
    created_at: string;
    provider_job_id?: string;
    outputs?: string[];
    statusUrl?: string;
};
export declare function safeError(error: unknown): string;
export declare function artifactUrl(raw: unknown): string | undefined;
export declare function summary(result: unknown): Record<string, unknown>;
export declare class FireflyService {
    readonly config: Config;
    private readonly factory;
    private clients;
    private assistedPlans;
    private jobs;
    private busy;
    private generationCount;
    private uncertain;
    private webActions;
    private lastOperation;
    constructor(config: Config, factory?: UpstreamFactory);
    status(): {
        api: {
            enabled: boolean;
            connected: boolean;
        };
        web: {
            enabled: boolean;
            connected: boolean;
        };
        web_actions_this_session: number;
        max_web_actions: number;
        allow_generation: boolean;
        uncertain_generation_requires_manual_review: boolean;
        queue: {
            active: number;
            waiting: number;
            policy: string;
        };
        generation_requests_this_session: number;
        max_generation_requests_this_session: number;
        recent_jobs: {
            request_id: string;
            mode: Mode;
            kind: "image" | "video";
            state: string;
            created_at: string;
            provider_job_id?: string;
            outputs?: string[];
        }[];
        warning: string;
    };
    capabilities(): {
        api: {
            upstream: string;
            commit: string;
            supported: string[];
            enabled: boolean;
            auth: string;
        };
        web: {
            upstream: string;
            commit: string;
            supported: string[];
            enabled: boolean;
            auth: string;
        };
        unsupported: string[];
        verification: string;
        guardrails: string[];
    };
    private enabled;
    private client;
    private operation;
    openLogin(input: unknown): Promise<{
        status: string;
        message: string;
    }>;
    generate(kind: 'image' | 'video', input: unknown): Promise<{
        request_id: string;
        mode: Mode;
        kind: "image" | "video";
        state: string;
        created_at: string;
        provider_job_id?: string;
        outputs?: string[];
    }>;
    jobStatus(input: unknown): Promise<{
        request_id: string;
        mode: Mode;
        kind: "image" | "video";
        state: string;
        created_at: string;
        provider_job_id?: string;
        outputs?: string[];
    }>;
    assisted(name: 'firefly_web_observe' | 'firefly_web_prepare' | 'firefly_web_execute', args: Record<string, unknown>): Promise<Record<string, unknown>>;
    private disconnect;
    close(): Promise<void>;
}
