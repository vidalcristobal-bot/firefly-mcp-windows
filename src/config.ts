import { z } from 'zod';
export type Mode = 'api' | 'web';
export const configSchema = z.object({
  apiEnabled: z.boolean().default(false),
  webEnabled: z.boolean().default(false),
  allowGeneration: z.boolean().default(false),
  maxWebActions: z.number().int().min(1).max(200).default(30),
  maxGenerations: z.number().int().min(1).max(100).default(3),
  timeoutMs: z.number().int().min(1000).max(300000).default(180000),
  minIntervalMs: z.number().int().min(0).max(60000).default(10000)
}).strict();
export type Config = z.infer<typeof configSchema>;
function flag(value: string | undefined): boolean {
  if (value === undefined || value === 'false') return false;
  if (value === 'true') return true;
  throw new Error('INVALID_BOOLEAN_CONFIGURATION');
}
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return configSchema.parse({
    apiEnabled: flag(env.FIREFLY_API_ENABLED), webEnabled: flag(env.FIREFLY_WEB_ENABLED),
    allowGeneration: flag(env.FIREFLY_ALLOW_GENERATION),
    ...(env.FIREFLY_MAX_WEB_ACTIONS ? { maxWebActions: Number(env.FIREFLY_MAX_WEB_ACTIONS) } : {}),
    ...(env.FIREFLY_MAX_GENERATIONS ? { maxGenerations: Number(env.FIREFLY_MAX_GENERATIONS) } : {}),
    ...(env.FIREFLY_TIMEOUT_MS ? { timeoutMs: Number(env.FIREFLY_TIMEOUT_MS) } : {})
  });
}
