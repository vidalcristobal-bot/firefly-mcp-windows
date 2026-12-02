// Hardened local adapter derived from adobe-firefly-mcp (MIT, Anik).
import path from 'node:path';
import os from 'node:os';
import { mkdir, realpath, lstat, readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
export const TIMEOUT_MS = 180_000;
const HOSTS = ['adobe.com', 'adobe.io', 'adobecdn.com', 'adobestatic.com', 'adobelogin.com', 'adobedtm.com'];
export function allowedUrl(value) {
    try {
        const u = new URL(value);
        return u.protocol === 'https:' && !u.username && !u.password && (!u.port || u.port === '443') && HOSTS.some(h => u.hostname === h || u.hostname.endsWith('.' + h));
    }
    catch {
        return false;
    }
}
export function privateDataDir(env = process.env) {
    const base = env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share');
    // A caller cannot redirect a profile into an existing personal Chrome profile.
    return path.join(base, 'FireflyMCP', 'web');
}
export async function mediaUrls(page, kind) {
    const urls = await page.evaluate((mediaKind) => {
        const nodes = mediaKind === 'video' ? Array.from(document.querySelectorAll('video, video source')) : Array.from(document.querySelectorAll('img'));
        return nodes.filter(n => !(n instanceof HTMLImageElement) || (n.naturalWidth >= 256 && n.naturalHeight >= 256))
            .map(n => n.currentSrc || n.getAttribute('src') || '')
            .filter(Boolean);
    }, kind);
    return [...new Set(urls.filter(allowedUrl))];
}
export async function generateOnce(page, kind, prompt, count = 1, timeoutMs = TIMEOUT_MS) {
    let clickAttempted = false;
    try {
        await page.goto(`https://firefly.adobe.com/generate/${kind === 'video' ? 'video' : 'images'}`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
        if (!allowedUrl(page.url()) || new URL(page.url()).hostname !== 'firefly.adobe.com')
            throw new Error('not-ready');
        // Deliberately no selector recovery, broad text fallback, dialog acceptance or model fallback.
        const input = page.locator('textarea[aria-label="Prompt"], textarea[placeholder*="Describe"], [role="textbox"][contenteditable="true"]');
        if (await input.count() !== 1)
            throw new Error('manual-setup-required');
        const button = page.locator(kind === 'video' ? '[data-testid="video-generation-generate-button"]' : '[data-testid="generate-button"]');
        if (await button.count() !== 1 || !await button.isVisible() || !await button.isEnabled())
            throw new Error('manual-setup-required');
        await input.fill(prompt, { timeout: 5_000 });
        const previous = new Set(await mediaUrls(page, kind));
        clickAttempted = true; // A timeout after this boundary can still mean charged/submitted.
        await button.click({ timeout: 5_000, noWaitAfter: true });
        const deadline = Date.now() + Math.min(Math.max(timeoutMs, 0), TIMEOUT_MS - 40_000);
        while (Date.now() < deadline) {
            const fresh = (await mediaUrls(page, kind)).filter(url => !previous.has(url));
            if (fresh.length)
                return { status: 'COMPLETED', submitted: true, artifactUrls: fresh.slice(0, count), message: 'New media URLs observed; review the result in Firefly. No files downloaded.' };
            await page.waitForTimeout(Math.min(1_000, Math.max(0, deadline - Date.now())));
        }
        return { status: 'UNKNOWN', submitted: true, message: 'Submission may have consumed credits. Check Firefly manually; do not retry automatically.' };
    }
    catch {
        return clickAttempted
            ? { status: 'UNKNOWN', submitted: true, message: 'Submission outcome is uncertain. Check Firefly manually; do not retry automatically.' }
            : { status: 'NOT_SUBMITTED', submitted: false, message: 'No Generate click attempted. Open login and finish sign-in or page setup manually; UI selectors may need maintenance.' };
    }
}
export class HardenedBrowser {
    launch;
    context;
    page;
    busy = false;
    uncertain = false;
    assisted = new AssistedController(() => this.page);
    constructor(launch = chromium.launchPersistentContext.bind(chromium)) {
        this.launch = launch;
    }
    async getPage() {
        if (!this.context) {
            const root = privateDataDir();
            await mkdir(root, { recursive: true, mode: 0o700 });
            this.context = await this.launch(path.join(root, 'profile'), { headless: false, acceptDownloads: false, serviceWorkers: 'block', timeout: 30_000 });
            await this.context.route('**/*', route => allowedUrl(route.request().url()) ? route.continue() : route.abort());
            this.page = this.context.pages()[0] || await this.context.newPage();
            this.page.setDefaultTimeout(5_000);
            this.page.setDefaultNavigationTimeout(30_000);
            this.context.on('page', popup => { if (popup !== this.page)
                void popup.close(); });
        }
        return this.page;
    }
    async observeView() { if (this.busy)
        return { state: 'NOT_SUBMITTED', reason: 'BUSY' }; return this.assisted.observe(); }
    async prepareAction(input) { if (this.busy)
        return { state: 'NOT_SUBMITTED', reason: 'BUSY' }; return this.assisted.prepare(input); }
    async executeAction(input) { if (this.busy || this.uncertain)
        return { state: 'NOT_SUBMITTED', reason: 'BUSY_OR_PRIOR_UNKNOWN' }; this.busy = true; try {
        const r = await this.assisted.execute(input);
        this.uncertain = r.state === 'UNKNOWN';
        return r;
    }
    finally {
        this.busy = false;
    } }
    async openLogin() {
        if (this.busy)
            return { status: 'busy' };
        this.busy = true;
        this.assisted.invalidate();
        try {
            await (await this.getPage()).goto('https://firefly.adobe.com/', { waitUntil: 'domcontentloaded', timeout: 30_000 });
            return { status: 'opened' };
        }
        catch {
            return { status: 'unavailable' };
        }
        finally {
            this.busy = false;
        }
    }
    async generate(kind, prompt, count = 1) {
        if (this.busy || this.uncertain)
            return { status: 'NOT_SUBMITTED', submitted: false, message: this.uncertain ? 'Prior outcome UNKNOWN; inspect Firefly manually before restarting this backend.' : 'Another operation is running.' };
        this.busy = true;
        this.assisted.invalidate();
        try {
            const r = await generateOnce(await this.getPage(), kind, prompt, count);
            this.uncertain = r.status === 'UNKNOWN';
            return r;
        }
        catch {
            return { status: 'NOT_SUBMITTED', submitted: false, message: 'Browser unavailable. Install Playwright Chromium manually; no browser is downloaded automatically.' };
        }
        finally {
            this.busy = false;
        }
    }
    async close() { await this.context?.close(); this.context = undefined; this.page = undefined; }
}
const CONTROLS = 'a[href],button,[role="button"],textarea,input,select,[contenteditable="true"],[role="textbox"],[role="checkbox"],[role="combobox"],[role="option"],[role="menuitem"],[role="tab"]';
const EXCLUDED = /password|passcode|otp|one.time|verification|verify|captcha|terms|agreement|accept|agree|consent|scope|permission|authorize|sign.?in|log.?in|sign.?out|log.?out|account|profile|email|e-mail|billing|payment|checkout|credit.?card|subscription|upgrade|purchase|buy|delete|remove.?board|remove.?project|trash|publish|share|invite|settings|privacy|contrase|correo|cuenta|pagar|comprar|eliminar|borrar|publicar|compartir|configura|aceptar|contrato|permiso/i;
export function fireflyLink(raw) { try {
    const u = new URL(raw);
    return u.origin === 'https://firefly.adobe.com' && !u.username && !u.password && raw.length <= 2048 && !Array.from(u.searchParams.keys()).some(k => /token|auth|secret|password|session|code|signature/i.test(k)) && !/token|auth|secret|password|session/i.test(u.hash) && !/(^|\/)(account|profile|settings|billing|pricing|plans|login|auth|legal|terms|privacy|checkout)(\/|$)/i.test(u.pathname);
}
catch {
    return false;
} }
export async function describeControl(handle) {
    return handle.evaluate((el, excludedSource) => {
        const excluded = new RegExp(excludedSource, 'i');
        if (!el.isConnected || el.closest('[hidden],[aria-hidden="true"],dialog,[role="dialog"],header'))
            return null;
        const menu = el.closest('[role="menu"]');
        if (menu) {
            const label = menu.getAttribute('aria-label') || document.getElementById(menu.getAttribute('aria-labelledby') || '')?.textContent || '';
            if (!/model|voice|style|aspect|duration|resolution|format|tone/i.test(label))
                return null;
        }
        let parent = el.parentElement;
        for (let depth = 0; parent && depth < 5; depth++, parent = parent.parentElement) {
            if (/account|profile|billing|checkout|consent|captcha/i.test((parent.id || '') + ' ' + (parent.getAttribute('data-testid') || '') + ' ' + (parent.getAttribute('aria-label') || '')))
                return null;
        }
        const r = el.getBoundingClientRect(), s = getComputedStyle(el), tag = el.tagName.toLowerCase(), type = (el.getAttribute('type') || '').toLowerCase();
        if (r.width <= 0 || r.height <= 0 || s.visibility === 'hidden' || s.display === 'none' || s.opacity === '0' || ['password', 'email', 'hidden', 'tel'].includes(type) || el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true')
            return null;
        if (/password|username|email|one-time-code|cc-|address|name|tel/i.test(el.getAttribute('autocomplete') || ''))
            return null;
        const raw = el.getAttribute('aria-label') || el.getAttribute('placeholder') || (el instanceof HTMLInputElement ? el.labels?.[0]?.textContent : '') || ((tag === 'a' || tag === 'button' || ['button', 'combobox', 'option', 'menuitem', 'tab'].includes(el.getAttribute('role') || '')) ? el.textContent : '') || '';
        const label = raw.replace(/\s+/g, ' ').trim();
        if (!label || label.length > 120 || label.includes('@') || excluded.test(label) || excluded.test(el.getAttribute('name') || '') || excluded.test(el.id))
            return null;
        const role = el.getAttribute('role') || (tag === 'a' ? 'link' : tag === 'select' ? 'combobox' : type === 'checkbox' ? 'checkbox' : tag === 'button' ? 'button' : 'textbox');
        const d = { role, label, actions: [], tag, type };
        if (tag === 'a') {
            d.actions = ['click'];
            d.href = el.href;
        }
        else if (tag === 'select') {
            d.actions = ['select'];
            d.choices = Array.from(el.options).filter(o => !o.disabled).map(o => o.label.trim()).filter(v => v.length > 0 && v.length <= 100 && !v.includes('@') && !excluded.test(v)).slice(0, 40);
        }
        else if (type === 'file')
            d.actions = ['upload'];
        else if (type === 'checkbox' || role === 'checkbox') {
            d.actions = ['check'];
            d.checked = el instanceof HTMLInputElement ? el.checked : el.getAttribute('aria-checked') === 'true';
        }
        else if (tag === 'textarea' || (tag === 'input' && ['', 'text', 'search'].includes(type)) || el.getAttribute('contenteditable') === 'true')
            d.actions = ['fill'];
        else if (tag === 'button' || ['button', 'combobox', 'option', 'menuitem', 'tab'].includes(role)) {
            d.actions = /^(upload(?: (?:file|files|image|images|video|audio))?|import(?: files?)?|choose files?|subir(?: (?:archivo|archivos|imagen|video|audio))?|importar(?: archivos?)?|elegir archivos?|seleccionar archivos?)$/i.test(label) ? ['upload'] : ['click'];
        }
        return d.actions.length ? d : null;
    }, EXCLUDED.source);
}
export function controlFingerprint(d) { return createHash('sha256').update(JSON.stringify(d)).digest('hex'); }
async function captureControls(page) {
    const list = page.locator(CONTROLS), out = [];
    const count = Math.min(await list.count(), 200);
    for (let index = 0; index < count && out.length < 60; index++) {
        const h = await list.nth(index).elementHandle();
        if (!h)
            continue;
        const d = await describeControl(h).catch(() => null);
        if (d && (!d.href || fireflyLink(d.href)))
            out.push({ id: randomUUID(), descriptor: d, fingerprint: controlFingerprint(d), handle: h });
        else
            await h.dispose().catch(() => undefined);
    }
    return out;
}
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.aac': 'audio/aac', '.txt': 'text/plain', '.glb': 'model/gltf-binary', '.usdz': 'model/vnd.usdz+zip' };
export async function approvedAsset(relative, sha, env = process.env) {
    const root = env.FIREFLY_ASSET_ROOT;
    if (!root || !path.isAbsolute(root) || path.isAbsolute(relative) || relative.includes('\\') || relative.split('/').some(p => p === '..' || p === '') || !/^[a-f0-9]{64}$/.test(sha))
        throw new Error('ASSET_NOT_ALLOWED');
    const base = await realpath(root), file = path.resolve(base, relative), resolved = await realpath(file), rel = path.relative(base, resolved), stat = await lstat(file);
    if (rel.startsWith('..') || path.isAbsolute(rel) || stat.isSymbolicLink() || !stat.isFile() || stat.size > 50 * 1024 * 1024)
        throw new Error('ASSET_NOT_ALLOWED');
    const ext = path.extname(file).toLowerCase(), mimeType = MIME[ext];
    if (!mimeType)
        throw new Error('ASSET_NOT_ALLOWED');
    const buffer = await readFile(resolved);
    if (buffer.length > 50 * 1024 * 1024 || createHash('sha256').update(buffer).digest('hex') !== sha)
        throw new Error('ASSET_CHANGED');
    return { name: 'approved-asset' + ext, mimeType, buffer };
}
export class AssistedController {
    observation;
    plans = new Map();
    requests = new Set();
    busy = false;
    uncertain = false;
    port;
    constructor(currentPage, port) { this.port = port || { currentPage, capture: captureControls, describe: c => describeControl(c.handle) }; }
    invalidate() { const o = this.observation; this.observation = undefined; this.plans.clear(); if (o)
        for (const c of o.controls)
            void c.handle.dispose().catch(() => undefined); }
    async observe() {
        if (this.busy)
            return { state: 'NOT_SUBMITTED', reason: 'BUSY' };
        const page = this.port.currentPage();
        if (!page || !fireflyLink(page.url()))
            return { state: 'NOT_SUBMITTED', reason: 'LOGIN_REQUIRED' };
        this.busy = true;
        try {
            this.invalidate();
            const controls = await this.port.capture(page), id = randomUUID();
            this.observation = { id, url: page.url(), created: Date.now(), controls };
            return { observation_id: id, url_origin: 'https://firefly.adobe.com', controls: controls.map(c => ({ id: c.id, role: c.descriptor.role, label: c.descriptor.label, actions: c.descriptor.actions, ...(c.descriptor.choices ? { choices: c.descriptor.choices } : {}) })) };
        }
        catch {
            return { state: 'NOT_SUBMITTED', reason: 'VIEW_UNAVAILABLE' };
        }
        finally {
            this.busy = false;
        }
    }
    async fresh(p) {
        const page = this.port.currentPage(), o = p.observation;
        if (!page || this.observation !== o || Date.now() - o.created > 120000 || page.url() !== o.url || !fireflyLink(page.url()))
            return false;
        const d = await this.port.describe(p.control).catch(() => null);
        if (!d || (d.href && !fireflyLink(d.href)) || controlFingerprint(d) !== p.control.fingerprint)
            return false;
        const controls = await this.port.capture(page), n = controls.filter(c => c.fingerprint === p.control.fingerprint).length;
        for (const c of controls)
            await c.handle.dispose().catch(() => undefined);
        return n === 1;
    }
    async prepare(i) {
        if (this.busy || this.uncertain)
            return { state: 'NOT_SUBMITTED', reason: 'BUSY_OR_PRIOR_UNKNOWN' };
        const o = this.observation, c = o?.controls.find(c => c.id === i.control_id);
        if (!o || o.id !== i.observation_id || !c || !c.descriptor.actions.includes(i.action))
            return { state: 'NOT_SUBMITTED', reason: 'STALE_OR_INVALID_CONTROL' };
        this.busy = true;
        try {
            if (!await this.fresh({ observation: o, control: c }))
                return { state: 'NOT_SUBMITTED', reason: 'STALE_OR_AMBIGUOUS' };
            if (i.action === 'fill' && (typeof i.value !== 'string' || i.value.length < 1 || i.value.length > 4000))
                throw Error('VALUE');
            if (i.action === 'select' && (typeof i.value !== 'string' || !c.descriptor.choices?.includes(i.value)))
                throw Error('VALUE');
            if (i.action === 'check' && typeof i.value !== 'boolean')
                throw Error('VALUE');
            if (i.action === 'click' && i.value !== undefined)
                throw Error('VALUE');
            if (i.action === 'upload') {
                if (!i.asset_relative_path || !i.asset_sha256 || i.value !== undefined)
                    throw Error('ASSET');
                await approvedAsset(i.asset_relative_path, i.asset_sha256);
            }
            else if (i.asset_relative_path !== undefined || i.asset_sha256 !== undefined)
                throw Error('ASSET');
            const navigation = !!c.descriptor.href, effect = { generation: !navigation, transfer: i.action === 'upload', navigation };
            const p = { id: randomUUID(), observation: o, control: c, action: i.action, value: i.value, asset_relative_path: i.asset_relative_path, asset_sha256: i.asset_sha256, effect };
            if (this.plans.size >= 20)
                this.plans.delete(this.plans.keys().next().value);
            this.plans.set(p.id, p);
            return { plan_id: p.id, preview: { role: c.descriptor.role, label: c.descriptor.label, action: i.action, ...(i.value !== undefined ? { value: i.value } : {}) }, effect };
        }
        catch {
            return { state: 'NOT_SUBMITTED', reason: 'INVALID_VALUE_OR_ASSET' };
        }
        finally {
            this.busy = false;
        }
    }
    async execute(i) {
        if (this.busy || this.uncertain)
            return { state: 'NOT_SUBMITTED', reason: 'BUSY_OR_PRIOR_UNKNOWN' };
        if (this.requests.size >= 1000 || !/^[A-Za-z0-9_-]{8,80}$/.test(i.request_id) || this.requests.has(i.request_id))
            return { state: 'NOT_SUBMITTED', reason: 'DUPLICATE_OR_INVALID_REQUEST_ID' };
        const p = this.plans.get(i.plan_id);
        if (!p || i.confirm_execution !== true || (p.effect.generation && i.confirm_generation !== true) || (p.effect.transfer && i.confirm_transfer !== true))
            return { state: 'NOT_SUBMITTED', reason: 'PLAN_OR_CONFIRMATION_REQUIRED' };
        this.busy = true;
        let attempted = false;
        try {
            if (!await this.fresh(p))
                return { state: 'NOT_SUBMITTED', reason: 'STALE_OR_AMBIGUOUS' };
            const asset = p.action === 'upload' ? await approvedAsset(p.asset_relative_path, p.asset_sha256) : undefined;
            this.plans.delete(p.id);
            this.requests.add(i.request_id);
            attempted = true;
            if (p.action === 'click') {
                if (p.control.descriptor.href) {
                    if (!fireflyLink(p.control.descriptor.href))
                        throw Error('OUTDOMAIN');
                    await this.port.currentPage().goto(p.control.descriptor.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
                }
                else
                    await p.control.handle.click({ timeout: 5000, noWaitAfter: true });
            }
            else if (p.action === 'fill')
                await p.control.handle.fill(p.value, { timeout: 5000 });
            else if (p.action === 'select')
                await p.control.handle.selectOption({ label: p.value }, { timeout: 5000 });
            else if (p.action === 'check')
                await p.control.handle.setChecked(p.value, { timeout: 5000 });
            else if (asset) {
                if (p.control.descriptor.type === 'file')
                    await p.control.handle.setInputFiles(asset, { timeout: 5000 });
                else {
                    const chooserPromise = this.port.currentPage().waitForEvent('filechooser', { timeout: 5000 }).then(chooser => chooser, () => undefined);
                    await p.control.handle.click({ timeout: 5000, noWaitAfter: true });
                    const chooser = await chooserPromise;
                    if (!chooser)
                        throw Error('NO_CHOOSER');
                    await chooser.setFiles(asset, { timeout: 5000 });
                }
            }
            this.invalidate();
            return { state: 'COMPLETED', message: 'One UI action completed. This does not assert that media generation finished.' };
        }
        catch {
            if (attempted) {
                this.uncertain = true;
                this.invalidate();
            }
            return { state: attempted ? 'UNKNOWN' : 'NOT_SUBMITTED', message: attempted ? 'Outcome uncertain; inspect manually. Never retry automatically.' : 'Action not submitted.' };
        }
        finally {
            this.busy = false;
        }
    }
}
