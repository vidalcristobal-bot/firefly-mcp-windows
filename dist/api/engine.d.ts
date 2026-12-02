import { Catalog, type Family, type Effect } from './catalog.js';
import { AssetStore } from './assets.js';
import { AdobeAuth } from './auth.js';
import { Http } from './http.js';
export type ApiConfig = {
    enabled: boolean;
    families: Record<Family, boolean>;
    allowGeneration: boolean;
    maxGenerations: number;
    timeoutMs: number;
    minIntervalMs: number;
};
export declare class ApiEngine {
    readonly catalog: Catalog;
    readonly assets: AssetStore;
    readonly config: ApiConfig;
    private readonly http;
    private readonly env;
    private plans;
    private artifacts;
    private busy;
    private generations;
    private calls;
    private last;
    private uncertain;
    readonly auth: AdobeAuth;
    constructor(catalog: Catalog, assets: AssetStore, config: ApiConfig, http?: Http, env?: NodeJS.ProcessEnv);
    status(): {
        enabled: boolean;
        families: Record<Family, boolean>;
        connected: boolean;
        request_model: string;
        busy: boolean;
        generations: number;
        max_generations: number;
        requests: number;
        unknown_requires_manual_review: boolean;
        plans: number;
    };
    private remember;
    private scanUrls;
    prepare(operationId: string, raw: unknown): {
        plan_id: string;
        request_hash: string;
        operation_id: string;
        effect: Effect;
        requires_transfer: boolean | undefined;
        assets: import("./assets.js").Asset[];
        expires_in_seconds: number;
        request_preview: unknown;
        network_used: boolean;
    };
    prepareSignedUpload(assetId: string, url: string): {
        plan_id: string;
        request_hash: string;
        effect: string;
        asset: import("./assets.js").Asset;
        destination_origin: string;
        network_used: boolean;
        expires_in_seconds: number;
    };
    prepareDownload(artifactId: string, filename: string): {
        plan_id: string;
        effect: string;
        filename: string;
        destination_origin: string;
        network_used: boolean;
    };
    private collectArtifacts;
    execute(planId: string, confirm: {
        confirm_execution: boolean;
        confirm_generation?: boolean;
        confirm_transfer?: boolean;
        confirm_cancel?: boolean;
    }): Promise<{
        plan_id: string;
        state: string;
        http_status: number;
        retry_automatically: boolean;
        relative_path?: undefined;
        bytes?: undefined;
        message?: undefined;
        operation_id?: undefined;
        response?: undefined;
        artifacts?: undefined;
        error?: undefined;
    } | {
        plan_id: string;
        state: string;
        relative_path: string;
        bytes: number;
        http_status?: undefined;
        retry_automatically?: undefined;
        message?: undefined;
        operation_id?: undefined;
        response?: undefined;
        artifacts?: undefined;
        error?: undefined;
    } | {
        plan_id: string;
        state: string;
        bytes: number;
        message: string;
        http_status?: undefined;
        retry_automatically?: undefined;
        relative_path?: undefined;
        operation_id?: undefined;
        response?: undefined;
        artifacts?: undefined;
        error?: undefined;
    } | {
        plan_id: string;
        state: string;
        http_status: number;
        operation_id: string | undefined;
        response: unknown;
        artifacts: {
            artifact_id: string;
            url: string;
        }[];
        retry_automatically: boolean;
        relative_path?: undefined;
        bytes?: undefined;
        message?: undefined;
        error?: undefined;
    } | {
        plan_id: string;
        state: string;
        error: string;
        retry_automatically: boolean;
        http_status?: undefined;
        relative_path?: undefined;
        bytes?: undefined;
        message?: undefined;
        operation_id?: undefined;
        response?: undefined;
        artifacts?: undefined;
    }>;
}
