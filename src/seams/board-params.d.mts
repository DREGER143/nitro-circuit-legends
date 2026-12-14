export function boardParams(params: Record<string, unknown>): Record<string, unknown>;
export function boardFeatures(features: Record<string, unknown>): Record<string, unknown>;
export const PHYSICS_VERSION: number;
export function trackKey(json: unknown): string;
export function boardSignature(track: unknown, config: {params: Record<string, unknown>; features: Record<string, unknown>}, legacy?: boolean, physics?: number): string;
