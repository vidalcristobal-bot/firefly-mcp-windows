import { z } from 'zod';
export const mode = z.enum(['api', 'web']);
const common = {
    mode,
    request_id: z.string().regex(/^[A-Za-z0-9_-]{8,80}$/),
    confirm_generation: z.literal(true).describe('Solo true tras aprobación explícita del usuario para esta generación y su consumo. No inferir aprobación.'),
    prompt: z.string().trim().min(1).max(1024)
};
export const imageInput = z.object({ ...common,
    count: z.number().int().min(1).max(4).default(1),
    size: z.enum(['square_1024', 'square_2048', 'landscape_2304x1792', 'portrait_1792x2304', 'widescreen_2688x1536', 'landscape_1344x768', 'landscape_1152x896', 'portrait_896x1152']).default('square_1024')
}).strict();
export const videoInput = z.object({ ...common,
    size: z.enum(['landscape_1920x1080', 'portrait_1080x1920', 'square_960x960', 'landscape_1280x720', 'portrait_720x1280']).default('landscape_1920x1080')
}).strict();
export const jobInput = z.object({ request_id: common.request_id }).strict();
