export type Browser = "chrome" | "safari" | "arc";
export type TabRef = {
    windowId: string;
    tabId: string;
};
export type Tab = TabRef & {
    title: string;
    url: string;
};
export type TabContent = {
    title: string;
    url: string;
    content: string;
};
export type BrowserInterface = {
    getTabList(applicationName: string): Promise<Tab[]>;
    getPageContent(applicationName: string, tab?: TabRef | null): Promise<TabContent>;
    openURL(applicationName: string, url: string): Promise<TabRef>;
};
export declare function getInterface(browser: Browser): BrowserInterface;
