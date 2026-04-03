import { execFile } from "child_process";
import { promisify } from "util";
const execFileAsync = promisify(execFile);
export function escapeAppleScript(str) {
    // https://discussions.apple.com/thread/4247426?sortBy=rank
    return str
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r");
}
export async function retry(fn, options) {
    const { maxRetries = 1, retryDelay = 1000 } = options || {};
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn();
        }
        catch (error) {
            if (attempt === maxRetries) {
                console.error("retry failed after maximum attempts:", error);
                throw error;
            }
            await new Promise((resolve) => setTimeout(resolve, retryDelay * Math.pow(2, attempt)));
        }
    }
    throw new Error("unreachable");
}
export async function executeAppleScript(script) {
    return retry(async () => {
        const { stdout, stderr } = await execFileAsync("osascript", ["-e", script], {
            timeout: 5 * 1000,
            maxBuffer: 50 * 1024 * 1024, // 50MB
        });
        if (stderr)
            console.error("AppleScript stderr:", stderr);
        return stdout.trim();
    });
}
export function separator() {
    const uniqueId = Math.random().toString(36).substring(2);
    return `<|SEP:${uniqueId}|>`;
}
