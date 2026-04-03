export declare function escapeAppleScript(str: string): string;
export declare function retry<T>(fn: () => Promise<T>, options?: {
    maxRetries?: number;
    retryDelay?: number;
}): Promise<T>;
export declare function executeAppleScript(script: string): Promise<string>;
export declare function separator(): string;
