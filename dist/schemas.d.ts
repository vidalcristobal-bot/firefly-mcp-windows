import { z } from 'zod';
export declare const mode: z.ZodEnum<{
    api: "api";
    web: "web";
}>;
export declare const imageInput: z.ZodObject<{
    count: z.ZodDefault<z.ZodNumber>;
    size: z.ZodDefault<z.ZodEnum<{
        square_1024: "square_1024";
        square_2048: "square_2048";
        landscape_2304x1792: "landscape_2304x1792";
        portrait_1792x2304: "portrait_1792x2304";
        widescreen_2688x1536: "widescreen_2688x1536";
        landscape_1344x768: "landscape_1344x768";
        landscape_1152x896: "landscape_1152x896";
        portrait_896x1152: "portrait_896x1152";
    }>>;
    mode: z.ZodEnum<{
        api: "api";
        web: "web";
    }>;
    request_id: z.ZodString;
    confirm_generation: z.ZodLiteral<true>;
    prompt: z.ZodString;
}, z.core.$strict>;
export declare const videoInput: z.ZodObject<{
    size: z.ZodDefault<z.ZodEnum<{
        landscape_1920x1080: "landscape_1920x1080";
        portrait_1080x1920: "portrait_1080x1920";
        square_960x960: "square_960x960";
        landscape_1280x720: "landscape_1280x720";
        portrait_720x1280: "portrait_720x1280";
    }>>;
    mode: z.ZodEnum<{
        api: "api";
        web: "web";
    }>;
    request_id: z.ZodString;
    confirm_generation: z.ZodLiteral<true>;
    prompt: z.ZodString;
}, z.core.$strict>;
export declare const jobInput: z.ZodObject<{
    request_id: z.ZodString;
}, z.core.$strict>;
