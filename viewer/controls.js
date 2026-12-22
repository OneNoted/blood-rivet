function setupCamera() {
    const canvas = view.canvas;
    const camera = view.camera;
    const orientations = {iso: [-22, 54], top: [0, 90], front: [0, 0], right: [90, 0]};
    const buttons = document.querySelectorAll("[data-view]");
    const mark = active => buttons.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === active)));
    mark("iso");
    const fit = () => {
        view.fit(doc);
        paint();
    };
    for (const button of buttons) {
        button.onclick = () => {
            const id = button.dataset.view;
            camera.orient(...orientations[id]);
            mark(id);
            fit();
        };
    }
    for (const id of ["grid", "markers"]) {
        el(id).onclick = () => {
            view[id] = !view[id];
            el(id).setAttribute("aria-pressed", String(view[id]));
            paint();
        };
    }
    el("fit").onclick = fit;
    el("trail").hidden = !scene.trail;
    el("trail").onclick = () => {
        view.trails = !view.trails;
        el("trail").setAttribute("aria-pressed", String(view.trails));
        fit();
    };
    const pointers = new Map();
    let drag;
    const distance = () => {
        const [a, b] = pointers.values();
        return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const position = e => {
        const box = canvas.getBoundingClientRect();
        return {x: e.clientX - box.left, y: e.clientY - box.top};
    };
    canvas.oncontextmenu = e => e.preventDefault();
    canvas.onpointerdown = e => {
        canvas.setPointerCapture(e.pointerId);
        const point = position(e);
        pointers.set(e.pointerId, point);
        if (pointers.size > 1) {
            drag = null;
            return;
        }
        drag = {
            ...point,
            pan: e.shiftKey || e.button !== 0,
            shift: camera.shift.slice(),
            azimuth: camera.azimuth,
            elevation: camera.elevation,
            moved: false
        };
    };
    canvas.onpointermove = e => {
        if (!pointers.has(e.pointerId)) return;
        const p = position(e);
        if (pointers.size >= 2) {
            const before = distance();
            const prior = pointers.get(e.pointerId);
            pointers.set(e.pointerId, p);
            if (before >= 1) camera.zoom(distance() / before, 0, 0);
            camera.shift[0] += (p.x - prior.x) / 2;
            camera.shift[1] += (p.y - prior.y) / 2;
        } else if (drag) {
            const dx = p.x - drag.x, dy = p.y - drag.y;
            if (!drag.moved && Math.hypot(dx, dy) < 3) return;
            drag.moved = true;
            if (drag.pan) camera.shift = [drag.shift[0] + dx, drag.shift[1] + dy];
            else {
                camera.orient(drag.azimuth - dx * 0.4, drag.elevation + dy * 0.4);
                mark("");
            }
            pointers.set(e.pointerId, p);
        }
        paint();
    };
    canvas.onpointerup = e => {
        if (drag && !drag.moved && !drag.pan) {
            const {x, y} = position(e);
            const value = seekSample(view, doc, x, y);
            if (value !== null) {
                endGesture();
                el("motor").selectedIndex = scene.trail.motor;
                changeMotor();
                startGesture();
                doc.move(scene.trail.motor, value);
                endGesture();
            } else {
                const id = view.pick(x, y);
                chooseBody(id);
                if (id < 0) switchPanel("");
            }
        }
        pointers.delete(e.pointerId);
        drag = null;
    };
    canvas.onpointercancel = e => {
        pointers.delete(e.pointerId);
        drag = null;
    };
    canvas.addEventListener("wheel", e => {
        e.preventDefault();
        const {x, y} = position(e);
        const step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        camera.zoom(Math.exp(-step * 0.0015), x - canvas.clientWidth / 2, y - canvas.clientHeight / 2);
        paint();
    }, {passive: false});
    document.addEventListener("keydown", e => {
        if (e.target.closest("input,select")) return;
        const key = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && key === "z") {
            e.preventDefault();
            historyStep(e.shiftKey);
        } else if (e.ctrlKey || e.metaKey || e.altKey) return;
        else if (key === "f") fit();
        else if (key === "escape") {
            endGesture();
            chooseBody(-1);
            switchPanel("");
        }
    });
    new ResizeObserver(fit).observe(canvas);
}
initialize();
