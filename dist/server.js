#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import path from 'node:path';
import { homedir } from 'node:os';
import { Catalog } from './api/catalog.js';
import { AssetStore } from './api/assets.js';
import { ApiEngine } from './api/engine.js';
import { registerApiTools } from './api/tools.js';
import { loadConfig } from './config.js';
import { imageInput, videoInput, jobInput } from './schemas.js';
import { FireflyService, safeError } from './service.js';
export function createServer(service, api) {
    const server = new McpServer({ name: 'firefly-mcp-windows-guarded', version: '0.2.0' });
    const json = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
    const run = async (fn) => {
        try {
            return json(await fn());
        }
        catch (error) {
            return { ...json({ error: safeError(error) }), isError: true };
        }
    };
    const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
    const mutating = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
    server.registerTool('firefly_status', { description: 'Estado local, cola y límites. No conecta a Adobe ni inicia upstreams.', inputSchema: z.object({}).strict(), annotations: readOnly }, () => run(() => ({ ...service.status(), api_v2: api?.status(), asset_root: api?.assets.root })));
    server.registerTool('firefly_capabilities', { description: 'Cobertura parcial y limitaciones verificadas. No realiza conexiones.', inputSchema: z.object({}).strict(), annotations: readOnly }, () => run(() => api ? { version: '0.2.0', api: { enabled: api.status().enabled, families: api.status().families, operations: api.catalog.list().length, operations_tool: 'firefly_list_operations', scope: 'All operations in pinned official Image and AudioVideo OpenAPI specs; account entitlements still required' }, web: { enabled: service.status().web.enabled, workflow: 'manual login -> observe -> prepare -> execute ONE confirmed action', scope: 'Current visible supported controls; no guarantee every product workflow is automatable' }, not_public_api_in_these_specs: ['music', 'sound_effects', 'text_to_vector', 'boards', 'graph'], validation: 'Mock protocol/HTTP/DOM tests only; no live Adobe account, UI generation or consumption.' } : service.capabilities()));
    server.registerTool('firefly_open_web_login', { description: 'Abre ventana privada Adobe para acceso humano. Requiere modo web habilitado. No genera ni lee credenciales.', inputSchema: z.object({ confirm_open_browser: z.literal(true) }).strict(), annotations: mutating }, args => run(() => service.openLogin(args)));
    server.registerTool('firefly_generate_image', { description: 'Atajo WEB para imagen; para API use firefly_prepare_operation. Genera imagen desde texto. Puede consumir créditos. Solo después de aprobación explícita del usuario; confirm_generation=true, modo y generación habilitados. No auto-reintentar UNKNOWN.', inputSchema: api ? imageInput.extend({ mode: z.literal('web') }) : imageInput, annotations: mutating }, (args) => run(() => service.generate('image', args)));
    server.registerTool('firefly_generate_video', { description: 'Atajo WEB para video; para API use firefly_prepare_operation. Genera video desde texto. Puede consumir créditos. Requiere aprobación explícita. No auto-reintentar UNKNOWN. API devuelve trabajo consultable; WEB puede requerir revisión manual.', inputSchema: api ? videoInput.extend({ mode: z.literal('web') }) : videoInput, annotations: mutating }, (args) => run(() => service.generate('video', args)));
    server.registerTool('firefly_job_status', { description: 'Consulta un trabajo de esta sesión por request_id; puede consultar Adobe API si existe trabajo pendiente. Nunca admite URLs del caller.', inputSchema: jobInput, annotations: { ...readOnly, openWorldHint: true } }, args => run(() => service.jobStatus(args)));
    if (api)
        registerApiTools(server, api, service);
    return server;
}
async function main() {
    const config = loadConfig();
    const userDir = path.join(process.platform === 'win32' ? (process.env.LOCALAPPDATA || path.join(homedir(), 'AppData', 'Local')) : path.join(homedir(), '.local', 'share'), 'FireflyMCP');
    const api = new ApiEngine(new Catalog(), new AssetStore(process.env.FIREFLY_ASSET_ROOT || path.join(userDir, 'assets')), { enabled: config.apiEnabled, families: { image: process.env.FIREFLY_IMAGE_ENABLED === 'true', audio_video: process.env.FIREFLY_AUDIO_VIDEO_ENABLED === 'true' }, allowGeneration: config.allowGeneration, maxGenerations: config.maxGenerations, timeoutMs: config.timeoutMs, minIntervalMs: config.minIntervalMs });
    // Legacy quick-generation tools now serve WEB only; all API operations use the validated v0.2 plans.
    const service = new FireflyService({ ...config, apiEnabled: false });
    const server = createServer(service, api);
    let closing = false;
    const close = async () => { if (closing)
        return; closing = true; await service.close(); await server.close(); };
    process.once('SIGINT', () => void close().finally(() => process.exit(0)));
    process.once('SIGTERM', () => void close().finally(() => process.exit(0)));
    process.stdin.once('end', () => void close());
    await server.connect(new StdioServerTransport(process.stdin, process.stdout, { maxBufferSize: 65536 }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch(() => { process.stderr.write('Firefly MCP: configuración o inicio inválidos. Consulte README.\n'); process.exitCode = 1; });
}
