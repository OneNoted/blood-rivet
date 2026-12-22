(() => {
    const assert = (ok, label) => { if (!ok) throw new Error(label); };
    const test = document.createElement("pre");
    test.id = "verification";
    document.body.append(test);
    try {
        assert(document.body.dataset.ready === "true", "renderer did not initialize");
        assert(document.documentElement.scrollWidth <= innerWidth, "horizontal overflow");
        assert(!window.executed, "source text escaped");
        assert(document.querySelectorAll("script[src],link[href],img[src]").length === 0, "external resource");
        const treeItems = document.querySelectorAll("#tree button:first-child");
        assert(treeItems.length === doc.bodies.length, "assembly tree");
        const seen = new Set(view.raster.ids);
        assert(seen.size > 1 && seen.has(-1), "blank canvas");
        const cap = view.raster.ids.findIndex(id => id >= 0);
        const position = [cap % view.raster.width, Math.floor(cap / view.raster.width)];
        assert(view.pick(...position.map(n => (n + 0.1) / view.pixelRatio)) === view.raster.ids[cap], "picking");
        document.querySelector('[data-view="top"]').click();
        assert(view.camera.elevation === 90, "orientation");
        if (innerWidth < 980) {
            el("toggleTree").click();
            assert(el("treePanel").classList.contains("open"), "narrow body menu");
        }
        if (scene.instances.some(item => item.constraint)) {
            assert(el("gaugeCurrent").textContent === "Between samples", "stale gap at an unsampled input");
            el("gaugeLow").click();
            assert(el("gaugeCurrent").textContent === "4.000 mm · Fail", "clearance limit");
            assert(gaugeSample(view, doc) === 0, "missing connector");
            el("gaugeBad").click();
            assert(doc.state.motors[0] === 360000, "seek next failure");
            el("gaugeBad").click();
            assert(doc.state.motors[0] === 0, "wrap failure navigation");
            el("explode").value = 10;
            el("explode").oninput();
            assert(el("gaugeReport").hidden && gaugeSample(view, doc) === -1, "stale exploded measurement");
            el("whole").click();
            const carriage = scene.instances.findIndex(item => item.constraint?.kind === "slider");
            treeItems[carriage].click();
            assert(el("fields").childElementCount === 0, "could edit solved carriage");
            assert(el("pose").textContent.includes("Residual"), "missing closure data");
            el("position").value = 180000;
            el("position").oninput();
            el("position").onchange();
            assert(el("pose").textContent.includes("54.000 mm"), "missing stroke update");
            assert(el("gaugeCurrent").textContent === "40.000 mm · Pass", "full retraction");
        } else if (scene.trail) {
            view.draw(doc);
            const first = view.samples[0];
            assert(seekSample(view, doc, ...first.pos) === first.value, "sample seeking");
            assert(view.samples.length === 91, "missing trail");
            assert(view.alerts.size === 5 && el("events").childElementCount === 5, "incomplete event ranges");
            el("events").children[2].click();
            assert(doc.state.motors[0] === -60000, "jump to colliding pose");
            assert(!el("notice").hidden && el("notice").textContent.includes("Interference"), "no collision warning");
            el("position").value = 25000;
            el("position").oninput();
            el("position").onchange();
            assert(doc.bodies[1].pose[3] === 50000, "motor motion");
        }
        document.querySelector("#tree button:first-child").click();
        el("solo").click();
        view.draw(doc);
        assert(view.hidden.size === doc.bodies.length - 1, "isolate");
        el("show").click();
        el("cut").value = 0;
        el("cut").oninput();
        view.draw(doc);
        assert(view.raster.ids.every(n => n === -1), "empty section");
        el("whole").click();
        el("explode").value = 75;
        el("explode").oninput();
        assert(view.explode === 75, "explode");
        el("whole").click();
        if (innerWidth < 980) {
            el("toggleDetails").click();
            assert(el("inspector").classList.contains("open"), "narrow inspector");
        }
        const field = el("fields").querySelector("input");
        const before = doc.bodies[0].pose[0];
        field.value = "22.123";
        field.onchange();
        assert(doc.bodies[0].pose[0] === 22123, "editing");
        if (scene.trail) assert(el("trail").disabled, "stale track still enabled");
        if (scene.trail?.gauge) assert(el("gaugeReport").hidden, "stale gauge after edit");
        el("undo").click();
        assert(doc.bodies[0].pose[0] === before, "undo edit");
        el("redo").click();
        const files = {};
        saveAs = (name, data) => { files[name.split(".").at(-1)] = data; };
        el("save").click();
        el("obj").click();
        assert(files.riv.includes("22.123"), "unapplied edit");
        assert(files.obj === bodyOBJ(doc.bodies), "scene export");
        el("reset").click();
        assert(doc.bodies[0].pose[0] === before, "reset");
        view.draw(doc);
        assert(view.canvas.toDataURL("image/png").length > 15000, "canvas snapshot");
        test.textContent = btoa(String.fromCharCode(...new TextEncoder().encode(files.riv)));
    } catch (error) {
        test.textContent = "FAILED " + error.stack;
    }
})();
