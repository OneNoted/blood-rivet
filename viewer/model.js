"use strict";

const snap = value => value < 0 ? -Math.round(-value) : Math.round(value);
const mm = value => (value / 1000).toFixed(3);
const zeroPose = [0, 0, 0, 0];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const rotator = angle => {
    const theta = ((angle % 360000 + 360000) % 360000) * Math.PI / 180000;
    const c = Math.cos(theta), s = Math.sin(theta);
    return ([x, y, z], base = zeroPose) => [
        base[0] + snap(c * x - s * y),
        base[1] + snap(s * x + c * y),
        base[2] + z
    ];
};

function bounds(points) {
    const low = points[0].slice(0, 3), high = low.slice();
    for (const p of points) {
        for (let k = 0; k < 3; k++) {
            if (p[k] < low[k]) low[k] = p[k];
            if (p[k] > high[k]) high[k] = p[k];
        }
    }
    const size = minus(high, low);
    return {low, high, size, center: low.map((v, k) => v + size[k] / 2)};
}

function initialState(scene) {
    return {
        motors: scene.motors.map(m => m.value),
        offsets: scene.instances.map(item => item.mate ? [item.mate[3]] : item.reference.slice())
    };
}

function bodyPose(scene, state, bodies, index) {
    const item = scene.instances[index];
    const drive = item.drive;
    const shift = drive ? snap(state.motors[drive[0]] * drive[1] / drive[2]) : 0;
    const values = state.offsets[index];
    if (!item.mate) return [values[0], values[1], values[2], values[3] + shift];
    const [parent, remote, local] = item.mate;
    const target = bodies[parent].datums[remote];
    const anchor = scene.parts[item.part].datums[local].pose;
    const angle = target[3] + values[0] + shift - anchor[3];
    return [...minus(target, rotator(angle)(anchor)), angle];
}

function validBody(body) {
    if (body.box.low.some(n => n < -1000000) || body.box.high.some(n => n > 1000000)) {
        return "outside the workspace";
    }
    const n = body.vertices.length / 2;
    for (const [i, j, k] of body.part.faces) {
        if (i < n || j < n || k < n) continue;
        const a = body.vertices[i], b = body.vertices[j], c = body.vertices[k];
        if ((b[0] - a[0]) * (c[1] - a[1]) <= (c[0] - a[0]) * (b[1] - a[1])) {
            return "collapsed or reversed cap";
        }
    }
    return "";
}

function solve(scene, state) {
    const bodies = [];
    for (const [index, item] of scene.instances.entries()) {
        const part = scene.parts[item.part];
        const pose = bodyPose(scene, state, bodies, index);
        const turn = rotator(pose[3]);
        const vertices = part.vertices.map(v => turn(v, pose));
        const datums = part.datums.map(d => [...turn(d.pose, pose), pose[3] + d.pose[3]]);
        const body = {index, item, part, pose, box: bounds(vertices), vertices, datums};
        body.error = validBody(body);
        bodies.push(body);
    }
    return bodies;
}

function editedText(scene, state, source) {
    const lines = source.split("\n");
    const replace = (line, start, values, baseline) => {
        if (!values.some((v, k) => v !== baseline[k])) return;
        const tokens = lines[line - 1].trim().split(/\s+/);
        values.forEach((v, k) => {
            if (v !== baseline[k]) tokens[start + k] = mm(v);
        });
        lines[line - 1] = tokens.join(" ");
    };
    for (const [i, m] of scene.motors.entries()) replace(m.line, 2, [state.motors[i]], [m.value]);
    for (const [i, item] of scene.instances.entries()) {
        const fields = state.offsets[i];
        if (item.mate) {
            replace(item.line, 6, fields, [item.mate[3]]);
        } else if (item.line > 0) {
            replace(item.line, 3, fields, item.reference);
        } else if (fields.some(x => x !== 0)) {
            lines.push(["place", item.name, scene.parts[item.part].name, ...fields.map(mm)].join(" "));
        }
    }
    return lines.join("\n").trimEnd() + "\n";
}

function bodyOBJ(bodies) {
    let offset = 1;
    const lines = [];
    for (const body of bodies) {
        if (body.error) throw new Error(body.error);
        lines.push("o " + body.item.name);
        for (const point of body.vertices) lines.push("v " + point.map(mm).join(" "));
        lines.push("s off");
        for (const face of body.part.faces) lines.push("f " + face.map(i => offset + i).join(" "));
        offset += body.vertices.length;
    }
    return lines.join("\n") + "\n";
}

class Assembly {
    constructor(scene) {
        if (scene.format !== "rivet-1") throw new Error("Unrecognized scene");
        this.scene = scene;
        this.state = initialState(scene);
        this.undoStack = [];
        this.redoStack = [];
        this.refresh();
    }
    refresh() {
        this.bodies = solve(this.scene, this.state);
        this.box = bounds(this.bodies.flatMap(body => [body.box.low, body.box.high]));
        this.error = this.bodies.find(body => body.error);
    }
    remember(before) {
        if (JSON.stringify(this.state) === JSON.stringify(before)) return;
        this.undoStack.push(before);
        if (this.undoStack.length > 64) this.undoStack.shift();
        this.redoStack.length = 0;
    }
    step(redo) {
        const from = redo ? this.redoStack : this.undoStack;
        if (!from.length) return;
        (redo ? this.undoStack : this.redoStack).push(this.state);
        this.state = from.pop();
        this.refresh();
    }
    edit(index, coord, value) {
        if (!Number.isInteger(value) || Math.abs(value) > 1000000) throw new Error("Value outside range");
        const before = structuredClone(this.state);
        this.state.offsets[index][coord] = value;
        this.remember(before);
        this.refresh();
    }
    move(axis, value) {
        const m = this.scene.motors[axis];
        this.state.motors[axis] = Math.max(m.low, Math.min(m.high, snap(value)));
        this.refresh();
    }
    reset() {
        const previous = this.state;
        this.state = initialState(this.scene);
        this.remember(previous);
        this.refresh();
    }
}
