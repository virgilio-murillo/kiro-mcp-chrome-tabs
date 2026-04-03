import type { Tab, TabRef, TabContent } from "./browser/browser.js";
export declare function formatTabRef(tab: Tab): string;
export declare function parseTabRef(tabRef: string): TabRef | null;
export declare function formatTabName(tab: {
    title: string;
    url: string;
}): string;
export declare function formatList(tabs: Tab[], includeUrl?: boolean): string;
export declare function formatListItem(tab: Tab, includeUrl?: boolean): string;
export declare function formatTabContent(tab: TabContent, startIndex?: number, maxContentChars?: number): string;
export declare const uriTemplate = "tab://{windowId}/{tabId}";
export declare function formatUri(ref: TabRef): string;
