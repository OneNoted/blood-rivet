export const snap = value => value < 0 ? -Math.round(-value) : Math.round(value);
export const mm = value => (value / 1000).toFixed(3);
export const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const xyz = p => [p.x, p.y, p.z];
const numbers = pose => [...xyz(pose.origin), pose.angle];

function rotator(angle) {
    const a = (angle % 360000 + 360000) % 360000;
    const theta = a * Math.PI / 180000;
    const [c, s] = a % 90000 ? [Math.cos(theta), Math.sin(theta)] : [[1, 0], [0, 1], [-1, 0], [0, -1]][a / 90000];
    return ([x, y, z], base) => [base[0] + snap(c * x - s * y), base[1] + snap(s * x + c * y), base[2] + z];
}

export function bounds(points) {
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

function prepared(scene) {
    const parts = scene.parts.map(part => ({
        ...part,
        vertices: part.vertices.map(xyz),
        triangles: part.triangles.map(t => [t.a, t.b, t.c]),
        datums: part.datums.map(d => ({name: d.name, pose: numbers(d.pose)}))
    }));
    const trail = scene.trail && {
        ...scene.trail,
        samples: scene.trail.samples.map(s => ({input: s.frame.input, at: xyz(s.pose.origin)})),
        corners: [scene.trail.bounds.low, scene.trail.bounds.high].map(xyz),
        gauge: scene.trail.gauge && {
            ...scene.trail.gauge,
            readings: scene.trail.gauge.readings.map(r => ({...r, first: xyz(r.first), second: xyz(r.second)}))
        }
    };
    return {...scene, parts, trail};
}

export class Assembly {
    constructor(engine, {source, ...watch}) {
        this.engine = engine;
        this.start(source, watch);
    }
    start(source, watch) {
        this.open(source, [], watch);
        this.watch = watch;
        this.first = source;
        this.past = [];
        this.future = [];
    }
    open(source, changes = [], watch = this.watch) {
        const built = this.engine.build(source, changes, watch);
        this.source = built.source;
        this.scene = prepared(built.scene);
        this.motors = this.scene.motors.map(m => m.value);
        this.contacts = this.scene.contacts;
        this.refused = null;
        this.stand(this.scene.instances.map(item => item.place));
    }
    stand(places) {
        this.bodies = this.scene.instances.map((item, index) => {
            const part = this.scene.parts[item.part];
            const place = places[index] ?? item.place;
            const pose = numbers(place.pose);
            const turn = rotator(pose[3]);
            const vertices = part.vertices.map(v => turn(v, pose));
            const datums = part.datums.map(d => [...turn(d.pose, pose), pose[3] + d.pose[3]]);
            return {index, item, part, place, pose, vertices, datums, box: bounds(vertices)};
        });
        this.box = bounds(this.bodies.flatMap(body => [body.box.low, body.box.high]));
    }
    pose() {
        this.refused = null;
        try {
            const {places, contacts} = this.engine.pose(this.motors);
            this.contacts = contacts;
            this.stand(places);
        } catch (refused) {
            this.refused = refused;
        }
    }
    move(axis, value) {
        const {low, high} = this.scene.motors[axis];
        this.motors[axis] = Math.max(low, Math.min(high, snap(value)));
        this.pose();
    }
    settled() {
        return this.scene.motors.flatMap((m, i) => m.value === this.motors[i] ? [] : [{kind: "set", name: m.name, value: this.motors[i]}]);
    }
    change(change) {
        const before = this.snapshot();
        this.open(this.source, [...this.settled(), change]);
        this.remember(before);
    }
    offsets(index) {
        const {joint} = this.scene.instances[index];
        return joint.kind === "fixed" ? numbers(joint.at) : joint.kind === "mate" ? [joint.twist] : [];
    }
    place(index, coordinate, value) {
        const {name, joint} = this.scene.instances[index];
        if (joint.kind === "mate") return this.change({kind: "twist", instance: name, angle: value});
        const [x, y, z, angle] = this.offsets(index).with(coordinate, value);
        this.change({kind: "place", instance: name, pose: {origin: {x, y, z}, angle}});
    }
    text() {
        const changes = this.settled();
        return changes.length ? this.engine.build(this.source, changes, {}).source : this.source;
    }
    snapshot() {
        return {source: this.source, motors: this.motors.slice()};
    }
    remember(before) {
        if (JSON.stringify(before) === JSON.stringify(this.snapshot())) return;
        this.past.push(before);
        if (this.past.length > 64) this.past.shift();
        this.future.length = 0;
    }
    restore({source, motors}) {
        if (source !== this.source) this.open(source);
        this.motors = motors.slice();
        this.pose();
    }
    step(redo) {
        const [from, to] = redo ? [this.future, this.past] : [this.past, this.future];
        if (!from.length) return;
        to.push(this.snapshot());
        this.restore(from.pop());
    }
    reset() {
        const before = this.snapshot();
        this.open(this.first);
        this.remember(before);
    }
}
