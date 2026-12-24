import {bounds, minus} from "./assembly.js";
import {activeTrail, drawBackground, drawOverlay, drawTrail, trailBounds} from "./overlay.js";
import {drawGauge} from "./gauge.js";

const finishes = [
    "#e7ae56", "#ee8164", "#86aed4", "#bfb2e4", "#c5cf77", "#de97b7",
    "#d0ae86", "#8cabc0", "#cbcdde", "#ffd9a3", "#52b7b2", "#77bea1"
];

export const turnAngle = Math.PI / 180;
const product = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

export function finishColor(part, index) {
    return part.material?.color ?? finishes[index % finishes.length];
}

function rgb(body) {
    const color = parseInt(finishColor(body.part, body.index).slice(1), 16);
    return [color >> 16, (color >> 8) & 255, color & 255];
}

export class Camera {
    constructor() {
        this.orient(-22, 54);
        this.center = [0, 0, 0];
        this.scale = 1;
        this.shift = [0, 0];
    }
    orient(azimuth, elevation) {
        this.azimuth = azimuth % 360;
        this.elevation = Math.max(-90, Math.min(90, elevation));
        const c = Math.cos(azimuth * turnAngle), s = Math.sin(azimuth * turnAngle);
        const u = Math.cos(this.elevation * turnAngle), v = Math.sin(this.elevation * turnAngle);
        this.right = [c, s, 0];
        this.up = [-s * v, c * v, u];
        this.depth = [s * u, -c * u, v];
    }
    project(p) {
        const d = minus(p, this.center);
        return [
            product(d, this.right) * this.scale + this.shift[0],
            -product(d, this.up) * this.scale + this.shift[1],
            product(d, this.depth) * this.scale
        ];
    }
    zoom(factor, x, y) {
        const size = Math.max(0.000002, Math.min(400, this.scale * factor));
        const k = size / this.scale;
        this.shift[0] = x + (this.shift[0] - x) * k;
        this.shift[1] = y + (this.shift[1] - y) * k;
        this.scale = size;
    }
    fit(points, w, h) {
        if (!points.length) return;
        this.center = bounds(points).center;
        this.scale = 1;
        this.shift = [0, 0];
        const projected = bounds(points.map(p => this.project(p)));
        this.scale = Math.min(w * 0.83 / Math.max(1, projected.size[0]), h * 0.78 / Math.max(1, projected.size[1]));
        this.shift = projected.center.slice(0, 2).map(n => -n * this.scale);
    }
}

export class Raster {
    constructor(w, h) {
        this.width = w;
        this.height = h;
        this.depth = new Float32Array(w * h);
        this.ids = new Int16Array(w * h);
        this.data = new ImageData(w, h);
        this.surface = document.createElement("canvas");
        this.surface.width = w;
        this.surface.height = h;
        this.context = this.surface.getContext("2d");
    }
    clear() {
        this.depth.fill(-Infinity);
        this.ids.fill(-1);
        this.data.data.fill(0);
    }
    triangle(a, b, c, id, color, selected, cut) {
        const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
        const cx = c[0] - a[0], cy = c[1] - a[1], cz = c[2] - a[2];
        const area = cx * by - cy * bx;
        if (area <= 0.000001) return;
        const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
        const x1 = Math.min(this.width - 1, Math.floor(Math.max(a[0], b[0], c[0])));
        const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1])));
        const y1 = Math.min(this.height - 1, Math.floor(Math.max(a[1], b[1], c[1])));
        if (x1 < x0 || y1 < y0) return;
        const dx = (by * cz - cy * bz) / area;
        const dy = (cx * bz - bx * cz) / area;
        const length = Math.sqrt(1 + dx * dx + dy * dy);
        const light = (dx * 0.38 + dy * 0.65 + 0.66) / length;
        const k = 0.53 + 0.56 * Math.max(-0.15, light) + (selected ? 0.11 : 0);
        const gloss = 34 * Math.pow(Math.max(0, (dx * 0.25 + dy * 0.38 + 0.89) / length), 12);
        const red = color[0] * k + gloss, green = color[1] * k + gloss, blue = color[2] * k + gloss;
        const pixels = this.data.data;
        for (let y = y0; y <= y1; y++) {
            const row = y * this.width;
            const ydiff = y - a[1];
            let u = (x0 - a[0]) * by - ydiff * bx;
            let v = ydiff * cx - (x0 - a[0]) * cy;
            let z = a[2] + dx * (x0 - a[0]) + dy * ydiff;
            for (let x = x0; x <= x1; x++, u += by, v -= cy, z += dx) {
                if (u < -1e-6 || v < -1e-6 || u + v > area + 1e-6) continue;
                const i = row + x;
                if (this.depth[i] >= z) continue;
                this.depth[i] = z;
                this.ids[i] = id;
                const p = i * 4;
                const hatch = cut && (x + y) % 14 < 3 ? 0.56 : 1;
                pixels[p] = red * hatch;
                pixels[p + 1] = green * hatch;
                pixels[p + 2] = blue * hatch;
                pixels[p + 3] = 255;
            }
        }
    }
    outline(selected) {
        const w = this.width, ids = this.ids, z = this.depth, pix = this.data.data;
        for (let y = 1; y < this.height - 1; y++) {
            let i = y * w + 1;
            for (let x = 1; x < w - 1; x++, i++) {
                const id = ids[i];
                if (id < 0) continue;
                const p = 4 * i;
                if (id !== ids[i - 1] || id !== ids[i + 1] || id !== ids[i - w] || id !== ids[i + w]) {
                    const active = id === selected;
                    pix[p] = active ? 255 : 22;
                    pix[p + 1] = active ? 237 : 33;
                    pix[p + 2] = active ? 174 : 42;
                } else if (z[i] - z[i - 1] > 4 || z[i] - z[i - w] > 4 ||
                           Math.abs(pix[p + 1] - pix[p + 5]) > 49 ||
                           Math.abs(pix[p + 1] - pix[p + 4 * w + 1]) > 49) {
                    pix[p] *= 0.57;
                    pix[p + 1] *= 0.57;
                    pix[p + 2] *= 0.57;
                }
            }
        }
    }
    finish(context, selected) {
        this.outline(selected);
        this.context.putImageData(this.data, 0, 0);
        context.drawImage(this.surface, 0, 0);
    }
}

export function clippedBodies(assembly, hidden, explode, cut) {
    const full = assembly.box;
    const plane = full.low[2] + full.size[2] * cut / 100;
    const rank = assembly.bodies.map(b => b.index).sort((a, b) =>
        assembly.bodies[a].box.center[2] - assembly.bodies[b].box.center[2]);
    const pitch = Math.hypot(...full.size) * explode / 100 / rank.length;
    return assembly.bodies.filter(b => !hidden.has(b.index) && b.box.low[2] < plane).map(b => {
        const displacement = (rank.indexOf(b.index) - (rank.length - 1) / 2) * pitch;
        const clipped = b.box.high[2] > plane;
        const vertices = b.vertices.map(([x, y, z]) => [x, y, Math.min(z, plane) + displacement]);
        return {body: b, displacement, clipped, vertices};
    });
}

export class Viewport {
    constructor(canvas, {backdrop = drawBackground, overlay = drawOverlay, pixels = 2200000} = {}) {
        Object.assign(this, {canvas, backdrop, overlay, pixels});
        this.context = canvas.getContext("2d");
        this.camera = new Camera();
        this.hidden = new Set();
        this.cut = 100;
        this.explode = 0;
        this.selected = -1;
        this.grid = true;
        this.trails = true;
        this.samples = [];
        this.alerts = new Set();
        this.markers = false;
    }
    visible(assembly) {
        return clippedBodies(assembly, this.hidden, this.explode, this.cut);
    }
    fit(assembly) {
        const points = this.visible(assembly).flatMap(b => b.vertices);
        const trail = activeTrail(this, assembly);
        if (trail) points.push(...trailBounds(trail));
        this.camera.fit(points, this.canvas.clientWidth, this.canvas.clientHeight);
    }
    pick(x, y) {
        const ix = Math.floor(x * this.pixelRatio), iy = Math.floor(y * this.pixelRatio);
        return this.raster.ids[iy * this.raster.width + ix] ?? -1;
    }
    draw(assembly) {
        const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
        if (!w || !h) return;
        const r = Math.min(2, Math.max(0.6, Math.sqrt(this.pixels / (w * h))));
        const width = Math.round(w * r), height = Math.round(h * r);
        this.pixelRatio = r;
        if (this.canvas.width !== width || this.canvas.height !== height || !this.raster) {
            this.canvas.width = width;
            this.canvas.height = height;
            this.raster = new Raster(width, height);
        }
        const image = this.raster;
        const ctx = this.context;
        const camera = this.camera;
        const visible = this.visible(assembly);
        image.clear();
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        ctx.scale(r, r);
        this.backdrop(ctx, w, h, camera, this.grid, visible);
        ctx.restore();
        for (const {body, clipped, vertices} of visible) {
            const screen = vertices.map(p => {
                const [x, y, z] = camera.project(p);
                return [x * r + width / 2, y * r + height / 2, z * r];
            });
            const mid = screen.length / 2;
            const color = body.item.name === assembly.refused?.instance ? [250, 76, 80] : rgb(body);
            for (const [a, b, c] of body.part.triangles) {
                image.triangle(screen[a], screen[b], screen[c], body.index, color,
                    body.index === this.selected, clipped && a >= mid && b >= mid && c >= mid);
            }
        }
        image.finish(ctx, this.selected);
        ctx.save();
        ctx.scale(r, r);
        drawTrail(ctx, this, assembly);
        if (assembly.scene.trail?.gauge) drawGauge(ctx, this, assembly);
        this.overlay(ctx, w, h, camera, visible, this.markers, this.selected);
        ctx.restore();
    }
}
