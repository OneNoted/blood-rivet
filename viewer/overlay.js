function niceDistance(camera) {
    const target = 74 / camera.scale;
    const power = 10 ** Math.floor(Math.log10(target));
    return [1, 2, 5, 10].find(x => power * x >= target) * power;
}

function drawBackground(ctx, w, h, camera, grid) {
    const shade = ctx.createRadialGradient(w / 2, h / 3, 0, w / 2, h / 2, Math.hypot(w, h) / 1.65);
    shade.addColorStop(0, "#203342");
    shade.addColorStop(1, "#101c26");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    if (!grid) return;
    const pitch = niceDistance(camera);
    const vertical = Math.abs(camera.up[1] * camera.right[0] - camera.up[0] * camera.right[1]);
    if (vertical < 0.06) return;
    const count = Math.ceil(Math.hypot(w, h) / (pitch * camera.scale * vertical)) + 1;
    const anchor = camera.project([0, 0, 0]);
    const shifted = anchor[1] / camera.scale / Math.sin(camera.elevation * turnAngle);
    const x0 = Math.round((-anchor[0] / camera.scale * camera.right[0] - shifted * camera.right[1]) / pitch);
    const y0 = Math.round((-anchor[0] / camera.scale * camera.right[1] + shifted * camera.right[0]) / pitch);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.lineWidth = 0.8;
    const rule = (x, y, u, v, tint) => {
        const a = camera.project([x * pitch, y * pitch, 0]);
        const b = camera.project([u * pitch, v * pitch, 0]);
        ctx.strokeStyle = tint;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
    };
    for (let i = -count; i <= count; i++) {
        const x = x0 + i, y = y0 + i;
        rule(x, y0 - count, x, y0 + count, x === 0 ? "#345953" : "#ffffff13");
        rule(x0 - count, y, x0 + count, y, y === 0 ? "#60404a" : "#ffffff13");
    }
    ctx.restore();
}

function drawOverlay(ctx, w, h, camera, visible, markers, selected) {
    ctx.font = "600 11px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 1.6;
    if (markers) {
        ctx.save();
        ctx.translate(w / 2, h / 2);
        for (const {body, displacement} of visible) {
            if (selected !== -1 && selected !== body.index) continue;
            body.datums.forEach(([x, y, z], i) => {
                const [u, v] = camera.project([x, y, z + displacement]);
                const name = body.part.datums[i].name;
                const span = ctx.measureText(name).width + 12;
                ctx.fillStyle = "#0e1a24d9";
                ctx.fillRect(u - span / 2, v - 28, span, 18);
                ctx.fillStyle = "#fff1bd";
                ctx.fillText(name, u, v - 19);
                ctx.beginPath();
                ctx.arc(u, v, 4, 0, 2 * Math.PI);
                ctx.fill();
                ctx.strokeStyle = "#162938";
                ctx.stroke();
            });
        }
        ctx.restore();
    }
    ctx.save();
    ctx.translate(53, h - 54);
    const axes = [0, 1, 2].sort((a, b) => camera.depth[a] - camera.depth[b]);
    for (const i of axes) {
        const x = camera.right[i], y = -camera.up[i];
        if (x * x + y * y < 0.08) continue;
        ctx.strokeStyle = ctx.fillStyle = ["#fc9082", "#98d49f", "#83bbfc"][i];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(x * 29, y * 29);
        ctx.stroke();
        ctx.fillText("XYZ"[i], x * 40, y * 40);
    }
    ctx.restore();
    const length = niceDistance(camera);
    const span = length * camera.scale, right = w - 24;
    ctx.strokeStyle = ctx.fillStyle = "#abc1d0";
    ctx.beginPath();
    ctx.moveTo(right - span, h - 27);
    ctx.lineTo(right - span, h - 20);
    ctx.lineTo(right, h - 20);
    ctx.lineTo(right, h - 27);
    ctx.stroke();
    const label = length >= 1000 ? length / 1000 + " mm" : length + " µm";
    ctx.fillText(label, right - span / 2, h - 36);
}

function activeTrail(view, assembly) {
    const {scene, state} = assembly;
    const t = scene.trail;
    if (!t || !view.trails || view.hidden.has(t.instance) || view.explode || view.cut !== 100) return null;
    const altered = scene.motors.some((m, i) => i !== t.motor && m.value !== state.motors[i]);
    if (altered) return null;
    for (const [i, item] of scene.instances.entries()) {
        if (item.constraint) continue;
        const pose = item.mate ? [item.mate[3]] : item.reference;
        if (pose.some((v, k) => v !== state.offsets[i][k])) return null;
    }
    return t;
}

function trailBounds(trail) {
    const [a, b] = trail.box;
    const points = trail.samples.map(s => s.slice(1, 4));
    for (const x of [a[0], b[0]]) {
        for (const y of [a[1], b[1]]) {
            for (const z of [a[2], b[2]]) points.push([x, y, z]);
        }
    }
    return points;
}

function drawTrail(ctx, view, assembly) {
    const trail = activeTrail(view, assembly);
    view.samples = [];
    if (!trail) return;
    const project = point => {
        const [x, y] = view.camera.project(point);
        return [x + view.canvas.clientWidth / 2, y + view.canvas.clientHeight / 2];
    };
    ctx.save();
    ctx.beginPath();
    for (const [value, x, y, z] of trail.samples) {
        const pos = project([x, y, z]);
        view.samples.push({pos, value});
        ctx.lineTo(...pos);
    }
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0e1a24bf";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = "#ffda8b";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    const increment = Math.ceil(view.samples.length / 28);
    ctx.fillStyle = "#fff4d2";
    for (let i = 0; i < view.samples.length; i += increment) {
        ctx.beginPath();
        ctx.arc(...view.samples[i].pos, 2.4, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = "#ff574b";
    for (const k of view.alerts) {
        ctx.beginPath();
        ctx.arc(...view.samples[k].pos, 3.8, 0, Math.PI * 2);
        ctx.fill();
    }
    const current = project(assembly.bodies[trail.instance].datums[trail.datum]);
    ctx.beginPath();
    ctx.arc(...current, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#ffbd4b";
    ctx.strokeStyle = "#1f2c37";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

function seekSample(view, assembly, x, y) {
    if (!activeTrail(view, assembly)) return null;
    let distance = 10, target = null;
    for (const {pos, value} of view.samples) {
        const d = Math.hypot(pos[0] - x, pos[1] - y);
        if (d < distance) {
            distance = d;
            target = value;
        }
    }
    return target;
}
