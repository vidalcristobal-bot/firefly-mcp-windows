import { type BrowserContext, type Page, type ElementHandle } from 'playwright';
export declare const TIMEOUT_MS = 180000;
export declare function allowedUrl(value: string): boolean;
export declare function privateDataDir(env?: NodeJS.ProcessEnv): string;
export interface Result {
    status: 'NOT_SUBMITTED' | 'UNKNOWN' | 'COMPLETED';
    submitted: boolean;
    artifactUrls?: string[];
    message: string;
}
export interface PageLike {
    goto: Page['goto'];
    locator: Page['locator'];
    evaluate: Page['evaluate'];
    url: Page['url'];
    waitForTimeout: Page['waitForTimeout'];
}
export declare function mediaUrls(page: PageLike, kind: 'image' | 'video'): Promise<string[]>;
export declare function generateOnce(page: PageLike, kind: 'image' | 'video', prompt: string, count?: number, timeoutMs?: number): Promise<Result>;
export declare class HardenedBrowser {
    private readonly launch;
    private context?;
    private page?;
    private busy;
    private uncertain;
    private readonly assisted;
    constructor(launch?: (userDataDir: string, options?: {
        acceptDownloads?: boolean;
        args?: Array<string>;
        artifactsDir?: string;
        baseURL?: string;
        bypassCSP?: boolean;
        channel?: string;
        chromiumSandbox?: boolean;
        clientCertificates?: Array<{
            origin: string;
            certPath?: string;
            cert?: Buffer;
            keyPath?: string;
            key?: Buffer;
            pfxPath?: string;
            pfx?: Buffer;
            passphrase?: string;
        }>;
        colorScheme?: null | "light" | "dark" | "no-preference";
        contrast?: null | "no-preference" | "more";
        deviceScaleFactor?: number;
        downloadsPath?: string;
        env?: {
            [key: string]: string | undefined;
        };
        executablePath?: string;
        extraHTTPHeaders?: {
            [key: string]: string;
        };
        firefoxUserPrefs?: {
            [key: string]: string | number | boolean;
        };
        forcedColors?: null | "active" | "none";
        geolocation?: {
            latitude: number;
            longitude: number;
            accuracy?: number;
        };
        handleSIGHUP?: boolean;
        handleSIGINT?: boolean;
        handleSIGTERM?: boolean;
        hasTouch?: boolean;
        headless?: boolean;
        httpCredentials?: {
            username: string;
            password: string;
            origin?: string;
            send?: "unauthorized" | "always";
        };
        ignoreDefaultArgs?: boolean | Array<string>;
        ignoreHTTPSErrors?: boolean;
        isMobile?: boolean;
        javaScriptEnabled?: boolean;
        locale?: string;
        logger?: import("playwright").Logger;
        offline?: boolean;
        permissions?: Array<string>;
        proxy?: {
            server: string;
            bypass?: string;
            username?: string;
            password?: string;
        };
        recordHar?: {
            omitContent?: boolean;
            content?: "omit" | "embed" | "attach";
            path: string;
            mode?: "full" | "minimal";
            urlFilter?: string | RegExp;
        };
        recordVideo?: {
            dir?: string;
            size?: {
                width: number;
                height: number;
            };
            showActions?: {
                duration?: number;
                position?: "top-left" | "top" | "top-right" | "bottom-left" | "bottom" | "bottom-right";
                fontSize?: number;
            };
        };
        reducedMotion?: null | "reduce" | "no-preference";
        screen?: {
            width: number;
            height: number;
        };
        serviceWorkers?: "allow" | "block";
        slowMo?: number;
        strictSelectors?: boolean;
        timeout?: number;
        timezoneId?: string;
        tracesDir?: string;
        userAgent?: string;
        viewport?: null | {
            width: number;
            height: number;
        };
    }) => Promise<BrowserContext>);
    private getPage;
    observeView(): Promise<{
        observation_id: `${string}-${string}-${string}-${string}-${string}`;
        url_origin: string;
        controls: {
            choices?: string[] | undefined;
            id: string;
            role: string;
            label: string;
            actions: Action[];
        }[];
        state?: undefined;
        reason?: undefined;
    } | {
        state: string;
        reason: string;
    }>;
    prepareAction(input: PrepareInput): Promise<{
        plan_id: string;
        preview: {
            value?: string | boolean | undefined;
            role: string;
            label: string;
            action: Action;
        };
        effect: {
            generation: boolean;
            transfer: boolean;
            navigation: boolean;
        };
        state?: undefined;
        reason?: undefined;
    } | {
        state: string;
        reason: string;
    }>;
    executeAction(input: ExecuteInput): Promise<{
        state: string;
        message: string;
        reason?: undefined;
    } | {
        state: string;
        reason: string;
    }>;
    openLogin(): Promise<{
        status: string;
    }>;
    generate(kind: 'image' | 'video', prompt: string, count?: number): Promise<Result>;
    close(): Promise<void>;
}
export type Action = 'click' | 'fill' | 'select' | 'check' | 'upload';
export interface PrepareInput {
    observation_id: string;
    control_id: string;
    action: Action;
    value?: string | boolean;
    asset_relative_path?: string;
    asset_sha256?: string;
}
export interface ExecuteInput {
    plan_id: string;
    request_id: string;
    confirm_execution: true;
    confirm_generation?: true;
    confirm_transfer?: true;
}
export interface Descriptor {
    role: string;
    label: string;
    actions: Action[];
    href?: string;
    choices?: string[];
    tag: string;
    type: string;
    checked?: boolean;
}
export interface BoundControl {
    id: string;
    descriptor: Descriptor;
    fingerprint: string;
    handle: ElementHandle<Element>;
}
export declare function fireflyLink(raw: string): boolean;
export declare function describeControl(handle: ElementHandle<Element>): Promise<Descriptor | null>;
export declare function controlFingerprint(d: Descriptor): string;
export interface AssistedPort {
    currentPage(): Page | undefined;
    capture(page: Page): Promise<BoundControl[]>;
    describe(control: BoundControl): Promise<Descriptor | null>;
}
export declare function approvedAsset(relative: string, sha: string, env?: NodeJS.ProcessEnv): Promise<{
    name: string;
    mimeType: string;
    buffer: NonSharedBuffer;
}>;
export declare class AssistedController {
    private observation?;
    private plans;
    private requests;
    private busy;
    private uncertain;
    private readonly port;
    constructor(currentPage: () => Page | undefined, port?: AssistedPort);
    invalidate(): void;
    observe(): Promise<{
        state: string;
        reason: string;
        observation_id?: undefined;
        url_origin?: undefined;
        controls?: undefined;
    } | {
        observation_id: `${string}-${string}-${string}-${string}-${string}`;
        url_origin: string;
        controls: {
            choices?: string[] | undefined;
            id: string;
            role: string;
            label: string;
            actions: Action[];
        }[];
        state?: undefined;
        reason?: undefined;
    }>;
    private fresh;
    prepare(i: PrepareInput): Promise<{
        state: string;
        reason: string;
        plan_id?: undefined;
        preview?: undefined;
        effect?: undefined;
    } | {
        plan_id: string;
        preview: {
            value?: string | boolean | undefined;
            role: string;
            label: string;
            action: Action;
        };
        effect: {
            generation: boolean;
            transfer: boolean;
            navigation: boolean;
        };
        state?: undefined;
        reason?: undefined;
    }>;
    execute(i: ExecuteInput): Promise<{
        state: string;
        reason: string;
        message?: undefined;
    } | {
        state: string;
        message: string;
        reason?: undefined;
    }>;
}
//# sourceMappingURL=hardened.d.ts.map