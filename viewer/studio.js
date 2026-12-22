const el = id => document.getElementById(id);
const scene = JSON.parse(el("data").textContent);
const encoded = el("draft").textContent.trim();
const source = new TextDecoder().decode(Uint8Array.from(encoded.match(/../g), v => parseInt(v, 16)));
const doc = new Assembly(scene);
const view = new Viewport(el("model"));
const slug = scene.design || scene.parts[scene.instances[0].part].name;
const shown = n => Number(n.toFixed(3)).toString();
let pending = false;
let gesture = null;
let playing = false;
let direction = 1;
let last = 0;
let cursor = 0;
const original = initialState(scene);
view.alerts = new Set();

const unitSymbol = unit => unit === "deg" ? "°" : " " + unit;
function timeDisplay(value, unit) {
    const total = Math.round(Math.abs(value) * (unit === "min" ? 60 : 1) / 1000);
    const two = n => String(n).padStart(2, "0");
    return (value < 0 ? "-" : "") + two(Math.floor(total / 3600)) + ":" +
        two(Math.floor(total / 60) % 60) + ":" + two(total % 60);
}

function jump(value) {
    endGesture();
    el("motor").selectedIndex = scene.trail.motor;
    changeMotor();
    startGesture();
    doc.move(scene.trail.motor, value);
    endGesture();
}

function review() {
    el("review").hidden = doc.bodies.length < 2;
    const t = scene.trail;
    if (!t) return;
    for (const [a, b, first, last] of t.events) {
        for (let k = first; k <= last; k++) view.alerts.add(k);
        if (el("events").childElementCount >= 100) continue;
        const button = document.createElement("button");
        button.textContent = scene.instances[a].name + " / " + scene.instances[b].name;
        const angle = k => shown(t.samples[k][0] / 1000) + unitSymbol(scene.motors[t.motor].unit);
        const range = document.createElement("span");
        range.textContent = first === last ? angle(first) : angle(first) + " to " + angle(last);
        button.append(range);
        button.onclick = () => {
            jump(t.samples[Math.floor((first + last) / 2)][0]);
            chooseBody(a);
            switchPanel("");
        };
        el("events").append(button);
    }
}

function reviewStatus() {
    const t = scene.trail;
    const same = JSON.stringify(doc.state.offsets) === JSON.stringify(original.offsets);
    const changed = !same || scene.motors.some((m, i) => i !== t?.motor && doc.state.motors[i] !== m.value);
    const index = t ? t.samples.findIndex(sample => sample[0] === doc.state.motors[t.motor]) : -1;
    const overlaps = scene.contacts.filter(pair => pair[2] === "overlap");
    const atInitial = same && original.motors.every((n, i) => n === doc.state.motors[i]);
    let warning = "";
    let text = scene.contacts.length + " touching pairs at the initial pose.";
    if (changed) {
        text = "Save the design and run clash to check this edit.";
    } else if (t) {
        text = t.affected + " of " + t.samples.length + " sampled poses have interference.";
        if (t.events.length > 100) text += " Showing the first 100 ranges.";
        if (view.alerts.has(index)) warning = "Interference at sample " + index;
    } else if (overlaps.length) {
        text = overlaps.length + " overlapping pairs at the initial pose.";
    }
    if (atInitial && overlaps.length) {
        const [i, j] = overlaps[0];
        warning = "Overlap · " + scene.instances[i].name + " / " + scene.instances[j].name;
    }
    el("contacts").classList.toggle("alert", !changed && !!(t?.affected || overlaps.length));
    el("contacts").textContent = text;
    el("events").hidden = changed;
    return warning;
}

function info(id, entries) {
    const target = el(id);
    target.replaceChildren();
    for (const [label, value] of entries) {
        const name = document.createElement("dt");
        const data = document.createElement("dd");
        name.textContent = label;
        data.textContent = value;
        target.append(name, data);
    }
}

function paint() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
        pending = false;
        view.draw(doc);
    });
}

function switchPanel(id) {
    for (const [panel, button] of [["treePanel", "toggleTree"], ["inspector", "toggleDetails"]]) {
        const open = panel === id && !el(panel).classList.contains("open");
        el(panel).classList.toggle("open", open);
        el(button).setAttribute("aria-expanded", String(open));
    }
}

function tree() {
    const root = el("tree");
    const query = el("filter").value.trim().toLowerCase();
    root.replaceChildren();
    doc.bodies.forEach(({item, part, index}) => {
        if (!(item.name + " " + part.name).toLowerCase().includes(query)) return;
        const row = document.createElement("div");
        const visible = !view.hidden.has(index);
        row.classList.toggle("faded", !visible);
        const choose = document.createElement("button");
        const swatch = document.createElement("i");
        swatch.className = "swatch";
        swatch.style.background = finishColor(part, index);
        const text = document.createElement("span");
        const sub = document.createElement("small");
        sub.textContent = part.name;
        text.append(item.name, sub);
        choose.append(swatch, text);
        choose.title = item.name + " / " + part.name;
        choose.setAttribute("aria-pressed", String(view.selected === index));
        choose.onclick = () => {
            view.hidden.delete(index);
            chooseBody(index);
            switchPanel("");
        };
        const toggle = document.createElement("button");
        toggle.className = "eye";
        toggle.title = (visible ? "Hide " : "Show ") + item.name;
        toggle.setAttribute("aria-label", toggle.title);
        toggle.textContent = visible ? "◉" : "○";
        toggle.onclick = () => {
            if (visible) view.hidden.add(index);
            else view.hidden.delete(index);
            chooseBody(view.selected);
        };
        row.append(choose, toggle);
        root.append(row);
    });
    el("count").textContent = (doc.bodies.length - view.hidden.size) + " / " + doc.bodies.length;
    el("solo").disabled = view.selected < 0;
    el("show").disabled = !view.hidden.size;
}

function readValue(field) {
    const n = field.valueAsNumber;
    if (!field.value || !field.checkValidity() || !Number.isFinite(n)) return null;
    return snap(n * 1000);
}

function inspector() {
    const body = doc.bodies[view.selected];
    el("empty").hidden = !!body;
    el("selection").hidden = el("placement").hidden = !body;
    if (!body) return;
    const {item, part, index} = body;
    el("name").textContent = item.name;
    el("name").style.color = finishColor(part, index);
    const fields = [["Part", part.name], ["Stock", mm(part.height) + " mm"],
        ["Volume", shown(part.volume_mm3) + " mm³"], ["Through cuts", part.bounds.length - 2]];
    if (part.material) fields.push(["Material", part.material], ["Mass", shown(part.mass_g) + " g"]);
    if (part.teeth) fields.push(["Teeth", part.teeth]);
    if (item.drive) {
        const [i, num, den] = item.drive;
        fields.push(["Drive", scene.motors[i].name + " × " + num + "/" + den]);
    }
    info("properties", fields);
    el("editTitle").textContent = item.mate ? "Joint offset" : "Base placement";
    el("relation").textContent = "";
    if (item.constraint) {
        const c = item.constraint;
        const anchor = ([i, j]) => doc.bodies[i].item.name + "." + doc.bodies[i].part.datums[j].name;
        el("editTitle").textContent = c.kind === "slider" ? "Rail constraint" : "Pin connection";
        el("relation").textContent = [c.source, c.target].map(anchor).join(" → ");
    } else if (item.mate) {
        const [parent, remote, local] = item.mate;
        const base = doc.bodies[parent];
        el("relation").textContent = part.datums[local].name + " → " + base.item.name + "." + base.part.datums[remote].name;
    }
    const names = item.mate ? ["Twist (°)"] : ["X (mm)", "Y (mm)", "Z (mm)", "Angle (°)"];
    el("fields").replaceChildren();
    doc.state.offsets[index].forEach((value, i) => {
        const label = document.createElement("label");
        const input = document.createElement("input");
        Object.assign(input, {type: "number", min: "-1000", max: "1000", step: "0.001", value: mm(value)});
        input.required = true;
        input.onfocus = endGesture;
        input.onchange = () => {
            const n = readValue(input);
            if (n === null) {
                input.reportValidity();
                input.value = mm(doc.state.offsets[index][i]);
                return;
            }
            doc.edit(index, i, n);
            update();
        };
        label.append(names[i], input);
        el("fields").append(label);
    });
}

function chooseBody(index) {
    view.selected = index;
    tree();
    inspector();
    update();
}

function measure() {
    const point = id => {
        const [i, j] = el(id).value.split(".").map(Number);
        return doc.bodies[i].datums[j];
    };
    const delta = minus(point("pointB"), point("pointA"));
    info("delta", [["Distance", mm(Math.hypot(...delta)) + " mm"],
        ...delta.map((d, k) => ["Δ" + "XYZ"[k], mm(d) + " mm"])]);
}

function update() {
    updateGauge();
    if (scene.trail) {
        const t = scene.trail;
        const body = doc.bodies[t.instance];
        const available = !!activeTrail({...view, trails: true}, doc);
        el("trail").disabled = !available;
        el("trail").title = available ? "Seek " + body.item.name + "." + body.part.datums[t.datum].name +
            " by clicking the sampled path" : "Restore initial placements, other inputs and full views to show the sampled path";
    }
    const selected = doc.bodies[view.selected];
    if (selected) {
        const data = [["World X", mm(selected.pose[0]) + " mm"], ["World Y", mm(selected.pose[1]) + " mm"],
            ["World Z", mm(selected.pose[2]) + " mm"], ["Orientation", mm(selected.pose[3]) + "°"]];
        const joint = selected.closure;
        if (joint && !joint.error) {
            if (joint.travel !== undefined) data.push(["Travel", mm(joint.travel) + " mm"]);
            data.push(["Residual", joint.residual.toFixed(3) + " µm"]);
            if (joint.tangent) data.push(["Branch", "Tangent"]);
        }
        info("pose", data);
    }
    const envelope = doc.box.size.map((n, k) => ["XYZ"[k], mm(n) + " mm"]);
    if (doc.bodies.every(b => b.part.material)) {
        const mass = doc.bodies.reduce((sum, b) => sum + b.part.mass_g, 0);
        envelope.push(["Mass", shown(mass) + " g"]);
    }
    info("envelope", envelope);
    measure();
    const axis = el("motor").selectedIndex;
    if (axis >= 0) {
        const value = doc.state.motors[axis];
        const unit = scene.motors[axis].unit;
        el("clock").hidden = unit === "deg";
        if (unit !== "deg") el("clock").textContent = timeDisplay(value, unit);
        el("unit").textContent = unitSymbol(unit);
        el("position").value = value;
        if (document.activeElement !== el("degrees")) el("degrees").value = mm(value);
    }
    el("level").textContent = view.cut === 100 ? "Full" : mm(doc.box.low[2] + doc.box.size[2] * view.cut / 100) + " mm";
    el("spread").textContent = view.explode + "%";
    el("undo").disabled = !doc.undoStack.length && !gesture;
    el("redo").disabled = !doc.redoStack.length;
    el("save").disabled = !!doc.error;
    el("obj").disabled = !!doc.error || doc.bodies.length === view.hidden.size;
    const warning = reviewStatus();
    const note = doc.error ? doc.error.item.name + " · " + doc.error.error : warning;
    el("notice").hidden = !note;
    el("notice").textContent = note;
    const status = doc.bodies.length + (doc.bodies.length === 1 ? " body" : " bodies");
    const count = doc.bodies.reduce((sum, b) => sum + b.part.faces.length, 0);
    el("status").textContent = status + " · " + count.toLocaleString("en-US") + " triangles · mm";
    paint();
}

function startGesture() {
    if (!gesture) gesture = structuredClone(doc.state);
}

function endGesture() {
    playing = false;
    el("play").textContent = "Play";
    if (gesture) doc.remember(gesture);
    gesture = null;
    update();
}

function changeMotor() {
    endGesture();
    const i = el("motor").selectedIndex;
    const m = scene.motors[i];
    el("position").min = m.low;
    el("position").max = m.high;
    el("degrees").min = m.low / 1000;
    el("degrees").max = m.high / 1000;
    direction = doc.state.motors[i] === m.high ? -1 : 1;
    update();
}

function animate(time) {
    if (!playing) return;
    const i = el("motor").selectedIndex;
    const m = scene.motors[i];
    const step = (m.high - m.low) * Math.max(0, Math.min(100, time - last)) / 8000;
    last = time;
    cursor += direction * step * Number(el("rate").value);
    doc.move(i, cursor);
    if (cursor >= m.high) { cursor = m.high; direction = -1; }
    if (cursor <= m.low) { cursor = m.low; direction = 1; }
    if (doc.error) endGesture();
    update();
    if (playing) requestAnimationFrame(animate);
}

function setupMotor() {
    el("motion").hidden = !scene.motors.length;
    if (!scene.motors.length) return;
    scene.motors.forEach(m => el("motor").add(new Option(m.name, m.name)));
    if (scene.trail) el("motor").selectedIndex = scene.trail.motor;
    el("motor").onchange = changeMotor;
    el("play").onclick = () => {
        if (playing) return endGesture();
        startGesture();
        cursor = doc.state.motors[el("motor").selectedIndex];
        playing = true;
        last = performance.now();
        el("play").textContent = "Pause";
        requestAnimationFrame(animate);
    };
    el("position").oninput = () => {
        if (playing) endGesture();
        startGesture();
        doc.move(el("motor").selectedIndex, el("position").valueAsNumber);
        update();
    };
    el("position").onchange = endGesture;
    el("degrees").onfocus = endGesture;
    el("degrees").onchange = () => {
        const n = readValue(el("degrees"));
        const axis = el("motor").selectedIndex;
        if (n === null) {
            el("degrees").reportValidity();
            el("degrees").value = mm(doc.state.motors[axis]);
            return;
        }
        startGesture();
        doc.move(axis, n);
        endGesture();
    };
    changeMotor();
}

function saveAs(filename, content, type) {
    const link = document.createElement("a");
    const blob = content instanceof Blob ? content : new Blob([content], {type});
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function historyStep(redo) {
    endGesture();
    doc.step(redo);
    chooseBody(view.selected);
}

function initialize() {
    document.title = slug + " · Rivet Studio";
    el("project").textContent = slug;
    for (const id of ["pointA", "pointB"]) {
        for (const body of doc.bodies) {
            body.part.datums.forEach((d, i) => {
                const option = new Option(body.item.name + " / " + d.name, body.index + "." + i);
                el(id).add(option);
            });
        }
        el(id).onchange = measure;
    }
    el("pointB").selectedIndex = Math.min(1, el("pointB").options.length - 1);
    el("parameterPanel").hidden = !scene.parameters.length;
    info("parameters", scene.parameters.map(p => [p.name, mm(p.value)]));
    el("toggleTree").onclick = () => switchPanel("treePanel");
    el("toggleDetails").onclick = () => switchPanel("inspector");
    el("filter").oninput = tree;
    el("solo").onclick = () => {
        view.hidden = new Set(doc.bodies.map(b => b.index).filter(i => i !== view.selected));
        tree();
        update();
    };
    el("show").onclick = () => {
        view.hidden.clear();
        tree();
        update();
    };
    el("clear").onclick = () => chooseBody(-1);
    el("undo").onclick = () => historyStep(false);
    el("redo").onclick = () => historyStep(true);
    el("reset").onclick = () => {
        endGesture();
        doc.reset();
        chooseBody(view.selected);
    };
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
    el("save").onclick = () => {
        endGesture();
        saveAs(slug + ".riv", editedText(scene, doc.state, source), "text/plain");
    };
    el("obj").onclick = () => {
        endGesture();
        const bodies = doc.bodies.filter(b => !view.hidden.has(b.index));
        saveAs(slug + ".obj", bodyOBJ(bodies), "text/plain");
    };
    el("image").onclick = () => {
        endGesture();
        view.draw(doc);
        view.canvas.toBlob(blob => saveAs(slug + ".png", blob));
    };
    review();
    setupGauge();
    setupMotor();
    setupCamera();
    chooseBody(-1);
    view.fit(doc);
    view.draw(doc);
    document.body.dataset.ready = "true";
}
