import {Assembly} from "./viewer/assembly.js";
import {Engine} from "./viewer/engine.js";
import {saveAs, shown, timeDisplay} from "./viewer/page.js";
import {Viewport} from "./viewer/render.js";
import {pack} from "./link.js";
import {models, watched} from "./models.js";
import {shadows} from "./scenery.js";

const el = id => document.getElementById(id);
const SHADE = getComputedStyle(document.documentElement).getPropertyValue("--shade");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const SVG = "http://www.w3.org/2000/svg";

const make = (tag, className, ...content) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...content);
    return node;
};

const files = {};
const drafts = {};
let engine, doc, view;
let model = "gears";
let text = "";
let refusal = null;
let playing = !calm.matches;
let onScreen = true;
let last = 0;
let handles = [];
let glide = null;
let frame = 0;
let watch = {};

const PARAM = /^(\s*param\s+)([A-Za-z]\w*)(\s+)(\S+)(\s*)$/;
const plain = value => /^-?\d+(\.\d{1,3})?$/.test(value);
const lines = () => text.split("\n");

function written(name) {
    for (const line of lines()) {
        const found = PARAM.exec(line);
        if (found?.[2] === name && plain(found[4])) return found[4];
    }
    return null;
}

function write(name, value) {
    text = lines().map(line => {
        const found = PARAM.exec(line);
        return found?.[2] === name ? found[1] + name + found[3] + value + found[5] : line;
    }).join("\n");
    build();
}

function stepOf(value) {
    const decimals = value.split(".")[1]?.length ?? 0;
    return 10 ** -decimals;
}

function nudge(name, direction) {
    const value = written(name);
    if (value === null) return;
    const step = stepOf(value);
    write(name, String(Number((Number(value) + direction * step).toFixed(3))));
}

function build(fresh = false) {
    const motors = fresh ? null : doc.motors;
    const start = performance.now();
    try {
        watch = watched(models[model]);
        try {
            doc.open(text, [], watch);
        } catch (refused) {
            if (refused.line || !watch.trail) throw refused;
            watch = {};
            doc.open(text, [], watch);
        }
        if (motors?.length === doc.motors.length) {
            doc.motors = motors.map((value, i) => Math.max(doc.scene.motors[i].low, Math.min(doc.scene.motors[i].high, value)));
            doc.pose();
        }
        refusal = null;
        controls();
        summary(Math.max(1, Math.round(performance.now() - start)));
        aim(!fresh);
        carry();
    } catch (refused) {
        refusal = refused;
        report(refused.message, true);
    }
    show();
    paint();
}

function summary(time) {
    const triangles = doc.bodies.reduce((sum, b) => sum + b.part.triangles.length, 0);
    const grams = doc.bodies.reduce((sum, b) => sum + (b.part.grams ?? NaN), 0);
    const words = [`${triangles.toLocaleString("en-US")} triangles built in ${time} ms`];
    if (Number.isFinite(grams)) words.push(`${Math.round(grams)} g`);
    const gauge = doc.scene.trail?.gauge;
    if (gauge) {
        const [first, second] = [gauge.first, gauge.second].map(id => doc.scene.instances[id].name);
        words.push(`${first} to ${second} ${shown(gauge.readings[gauge.closest].gap / 1000)} mm at the closest`);
    }
    report(words.join(", "));
}

function report(words, wrong = false) {
    el("report").textContent = words;
    el("report").classList.toggle("wrong", wrong);
    el("refused").hidden = !wrong;
    el("refused").textContent = wrong ? words.replace(/^line \d+: /, "") : "";
}

async function carry() {
    const source = text;
    const hash = "#model=" + await pack({source, ...watch});
    if (source === text) el("studio").href = "studio/" + hash;
}

function repeat(button, act) {
    let timer = 0;
    const stop = () => clearTimeout(timer);
    button.onpointerdown = event => {
        if (event.button) return;
        const again = () => {
            act();
            timer = setTimeout(again, 110);
        };
        timer = setTimeout(again, 420);
    };
    for (const kind of ["pointerup", "pointerleave", "pointercancel", "blur"]) button.addEventListener(kind, stop);
    button.onclick = act;
    button.oncontextmenu = event => event.preventDefault();
}

function stepper(words, act) {
    const less = make("button", "", "−"), more = make("button", "", "+");
    less.type = more.type = "button";
    less.setAttribute("aria-label", "Decrease " + words);
    more.setAttribute("aria-label", "Increase " + words);
    repeat(less, () => act(-1));
    repeat(more, () => act(1));
    return [less, more];
}

function listing() {
    const rows = lines().map((line, index) => {
        const found = PARAM.exec(line);
        if (found && plain(found[4])) {
            const [, , name, , value] = found;
            const input = make("input");
            Object.assign(input, {value, inputMode: "decimal", autocomplete: "off", spellcheck: false});
            input.setAttribute("aria-label", name);
            input.oninput = () => {
                if (plain(input.value)) write(name, input.value);
            };
            input.onblur = () => { input.value = written(name); };
            input.onkeydown = event => {
                const direction = {ArrowUp: 1, ArrowDown: -1}[event.key];
                if (!direction) return;
                event.preventDefault();
                nudge(name, direction);
                input.value = written(name);
            };
            const [less, more] = stepper(name, direction => nudge(name, direction));
            const row = make("div", "param", make("span", "", make("b", "", "param"), " " + name), less, input, more);
            row.dataset.name = name;
            return row;
        }
        const [, lead, word, rest] = /^(\s*)(\S*)(.*)$/.exec(line);
        const row = make("div", "", lead, make("b", "", word), rest || "\u200b");
        row.dataset.line = index + 1;
        return row;
    });
    el("file").replaceChildren(...rows);
}

function show() {
    for (const row of el("file").children) {
        const wrong = row.dataset.line && refusal?.line === Number(row.dataset.line);
        row.classList.toggle("wrong", !!wrong);
        if (wrong) reveal(row);
        const input = row.querySelector("input");
        if (input && input !== document.activeElement) input.value = written(row.dataset.name) ?? "";
    }
    if (el("text").value !== text) el("text").value = text;
    readings();
}

function reveal(row) {
    const list = el("file");
    const top = row.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    if (top + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + row.offsetHeight - list.clientHeight;
}

function readings() {
    for (const {handle, output, box, leader, dot} of handles) {
        const motor = doc.scene.motors[handle.motor];
        const value = handle.name ? written(handle.name) : motor && clock(doc.motors[handle.motor], motor);
        output.textContent = value ?? "";
        box.hidden = !value;
        for (const mark of [leader, dot]) mark.toggleAttribute("hidden", !value);
    }
    const teeth = doc.bodies.map(b => b.part.teeth);
    const geared = models[model].span && teeth[0] && teeth[1];
    el("ratio").hidden = !geared;
    el("ratio").textContent = geared ? "1 : " + shown(teeth[1] / teeth[0]) : "";
}

const clock = (value, motor) => timeDisplay(value, motor.unit).slice(0, 5);

function grips() {
    handles = models[model].handles.map(handle => {
        const output = make("output");
        const act = handle.name ? direction => nudge(handle.name, direction) : direction => turn(handle.motor, direction * handle.step * 1000);
        const words = handle.words.toLowerCase() + (handle.unit === "teeth" ? " teeth" : "");
        const [less, more] = stepper(words, act);
        const box = make("div", "grip", make("span", "", handle.words), less, output, more, make("small", "", handle.unit));
        const leader = document.createElementNS(SVG, "path");
        const dot = document.createElementNS(SVG, "circle");
        dot.setAttribute("r", "4");
        return {handle, output, box, leader, dot};
    });
    const boxes = handles.map(h => h.box);
    el("grips").replaceChildren(boxes[0], el("ratio"), ...boxes.slice(1));
    el("leaders").replaceChildren(...handles.flatMap(h => [h.leader, h.dot]));
}

function turn(axis, by) {
    const {low, high} = doc.scene.motors[axis];
    doc.move(axis, low + (doc.motors[axis] - low + by + high - low) % (high - low));
    readings();
    paint();
}

function anchor({at}) {
    if (typeof at === "function") {
        const spot = at(name => doc.scene.inputs.find(i => i.name === name)?.value ?? NaN);
        return spot.every(Number.isFinite) ? spot : null;
    }
    const body = doc.bodies.find(b => b.item.name === at[0]);
    const index = body?.part.datums.findIndex(d => d.name === at[1]) ?? -1;
    if (index < 0) return null;
    const [x, y, z] = body.datums[index];
    return [x, y, at[1] === "origin" ? z + body.part.height : z];
}

function annotate() {
    const stage = el("stage").getBoundingClientRect();
    const canvas = view.canvas.getBoundingClientRect();
    const left = canvas.left - stage.left + canvas.width / 2, top = canvas.top - stage.top + canvas.height / 2;
    const place = point => {
        const [x, y] = view.camera.project(point);
        return [x + left, y + top];
    };
    for (const {handle, box, leader, dot} of handles) {
        const spot = box.hidden ? null : anchor(handle);
        leader.toggleAttribute("hidden", !spot);
        dot.toggleAttribute("hidden", !spot);
        if (!spot) continue;
        const [x, y] = place(spot);
        const from = box.getBoundingClientRect();
        const foot = from.left - stage.left + from.width / 2, head = from.top - stage.top;
        const bend = Math.max(y + 10, head - Math.min(56, Math.abs(foot - x)));
        leader.setAttribute("d", `M${x} ${y}L${foot} ${bend}V${head}`);
        dot.setAttribute("cx", x);
        dot.setAttribute("cy", y);
    }
    measure(place);
}

function measure(place) {
    const pair = models[model].span?.map(name => doc.bodies.find(b => b.item.name === name));
    const ready = pair?.every(Boolean);
    el("span").toggleAttribute("hidden", !ready);
    if (!ready) return;
    const [a, b] = pair.map(({pose, part}) => [pose[0], pose[1], pose[2] + part.height]);
    const reach = Math.max(...pair.map(({part}) => part.reach ??= Math.max(...part.vertices.map(([x, y]) => Math.hypot(x, y))))) + 9000;
    const [p, q, r, s] = [a, b, [a[0], reach, a[2]], [b[0], reach, b[2]]].map(place);
    const beyond = (from, to) => to.map((n, k) => n + (n - from[k]) / Math.hypot(to[0] - from[0], to[1] - from[1]) * 8);
    const path = (...points) => "M" + points.map(point => point.join(" ")).join("L");
    el("axes").setAttribute("d", path(p, beyond(p, r)) + path(q, beyond(q, s)));
    el("across").setAttribute("d", path(r, s));
    const middle = [(r[0] + s[0]) / 2, (r[1] + s[1]) / 2];
    const angle = Math.atan2(s[1] - r[1], s[0] - r[0]) * 180 / Math.PI;
    const slope = Math.abs(angle) > 90 ? angle + 180 : angle;
    el("distance").setAttribute("transform", `translate(${middle.join(" ")}) rotate(${slope}) translate(0 -9)`);
    el("distance").textContent = shown(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000) + " mm";
}

function aim(slowly) {
    const {camera} = view;
    const from = {scale: camera.scale, shift: camera.shift, center: camera.center};
    view.fit(doc);
    const to = {scale: camera.scale, shift: camera.shift, center: camera.center};
    glide = null;
    if (!slowly || calm.matches) return;
    Object.assign(camera, from);
    glide = {from, to, start: performance.now()};
}

function ease(now) {
    if (!glide) return;
    const t = Math.min(1, (now - glide.start) / 260);
    const k = 1 - (1 - t) ** 3;
    const mix = (a, b) => a + (b - a) * k;
    const {from, to} = glide;
    Object.assign(view.camera, {
        scale: mix(from.scale, to.scale),
        shift: from.shift.map((n, i) => mix(n, to.shift[i])),
        center: from.center.map((n, i) => mix(n, to.center[i]))
    });
    if (t === 1) glide = null;
}

function paint() {
    frame ||= requestAnimationFrame(tick);
}

function tick(now) {
    frame = 0;
    const motor = doc.scene.motors[0];
    const running = playing && motor && onScreen && !document.hidden;
    if (running) {
        const {low, high} = motor;
        const by = Math.min(60, Math.max(0, now - last)) / 1000 * (models[model].speed ?? 1000);
        doc.move(0, low + (doc.motors[0] - low + by) % (high - low));
        if (doc.refused) {
            playing = false;
            report(doc.refused.message, true);
            controls();
        }
        if (handles.some(h => !h.handle.name)) readings();
    }
    last = now;
    ease(now);
    view.draw(doc);
    annotate();
    if (running || glide) paint();
}

function controls() {
    el("play").textContent = playing ? "Pause" : "Run";
    el("play").disabled = !doc.scene.motors.length;
}

async function choose(name, fresh = false) {
    if (!refusal) drafts[model] = text;
    model = name;
    files[name] ??= await (await fetch(`models/${name}.riv`)).text();
    if (model !== name) return;
    text = !fresh && drafts[name] || files[name];
    for (const tab of el("tabs").children) tab.setAttribute("aria-pressed", String(tab.value === name));
    view.camera.orient(...models[name].view);
    view.selected = -1;
    grips();
    listing();
    build(true);
    el("file").scrollTop = 0;
}

function editing(on) {
    el("text").hidden = !on;
    el("file").hidden = on;
    el("edit").setAttribute("aria-pressed", String(on));
    if (on) {
        el("text").focus();
        el("text").setSelectionRange(0, 0);
        el("text").scrollTop = 0;
    } else {
        listing();
        show();
    }
}

function setup() {
    for (const tab of el("tabs").children) tab.onclick = () => {
        editing(false);
        choose(tab.value);
    };
    el("play").onclick = () => {
        playing = !playing;
        controls();
        paint();
    };
    el("again").onclick = () => {
        editing(false);
        choose(model, true);
    };
    el("edit").onclick = () => editing(el("text").hidden);
    let timer;
    el("text").oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            text = el("text").value;
            build();
        }, 120);
    };
    for (const button of document.querySelectorAll("[data-save]")) button.onclick = () => {
        doc.pose();
        saveAs((doc.scene.design ?? model) + "." + button.dataset.save, engine.export(button.dataset.save, doc.bodies.map(b => b.index)), "application/octet-stream");
    };
    let grab = null;
    const {canvas, camera} = view;
    canvas.onpointerdown = event => {
        if (event.button) return;
        grab = {x: event.clientX, y: event.clientY, azimuth: camera.azimuth, elevation: camera.elevation};
        canvas.setPointerCapture(event.pointerId);
    };
    canvas.onpointermove = event => {
        if (!grab) return;
        const upright = event.pointerType === "touch" ? 0 : event.clientY - grab.y;
        camera.orient(grab.azimuth - (event.clientX - grab.x) * 0.4, Math.max(8, grab.elevation + upright * 0.4));
        paint();
    };
    canvas.onpointerup = canvas.onpointercancel = () => { grab = null; };
    canvas.onkeydown = event => {
        const by = {ArrowLeft: [6, 0], ArrowRight: [-6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5]}[event.key];
        if (!by) return;
        event.preventDefault();
        camera.orient(camera.azimuth + by[0], Math.max(8, camera.elevation + by[1]));
        paint();
    };
    new ResizeObserver(() => {
        view.fit(doc);
        glide = null;
        paint();
    }).observe(canvas);
    new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        paint();
    }).observe(canvas);
    document.addEventListener("visibilitychange", paint);
    calm.addEventListener("change", () => {
        if (calm.matches && playing) el("play").click();
    });
}

try {
    files.gears = el("file").textContent.trim() + "\n";
    view = new Viewport(el("model"), {backdrop: shadows(SHADE), overlay: () => {}, pixels: 1300000});
    engine = await Engine.load(await (await fetch("rivet.wasm")).arrayBuffer());
    text = files.gears;
    doc = new Assembly(engine, {source: text});
    await choose("gears");
    setup();
    el("still").hidden = true;
    document.body.dataset.ready = "true";
} catch (error) {
    report("The model could not be loaded: " + error.message, true);
    throw error;
}
