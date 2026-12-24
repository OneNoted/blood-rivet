import {spawn} from "node:child_process";
import {mkdtempSync, readFileSync, rmSync, existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";

const FLAGS = ["--headless=new", "--remote-debugging-port=0", "--disable-extensions", "--no-first-run", "--hide-scrollbars",
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding"];

export async function openBrowser(home = "file:") {
    const profile = mkdtempSync(join(tmpdir(), "rivet-"));
    const child = spawn(process.env.CHROMIUM ?? "chromium", [...FLAGS, "--user-data-dir=" + profile, "about:blank"], {stdio: "ignore"});
    const portFile = join(profile, "DevToolsActivePort");
    for (let i = 0; i < 200 && !existsSync(portFile); i++) await sleep(50);
    await sleep(100);
    const [port, path] = readFileSync(portFile, "utf8").split("\n");
    const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
    await new Promise((resolve, reject) => Object.assign(socket, {onopen: resolve, onerror: reject}));
    const waiting = new Map();
    const problems = [];
    let count = 0;
    socket.onmessage = ({data}) => {
        const {id, result, error, method, params} = JSON.parse(data);
        if (id) {
            const {resolve, reject} = waiting.get(id);
            waiting.delete(id);
            if (error) reject(new Error(error.message));
            else resolve(result);
        }
        if (method === "Runtime.exceptionThrown") problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
        if (method === "Log.entryAdded" && params.entry.level === "error") problems.push(params.entry.text);
        if (method === "Network.requestWillBeSent" && /^(https?|wss?):/.test(params.request.url) && !params.request.url.startsWith(home)) problems.push("request to " + params.request.url);
    };
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
        waiting.set(++count, {resolve, reject});
        socket.send(JSON.stringify({id: count, method, params, sessionId}));
    });
    return {
        async open(url, width, height) {
            const {targetId} = await send("Target.createTarget", {url: "about:blank"});
            const {sessionId} = await send("Target.attachToTarget", {targetId, flatten: true});
            const call = (method, params) => send(method, params, sessionId);
            for (const domain of ["Runtime", "Log", "Network", "Page"]) await call(domain + ".enable");
            await call("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor: 1, mobile: width < 700});
            const page = {
                problems,
                async evaluate(work, ...values) {
                    const expression = `(${work})(...${JSON.stringify(values)})`;
                    const {result, exceptionDetails} = await call("Runtime.evaluate", {expression, awaitPromise: true, returnByValue: true});
                    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
                    return result.value;
                },
                async picture() {
                    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
                    return Buffer.from((await call("Page.captureScreenshot", {format: "png"})).data, "base64");
                },
                close: () => send("Target.closeTarget", {targetId})
            };
            await call("Page.navigate", {url});
            for (let i = 0; i < 200 && !await page.evaluate(() => document.body?.dataset.ready === "true"); i++) await sleep(50);
            return page;
        },
        async close() {
            await send("Browser.close").catch(() => {});
            await Promise.race([new Promise(done => child.once("exit", done)), sleep(3000)]);
            child.kill();
            rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
        }
    };
}
