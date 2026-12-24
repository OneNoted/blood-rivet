import {Engine} from "../viewer/engine.js";
import {openStudio} from "../viewer/studio.js";
import {pack, unpack} from "../link.js";
import {models, watched} from "../models.js";

const el = id => document.getElementById(id);
const shelf = {
    ...models,
    arm: {title: "Drafting arm", trail: {motor: "swing", intervals: 70, instance: "tool", datum: "pen"}},
    indicator: {title: "Dial"},
    reducer: {title: "Reducer"},
    flange: {title: "Flange"},
    adjuster: {title: "Slotted arm"},
    fork: {title: "Fork"}
};
const picker = el("example");
picker.replaceChildren(...Object.entries(shelf).map(([name, {title}]) => new Option(title, name)), new Option("Your own", ""));
picker.lastChild.hidden = true;

const example = async name => ({source: await (await fetch(`../models/${name}.riv`)).text(), ...watched(shelf[name])});

async function wanted() {
    const hash = location.hash.slice(1);
    if (hash.startsWith("model=")) return ["", await unpack(hash.slice(6))];
    const name = Object.hasOwn(shelf, hash) ? hash : "ram";
    return [name, await example(name)];
}

const engine = await Engine.load(await (await fetch("../rivet.wasm")).arrayBuffer());
const studio = await openStudio(engine, await example("gears"));
globalThis.studio = studio;
let watch = {};

function open(name, {source, ...rest}) {
    watch = rest;
    picker.value = name;
    studio.open(source, watch);
}

async function follow() {
    try {
        open(...await wanted());
    } catch {
        open("ram", await example("ram"));
        el("notice").hidden = false;
        el("notice").textContent = "This link is damaged. Here is the press instead.";
    }
}

addEventListener("hashchange", follow);
await follow();

picker.onchange = () => {
    if (location.hash === "#" + picker.value) follow();
    else location.hash = picker.value;
};
el("stage").addEventListener("drop", () => { picker.value = ""; });
el("own").onchange = async () => {
    const [file] = el("own").files;
    if (file) open("", {source: await file.text()});
    el("own").value = "";
};
el("link").onclick = async () => {
    const own = "model=" + await pack({source: studio.doc.text(), ...studio.doc.watch});
    const url = new URL("#" + own, location.href).href;
    history.replaceState(null, "", url);
    try {
        await navigator.clipboard.writeText(url);
        el("link").textContent = "Link copied";
    } catch {
        el("link").textContent = "Link is in the address bar";
    }
    setTimeout(() => { el("link").textContent = "Copy link"; }, 2500);
};
document.body.dataset.ready = "studio";
