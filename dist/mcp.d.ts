import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Browser } from "./browser/browser.js";
export type McpServerOptions = {
    applicationName: string;
    excludeHosts: string[];
    checkInterval: number;
    browser: Browser;
    maxContentChars: number;
    extractionTimeout: number;
};
export declare function createMcpServer(options: McpServerOptions): Promise<McpServer>;
