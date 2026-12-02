import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { ROOT } from '../integrity.js';
export const HOSTS = { image: 'https://firefly-api.adobe.io', audio_video: 'https://audio-video-api.adobe.io' };
function pointer(root, p) { const keys = p.replace(/^#?\//, '').split('/').map(s => s.replace(/~1/g, '/').replace(/~0/g, '~')); const key = keys.pop(); let value = root; for (const k of keys)
    value = value[k]; return { parent: value, key }; }
export function applyErrata(spec, patchDoc) {
    const result = structuredClone(spec);
    for (const patch of patchDoc.patches ?? []) {
        const { parent, key } = pointer(result, patch.pointer);
        if (JSON.stringify(parent[key]) !== JSON.stringify(patch.expected))
            throw Error('SPEC_ERRATA_MISMATCH');
        parent[key] = structuredClone(patch.replacement);
    }
    return result;
}
function dereference(spec, value) { if (!value?.$ref)
    return value; if (!value.$ref.startsWith('#/'))
    throw Error('REMOTE_SPEC_REF_FORBIDDEN'); const { parent, key } = pointer(spec, value.$ref); return parent[key]; }
function allParameters(spec, pathItem, op) { return [...(pathItem.parameters ?? []), ...(op.parameters ?? [])].map(p => dereference(spec, p)); }
function inputSchema(operation, contentType) {
    const groups = {};
    const paths = operation.spec.paths[operation.path];
    for (const name of ['path', 'query', 'header'])
        groups[name] = { type: 'object', properties: {}, required: [], additionalProperties: false };
    for (const p of allParameters(operation.spec, paths, operation.raw)) {
        if (!groups[p.in])
            throw Error('UNSUPPORTED_PARAMETER_LOCATION');
        if (p.name.toLowerCase() === 'x-user-token')
            continue; // Only trusted process env may bind this credential.
        groups[p.in].properties[p.name] = p.schema ?? { type: 'string' };
        if (p.required)
            groups[p.in].required.push(p.name);
    }
    const parameters = { type: 'object', properties: groups, required: Object.entries(groups).filter(([, g]) => g.required.length).map(([name]) => name), additionalProperties: false };
    const schema = { $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object', properties: { parameters, content_type: { const: contentType } }, additionalProperties: false, components: operation.spec.components };
    if (parameters.required.length)
        schema.required = ['parameters'];
    const body = dereference(operation.spec, operation.raw.requestBody ?? {});
    if (contentType) {
        schema.properties.body = body.content[contentType].schema ?? {};
        if (body.required)
            schema.required = [...(schema.required ?? []), 'body'];
    }
    return schema;
}
export class Catalog {
    operations = new Map();
    ajv;
    constructor(root = ROOT) {
        const manifest = JSON.parse(readFileSync(path.join(root, 'specs', 'manifest.json'), 'utf8'));
        for (const name of ['firefly-api.json', 'audio-video-api.json', 'audio-video-errata.json']) {
            const hash = createHash('sha256').update(readFileSync(path.join(root, 'specs', name))).digest('hex');
            if (hash !== manifest.files[name])
                throw Error('SPEC_INTEGRITY_FAILED');
        }
        this.ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: true, allowUnionTypes: true, logger: false });
        addFormats(this.ajv);
        this.ajv.addFormat('uuid4', /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
        this.ajv.addFormat('binary', /^[A-Za-z0-9_-]{8,100}$/); // wrapper binary inputs are registered local asset IDs.
        this.ajv.addFormat('int32', { type: 'number', validate: (n) => Number.isInteger(n) && n >= -2147483648 && n <= 2147483647 });
        this.ajv.addFormat('int64', { type: 'number', validate: (n) => Number.isSafeInteger(n) });
        this.ajv.addFormat('float', { type: 'number', validate: Number.isFinite });
        this.ajv.addFormat('double', { type: 'number', validate: Number.isFinite });
        this.ajv.addFormat('timecode', /^\d{2,}:\d{2}:\d{2}(?::\d{2}|\.\d{1,3})$/);
        this.ajv.addFormat('HH:MM:SS:FRAME_NUMBER', /^\d{2,}:\d{2}:\d{2}:\d{2,}$/);
        this.ajv.addFormat('numerator:denominator', /^\d+:[1-9]\d*$/);
        for (const [family, file] of [['image', 'firefly-api.json'], ['audio_video', 'audio-video-api.json']]) {
            let spec = JSON.parse(readFileSync(path.join(root, 'specs', file), 'utf8'));
            if (family === 'audio_video')
                spec = applyErrata(spec, JSON.parse(readFileSync(path.join(root, 'specs', 'audio-video-errata.json'), 'utf8')));
            if (spec.servers?.[0]?.url?.replace(/\/$/, '') !== HOSTS[family])
                throw Error('SPEC_HOST_MISMATCH');
            for (const [endpoint, pathItem] of Object.entries(spec.paths))
                for (const [method, raw] of Object.entries(pathItem)) {
                    if (!['get', 'post', 'put', 'patch', 'delete'].includes(method))
                        continue;
                    const o = raw;
                    if (!o.operationId)
                        throw Error('MISSING_OPERATION_ID');
                    const op = { id: `${family}.${o.operationId}`, family, method: method.toUpperCase(), path: endpoint, summary: o.summary ?? o.operationId,
                        effect: method === 'get' ? 'read' : endpoint.includes('/cancel/') ? 'cancel' : endpoint.includes('/storage/') ? 'upload' : 'generate',
                        source: family === 'image' ? 'https://github.com/AdobeDocs/ffs-firefly-api' : 'https://github.com/AdobeDocs/ffs-audio-video-API',
                        contentTypes: Object.keys(dereference(spec, o.requestBody ?? {}).content ?? {}), raw: o, spec, validators: new Map() };
                    for (const content of op.contentTypes.length ? op.contentTypes : [''])
                        op.validators.set(content, this.ajv.compile(inputSchema(op, content)));
                    if (this.operations.has(op.id))
                        throw Error('DUPLICATE_OPERATION_ID');
                    this.operations.set(op.id, op);
                }
        }
    }
    list() { return [...this.operations.values()].map(o => ({ operation_id: o.id, family: o.family, method: o.method, path: o.path, summary: o.summary, effect: o.effect, content_types: o.contentTypes, source: o.source })); }
    get(id) { const op = this.operations.get(id); if (!op)
        throw Error('UNKNOWN_OPERATION'); return op; }
    describe(id) { const op = this.get(id); return { ...this.list().find(o => o.operation_id === id), schemas: [...op.validators.keys()].map(content_type => ({ content_type, input_schema: minimalSchema(inputSchema(op, content_type)) })), binary_inputs: 'format:binary denotes a local asset_id, never an arbitrary path', credential_headers: 'x-user-token can only come from FIREFLY_USER_TOKEN process environment' }; }
    validate(id, raw) {
        const op = this.get(id);
        const input = structuredClone(raw);
        if (!input || typeof input !== 'object' || Array.isArray(input) || Buffer.byteLength(JSON.stringify(input)) > 262144)
            throw Error('INVALID_INPUT');
        const content = input.content_type ?? op.contentTypes[0] ?? '';
        const validate = op.validators.get(content);
        if (!validate)
            throw Error('UNSUPPORTED_CONTENT_TYPE');
        if (!validate(input)) {
            const errors = validate.errors?.slice(0, 8).map(e => `${e.instancePath}:${e.keyword}`).join(',');
            throw Error(`SCHEMA_INVALID:${errors}`);
        }
        return { operation: op, input: { ...input, ...(content ? { content_type: content } : {}) } };
    }
}
export function buildTarget(op, input) {
    let endpoint = op.path;
    for (const [name, value] of Object.entries(input.parameters?.path ?? {})) {
        if (typeof value !== 'string' && typeof value !== 'number')
            throw Error('INVALID_PATH_PARAMETER');
        const str = String(value);
        if (!/^[A-Za-z0-9_-]{1,200}$/.test(str))
            throw Error('INVALID_PATH_PARAMETER');
        endpoint = endpoint.replace(`{${name}}`, encodeURIComponent(str));
    }
    if (/[{}]/.test(endpoint))
        throw Error('MISSING_PATH_PARAMETER');
    const url = new URL(endpoint, HOSTS[op.family]);
    for (const [name, value] of Object.entries(input.parameters?.query ?? {})) {
        for (const item of Array.isArray(value) ? value : [value]) {
            if (item !== null && typeof item === 'object')
                throw Error('UNSUPPORTED_QUERY_OBJECT');
            url.searchParams.append(name, String(item));
        }
    }
    const headers = {};
    for (const [name, value] of Object.entries(input.parameters?.header ?? {})) {
        if (name.toLowerCase() === 'content-type') {
            if (value !== input.content_type)
                throw Error('CONTENT_TYPE_MISMATCH');
            continue;
        }
        if (['authorization', 'x-api-key', 'x-user-token', 'host'].includes(name.toLowerCase()))
            throw Error('FORBIDDEN_HEADER');
        if (typeof value !== 'string' || value.length > 4096 || /[\r\n\0]/.test(value))
            throw Error('INVALID_HEADER');
        headers[name] = value;
    }
    return { url: url.href, headers };
}
function minimalSchema(schema) {
    const defs = schema.components?.schemas ?? {};
    const needed = new Set();
    const walk = (v) => { if (!v || typeof v !== 'object')
        return; if (typeof v.$ref === 'string' && v.$ref.startsWith('#/components/schemas/')) {
        const name = v.$ref.split('/').at(-1);
        if (!needed.has(name)) {
            needed.add(name);
            walk(defs[name]);
        }
    } for (const [k, x] of Object.entries(v))
        if (k !== 'components')
            walk(x); };
    walk(schema);
    return { ...schema, components: { schemas: Object.fromEntries([...needed].map(name => [name, defs[name]])) } };
}
