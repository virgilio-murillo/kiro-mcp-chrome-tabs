import { chromeBrowser } from "./chrome.js";
import { safariBrowser } from "./safari.js";
import { arcBrowser } from "./arc.js";
export function getInterface(browser) {
    if (browser === "safari") {
        return safariBrowser;
    }
    if (browser === "arc") {
        return arcBrowser;
    }
    return chromeBrowser;
}
