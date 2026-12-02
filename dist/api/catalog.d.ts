import type { ValidateFunction } from 'ajv';
export type Family = 'image' | 'audio_video';
export type Effect = 'read' | 'generate' | 'upload' | 'cancel';
export type Obj = Record<string, any>;
export type Input = {
    parameters?: {
        path?: Obj;
        query?: Obj;
        header?: Obj;
    };
    content_type?: string;
    body?: unknown;
};
export type Operation = {
    id: string;
    family: Family;
    method: string;
    path: string;
    summary: string;
    effect: Effect;
    source: string;
    contentTypes: string[];
    raw: Obj;
    spec: Obj;
    validators: Map<string, ValidateFunction>;
};
export declare const HOSTS: Record<Family, string>;
export declare function applyErrata(spec: Obj, patchDoc: Obj): Obj;
export declare class Catalog {
    readonly operations: Map<string, Operation>;
    private readonly ajv;
    constructor(root?: string);
    list(): {
        operation_id: string;
        family: Family;
        method: string;
        path: string;
        summary: string;
        effect: Effect;
        content_types: string[];
        source: string;
    }[];
    get(id: string): Operation;
    describe(id: string): {
        schemas: {
            content_type: string;
            input_schema: Obj;
        }[];
        binary_inputs: string;
        credential_headers: string;
        operation_id?: string | undefined;
        family?: Family | undefined;
        method?: string | undefined;
        path?: string | undefined;
        summary?: string | undefined;
        effect?: Effect | undefined;
        content_types?: string[] | undefined;
        source?: string | undefined;
    };
    validate(id: string, raw: unknown): {
        operation: Operation;
        input: Input;
    };
}
export declare function buildTarget(op: Operation, input: Input): {
    url: string;
    headers: Record<string, string>;
};
