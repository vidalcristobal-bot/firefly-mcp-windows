import { z } from 'zod';
export type Mode = 'api' | 'web';
export declare const configSchema: z.ZodObject<{
    apiEnabled: z.ZodDefault<z.ZodBoolean>;
    webEnabled: z.ZodDefault<z.ZodBoolean>;
    allowGeneration: z.ZodDefault<z.ZodBoolean>;
    maxWebActions: z.ZodDefault<z.ZodNumber>;
    maxGenerations: z.ZodDefault<z.ZodNumber>;
    timeoutMs: z.ZodDefault<z.ZodNumber>;
    minIntervalMs: z.ZodDefault<z.ZodNumber>;
}, z.core.$strict>;
export type Config = z.infer<typeof configSchema>;
export declare function loadConfig(env?: NodeJS.ProcessEnv): Config;
