import {Assembly, minus, mm} from "./assembly.js";
import {setupCamera} from "./controls.js";
import {Engine} from "./engine.js";
import {plotGauge, updateGauge} from "./gauge.js";
import {activeTrail} from "./overlay.js";
import {el, info, numberField, saveAs, shown, timeDisplay, unitSymbol, unpack} from "./page.js";
import {Viewport, finishColor} from "./render.js";

const PATH_ROWS = 100;
const SWEEP_MILLISECONDS = 8000;

export async function openStudio(engine, order) {
    const doc = new Assembly(engine, order);
    const view = new Viewport(el("model"));
    let pending = false;
    let gesture = null;
    let playing = false;
    let direction = 1;
    let last = 0;
    let cursor = 0;
    let complaint = "";

    const axis = () => el("motor").selectedIndex;
    const slug = () => doc.scene.design ?? doc.scene.instances[0].name;
    const nameOf = id => doc.scene.instances[id].name;

    function paint() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
            pending = false;
            view.draw(doc);
        });
    }

    function showPanel(id) {
        for (const [panel, button] of [["treePanel", "toggleTree"], ["inspector", "toggleDetails"]]) {
            const open = panel === id && !el(panel).classList.contains("open");
            el(panel).classList.toggle("open", open);
            el(button).setAttribute("aria-expanded", String(open));
        }
    }

    function startGesture() {
        gesture ??= doc.snapshot();
    }

    function endGesture() {
        playing = false;
        el("play").textContent = "Play";
        if (gesture) doc.remember(gesture);
        gesture = null;
        update();
    }

    function jump(value) {
        endGesture();
        el("motor").selectedIndex = doc.scene.trail.motor;
        limitMotor();
        startGesture();
        doc.move(axis(), value);
        endGesture();
    }

    function seek(index) {
        jump(doc.scene.trail.samples[index].input);
        showPanel("");
    }

    function travelBack(redo) {
        endGesture();
        complaint = "";
        doc.step(redo);
        rebuilt();
    }

    function change(apply) {
        endGesture();
        try {
            apply();
            complaint = "";
        } catch (refused) {
            complaint = refused.message;
        }
        rebuilt();
    }

    function rebuilt() {
        dimensions();
        listCollisions();
        plotGauge({doc, seek});
        limitMotor();
        choose(view.selected);
    }

    function dimensions() {
        const {inputs} = doc.scene;
        el("dimensionPanel").hidden = !inputs.length;
        el("dimensions").replaceChildren(...inputs.map(({name, value}) =>
            numberField(name, mm(value), next => change(() => doc.change({kind: "set", name, value: next})))));
    }

    function listCollisions() {
        const {trail, motors} = doc.scene;
        view.alerts.clear();
        el("events").replaceChildren();
        if (!trail) return;
        const input = k => shown(trail.samples[k].input / 1000) + unitSymbol(motors[trail.motor].unit);
        for (const {first, second, start, end} of trail.collisions) {
            for (let k = start; k <= end; k++) view.alerts.add(k);
            if (el("events").childElementCount >= PATH_ROWS) continue;
            const button = document.createElement("button");
            const range = document.createElement("span");
            range.textContent = start === end ? input(start) : input(start) + " to " + input(end);
            button.append(nameOf(first) + " / " + nameOf(second), range);
            button.onclick = () => {
                seek(Math.floor((start + end) / 2));
                choose(first);
            };
            el("events").append(button);
        }
    }

    function fit() {
        const {trail} = doc.scene;
        const overlaps = doc.contacts.filter(pair => pair.contact === "overlap");
        const current = !!activeTrail({...view, trails: true, hidden: new Set(), explode: 0, cut: 100}, doc);
        const words = [overlaps.length ? overlaps.length + " overlapping pairs at this pose." : doc.contacts.length + " touching pairs at this pose."];
        if (trail && current) words.push(trail.affected + " of " + trail.samples.length + " sampled poses have interference.");
        if (trail?.collisions.length > PATH_ROWS && current) words.push("Showing the first " + PATH_ROWS + " ranges.");
        el("review").hidden = doc.bodies.length < 2;
        el("contacts").classList.toggle("alert", !!(overlaps.length || (current && trail?.affected)));
        el("contacts").textContent = words.join(" ");
        el("events").hidden = !current;
        return overlaps.length ? "Overlap · " + nameOf(overlaps[0].first) + " / " + nameOf(overlaps[0].second) : "";
    }

    function tree() {
        const query = el("filter").value.trim().toLowerCase();
        const rows = doc.bodies.filter(({item, part}) => (item.name + " " + part.name).toLowerCase().includes(query));
        el("tree").replaceChildren(...rows.map(({item, part, index}) => {
            const visible = !view.hidden.has(index);
            const row = document.createElement("div");
            row.classList.toggle("faded", !visible);
            const pick = document.createElement("button");
            const swatch = document.createElement("i");
            swatch.className = "swatch";
            swatch.style.background = finishColor(part, index);
            const text = document.createElement("span");
            const sub = document.createElement("small");
            sub.textContent = part.name;
            text.append(item.name, sub);
            pick.append(swatch, text);
            pick.title = item.name + " / " + part.name;
            pick.setAttribute("aria-pressed", String(view.selected === index));
            pick.onclick = () => {
                view.hidden.delete(index);
                choose(index);
                showPanel("");
            };
            const toggle = document.createElement("button");
            toggle.className = "eye";
            toggle.title = (visible ? "Hide " : "Show ") + item.name;
            toggle.setAttribute("aria-label", toggle.title);
            toggle.textContent = visible ? "◉" : "○";
            toggle.onclick = () => {
                if (visible) view.hidden.add(index);
                else view.hidden.delete(index);
                choose(view.selected);
            };
            row.append(pick, toggle);
            return row;
        }));
        el("count").textContent = (doc.bodies.length - view.hidden.size) + " / " + doc.bodies.length;
        el("solo").disabled = view.selected < 0;
        el("show").disabled = !view.hidden.size;
    }

    function inspector() {
        const body = doc.bodies[view.selected];
        el("empty").hidden = !!body;
        el("selection").hidden = el("placement").hidden = !body;
        if (!body) return;
        const {item: {name, joint, drive}, part, index} = body;
        el("name").textContent = name;
        el("name").style.color = finishColor(part, index);
        const facts = [["Part", part.name], ["Stock", mm(part.height) + " mm"], ["Volume", shown(part.volume_mm3) + " mm³"], ["Through cuts", part.rings.length - 2]];
        if (part.material) facts.push(["Material", part.material.name], ["Mass", shown(part.grams) + " g"]);
        if (part.teeth) facts.push(["Teeth", part.teeth]);
        if (drive) facts.push(["Drive", doc.scene.motors[drive.motor].name + " × " + drive.numerator + "/" + drive.denominator]);
        info("properties", facts);
        const socket = ({instance, datum}) => nameOf(instance) + "." + doc.bodies[instance].part.datums[datum].name;
        const [title, relation, fields] = {
            fixed: () => ["Base placement", "", ["X (mm)", "Y (mm)", "Z (mm)", "Angle (°)"]],
            mate: () => ["Joint offset", part.datums[joint.local].name + " → " + socket(joint.to), ["Twist (°)"]],
            slider: () => ["Rail constraint", socket(joint.guide) + " → " + socket(joint.pin), []],
            span: () => ["Pin connection", socket(joint.source) + " → " + socket(joint.target), []]
        }[joint.kind]();
        el("editTitle").textContent = title;
        el("relation").textContent = relation;
        const offsets = doc.offsets(index);
        el("fields").replaceChildren(...fields.map((label, i) =>
            numberField(label, mm(offsets[i]), value => change(() => doc.place(index, i, value)))));
    }

    function choose(index) {
        view.selected = index;
        tree();
        inspector();
        update();
    }

    function measure() {
        const [a, b] = ["pointA", "pointB"].map(id => {
            const [i, j] = el(id).value.split(".").map(Number);
            return doc.bodies[i].datums[j];
        });
        const delta = minus(b, a);
        info("delta", [["Distance", mm(Math.hypot(...delta)) + " mm"], ...delta.map((d, k) => ["Δ" + "XYZ"[k], mm(d) + " mm"])]);
    }

    function describePose() {
        const body = doc.bodies[view.selected];
        if (!body) return;
        const {pose, place} = body;
        const facts = [..."XYZ"].map((letter, k) => ["World " + letter, mm(pose[k]) + " mm"]);
        facts.push(["Orientation", mm(pose[3]) + "°"]);
        if (place.travel !== null) facts.push(["Travel", mm(place.travel) + " mm"]);
        if (place.residual !== null) facts.push(["Residual", place.residual.toFixed(3) + " µm"]);
        if (place.tangent) facts.push(["Branch", "Tangent"]);
        info("pose", facts);
    }

    function describeMotor() {
        const motor = doc.scene.motors[axis()];
        if (!motor) return;
        const value = doc.motors[axis()];
        el("clock").hidden = motor.unit === "deg";
        el("clock").textContent = timeDisplay(value, motor.unit);
        el("unit").textContent = unitSymbol(motor.unit);
        el("position").value = value;
        if (document.activeElement !== el("degrees")) el("degrees").value = mm(value);
    }

    function describeTrail() {
        const {trail} = doc.scene;
        if (!trail) return;
        const body = doc.bodies[trail.socket.instance];
        const available = !!activeTrail({...view, trails: true}, doc);
        el("trail").disabled = !available;
        el("trail").title = available
            ? "Seek " + body.item.name + "." + body.part.datums[trail.socket.datum].name + " by clicking the sampled path"
            : "Restore other inputs and full views to show the sampled path";
    }

    function update() {
        updateGauge(view, doc);
        describeTrail();
        describePose();
        describeMotor();
        measure();
        const envelope = doc.box.size.map((n, k) => ["XYZ"[k], mm(n) + " mm"]);
        if (doc.bodies.every(b => b.part.material)) envelope.push(["Mass", shown(doc.bodies.reduce((sum, b) => sum + b.part.grams, 0)) + " g"]);
        info("envelope", envelope);
        el("level").textContent = view.cut === 100 ? "Full" : mm(doc.box.low[2] + doc.box.size[2] * view.cut / 100) + " mm";
        el("spread").textContent = view.explode + "%";
        el("undo").disabled = !doc.past.length && !gesture;
        el("redo").disabled = !doc.future.length;
        for (const id of ["stl", "step", "obj"]) el(id).disabled = !!doc.refused || doc.bodies.length === view.hidden.size;
        const overlap = fit();
        const note = complaint || doc.refused?.message || overlap;
        el("notice").hidden = !note;
        el("notice").textContent = note;
        const triangles = doc.bodies.reduce((sum, b) => sum + b.part.triangles.length, 0);
        el("status").textContent = doc.bodies.length + (doc.bodies.length === 1 ? " body" : " bodies") + " · " + triangles.toLocaleString("en-US") + " triangles · mm";
        paint();
    }

    function limitMotor() {
        const motor = doc.scene.motors[axis()];
        if (!motor) return;
        Object.assign(el("position"), {min: motor.low, max: motor.high});
        Object.assign(el("degrees"), {min: motor.low / 1000, max: motor.high / 1000});
        direction = doc.motors[axis()] === motor.high ? -1 : 1;
    }

    function animate(time) {
        if (!playing) return;
        const {low, high} = doc.scene.motors[axis()];
        const step = (high - low) * Math.max(0, Math.min(100, time - last)) / SWEEP_MILLISECONDS;
        last = time;
        cursor += direction * step * Number(el("rate").value);
        if (cursor >= high) [cursor, direction] = [high, -1];
        if (cursor <= low) [cursor, direction] = [low, 1];
        doc.move(axis(), cursor);
        if (doc.refused) return endGesture();
        update();
        requestAnimationFrame(animate);
    }

    function setupMotor() {
        el("motor").onchange = () => {
            endGesture();
            limitMotor();
            update();
        };
        el("play").onclick = () => {
            if (playing) return endGesture();
            startGesture();
            cursor = doc.motors[axis()];
            playing = true;
            last = performance.now();
            el("play").textContent = "Pause";
            requestAnimationFrame(animate);
        };
        el("position").oninput = () => {
            if (playing) endGesture();
            startGesture();
            doc.move(axis(), el("position").valueAsNumber);
            update();
        };
        el("position").onchange = endGesture;
        el("degrees").onfocus = endGesture;
        el("degrees").onchange = () => {
            if (!el("degrees").reportValidity() || !el("degrees").value) return describeMotor();
            startGesture();
            doc.move(axis(), el("degrees").valueAsNumber * 1000);
            endGesture();
        };
    }

    function begin() {
        const {motors, trail} = doc.scene;
        document.title = slug() + " · Rivet Studio";
        el("project").textContent = slug();
        el("motion").hidden = !motors.length;
        el("motor").replaceChildren(...motors.map(m => new Option(m.name, m.name)));
        el("motor").selectedIndex = trail?.motor ?? 0;
        el("trail").hidden = !trail;
        for (const id of ["pointA", "pointB"]) {
            el(id).replaceChildren(...doc.bodies.flatMap(({item, part, index}) =>
                part.datums.map((d, i) => new Option(item.name + " / " + d.name, index + "." + i))));
        }
        el("pointB").selectedIndex = Math.min(1, el("pointB").options.length - 1);
        view.selected = -1;
        view.hidden.clear();
        rebuilt();
        view.fit(doc);
        view.draw(doc);
    }

    function open(source, watch = {}) {
        endGesture();
        complaint = "";
        try {
            doc.start(source, watch);
            begin();
        } catch (refused) {
            complaint = refused.message;
            update();
        }
    }

    function setupFiles() {
        el("save").onclick = () => {
            endGesture();
            saveAs(slug() + ".riv", doc.text());
        };
        for (const format of ["stl", "step", "obj"]) {
            el(format).onclick = () => {
                endGesture();
                doc.pose();
                const visible = doc.bodies.map(b => b.index).filter(i => !view.hidden.has(i));
                saveAs(slug() + "." + format, engine.export(format, visible), "application/octet-stream");
            };
        }
        el("image").onclick = () => {
            endGesture();
            view.draw(doc);
            view.canvas.toBlob(blob => saveAs(slug() + ".png", blob));
        };
    }

    function setupPanels() {
        el("pointA").onchange = el("pointB").onchange = measure;
        el("stage").ondragover = event => event.preventDefault();
        el("stage").ondrop = async event => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (file) open(await file.text());
        };
        el("toggleTree").onclick = () => showPanel("treePanel");
        el("toggleDetails").onclick = () => showPanel("inspector");
        el("filter").oninput = tree;
        el("solo").onclick = () => {
            view.hidden = new Set(doc.bodies.map(b => b.index).filter(i => i !== view.selected));
            choose(view.selected);
        };
        el("show").onclick = () => {
            view.hidden.clear();
            choose(view.selected);
        };
        el("clear").onclick = () => choose(-1);
        el("undo").onclick = () => travelBack(false);
        el("redo").onclick = () => travelBack(true);
        el("reset").onclick = () => change(() => doc.reset());
        el("cut").oninput = () => {
            view.cut = el("cut").valueAsNumber;
            update();
        };
        el("explode").oninput = () => {
            view.explode = el("explode").valueAsNumber;
            update();
        };
        el("whole").onclick = () => {
            view.explode = 0;
            view.cut = 100;
            el("explode").value = 0;
            el("cut").value = 100;
            view.fit(doc);
            update();
        };
    }

    setupMotor();
    setupFiles();
    setupPanels();
    setupCamera({view, doc, paint, jump, choose, showPanel, endGesture, travelBack});
    begin();
    document.body.dataset.ready = "true";
    return {doc, view, engine, open};
}

export async function startStudio() {
    try {
        const engine = await Engine.load(await unpack(el("engine").textContent));
        return await openStudio(engine, JSON.parse(el("order").textContent));
    } catch (error) {
        el("notice").hidden = false;
        el("notice").textContent = error.message;
        throw error;
    }
}
