/**
 * Run Defuddle extraction in a worker thread to avoid blocking the main thread
 */
export declare function runDefuddleInWorker(html: string, url: string, timeoutMs: number): Promise<string>;
