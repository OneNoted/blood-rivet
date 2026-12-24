import {mm} from "./assembly.js";
import {activeTrail} from "./overlay.js";
import {el} from "./page.js";

function gaugeAvailable(view, assembly) {
    const gauge = assembly.scene.trail?.gauge;
    if (!gauge || view.explode || view.cut !== 100 || assembly.refused) return false;
    if (view.hidden.has(gauge.first) || view.hidden.has(gauge.second)) return false;
    return !!activeTrail({...view, trails: true, hidden: new Set()}, assembly);
}

export function gaugeSample(view, assembly) {
    if (!gaugeAvailable(view, assembly)) return -1;
    const {samples, motor} = assembly.scene.trail;
    return samples.findIndex(sample => sample.input === assembly.motors[motor]);
}

function gaugeText({gap, contact}) {
    if (contact === "overlap") return "Overlap";
    return (gap / 1000).toFixed(Number.isInteger(gap) ? 3 : 6) + " mm";
}

export function drawGauge(ctx, view, assembly) {
    const index = gaugeSample(view, assembly);
    if (index < 0) return;
    const reading = assembly.scene.trail.gauge.readings[index];
    const w = view.canvas.clientWidth, h = view.canvas.clientHeight;
    const [a, b] = [reading.first, reading.second].map(spot => {
        const [x, y] = view.camera.project(spot);
        return [w / 2 + x, h / 2 + y];
    });
    const ink = reading.short ? "#ff9c87" : "#6af5d1";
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
    const label = gaugeText(reading);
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

export function plotGauge({doc, seek}) {
    const {trail, instances} = doc.scene;
    const gauge = trail?.gauge;
    el("gauge").hidden = !gauge;
    if (!gauge) return;
    const {readings} = gauge;
    el("pair").textContent = instances[gauge.first].name + " / " + instances[gauge.second].name;
    el("required").textContent = "Required ≥ " + mm(gauge.minimum) + " mm";
    const limit = Math.max(1, gauge.minimum, ...readings.map(r => r.gap));
    const level = um => 60 - um * 54 / limit;
    const xy = i => [4 + i * 192 / (readings.length - 1), level(readings[i].gap)];
    const short = readings.flatMap((r, i) => r.short ? [i] : []);
    el("gaugePath").setAttribute("d", readings.map((r, i) => (i ? "L" : "M") + xy(i).join(" ")).join(""));
    el("gaugeLimit").setAttribute("d", "M4 " + level(gauge.minimum) + "H196");
    el("gaugeFailures").setAttribute("d", short.map(i => "M" + xy(i).join(" ") + "h.001").join(""));
    el("gaugeSummary").textContent = gauge.failures + " of " + readings.length + " outside tolerance";
    el("gaugeSummary").classList.toggle("alarm", gauge.failures > 0);
    el("gaugeLow").onclick = () => seek(gauge.closest);
    el("gaugeBad").disabled = short.length === 0;
    el("gaugeBad").onclick = () => seek(short.find(i => trail.samples[i].input > doc.motors[trail.motor]) ?? short[0]);
    el("gaugePlot").onclick = event => {
        const rect = el("gaugePlot").getBoundingClientRect();
        const unit = ((event.clientX - rect.left) / rect.width * 200 - 4) / 192;
        seek(Math.max(0, Math.min(readings.length - 1, Math.round(unit * (readings.length - 1)))));
    };
}

export function updateGauge(view, doc) {
    const gauge = doc.scene.trail?.gauge;
    if (!gauge) return;
    const visible = gaugeAvailable(view, doc);
    el("gaugeReport").hidden = !visible;
    el("gaugeInactive").hidden = visible;
    if (!visible) return;
    const i = gaugeSample(view, doc);
    const reading = gauge.readings[i];
    el("gaugeCursor").setAttribute("visibility", reading ? "visible" : "hidden");
    if (reading) el("gaugeCursor").setAttribute("transform", "translate(" + (4 + 192 * i / (gauge.readings.length - 1)) + " 0)");
    el("gaugeCurrent").classList.toggle("alarm", !!reading?.short);
    el("gaugeCurrent").textContent = reading ? gaugeText(reading) + (reading.short ? " · Fail" : " · Pass") : "Between samples";
}
