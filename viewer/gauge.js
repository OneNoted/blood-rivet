function gaugeAvailable(view, assembly) {
    const t = assembly.scene.trail;
    if (!t?.gauge || view.explode || view.cut !== 100 || assembly.error) return false;
    const g = t.gauge;
    if (view.hidden.has(g.first) || view.hidden.has(g.second)) return false;
    return !!activeTrail({...view, trails: true, hidden: new Set()}, assembly);
}

function gaugeSample(view, assembly) {
    if (!gaugeAvailable(view, assembly)) return -1;
    const t = assembly.scene.trail;
    return t.samples.findIndex(sample => sample[0] === assembly.state.motors[t.motor]);
}

function gaugeText(value) {
    if (value[2] === "overlap") return "Overlap";
    return (value[0] / 1000).toFixed(Number.isInteger(value[0]) ? 3 : 6) + " mm";
}

function drawGauge(ctx, view, assembly) {
    const index = gaugeSample(view, assembly);
    if (index < 0) return;
    const sample = assembly.scene.trail.gauge.values[index];
    const w = view.canvas.clientWidth, h = view.canvas.clientHeight;
    const point = i => {
        const [x, y] = view.camera.project(sample.slice(i, i + 3));
        return [w / 2 + x, h / 2 + y];
    };
    const [a, b] = [point(3), point(6)];
    const ink = sample[1] ? "#ff9c87" : "#6af5d1";
    ctx.save();
    ctx.strokeStyle = "#0e1a24";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = "#10202f";
    for (const p of [a, b]) {
        ctx.beginPath();
        ctx.arc(...p, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
    const label = gaugeText(sample);
    const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
    ctx.font = "600 12px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const width = ctx.measureText(label).width + 16;
    ctx.fillRect(x - width / 2, y - 34, width, 22);
    ctx.fillStyle = ink;
    ctx.fillText(label, x, y - 23);
    ctx.restore();
}

function setupGauge() {
    const t = scene.trail;
    if (!t?.gauge) return;
    const g = t.gauge;
    el("gauge").hidden = false;
    el("pair").textContent = scene.instances[g.first].name + " / " + scene.instances[g.second].name;
    el("required").textContent = "Required ≥ " + mm(g.minimum) + " mm";
    const limit = Math.max(1, g.minimum, ...g.values.map(v => v[0]));
    const at = i => 4 + i * 192 / (g.values.length - 1);
    const level = um => 60 - um * 54 / limit;
    const xy = i => [at(i), level(g.values[i][0])];
    el("gaugePath").setAttribute("d", g.values.map((v, i) => (i ? "L" : "M") + xy(i).join(" ")).join(""));
    el("gaugeLimit").setAttribute("d", "M4 " + level(g.minimum) + "H196");
    const bad = [];
    g.values.forEach((v, i) => { if (v[1]) bad.push(i); });
    el("gaugeFailures").setAttribute("d", bad.map(i => "M" + xy(i).join(" ") + "h.001").join(""));
    el("gaugeSummary").textContent = g.failures + " of " + g.values.length + " outside tolerance";
    el("gaugeSummary").classList.toggle("alarm", g.failures > 0);
    const seek = i => {
        jump(t.samples[i][0]);
        switchPanel("");
    };
    el("gaugeLow").onclick = () => seek(g.closest);
    el("gaugeBad").disabled = bad.length === 0;
    el("gaugeBad").onclick = () => {
        const current = doc.state.motors[t.motor];
        seek(bad.find(i => t.samples[i][0] > current) ?? bad[0]);
    };
    el("gaugePlot").onclick = event => {
        const rect = el("gaugePlot").getBoundingClientRect();
        const unit = ((event.clientX - rect.left) / rect.width * 200 - 4) / 192;
        seek(Math.max(0, Math.min(g.values.length - 1, Math.round(unit * (g.values.length - 1)))));
    };
}

function updateGauge() {
    const g = scene.trail?.gauge;
    if (!g) return;
    const visible = gaugeAvailable(view, doc);
    el("gaugeReport").hidden = !visible;
    el("gaugeInactive").hidden = visible;
    if (!visible) return;
    const i = gaugeSample(view, doc);
    const marker = el("gaugeCursor");
    marker.setAttribute("visibility", i < 0 ? "hidden" : "visible");
    if (i >= 0) marker.setAttribute("transform", "translate(" + (4 + 192 * i / (g.values.length - 1)) + " 0)");
    const note = el("gaugeCurrent");
    note.classList.toggle("alarm", !!g.values[i]?.[1]);
    note.textContent = i < 0 ? "Between samples" : gaugeText(g.values[i]) + (g.values[i][1] ? " · Fail" : " · Pass");
}
