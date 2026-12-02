export type Asset = {
    id: string;
    relative_path: string;
    sha256: string;
    size: number;
    mime: string;
};
export declare class AssetStore {
    readonly root: string;
    readonly maxBytes: number;
    private assets;
    constructor(root: string, maxBytes?: number);
    private file;
    private readBounded;
    register(relative: string): Promise<Asset>;
    get(id: string): Asset;
    bytes(id: string): Promise<Buffer>;
    saveDownload(name: string, bytes: Uint8Array): Promise<string>;
}
