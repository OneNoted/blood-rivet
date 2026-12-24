import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {openBrowser} from "./browser.mjs";

const work = mkdtempSync(join(tmpdir(), "rivet-page-"));
const rivet = (...words) => execFileSync("build/rivet", words, {encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]});
const pageFor = (name, ...words) => {
    const file = join(work, name + ".html");
    rivet("view", `examples/${name}.riv`, file, ...words);
    return pathToFileURL(file).href;
};
const exported = (source, ...words) => {
    const file = join(work, `out-${Math.random().toString(36).slice(2)}.obj`);
    rivet("export", source, file, ...words);
    return readFileSync(file, "utf8");
};
const pictures = process.argv[2];

const browser = await openBrowser();
try {
    const sizes = [[1440, 900], [820, 1100], [390, 800]];

    for (const [width, height] of sizes) {
        const page = await browser.open(pageFor("ram", "--trail=turn:120:rod:mid", "--gauge=carriage:anvil:5", "--replace"), width, height);
        const seen = await page.evaluate(() => {
            const {doc, view} = studio;
            const el = id => document.getElementById(id);
            const box = view.canvas.getBoundingClientRect();
            const facts = {
                overflow: document.documentElement.scrollWidth > innerWidth,
                remote: document.querySelectorAll("script[src],link[href],img[src]").length,
                stretched: Math.abs(view.canvas.width / view.canvas.height - box.width / box.height) > 0.01,
                rows: el("tree").childElementCount,
                bodies: new Set(view.raster.ids).size - 1,
                between: el("gaugeCurrent").textContent
            };
            el("gaugeLow").click();
            facts.closest = el("gaugeCurrent").textContent;
            el("gaugeBad").click();
            facts.failure = doc.motors[0];
            el("position").value = 180000;
            el("position").oninput();
            el("position").onchange();
            facts.retracted = el("gaugeCurrent").textContent;
            el("tree").children[6].firstChild.click();
            facts.carriage = el("pose").textContent;
            facts.fixed = el("fields").childElementCount;
            el("explode").value = 10;
            el("explode").oninput();
            facts.exploded = el("gaugeReport").hidden;
            el("whole").click();
            return facts;
        });
        assert.deepEqual({...seen, carriage: seen.carriage.includes("54.000 mm")}, {
            overflow: false, remote: 0, stretched: false, rows: 12, bodies: seen.bodies, between: "Between samples", closest: "4.000 mm · Fail",
            failure: 3000, retracted: "40.000 mm · Pass", carriage: true, fixed: 0, exploded: true
        });
        assert(seen.bodies >= 10);
        if (pictures) writeFileSync(join(pictures, `ram-${width}.png`), await page.picture());
        await page.close();
    }

    const ram = await browser.open(pageFor("ram", "--trail=turn:120:rod:mid", "--gauge=carriage:anvil:5", "--replace"), 1440, 900);
    const edited = await ram.evaluate(async () => {
        const {doc} = studio;
        const el = id => document.getElementById(id);
        const field = name => [...el("dimensions").children].find(row => row.textContent === name).lastChild;
        const type = (name, value) => {
            const input = field(name);
            input.value = value;
            input.onchange();
        };
        const travel = () => doc.bodies[6].place.travel;
        const before = travel();
        type("eccentric", "17");
        const facts = {summary: el("gaugeSummary").textContent, moved: travel() !== before};
        type("plate", "6");
        type("eccentric", "40");
        facts.notice = el("notice").textContent;
        facts.kept = field("eccentric").value;
        el("undo").click();
        el("undo").click();
        facts.undone = [field("eccentric").value, field("plate").value, travel() === before, el("notice").hidden];
        el("redo").click();
        el("redo").click();
        facts.redone = [field("eccentric").value, field("plate").value];
        const files = {};
        const click = HTMLAnchorElement.prototype.click;
        const blobs = new Map();
        const make = URL.createObjectURL;
        URL.createObjectURL = blob => {
            const url = make(blob);
            blobs.set(url, blob);
            return url;
        };
        HTMLAnchorElement.prototype.click = function () { files[this.download] = blobs.get(this.href); };
        for (const id of ["save", "stl", "step", "obj"]) el(id).click();
        HTMLAnchorElement.prototype.click = click;
        facts.names = Object.keys(files);
        facts.source = await files["Thistle.riv"].text();
        facts.obj = await files["Thistle.obj"].text();
        facts.stl = files["Thistle.stl"].size;
        facts.step = (await files["Thistle.step"].text()).slice(0, 12);
        return facts;
    });
    assert.equal(edited.summary, "0 of 121 outside tolerance");
    assert(edited.moved && edited.notice.startsWith("line 21: Keep the drive pin inside the wheel"));
    assert.deepEqual([edited.kept, ...edited.redone], ["17.000", "17.000", "6.000"]);
    assert.deepEqual(edited.undone, ["18.000", "5.000", true, true]);
    assert.deepEqual(edited.names, ["Thistle.riv", "Thistle.stl", "Thistle.step", "Thistle.obj"]);
    assert.equal(edited.stl, 84 + 50 * 3840);
    assert.equal(edited.step, "ISO-10303-21");
    const saved = join(work, "saved.riv");
    writeFileSync(saved, edited.source);
    assert.equal(edited.obj, exported(saved));
    assert(edited.source.includes("param plate 6.000\n") && edited.source.includes("param eccentric 17.000\n"));
    await ram.close();

    const arm = await browser.open(pageFor("arm", "lowerStop=-90", "--trail=swing:90:tool:pen", "--replace"), 1440, 900);
    const swing = await arm.evaluate(() => {
        const {doc, view} = studio;
        const el = id => document.getElementById(id);
        const facts = {ranges: el("events").childElementCount, alerts: view.alerts.size};
        el("events").children[2].click();
        facts.motor = doc.motors[0];
        facts.notice = el("notice").textContent;
        el("degrees").value = "25";
        el("degrees").onchange();
        facts.upper = doc.bodies[1].pose[3];
        el("tree").children[1].firstChild.click();
        const twist = el("fields").querySelector("input");
        twist.value = "12.5";
        twist.onchange();
        facts.twisted = [doc.bodies[1].pose[3], doc.motors[0], el("trail").disabled];
        el("reset").click();
        facts.reset = [doc.bodies[1].pose[3], doc.motors[0]];
        return facts;
    });
    assert.deepEqual({...swing, notice: swing.notice.startsWith("Overlap · ")}, {
        ranges: 5, alerts: 5, motor: -60000, notice: true, upper: 50000, twisted: [37500, 25000, false], reset: [25000, 0]
    });
    await arm.close();

    const fork = await browser.open(pageFor("fork", "--replace"), 1440, 900);
    const single = await fork.evaluate(() => {
        const {doc, view} = studio;
        const el = id => document.getElementById(id);
        el("tree").children[0].firstChild.click();
        const x = el("fields").querySelector("input");
        x.value = "22.123";
        x.onchange();
        el("cut").value = 0;
        el("cut").oninput();
        view.draw(doc);
        const empty = view.raster.ids.every(id => id === -1);
        el("whole").click();
        const refused = ["stl", "step", "obj"].filter(format => !studio.engine.export(format, [0]).length);
        return {at: doc.bodies[0].pose[0], source: doc.text(), empty, motion: el("motion").hidden, refused};
    });
    const dropped = await fork.evaluate(async sources => {
        const {doc} = studio;
        const el = id => document.getElementById(id);
        const drop = async text => {
            const dataTransfer = new DataTransfer();
            dataTransfer.items.add(new File([text], "model.riv"));
            el("stage").dispatchEvent(new DragEvent("drop", {dataTransfer, bubbles: true, cancelable: true}));
            await new Promise(done => setTimeout(done, 100));
            return [el("project").textContent, doc.bodies.length, el("motion").hidden, el("notice").textContent];
        };
        return [await drop(sources[0]), await drop("part x\nfrob"), await drop(sources[1])];
    }, [readFileSync("examples/reducer.riv", "utf8"), readFileSync("examples/fork.riv", "utf8")]);
    assert.deepEqual(dropped, [["Reducer", 2, false, ""], ["Reducer", 2, false, "line 2: unknown statement frob"], ["fork", 1, true, ""]]);
    assert(single.source.endsWith("place fork fork 22.123 0.000 0.000 0.000\n"));
    assert.deepEqual([single.at, single.empty, single.motion, single.refused], [22123, true, true, []]);
    if (pictures) writeFileSync(join(pictures, "fork.png"), await fork.picture());
    await fork.close();

    const clock = await browser.open(pageFor("meridian", "time=145", "--replace"), 1440, 900);
    const time = await clock.evaluate(async () => {
        const {doc} = studio;
        const el = id => document.getElementById(id);
        const shown = el("clock").textContent;
        el("play").click();
        await new Promise(done => setTimeout(done, 700));
        el("play").click();
        return {shown, moved: doc.motors[0] > 145000, name: el("project").textContent};
    });
    assert.deepEqual(time, {shown: "02:25:00", moved: true, name: "Meridian"});
    if (pictures) writeFileSync(join(pictures, "meridian.png"), await clock.picture());
    assert.deepEqual(clock.problems, []);
    console.log("Used 6 pages at 3 sizes: motion, clearance, collisions, dimensions, placement, undo, all files and dropped models");
} finally {
    await browser.close();
    rmSync(work, {recursive: true, force: true});
}
