const assert = require("node:assert/strict");
global.ImageData = class {
    constructor(w, h) {
        this.data = new Uint8ClampedArray(w * h * 4);
    }
};
global.document = {createElement: () => ({getContext: () => ({})})};

const view = new Camera();
view.orient(0, 90);
view.fit([[-10000,-5000,0],[10000,5000,2000]], 500, 300);
const p = [2500, -1800, 1000];
const [x, y] = view.project(p);
assert.ok(x > 0 && y > 0);
view.zoom(2.5, x, y);
assert.ok(Math.abs(view.project(p)[0] - x) < 1e-8);
assert.ok(Math.abs(view.project(p)[1] - y) < 1e-8);
assert.equal(niceDistance(view), 2000);

const raster = new Raster(80, 80);
raster.clear();
const tri = (a, b, c, id) => raster.triangle(a, b, c, id, [100, 150, 200], false, false);
tri([10, 10, 0], [10, 70, 0], [70, 10, 0], 0);
tri([70, 10, 0], [10, 70, 0], [70, 70, 0], 0);
assert.equal(raster.ids.filter(i => i === 0).length, 61 * 61);
tri([10, 10, -5], [10, 70, -5], [70, 10, 55], 1);
assert.equal(raster.ids[12 * 80 + 14], 0);
assert.equal(raster.ids[12 * 80 + 17], 1);
assert.equal(raster.depth[12 * 80 + 17], 2);
tri([10, 10, 500], [70, 10, 500], [10, 70, 500], 2);
assert.equal(raster.ids.includes(2), false);
tri([-100, -100, 70], [-100, 200, 70], [200, -100, 70], 3);
assert.equal(raster.ids[0], 3);
assert.equal(raster.ids[79 * 80 + 79], -1);
raster.outline(3);

const stack = {
    box: {low: [0, 0, 0], size: [10, 10, 20]},
    bodies: [0, 1].map(index => {
        const vertices = [[0, 0, index * 10], [10, 10, index * 10 + 10]];
        return {index, vertices, box: bounds(vertices)};
    })
};
const cut = clippedBodies(stack, new Set(), 0, 25);
assert.equal(cut.length, 1);
assert.deepEqual(cut[0].vertices[1], [10, 10, 5]);
assert.equal(cut[0].clipped, true);
const spread = clippedBodies(stack, new Set([0]), 100, 100);
assert.equal(spread.length, 1);
assert.ok(spread[0].vertices[0][2] > 10);
console.log("Verified depth order, edge coverage, picking, zoom, clipping and exploded layers");
