import { z } from 'zod';
const id = z.string().min(1).max(150);
const confirmations = { confirm_execution: z.literal(true), confirm_generation: z.boolean().optional(), confirm_transfer: z.boolean().optional(), confirm_cancel: z.boolean().optional() };
const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const mutation = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true };
export function registerApiTools(server, api, web) {
    const run = async (fn) => {
        try {
            const value = await fn();
            const text = JSON.stringify(value);
            if (Buffer.byteLength(text) > 1048576)
                throw Error('RESULT_TOO_LARGE');
            return { content: [{ type: 'text', text }] };
        }
        catch (error) {
            const message = error instanceof Error ? error.message : '';
            const code = /^[A-Z_]{3,80}$/.test(message) ? message : message.startsWith('SCHEMA_INVALID:') ? message : 'OPERATION_FAILED';
            return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: code }) }] };
        }
    };
    server.registerTool('firefly_list_operations', { description: 'Catálogo local de 29 contratos OpenAPI oficiales fijados. No implica acceso de la cuenta ni prueba Adobe. Cero conexiones.', inputSchema: z.object({}).strict(), annotations: readOnly }, () => run(() => api.catalog.list()));
    server.registerTool('firefly_describe_operation', { description: 'Schema completo de entrada de una operación pública, content-types y referencias. formato binary significa asset_id local.', inputSchema: z.object({ operation_id: id }).strict(), annotations: readOnly }, a => run(() => api.catalog.describe(a.operation_id)));
    server.registerTool('firefly_prepare_operation', { description: 'Valida y congela una petición API sin ejecutarla. Devuelve plan_id, hash y efecto para revisión humana. No hace OAuth ni red.', inputSchema: z.object({ operation_id: id, input: z.record(z.string(), z.unknown()) }).strict(), annotations: readOnly }, a => run(() => api.prepare(a.operation_id, a.input)));
    server.registerTool('firefly_execute_plan', { description: 'Ejecuta una sola vez el plan revisado. Requiere confirm_execution y, según efecto, confirm_generation/confirm_transfer/confirm_cancel. No auto-reintentar UNKNOWN. Puede consumir créditos.', inputSchema: z.object({ plan_id: id, ...confirmations }).strict(), annotations: mutation }, a => run(() => api.execute(a.plan_id, a)));
    server.registerTool('firefly_register_asset', { description: 'Registra archivo existente dentro del root privado configurado; devuelve asset_id, MIME, tamaño y hash. No carga archivos ni accede a Adobe.', inputSchema: z.object({ relative_path: z.string().min(1).max(240) }).strict(), annotations: readOnly }, a => run(() => api.assets.register(a.relative_path)));
    server.registerTool('firefly_prepare_signed_upload', { description: 'Prepara transferencia de un asset local a URL PUT firmada S3/Azure aportada por el usuario. No crea almacenamiento ni envía hasta execute_plan con confirm_transfer.', inputSchema: z.object({ asset_id: id, presigned_put_url: z.string().url().max(8192) }).strict(), annotations: readOnly }, a => run(() => api.prepareSignedUpload(a.asset_id, a.presigned_put_url)));
    server.registerTool('firefly_prepare_download', { description: 'Prepara descarga acotada de un artifact_id obtenido de respuesta Adobe, bajo root/downloads. No admite URL ni sobrescritura.', inputSchema: z.object({ artifact_id: id, filename: z.string().max(90) }).strict(), annotations: readOnly }, a => run(() => api.prepareDownload(a.artifact_id, a.filename)));
    server.registerTool('firefly_web_observe', { description: 'Observa controles visibles del Firefly ya abierto por login manual. Devuelve IDs efímeros, sin cookies ni JavaScript del caller. Capacidades reales de esa página/cuenta, no catálogo API.', inputSchema: z.object({}).strict(), annotations: { ...readOnly, openWorldHint: true } }, () => run(() => web.assisted('firefly_web_observe', {})));
    server.registerTool('firefly_web_prepare', { description: 'Prepara UNA acción sobre control observado, sin ejecutarla. No acepta URLs, CSS ni JS. Para subir archivo use asset_id registrado; el plan muestra el efecto y requiere confirmación.', inputSchema: z.object({ observation_id: id, control_id: id, action: z.enum(['click', 'fill', 'select', 'check', 'upload']), value: z.union([z.string().max(4000), z.boolean()]).optional(), asset_id: id.optional() }).strict(), annotations: readOnly }, a => run(async () => {
        const { asset_id, ...args } = a;
        const data = { ...args };
        if (a.action === 'upload') {
            if (!asset_id)
                throw Error('ASSET_REQUIRED');
            const asset = api.assets.get(asset_id);
            await api.assets.bytes(asset_id);
            data.asset_relative_path = asset.relative_path;
            data.asset_sha256 = asset.sha256;
        }
        else if (asset_id)
            throw Error('ASSET_NOT_ALLOWED');
        return web.assisted('firefly_web_prepare', data);
    }));
    server.registerTool('firefly_web_execute', { description: 'Ejecuta UNA acción del plan UI observado y revisado. Puede transferir archivos/consumir créditos. IDs stale/ambiguos se rechazan. Confirmación humana requerida; sin retry.', inputSchema: z.object({ plan_id: id, request_id: z.string().regex(/^[A-Za-z0-9_-]{8,80}$/), confirm_execution: z.literal(true), confirm_generation: z.boolean().optional(), confirm_transfer: z.boolean().optional() }).strict(), annotations: mutation }, a => run(() => web.assisted('firefly_web_execute', a)));
}
