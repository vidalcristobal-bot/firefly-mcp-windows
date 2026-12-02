import type { Mode } from './config.js';
export interface Upstream {
    call(name: string, args: Record<string, unknown>, timeoutMs: number): Promise<unknown>;
    close(): Promise<void>;
}
export type UpstreamFactory = (mode: Mode) => Promise<Upstream>;
export declare const UPSTREAM_ALLOWLIST: {
    readonly api: readonly ["firefly_generate_image", "firefly_generate_video", "firefly_get_job_status"];
    readonly web: readonly ["firefly_generate", "firefly_generate_video", "firefly_open_login", "firefly_web_observe", "firefly_web_prepare", "firefly_web_execute"];
};
export declare function connectUpstream(mode: Mode, env?: NodeJS.ProcessEnv): Promise<Upstream>;
