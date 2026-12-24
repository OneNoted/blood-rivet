import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync, readdirSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {Engine, Refused} from "../viewer/engine.js";

const rivet = (...words) => execFileSync("build/rivet", words, {maxBuffer: 1 << 28});
const engine = await Engine.load(readFileSync("build/rivet.wasm"));
const packed = /<script id="engine"[^>]*>([^<]*)</.exec(rivet("view", "examples/fork.riv", "-").toString())[1];
const paged = await Engine.load(gunzipSync(Buffer.from(packed, "base64")));
const names = readdirSync("examples");

for (const name of names) {
    const path = "examples/" + name;
    const source = readFileSync(path, "utf8");
    const scene = JSON.parse(rivet("scene", path, "-"));
    const everything = scene.instances.map((_, index) => index);
    for (const library of [engine, paged]) assert.deepEqual(library.build(source).scene, scene);
    for (const format of ["stl", "obj", "step"]) {
        const file = `build/module-test.${format}`;
        rivet("export", path, file, "--replace");
        for (const library of [engine, paged]) assert.deepEqual(Buffer.from(library.export(format, everything)), readFileSync(file));
    }
}

const disk = "circle 0 0 3 6\nextrude 1\n";
for (const source of ["", "part a\npoint 0", `part a\n${disk}part b\n${disk}`, "part a\ncircle 0 0 3 6\nextrude 0", "design ABCDEFGHIJKLMNOPQRSTUVWXYZ", "x".repeat(300)]) {
    const [first, second] = [engine, paged].map(library => {
        try { return library.build(source); } catch (refused) { return refused.message; }
    });
    assert.equal(second, first, "The page holds an older engine. Pack it again: mise run pack");
}

const watch = {trail: {motor: "turn", intervals: 120, instance: "rod", datum: "mid"}, gauge: {first: "carriage", second: "anvil", gap: "5"}};
const {scene} = engine.build(readFileSync("examples/ram.riv", "utf8"), [], watch);
assert.deepEqual(scene, JSON.parse(rivet("scene", "examples/ram.riv", "-", "--trail", "turn:120:rod:mid", "--gauge", "carriage:anvil:5")));
for (const {frame, pose} of scene.trail.samples) {
    const {places} = engine.pose([frame.input]);
    assert.equal(places[7].pose.angle, pose.angle);
}

const nested = depth => `part a\ncircle 0 0 ${"(".repeat(depth)}5${")".repeat(depth)} 8\nextrude 1`;
assert.equal(engine.build(nested(32)).scene.parts.length, 1);
assert.throws(() => engine.build(nested(33)), Refused);
const corners = Array.from({length: 2048}, (_, i) => {
    const angle = i * Math.PI / 1024, radius = i % 2 ? 900 : 890;
    return `point ${(radius * Math.cos(angle)).toFixed(3)} ${(radius * Math.sin(angle)).toFixed(3)}`;
});
assert.equal(engine.build(["part star", ...corners, "extrude 1"].join("\n")).scene.parts[0].triangles.length, 8188);
console.log(`The library, and the one inside an offline page, give the same scenes and files as the program for ${names.length} examples`);
