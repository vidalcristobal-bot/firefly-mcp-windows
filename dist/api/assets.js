import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.tif': 'image/tiff', '.tiff': 'image/tiff', '.jxl': 'image/jxl', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.aep': 'application/octet-stream', '.mogrt': 'application/octet-stream', '.ttf': 'font/ttf', '.otf': 'font/otf', '.srt': 'application/x-subrip', '.vtt': 'text/vtt' };
export class AssetStore {
    root;
    maxBytes;
    assets = new Map();
    constructor(root, maxBytes = 64 * 1024 * 1024) {
        this.root = root;
        this.maxBytes = maxBytes;
        if (!path.isAbsolute(root))
            throw Error('ASSET_ROOT_MUST_BE_ABSOLUTE');
    }
    async file(relative) {
        if (!relative || relative.length > 240 || path.isAbsolute(relative) || /[:\0]/.test(relative) || relative.split(/[\\/]/).some(p => p === '..' || p === '.' || !p))
            throw Error('ASSET_PATH_BLOCKED');
        const root = await fs.realpath(this.root);
        const file = path.resolve(root, ...relative.split(/[\\/]/));
        const actual = await fs.realpath(file);
        const rel = path.relative(root, actual);
        if (rel.startsWith('..') || path.isAbsolute(rel) || (await fs.lstat(file)).isSymbolicLink())
            throw Error('ASSET_PATH_BLOCKED');
        const stat = await fs.stat(actual);
        if (!stat.isFile() || stat.size < 1 || stat.size > this.maxBytes)
            throw Error('ASSET_SIZE_BLOCKED');
        return actual;
    }
    async readBounded(file) {
        const handle = await fs.open(file, 'r');
        const chunks = [];
        let total = 0;
        try {
            const stat = await handle.stat();
            if (stat.size > this.maxBytes || !stat.isFile())
                throw Error('ASSET_SIZE_BLOCKED');
            while (true) {
                const part = Buffer.alloc(Math.min(1024 * 1024, this.maxBytes - total + 1));
                const { bytesRead } = await handle.read(part, 0, part.length, null);
                if (!bytesRead)
                    break;
                total += bytesRead;
                if (total > this.maxBytes)
                    throw Error('ASSET_SIZE_BLOCKED');
                chunks.push(part.subarray(0, bytesRead));
            }
            return Buffer.concat(chunks);
        }
        finally {
            await handle.close();
        }
    }
    async register(relative) {
        if (this.assets.size >= 100)
            throw Error('ASSET_LIMIT');
        const file = await this.file(relative);
        const mime = MIME[path.extname(file).toLowerCase()];
        if (!mime)
            throw Error('ASSET_TYPE_BLOCKED');
        const bytes = await this.readBounded(file);
        if (bytes.length > this.maxBytes)
            throw Error('ASSET_SIZE_BLOCKED');
        const asset = { id: randomUUID(), relative_path: relative, sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length, mime };
        this.assets.set(asset.id, asset);
        return { ...asset };
    }
    get(id) { const asset = this.assets.get(id); if (!asset)
        throw Error('UNKNOWN_ASSET'); return { ...asset }; }
    async bytes(id) { const asset = this.get(id); const file = await this.file(asset.relative_path); const bytes = await this.readBounded(file); if (bytes.length !== asset.size || createHash('sha256').update(bytes).digest('hex') !== asset.sha256)
        throw Error('ASSET_CHANGED'); return bytes; }
    async saveDownload(name, bytes) {
        if (!/^[A-Za-z0-9_-]{1,80}\.(png|jpg|jpeg|webp|mp4|mov|webm|mp3|wav|m4a|srt|vtt|json)$/i.test(name) || bytes.byteLength > this.maxBytes)
            throw Error('DOWNLOAD_NAME_OR_SIZE_BLOCKED');
        const root = await fs.realpath(this.root);
        const dir = path.join(root, 'downloads');
        await fs.mkdir(dir, { recursive: true, mode: 0o700 });
        if ((await fs.realpath(dir)) !== dir)
            throw Error('DOWNLOAD_PATH_BLOCKED');
        await fs.writeFile(path.join(dir, name), bytes, { flag: 'wx', mode: 0o600 });
        return `downloads/${name}`;
    }
}
