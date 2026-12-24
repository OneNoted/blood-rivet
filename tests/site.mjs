import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createServer} from "node:http";
import {extname, join} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {openBrowser} from "./browser.mjs";

const types = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".riv": "text/plain"};
const server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://site").pathname.replace(/^\/rivet\//, "").replace(/(^|\/)$/, "$1index.html");
    try {
        const bytes = await readFile(join("build/site", path));
        response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
        response.end(bytes);
    } catch {
        response.writeHead(404).end();
    }
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
const home = `http://127.0.0.1:${server.address().port}/rivet/`;
const browser = await openBrowser(home);

const hostile = "<img src=x onerror=\"document.title='ran'\">";
const facts = () => {
    const text = id => document.getElementById(id).textContent;
    return {
        distance: text("distance"),
        ratio: text("ratio"),
        report: text("report"),
        values: [...document.querySelectorAll("#file input")].map(input => input.value).join(" "),
        wrong: document.querySelector("#file .wrong")?.textContent ?? null
    };
};

try {
    for (const [width, height] of [[1280, 800], [1024, 768], [970, 900], [880, 1100], [768, 1024], [390, 844], [360, 640]]) {
        const page = await browser.open(home, width, height);
        const seen = await page.evaluate(async () => {
            const wide = document.documentElement.scrollWidth > innerWidth;
            const grip = document.querySelector(".grip:last-child").getBoundingClientRect();
            const [tabs, links] = ["#tabs", "nav"].map(name => document.querySelector(name).getBoundingClientRect());
            const crossed = tabs.right > links.left && tabs.top < links.bottom;
            const facts = {wide, crossed, cut: grip.right > innerWidth, reachable: grip.bottom < innerHeight, models: []};
            for (const tab of document.querySelectorAll("#tabs button")) {
                tab.click();
                await new Promise(done => setTimeout(done, 400));
                facts.models.push(parseInt(document.getElementById("report").textContent.replace(",", "")));
            }
            return facts;
        });
        assert.deepEqual(seen, {wide: false, crossed: false, cut: false, reachable: height > 700, models: [5596, 3840, 20032, 2216]}, `at ${width} pixels`);
        await page.close();
    }

    const page = await browser.open(home, 1280, 800);
    assert.equal((await page.evaluate(facts)).distance, "65 mm");
    await page.evaluate(() => { for (let i = 0; i < 2; i++) document.querySelector(".grip:last-child button:last-of-type").click(); });
    await sleep(100);
    const grown = await page.evaluate(facts);
    assert.deepEqual([grown.distance, grown.ratio, grown.values], ["67 mm", "1 : 2.35", "20 47 2 8 0.12 5"]);
    const type = (index, value) => page.evaluate((index, value) => {
        const input = document.querySelectorAll("#file input")[index];
        input.value = value;
        input.oninput();
    }, index, value);
    await type(1, "18");
    const refused = await page.evaluate(facts);
    assert.equal(refused.report, "line 10: Leave room for the spokes (11.500 > 14.000)");
    assert.equal(refused.wrong, "require rim > 14 Leave room for the spokes");
    await type(1, "61");
    await sleep(100);
    const link = await page.evaluate(() => document.getElementById("studio").href);
    await page.evaluate(async text => {
        document.getElementById("edit").click();
        document.getElementById("text").value = text;
        document.getElementById("text").oninput();
        await new Promise(done => setTimeout(done, 300));
        document.getElementById("edit").click();
    }, `design ${hostile}\npart ${hostile}\nparam ${hostile} 1`);
    assert.deepEqual(await page.evaluate(() => [document.querySelectorAll("#file img, #refused img").length, document.title.includes("ran")]), [0, false]);
    const own = await page.evaluate(async () => {
        const rest = () => new Promise(done => setTimeout(done, 300));
        const press = name => document.querySelector(name).click();
        const grips = () => [...document.querySelectorAll(".grip")].filter(grip => !grip.hidden).length;
        press("#tabs button[value=ram]");
        await rest();
        const before = grips();
        press("#edit");
        document.getElementById("text").value = "part plate\ncircle 0 0 20 6\nextrude 5";
        document.getElementById("text").oninput();
        await rest();
        const link = document.getElementById("studio").href;
        const after = grips();
        press("#tabs button[value=gears]");
        await rest();
        press("#tabs button[value=ram]");
        await rest();
        const kept = document.getElementById("report").textContent;
        press("#again");
        await rest();
        return {before, after, link, kept: kept.startsWith("20 triangles"), again: document.getElementById("report").textContent.startsWith("3,840 triangles")};
    });
    assert.deepEqual([own.before, own.after, own.kept, own.again], [2, 0, true, true]);
    await page.close();

    const open = async hash => {
        const studio = await browser.open(home + "studio/" + hash, 1280, 800);
        for (let i = 0; i < 100 && !await studio.evaluate(() => document.body.dataset.ready === "studio"); i++) await sleep(50);
        const found = await studio.evaluate(() => ({
            name: document.getElementById("project").textContent,
            notice: document.getElementById("notice").textContent,
            teeth: document.querySelectorAll("#dimensions input")[1]?.value,
            safe: !document.title.includes("ran") && !document.querySelector("img")
        }));
        await studio.close();
        return found;
    };
    assert.deepEqual(await open(link.slice(link.indexOf("#"))), {name: "Gears", notice: "", teeth: "61.000", safe: true});
    assert.deepEqual(await open(own.link.slice(own.link.indexOf("#"))), {name: "plate", notice: "", safe: true});
    const studio = await browser.open(home + "studio/#ram", 1280, 800);
    const picked = await studio.evaluate(async () => {
        const rest = () => new Promise(done => setTimeout(done, 400));
        const names = [];
        const look = () => names.push(document.getElementById("project").textContent + "/" + document.getElementById("example").value);
        while (document.body.dataset.ready !== "studio") await rest();
        const dropped = new DataTransfer();
        dropped.items.add(new File(["part disk\ncircle 0 0 3 6\nextrude 1"], "disk.riv"));
        document.getElementById("stage").dispatchEvent(new DragEvent("drop", {dataTransfer: dropped}));
        await rest();
        look();
        document.getElementById("example").value = "ram";
        document.getElementById("example").onchange();
        await rest();
        look();
        return names;
    });
    assert.deepEqual(picked, ["disk/", "Thistle/ram"]);
    await studio.close();
    const {pack} = await import("../site/link.js");
    const bad = await open("#model=" + await pack({source: `part ${hostile}`, trail: {motor: hostile, intervals: 3, instance: hostile, datum: hostile}}));
    assert(bad.safe && bad.notice.startsWith("line 1: "));
    const broken = await open("#model=" + encodeURIComponent(hostile));
    assert.deepEqual([broken.name, broken.safe, broken.notice.startsWith("This link is damaged")], ["Thistle", true, true]);
    assert.deepEqual(page.problems, []);
    console.log("Used the site at 7 sizes: every example, steps, refused and hostile text, and links into the studio");
} finally {
    await browser.close();
    server.close();
}
