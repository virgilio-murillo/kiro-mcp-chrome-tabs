import { BedrockRuntimeClient, ConverseStreamCommand } from "@aws-sdk/client-bedrock-runtime";
import { writeFile, mkdir, appendFile } from "fs/promises";
import { join } from "path";
import { homedir } from "os";

const PROGRESS_LOG = join(homedir(), ".kiro", "logs", "chrome-tabs", "progress.log");
async function progress(msg) {
    const line = `[${new Date().toISOString()}] ${msg}\n`;
    console.error(msg);
    await mkdir(join(homedir(), ".kiro", "logs", "chrome-tabs"), { recursive: true }).catch(() => {});
    await appendFile(PROGRESS_LOG, line).catch(() => {});
}

const MODEL_ID = "us.anthropic.claude-sonnet-4-6";
const MAX_TOKENS = 8192;
const TOKEN_THRESHOLD = 700_000;
const REPORT_DIR = join(homedir(), ".kiro", "logs", "chrome-tabs", "reports");

const SYSTEM_PROMPT = `You are an expert investigator analyzing a web page's HTML content. Extract a COMPLETE, EXHAUSTIVE report containing every detail that could be relevant to a technical investigation.

Your report MUST include ALL of the following found in the page (omit sections only if truly absent):

## Case Information
- Case IDs, account IDs, severity, status, CTI, resolver group, creation date

## Customer Information  
- Account name, company, support level, contacts, payer account

## Timeline of Events
- Every incident with exact dates/times (UTC), root causes, actions taken, durations

## Correspondences (COMPLETE — do not summarize)
- Every correspondence in chronological order: who wrote it, when, and the FULL content
- Include both customer messages and agent responses verbatim
- Include all internal case notes with their full content

## Technical Details
- Every ARN, request ID, model ID, error code, HTTP status code
- CloudTrail entries (full JSON if present)
- CloudWatch metrics data, latency numbers, error rates
- SherLog links and trace details

## Root Cause Analysis
- Root causes identified for each incident
- Fix/deployment details: ticket IDs (P-numbers, V-numbers), deployment status, ETAs

## Related Items
- Related cases, escalations, tickets
- PHD/Health Dashboard notifications (or lack thereof)
- Internal links (Horizon, SherLog, CloudWatch, etc.)

## Recommendations & Actions
- All recommendations made to the customer
- All internal action items

Be exhaustive. Include exact numbers, exact timestamps, exact quotes. Do not summarize or abbreviate. The reader of this report will not have access to the original page.`;

let client = null;

function getClient() {
    if (!client) {
        client = new BedrockRuntimeClient({
            region: "us-east-1",
            requestHandler: { requestTimeout: 600_000 },
        });
    }
    return client;
}

/** Strip script/style/svg/base64 from HTML to reduce token count */
export function stripHtml(html) {
    return html
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
        .replace(/<svg[^>]*>[\s\S]*?<\/svg>/gi, "")
        .replace(/data:[^"'\s]+/gi, "data:stripped")
        .replace(/\s{3,}/g, " ");
}

export function estimateTokens(text) {
    return Math.ceil(text.length / 4);
}

async function callBedrock(text, label = "") {
    const prefix = label ? `[bedrock ${label}]` : "[bedrock]";
    const inputTokens = estimateTokens(text);
    await progress(`${prefix} Sending ${inputTokens.toLocaleString()} tokens to ${MODEL_ID} (est ~30-90s)...`);
    const t0 = Date.now();
    const command = new ConverseStreamCommand({
        modelId: MODEL_ID,
        messages: [{ role: "user", content: [{ text }] }],
        system: [{ text: SYSTEM_PROMPT }],
        inferenceConfig: { maxTokens: MAX_TOKENS, temperature: 0 },
    });
    const response = await getClient().send(command);
    await progress(`${prefix} Stream started after ${((Date.now() - t0) / 1000).toFixed(1)}s, receiving tokens...`);
    const parts = [];
    let outTokens = 0;
    for await (const event of response.stream) {
        if (event.contentBlockDelta) {
            const chunk = event.contentBlockDelta.delta?.text || "";
            parts.push(chunk);
            outTokens += estimateTokens(chunk);
            if (outTokens % 1000 < 10) progress(`${prefix} ...${outTokens.toLocaleString()} output tokens so far (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
        }
    }
    await progress(`${prefix} Done: ${outTokens.toLocaleString()} output tokens in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    return parts.join("");
}

/** Split text into chunks of roughly maxTokens tokens, breaking at newlines */
function chunkText(text, maxTokens) {
    const maxChars = maxTokens * 4;
    const chunks = [];
    let start = 0;
    while (start < text.length) {
        let end = Math.min(start + maxChars, text.length);
        if (end < text.length) {
            const nl = text.lastIndexOf("\n", end);
            if (nl > start + maxChars * 0.5) end = nl + 1;
        }
        chunks.push(text.slice(start, end));
        start = end;
    }
    return chunks;
}

/**
 * Extract a complete investigation report from HTML using Bedrock.
 * Returns the report string, or null on error (caller should fallback).
 */
export async function extractWithBedrock(html, url, title) {
    try {
        const t0 = Date.now();
        await progress(`[bedrock] extractWithBedrock start url=${url}`);
        const stripped = stripHtml(html);
        const tokens = estimateTokens(stripped);
        await progress(`[bedrock] HTML ${html.length.toLocaleString()} chars → stripped ${stripped.length.toLocaleString()} chars → ~${tokens.toLocaleString()} tokens`);

        await mkdir(REPORT_DIR, { recursive: true });
        const ts = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
        const safeDomain = (() => { try { return new URL(url).hostname.replace(/[^a-z0-9.-]/g, "_"); } catch { return "unknown"; } })();

        let report;
        if (tokens <= TOKEN_THRESHOLD) {
            await progress(`[bedrock] Single call mode (${tokens.toLocaleString()} tokens <= ${TOKEN_THRESHOLD.toLocaleString()} threshold)`);
            report = await callBedrock(stripped, "single");
        } else {
            const chunks = chunkText(stripped, TOKEN_THRESHOLD - 10_000);
            await progress(`[bedrock] Chunked mode: ${chunks.length} chunks (${tokens.toLocaleString()} tokens > ${TOKEN_THRESHOLD.toLocaleString()} threshold, est ~${(chunks.length * 60)}s total)`);
            const reports = [];
            for (let i = 0; i < chunks.length; i++) {
                const prefix = `[CHUNK ${i + 1}/${chunks.length}] This is part ${i + 1} of ${chunks.length} of a large web page. Extract all details from this section.\n\n`;
                reports.push(await callBedrock(prefix + chunks[i], `chunk ${i + 1}/${chunks.length}`));
            }
            report = reports.join("\n\n---\n\n");
        }

        const reportPath = join(REPORT_DIR, `${ts}_${safeDomain}.md`);
        await writeFile(reportPath, `# Report: ${title}\n**URL:** ${url}\n**Generated:** ${new Date().toISOString()}\n**Tokens (est):** ${tokens}\n\n${report}`);
        await progress(`[bedrock] extractWithBedrock done in ${((Date.now() - t0) / 1000).toFixed(1)}s, report saved to ${reportPath}`);

        return report;
    } catch (err) {
        await progress(`[bedrock] extraction failed: ${err.stack || err.message}`);
        return null;
    }
}
